import "server-only";
import { cfg, isUuid } from "@/lib/admin/db";
import { newToken } from "@/lib/insightmail/db";

// 티오픽(TO PICK) 수신자 (topick_subscribers) — 비밀 키, 서버 전용
// 채널이 협업 제안용으로 공개한 이메일 주소를 대범한사람들이 직접 모아 입력한 목록.
// 메일은 스티비로 보내고, 이 표는 수집 기록(어디서·언제·누가)과 스티비 주소록 동기화 상태를 담아요.

export type TopickStatus = "pending" | "active" | "unsubscribed";
export type TopickSource = "admin" | "bulk" | "stibee" | "to_apply" | "to_site";
export type TopickSub = {
  id: string;
  email: string;
  name: string | null;
  channel: string | null;
  status: TopickStatus;
  source: TopickSource;
  token: string;
  consent_at: string | null;
  confirm_sent_at: string | null;
  confirmed_at: string | null;
  unsubscribed_at: string | null;
  unsub_by: "subscriber" | "admin" | "stibee" | null;
  application_id: string | null;
  channel_url: string | null;
  collected_from: string | null;
  memo: string | null;
  added_by: string | null;
  /** 스티비 주소록의 사용자 정의 칸 값 (가져온 그대로) */
  stibee_fields: Record<string, string> | null;
  stibee_status: string | null;
  stibee_synced_at: string | null;
  stibee_error: string | null;
  created_at: string;
  updated_at: string;
};

export const TOPICK_STATUS_LABEL: Record<TopickStatus, { label: string; bg: string; fg: string }> = {
  pending: { label: "보류", bg: "#fff1e6", fg: "#a12a00" },
  active: { label: "발송 대상", bg: "#e9f7ee", fg: "#11552a" },
  unsubscribed: { label: "수신거부", bg: "#f1efeb", fg: "#555" },
};
export const TOPICK_SOURCE_LABEL: Record<TopickSource, string> = {
  admin: "직접 입력",
  bulk: "여러 명 붙여넣기",
  stibee: "스티비 주소록에서 가져옴",
  to_apply: "TO 상담 신청서",
  to_site: "티오 사이트",
};
/** 주소를 찾은 곳 (협업 제안 수신용으로 공개된 곳) */
export const COLLECTED_FROM = ["유튜브 채널 정보", "인스타그램 프로필", "틱톡 프로필", "블로그·웹사이트", "기타"] as const;

async function rest<T>(path: string, init?: RequestInit): Promise<T> {
  const { url, headers } = cfg();
  const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init?.headers ?? {}) }, cache: "no-store" });
  if (!res.ok) throw new Error(`수신자 처리 실패 (${res.status}): ${(await res.text()).slice(0, 200)}`);
  if (res.status === 204) return undefined as T;
  const t = await res.text();
  return (t ? JSON.parse(t) : undefined) as T;
}

