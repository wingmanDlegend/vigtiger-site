import { campaignDate, type MailSource } from "./source";
import type { MailDocData, MailReview, MailStats } from "./db";

// 티오픽 회차별 성과 계산 (순수 계산만 — 데이터 읽기는 performance.ts)
//
// 문의를 회차에 잇는 기준
// - 확인: 메일 링크로 들어와 신청 (신청에 회차 표시가 남음)
// - 추정: 회차 표시는 없지만, 그 메일을 받은 주소로 발송 후 7일 안에 신청 (다른 기기에서 신청했거나 주소를 직접 입력한 경우)

export const INFER_DAYS = 7;
/** 방문 기록을 발송 도중에 시작한 첫 회차 — 방문 수가 실제보다 적음 */
export const PARTIAL_VISITS_DATE = "2026-12-22";

export type PerfMail = { id: string; send_date: string; subject: string; sent_at: string | null; doc: MailDocData; stats?: MailStats | null; review?: MailReview | null };
export type PerfApp = {
  id: string;
  created_at: string;
  type: string;
  name: string;
  company: string | null;
  email: string;
  status: string;
  details: Record<string, string | string[]>;
  source?: MailSource | null;
};
export type Recipient = { email: string; status: string; created_at: string; unsubscribed_at: string | null };
export type VisitCount = { send_date: string; content: string | null; visits: number };

export type Inquiry = { app: PerfApp; how: "link" | "guess"; productIds: string[] };
export type ItemPerf = { productId: string; brandName: string; productName: string; tag: string; section: string; position: number; visits: number; inquiries: number };
export type MailPerf = {
  mail: PerfMail;
  visits: number;
  otherVisits: { hero: number; all: number; contact: number };
  inquiries: Inquiry[];
  linked: number;
  guessed: number;
  people: number;
  confirmed: number;
  items: ItemPerf[];
  /** 메일에 없던 제품으로 들어온 문의 */
  outside: { productId: string; label: string; inquiries: number }[];
  /** 발송 성공 1,000통당 문의 */
  per1000: number | null;
  openRate: number | null;
  clickRate: number | null;
};

export function sentTime(m: PerfMail): number {
  const t = Date.parse(m.stats?.sent_time || m.sent_at || `${m.send_date}T09:00:00+09:00`);
  return Number.isFinite(t) ? t : 0;
}

const productIdsOf = (a: PerfApp) => [...new Set([a.details?.product1_id, a.details?.product2_id].filter((v): v is string => typeof v === "string" && !!v))];
const plain = (v: unknown) => (typeof v === "string" ? v.replace(/^[A-Z0-9]+-\d+ · /, "") : "");

/** 신청 1건이 어느 회차에서 왔는지 */
export function matchMail(a: PerfApp, mails: PerfMail[], recipients: Map<string, Recipient>): { mail: PerfMail; how: Inquiry["how"] } | null {
  const date = a.source ? campaignDate(a.source.campaign) : null;
  if (date) {
    const mail = mails.find((m) => m.send_date === date);
    if (mail) return { mail, how: "link" };
  }
  const at = Date.parse(a.created_at);
  const mail = mails.filter((m) => sentTime(m) <= at).sort((x, y) => sentTime(y) - sentTime(x))[0];
  if (!mail || at - sentTime(mail) > INFER_DAYS * 86400e3) return null;
  const r = recipients.get(a.email.trim().toLowerCase());
  if (!r || Date.parse(r.created_at) > sentTime(mail)) return null; // 받는 사람이 아니었음
  if (r.status !== "active" && !(r.unsubscribed_at && Date.parse(r.unsubscribed_at) > sentTime(mail))) return null;
  return { mail, how: "guess" };
}

