import "server-only";
import { cfg } from "@/lib/admin/db";
import type { InsightPost } from "@/lib/insights";
import { mailConfigured, sendMail } from "@/lib/mail";
import {
  activeSubscribers,
  createSubscriber,
  getSubscriberByEmail,
  getSubscriberByToken,
  isEmail,
  logSend,
  logsFor,
  newToken,
  normalizeEmail,
  patchSubscriber,
  type Subscriber,
} from "./db";
import { todayKst } from "@/lib/tomail/schedule";
import { dailyMail, SITE } from "./render";

export const unsubscribeUrl = (token: string) => `${SITE}/insights/unsubscribe?t=${token}`;
const oneClickUrl = (token: string) => `${SITE}/api/insights/unsubscribe?t=${token}`;

export type SubscribeResult =
  | { ok: true; state: "subscribed"; sentDate: string | null; mailed: boolean }
  | { ok: true; state: "already" }
  | { ok: false; error: string };

/** 가장 최근에 게시된 날 */
export async function latestPostDate(): Promise<string | null> {
  const { url, headers } = cfg();
  const r = await fetch(`${url}/rest/v1/insight_posts?status=eq.published&select=post_date&order=post_date.desc&limit=1`, { headers, cache: "no-store" });
  const rows: { post_date: string }[] = r.ok ? await r.json() : [];
  return rows[0]?.post_date ?? null;
}

/**
 * 구독 신청 → 바로 구독 시작 + 가장 최근 메일을 지금 보냄.
 * 본인이 직접 신청 칸에 적고 동의한 것이라 확인 메일을 거치지 않아요. 첫 메일 맨 위·아래에 수신거부 링크가 있어요.
 */
export async function subscribe(rawEmail: unknown, source: string): Promise<SubscribeResult> {
  const email = normalizeEmail(rawEmail);
  if (!isEmail(email)) return { ok: false, error: "이메일 주소를 다시 확인해 주십시오." };
  if (!mailConfigured()) return { ok: false, error: "현재 구독 신청을 받을 수 없습니다. 잠시 후 다시 시도해 주십시오." };

  let sub = await getSubscriberByEmail(email);
  if (sub?.status === "active") return { ok: true, state: "already" };
  const now = new Date().toISOString();
  const base = { status: "active" as const, source: source.slice(0, 120), consent_at: now, confirmed_at: now, unsubscribed_at: null };
  if (!sub) sub = await createSubscriber({ email, ...base });
  else sub = await patchSubscriber(sub.id, { ...base, ...(sub.status === "unsubscribed" ? { token: newToken() } : {}) });

  // 첫 메일: 가장 최근 게시일의 업계 동향·Hot Contents (오늘 것이면 오늘 아침 발송분으로 기록해 두 번 가지 않게)
  const date = await latestPostDate().catch(() => null);
  const posts = date ? await postsOf(date).catch(() => []) : [];
  if (!date || posts.length === 0) return { ok: true, state: "subscribed", sentDate: null, mailed: false };
  const m = dailyMail(date, posts, unsubscribeUrl(sub.token), { welcome: true });
  const r = await sendMail({ to: email, ...m, headers: mailHeaders(sub.token) });
  if (r.sent && date === todayKst()) {
    await logSend(date, sub.id, true).catch(() => {});
    await patchSubscriber(sub.id, { last_sent_date: date }).catch(() => {});
  }
  return { ok: true, state: "subscribed", sentDate: date, mailed: r.sent };
}

/** 확인 링크 → 구독 시작 */
export async function confirmByToken(token: string): Promise<Subscriber | null> {
  const s = await getSubscriberByToken(token);
  if (!s) return null;
  if (s.status === "active") return s;
  return patchSubscriber(s.id, { status: "active", confirmed_at: new Date().toISOString(), unsubscribed_at: null });
}

/** 수신거부 */
export async function unsubscribeByToken(token: string): Promise<Subscriber | null> {
  const s = await getSubscriberByToken(token);
  if (!s) return null;
  if (s.status === "unsubscribed") return s;
  return patchSubscriber(s.id, { status: "unsubscribed", unsubscribed_at: new Date().toISOString() });
}

/** 그날 게시된 업계 동향·Hot Contents */
export async function postsOf(date: string): Promise<InsightPost[]> {
  const { url, headers } = cfg();
  const res = await fetch(`${url}/rest/v1/insight_posts?post_date=eq.${date}&status=eq.published&select=*&order=kind.desc`, { headers, cache: "no-store" });
  if (!res.ok) throw new Error(`인사이트 글 조회 실패 (${res.status})`);
  return res.json();
}

export function buildDaily(date: string, posts: InsightPost[], token: string) {
  return dailyMail(date, posts, unsubscribeUrl(token));
}

export const mailHeaders = (token: string) => ({
  "List-Unsubscribe": `<${oneClickUrl(token)}>, <mailto:cs@vigtiger.com?subject=unsubscribe>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});

/**
 * 매일 아침 발송.
 * - final=false(첫 번째): 업계 동향·Hot Contents 둘 다 게시됐을 때만 보냄
 * - final=true(마무리): 하나라도 게시됐으면 보냄 + 첫 번째에서 못 보낸 사람 마저 보냄
 * 같은 날 같은 구독자에게는 한 번만 (insight_mail_log). 시간 제한 안에서 끊기면 다음 실행이 이어서 보냄.
 */
export async function runDaily(date: string, opts: { final: boolean; budgetMs?: number }) {
  const started = Date.now();
  const budget = opts.budgetMs ?? 230_000;
  const posts = await postsOf(date);
  if (posts.length === 0) return { date, skipped: "오늘 게시된 글이 없어요." };
  if (!opts.final && posts.length < 2) return { date, skipped: "아직 두 글이 모두 게시되지 않아 마무리 발송 때 보내요." };
  if (!mailConfigured()) return { date, skipped: "메일 발송 설정(GMAIL_USER)이 없어요." };

  const [subs, logs] = await Promise.all([activeSubscribers(), logsFor(date)]);
  const done = new Set(logs.filter((l) => l.ok).map((l) => l.subscriber_id));
  const todo = subs.filter((s) => !done.has(s.id));
  let sent = 0;
  let failed = 0;
  let left = 0;
  const CONC = 3;
  for (let i = 0; i < todo.length; i += CONC) {
    if (Date.now() - started > budget) {
      left = todo.length - i;
      break;
    }
    await Promise.all(
      todo.slice(i, i + CONC).map(async (s) => {
        const m = buildDaily(date, posts, s.token);
        const r = await sendMail({ to: s.email, ...m, headers: mailHeaders(s.token) });
        if (r.sent) sent++;
        else failed++;
        await logSend(date, s.id, r.sent, r.sent ? undefined : ("message" in r ? r.message : r.reason)).catch(() => {});
        if (r.sent) await patchSubscriber(s.id, { last_sent_date: date }).catch(() => {});
      }),
    );
  }
  return { date, posts: posts.map((x) => x.kind), subscribers: subs.length, alreadySent: done.size, sent, failed, left };
}