export async function getTopickByEmail(email: string): Promise<TopickSub | null> {
  const rows = await rest<TopickSub[]>(`topick_subscribers?email=eq.${encodeURIComponent(email)}&select=*&limit=1`);
  return rows[0] ?? null;
}
export async function getTopickByToken(token: string): Promise<TopickSub | null> {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const rows = await rest<TopickSub[]>(`topick_subscribers?token=eq.${token}&select=*&limit=1`);
  return rows[0] ?? null;
}
export async function getTopick(id: string): Promise<TopickSub | null> {
  if (!isUuid(id)) return null;
  const rows = await rest<TopickSub[]>(`topick_subscribers?id=eq.${id}&select=*&limit=1`);
  return rows[0] ?? null;
}
export async function createTopick(row: Partial<TopickSub> & { email: string }): Promise<TopickSub> {
  const rows = await rest<TopickSub[]>("topick_subscribers", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ token: newToken(), ...row }),
  });
  return rows[0];
}
export async function patchTopick(id: string, row: Partial<TopickSub>): Promise<TopickSub> {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const rows = await rest<TopickSub[]>(`topick_subscribers?id=eq.${id}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
  });
  if (!rows[0]) throw new Error("수신자를 찾을 수 없어요.");
  return rows[0];
}
export async function deleteTopick(id: string) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  await rest(`topick_subscribers?id=eq.${id}`, { method: "DELETE" });
}
export async function getTopickByEmails(emails: string[]): Promise<TopickSub[]> {
  const out: TopickSub[] = [];
  for (let i = 0; i < emails.length; i += 100) {
    const list = emails.slice(i, i + 100).map((e) => `"${e.replace(/"/g, "")}"`).join(",");
    out.push(...(await rest<TopickSub[]>(`topick_subscribers?email=in.(${encodeURIComponent(list)})&select=*`)));
  }
  return out;
}
export async function insertTopickMany(rows: (Partial<TopickSub> & { email: string })[]): Promise<TopickSub[]> {
  const out: TopickSub[] = [];
  for (let i = 0; i < rows.length; i += 500) {
    out.push(
      ...(await rest<TopickSub[]>("topick_subscribers", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(rows.slice(i, i + 500).map((r) => ({ token: newToken(), ...r }))),
      })),
    );
  }
  return out;
}
/** 전체 (DB가 한 번에 1,000줄까지만 주므로 나눠 읽음) — 스티비 맞추기용 */
export async function listTopickAll(): Promise<TopickSub[]> {
  const out: TopickSub[] = [];
  for (let off = 0; off < 200_000; off += 1000) {
    const rows = await rest<TopickSub[]>(`topick_subscribers?select=*&order=id.asc&offset=${off}&limit=1000`);
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

/** 조건에 맞는 수 (목록을 다 읽지 않고 셈) */
export async function countTopick(filter: string): Promise<number> {
  const { url, headers } = cfg();
  const res = await fetch(`${url}/rest/v1/topick_subscribers?select=id${filter ? `&${filter}` : ""}`, {
    method: "HEAD",
    headers: { ...headers, Prefer: "count=exact", Range: "0-0", "Range-Unit": "items" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`수신자 수를 세지 못했어요 (${res.status})`);
  return Number(res.headers.get("content-range")?.split("/")[1] ?? 0) || 0;
}

/** 스티비 주소록과 어긋난 줄: 반영 실패, 발송 대상인데 스티비가 구독 중이 아님, 수신거부인데 스티비는 구독 중 */
export const UNSYNCED_FILTER =
  "or=(stibee_error.not.is.null,and(status.eq.active,stibee_status.is.null),and(status.eq.active,stibee_status.neq.subscribed),and(status.eq.unsubscribed,stibee_status.eq.subscribed))";

/** 화면용 목록: 서버에서 거르고 50명씩 */
export async function pageTopick(o: { status?: TopickStatus | "unsynced"; source?: TopickSource | null; q?: string; page: number; size: number }) {
  const parts = ["select=*", "order=created_at.desc,id.desc"];
  if (o.status === "unsynced") parts.push(UNSYNCED_FILTER);
  else if (o.status) parts.push(`status=eq.${o.status}`);
  if (o.source) parts.push(`source=eq.${o.source}`);
  const q = (o.q ?? "").replace(/[,()*"\\]/g, " ").trim();
  if (q && !o.status?.startsWith("unsynced")) {
    const v = encodeURIComponent(`*${q}*`);
    parts.push(`or=(email.ilike.${v},channel.ilike.${v},name.ilike.${v},memo.ilike.${v},channel_url.ilike.${v})`);
  }
  const { url, headers } = cfg();
  const from = (o.page - 1) * o.size;
  const res = await fetch(`${url}/rest/v1/topick_subscribers?${parts.join("&")}`, {
    headers: { ...headers, Prefer: "count=exact", Range: `${from}-${from + o.size - 1}`, "Range-Unit": "items" },
    cache: "no-store",
  });
  if (!res.ok && res.status !== 416) throw new Error(`수신자 목록을 불러오지 못했어요 (${res.status}): ${(await res.text()).slice(0, 160)}`);
  const rows: TopickSub[] = res.status === 416 ? [] : await res.json();
  const total = Number(res.headers.get("content-range")?.split("/")[1] ?? rows.length) || 0;
  return { rows, total };
}

export type SyncLog = { id: number; list: string; kind: string; ok: boolean; summary: Record<string, unknown> | null; error: string | null; created_at: string };
export async function logSync(kind: string, ok: boolean, summary?: Record<string, unknown>, error?: string) {
  await rest("newsletter_sync_log", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ list: "topick", kind, ok, summary: summary ?? null, error: error ? error.slice(0, 500) : null }),
  }).catch(() => {});
}
export const recentSyncLogs = (limit = 8) => rest<SyncLog[]>(`newsletter_sync_log?list=eq.topick&select=*&order=created_at.desc&limit=${limit}`);