export function computePerf(mails: PerfMail[], apps: PerfApp[], recipients: Map<string, Recipient>, visits: VisitCount[]): MailPerf[] {
  const by = new Map<string, Inquiry[]>();
  for (const app of apps) {
    const hit = matchMail(app, mails, recipients);
    if (hit) by.set(hit.mail.id, [...(by.get(hit.mail.id) ?? []), { app, how: hit.how, productIds: productIdsOf(app) }]);
  }
  return [...mails]
    .sort((a, b) => b.send_date.localeCompare(a.send_date))
    .map((mail) => {
      const inquiries = (by.get(mail.id) ?? []).sort((a, b) => b.app.created_at.localeCompare(a.app.created_at));
      const v = new Map<string, number>();
      let total = 0;
      for (const x of visits) {
        if (x.send_date !== mail.send_date) continue;
        total += x.visits;
        v.set(x.content ?? "", (v.get(x.content ?? "") ?? 0) + x.visits);
      }
      let position = 0;
      const items: ItemPerf[] = (mail.doc?.sections ?? []).flatMap((s) =>
        (s.items ?? []).map((it) => ({
          productId: it.productId,
          brandName: it.brandName,
          productName: it.productName,
          tag: it.tag,
          section: s.title,
          position: ++position,
          visits: v.get(it.productId.slice(0, 8)) ?? 0,
          inquiries: inquiries.filter((q) => q.productIds.includes(it.productId)).length,
        })),
      );
      const inMail = new Set(items.map((i) => i.productId));
      const outside = new Map<string, { productId: string; label: string; inquiries: number }>();
      for (const q of inquiries)
        for (const n of [1, 2]) {
          const id = q.app.details?.[`product${n}_id`];
          if (typeof id !== "string" || !id || inMail.has(id)) continue;
          const o = outside.get(id) ?? { productId: id, label: [q.app.details?.[`brand${n}`], plain(q.app.details?.[`product${n}`])].filter(Boolean).join(" "), inquiries: 0 };
          o.inquiries++;
          outside.set(id, o);
        }
      const ok = mail.stats?.success || 0;
      const rate = (n: number | undefined) => (ok && n !== undefined ? (n / ok) * 100 : null);
      return {
        mail,
        visits: total,
        otherVisits: { hero: v.get("hero") ?? 0, all: v.get("all") ?? 0, contact: v.get("contact") ?? 0 },
        inquiries,
        linked: inquiries.filter((q) => q.how === "link").length,
        guessed: inquiries.filter((q) => q.how === "guess").length,
        people: new Set(inquiries.map((q) => q.app.email.trim().toLowerCase())).size,
        confirmed: inquiries.filter((q) => q.app.status === "done").length,
        items,
        outside: [...outside.values()].sort((a, b) => b.inquiries - a.inquiries),
        per1000: ok ? (inquiries.length / ok) * 1000 : null,
        openRate: rate(mail.stats?.opens),
        clickRate: rate(mail.stats?.clicks),
      };
    });
}

export type GroupPerf = { label: string; shown: number; visits: number; inquiries: number };

/** 분류별 합계: 메일에 넣은 횟수 대비 방문·문의 */
export function byCategory(perfs: MailPerf[], categoryOf: (productId: string) => string | undefined): GroupPerf[] {
  const m = new Map<string, GroupPerf>();
  for (const p of perfs)
    for (const it of p.items) {
      const label = categoryOf(it.productId);
      if (!label) continue;
      const g = m.get(label) ?? { label, shown: 0, visits: 0, inquiries: 0 };
      g.shown++;
      g.visits += it.visits;
      g.inquiries += it.inquiries;
      m.set(label, g);
    }
  return [...m.values()].sort((a, b) => reaction(b) / b.shown - reaction(a) / a.shown || b.shown - a.shown);
}

/** 반응 점수: 문의 1건을 방문 5회와 같게 봄 */
export const reaction = (x: { visits: number; inquiries: number }) => x.visits + 5 * x.inquiries;

/**
 * 분류별 후보 가산점(-2~+3). 표본이 작을 때 한두 건에 흔들리지 않도록
 * 2회차 이상·반응 30점 이상 쌓인 뒤에만 쓰고, 적게 넣은 분류는 평균 쪽으로 당겨서 계산합니다.
 */
export function categoryBonus(perfs: MailPerf[], groups: GroupPerf[]): Map<string, number> {
  const total = groups.reduce((s, g) => s + reaction(g), 0);
  const shown = groups.reduce((s, g) => s + g.shown, 0);
  const out = new Map<string, number>();
  if (perfs.filter((p) => p.visits + p.inquiries.length > 0).length < 2 || total < 30 || !shown) return out;
  const avg = total / shown;
  for (const g of groups) {
    const lift = (reaction(g) + 4 * avg) / (g.shown + 4) / avg;
    const b = Math.max(-2, Math.min(3, Math.round((lift - 1) * 4)));
    if (b) out.set(g.label, b);
  }
  return out;
}
