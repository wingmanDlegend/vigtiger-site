import "server-only";

// 스티비 API v2 (https://developers.stibee.com) — 주소록 구독자만 씁니다. 스탠다드 요금제부터 쓸 수 있어요.
// 환경변수: STIBEE_API_KEY (워크스페이스 설정 › API 키, 민감 정보로 저장), STIBEE_LIST_ID (주소록 주소의 lists/ 뒤 숫자)

const BASE = () => (process.env.STIBEE_API_BASE || "https://api.stibee.com/v2").replace(/\/$/, "");

export function stibeeConfigured() {
  return !!process.env.STIBEE_API_KEY && /^\d+$/.test(process.env.STIBEE_LIST_ID ?? "");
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

async function call(method: string, path: string, body?: unknown): Promise<string> {
  if (!stibeeConfigured()) throw new StibeeError("스티비 연결 설정(STIBEE_API_KEY, STIBEE_LIST_ID)이 없어요.", "NotConfigured", 0);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(`${BASE()}/lists/${process.env.STIBEE_LIST_ID}${path}`, {
      method,
      headers: { AccessToken: process.env.STIBEE_API_KEY!, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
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

/** 구독 중으로 추가(이미 있으면 구독 중으로 바꿈). 이름 칸이 주소록에 없으면 이름 없이 다시 보냄 */
export async function stibeeSubscribe(email: string, name?: string | null) {
  const send = (withName: boolean) =>
    call("POST", "/subscribers", {
      subscriber: { email, status: "subscribed", marketingAllowed: true, ...(withName && name ? { fields: { name } } : {}) },
      updateEnabled: true,
    });
  try {
    await send(true);
  } catch (e) {
    if (e instanceof StibeeError && e.code === "Errors.List.InvalidSubscriberVar" && name) await send(false);
    else throw e;
  }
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
