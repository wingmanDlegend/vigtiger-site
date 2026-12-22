import "server-only";
import { cfg } from "@/lib/admin/db";
import { CATEGORIES } from "@/lib/partners/model";
import { stibeeConfigured, stibeeEmailStats, StibeeError } from "@/lib/topick/stibee";
import { computePerf, type MailPerf, type PerfApp, type PerfMail, type Recipient, type VisitCount } from "./attribution";
import { patchMail, type MailStats } from "./db";
import { addDays, todayKst } from "./schedule";

// 티오픽 회차별 성과 읽기 + 스티비 숫자 가져오기 (서버 전용)

async function get<T>(path: string): Promise<T> {
  const { url, headers } = cfg();
  const res = await fetch(`${url}/rest/v1/${path}`, { headers, cache: "no-store" });
  if (!res.ok) throw new Error(`성과 데이터 조회 실패 (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<T>;
}

/** 한 번에 1,000줄까지만 주는 제한이 있어 끊어 읽음 */
async function getAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; offset < 20000; offset += 1000) {
    const rows = await get<T[]>(`${path}&limit=1000&offset=${offset}`);
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

async function loadRecipients(emails: string[]): Promise<Map<string, Recipient>> {
  const list = [...new Set(emails.map((e) => e.trim().toLowerCase()))].filter((e) => /^[^\s"\\(),]+@[^\s"\\(),]+$/.test(e));
  const out = new Map<string, Recipient>();
  for (let i = 0; i < list.length; i += 80) {
    const q = list.slice(i, i + 80).map((e) => `"${encodeURIComponent(e)}"`).join(",");
    for (const r of await get<Recipient[]>(`topick_subscribers?select=email,status,created_at,unsubscribed_at&email=in.(${q})`)) out.set(r.email, r);
  }
  return out;
}

/** 보낸 회차들의 성과 (최근 순). before를 주면 그 발송일보다 앞선 회차만 */
export async function loadPerformance(limit = 24, before?: string): Promise<MailPerf[]> {
  const mails = await get<PerfMail[]>(
    `to_mails?select=id,send_date,subject,sent_at,doc,stats,review&status=eq.sent${before ? `&send_date=lt.${before}` : ""}&order=send_date.desc&limit=${limit}`,
  );
  if (mails.length === 0) return [];
  const oldest = mails[mails.length - 1].send_date;
  const [apps, visits] = await Promise.all([
    getAll<PerfApp>(`applications?select=id,created_at,type,name,company,email,status,details,source&type=in.(to,creator)&created_at=gte.${oldest}T00:00:00%2B09:00&order=created_at.desc,id.asc`),
    getAll<VisitCount>(`topick_visit_counts?select=send_date,content,visits&send_date=gte.${oldest}&order=send_date.asc,content.asc`),
  ]);
  return computePerf(mails, apps, await loadRecipients(apps.map((a) => a.email)), visits);
}

/** 제품 ID → 분류 이름 */
export async function loadProductCategories(): Promise<Map<string, string>> {
  const [brands, products] = await Promise.all([
    getAll<{ id: string; category: string }>("partner_brands?select=id,category&order=id.asc"),
    getAll<{ id: string; brand_id: string }>("to_products?select=id,brand_id&order=id.asc"),
  ]);
  const label = new Map(CATEGORIES.map((c) => [c.key as string, c.label]));
  const cat = new Map(brands.map((b) => [b.id, label.get(b.category) ?? b.category]));
  return new Map(products.flatMap((p) => (cat.has(p.brand_id) ? [[p.id, cat.get(p.brand_id)!] as [string, string]] : [])));
}

/** 한 회차의 스티비 숫자를 새로 가져와 저장. 안 되면 기존 숫자는 그대로 두고 이유만 남김 */
export async function refreshStats(mail: Pick<PerfMail, "id" | "send_date" | "subject" | "stats">): Promise<MailStats> {
  const prev = mail.stats ?? {};
  let next: MailStats;
  try {
    const s = await stibeeEmailStats({ sendDate: mail.send_date, subject: mail.subject, emailId: prev.email_id });
    next = { source: "stibee", ...s, at: new Date().toISOString(), error: null };
  } catch (e) {
    next = { ...prev, error: e instanceof StibeeError || e instanceof Error ? e.message.slice(0, 300) : "조회 실패" };
  }
  await patchMail(mail.id, { stats: next });
  return next;
}

/** 최근 3주 안에 보낸 회차의 스티비 숫자 갱신 (매일 새벽 자동) */
export async function refreshRecentStats() {
  if (!stibeeConfigured()) return { refreshed: 0, failed: 0 };
  const mails = await get<PerfMail[]>(`to_mails?select=id,send_date,subject,stats&status=eq.sent&send_date=gte.${addDays(todayKst(), -21)}`);
  let failed = 0;
  for (const m of mails) if ((await refreshStats(m)).error) failed++;
  return { refreshed: mails.length - failed, failed };
}
