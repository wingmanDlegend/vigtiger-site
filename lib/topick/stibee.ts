import "server-only";

// 스티비 API v2 (https://developers.stibee.com) — 주소록 구독자만 씁니다. 스탠다드 요금제부터 쓸 수 있어요.
// 환경변수: STIBEE_API_KEY (워크스페이스 설정 › API 키, 민감 정보로 저장), STIBEE_LIST_ID (주소록 주소의 lists/ 뒤 숫자)

const BASE = () => (process.env.STIBEE_API_BASE || "https://api.stibee.com/v2").replace(/\/$/, "");

// 붙여 넣을 때 섞이기 쉬운 공백·따옴표를 걷어 냄. 주소록 번호는 화면 주소 전체(…/lists/123…)를 넣어도 숫자만 씀
const apiKey = () => (process.env.STIBEE_API_KEY ?? "").trim().replace(/^["']|["']$/g, "");
export function stibeeListId(): string | null {
  const raw = (process.env.STIBEE_LIST_ID ?? "").trim().replace(/^["']|["']$/g, "");
  if (/^\d+$/.test(raw)) return raw;
  const m = raw.match(/lists\/(\d+)/);
  return m ? m[1] : null;
}

export function stibeeConfigured() {
  return !!apiKey() && !!stibeeListId();
}

/** 시스템 설정 화면용: 값은 보여 주지 않고 무엇이 빠졌는지만 */
export function stibeeEnvState() {
  const rawList = (process.env.STIBEE_LIST_ID ?? "").trim();
  return {
    key: apiKey() ? "ok" : "missing",
    list: !rawList ? "missing" : stibeeListId() ? "ok" : "invalid",
  } as const;
}

export class StibeeError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call(method: string, path: string, body?: unknown, root = `/lists/${stibeeListId()}`): Promise<string> {
  if (!stibeeConfigured()) throw new StibeeError("스티비 연결 설정(STIBEE_API_KEY, STIBEE_LIST_ID)이 없어요.", "NotConfigured", 0);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(`${BASE()}${root}${path}`, {
      method,
      headers: { AccessToken: apiKey(), ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      let code = `HTTP${res.status}`;
      let message = text.slice(0, 200);
      try {
        const j = JSON.parse(text) as { code?: string; message?: string };
        code = j.code ?? code;
        message = j.message ?? message;
      } catch {}
      throw new StibeeError(`스티비 ${code}: ${message}`, code, res.status);
    }
    return text;
  } catch (e) {
    if (e instanceof StibeeError) throw e;
    throw new StibeeError(`스티비에 연결하지 못했어요: ${e instanceof Error ? e.message : e}`, "Network", 0);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 주소록에 '구독 중'으로 추가. 이미 주소록에 있으면 건드리지 않음 (스티비에서 수신거부한 사람을 다시 구독 중으로 바꾸지 않기 위해)
 * → "exists"를 돌려주면 다음 맞추기 때 스티비 상태를 가져와 반영. 이름 칸이 주소록에 없으면 이름 없이 다시 보냄
 */
export async function stibeeSubscribe(email: string, name?: string | null): Promise<"added" | "exists"> {
  const send = (withName: boolean) =>
    call("POST", "/subscribers", {
      subscriber: { email, status: "subscribed", ...(withName && name ? { fields: { name } } : {}) },
      updateEnabled: false,
    });
  try {
    await send(true);
  } catch (e) {
    if (e instanceof StibeeError && e.code === "Errors.List.AlreadyExistEmail") return "exists";
    if (e instanceof StibeeError && e.code === "Errors.List.InvalidSubscriberVar" && name) {
      try {
        await send(false);
      } catch (e2) {
        if (e2 instanceof StibeeError && e2.code === "Errors.List.AlreadyExistEmail") return "exists";
        throw e2;
      }
    } else throw e;
  }
  return "added";
}

/** 수신거부 (지우지 않고 상태만 바꿈). 주소록에 없으면 할 일이 없으므로 성공으로 봄 */
export async function stibeeUnsubscribe(email: string) {
  try {
    await call("POST", `/subscribers/${encodeURIComponent(email)}/unsubscribe`);
  } catch (e) {
    if (e instanceof StibeeError && e.code === "Errors.List.NotExistEmail") return;
    throw e;
  }
}

/** 완전 삭제 (한 번에 100명까지) */
export async function stibeeDelete(emails: string[]) {
  for (let i = 0; i < emails.length; i += 100) await call("DELETE", "/subscribers", { subscribers: emails.slice(i, i + 100) });
}

export type StibeeSubscriber = { email: string; status: string; fields?: Record<string, unknown>; createdTime?: string; modifiedTime?: string };

/** 주소록 전체 (1,000명씩 끊어 읽음, 분당 100회 제한 안에서) */
export async function stibeeListAll(maxPages = 50): Promise<StibeeSubscriber[]> {
  const all: StibeeSubscriber[] = [];
  for (let page = 0; page < maxPages; page++) {
    const text = await call("GET", `/subscribers?statuses=subscribed,unsubscribed,ready,archived&offset=${page * 1000}&limit=1000`);
    const rows = (text ? JSON.parse(text) : []) as StibeeSubscriber[];
    if (!Array.isArray(rows)) throw new StibeeError("스티비 주소록 응답을 읽지 못했어요.", "BadResponse", 200);
    all.push(...rows);
    if (rows.length < 1000) break;
  }
  return all;
}

/** "2024-11-12 17:09:13 +0900 KST" 같은 스티비 시각 → ms */
export function stibeeTime(v?: string): number {
  if (!v) return 0;
  const m = v.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-]\d{2})(\d{2})/);
  const t = m ? Date.parse(`${m[1]}T${m[2]}${m[3]}:${m[4]}`) : Date.parse(v);
  return Number.isFinite(t) ? t : 0;
}

/** 연결 확인: 주소록을 한 명만 읽어 봄 */
export async function stibeePing(): Promise<{ ok: true } | { ok: false; code: string; message: string }> {
  try {
    await call("GET", "/subscribers?offset=0&limit=1");
    return { ok: true };
  } catch (e) {
    if (e instanceof StibeeError) return { ok: false, code: e.code, message: e.message };
    return { ok: false, code: "Unknown", message: String(e) };
  }
}

export type StibeeEmailStats = { email_id: number; success: number; opens: number; clicks: number; sent_time: string | null };

const squash = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/**
 * 티오픽 회차에 해당하는 스티비 이메일을 찾아 발송 성공·오픈·클릭(사람 수)을 읽음. 이메일 API는 프로 요금제부터.
 * 발송일 앞뒤 하루 안에 이 주소록으로 보낸 메일 중 제목이 같은 것 → 제목에 '티오픽'이 있는 것 순으로 고름
 */
export async function stibeeEmailStats(q: { sendDate: string; subject: string; emailId?: number }): Promise<StibeeEmailStats> {
  type Email = { id: number; subject?: string; status?: number; sentTime?: string };
  const day = (n: number) => new Date(Date.parse(`${q.sendDate}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
  const p = new URLSearchParams({ listId: stibeeListId() ?? "", statuses: "SENT", sentAfter: `${day(-1)} 00:00:00`, sentBefore: `${day(3)} 00:00:00`, sortBy: "sentTime", limit: "50" });
  const list = JSON.parse(await call("GET", `/emails?${p}`, undefined, "")) as { items?: Email[] };
  const items = list.items ?? [];
  const hit =
    items.find((e) => e.id === q.emailId) ??
    items.find((e) => squash(e.subject ?? "") === squash(q.subject)) ??
    items.find((e) => /티오픽|topick/i.test(e.subject ?? "") && !/테스트|test/i.test(e.subject ?? ""));
  if (!hit) throw new StibeeError("스티비에서 이 회차로 보낸 메일을 찾지 못했어요.", "NotFound", 200);
  const st = JSON.parse(await call("GET", `/emails/stats?ids=${hit.id}`, undefined, "")) as { items?: { successCount?: number; openCount?: number; clickCount?: number }[] };
  const s = st.items?.[0];
  if (!s || typeof s.successCount !== "number") throw new StibeeError("스티비 성과 응답을 읽지 못했어요.", "BadResponse", 200);
  return { email_id: hit.id, success: s.successCount, opens: s.openCount ?? 0, clicks: s.clickCount ?? 0, sent_time: hit.sentTime ?? null };
}
