import "server-only";
import { cfg, isUuid } from "@/lib/admin/db";
import { newToken } from "@/lib/insightmail/db";

// 티오픽(TO PICK) 뉴스레터 수신자 (topick_subscribers) — 비밀 키, 서버 전용
// 메일은 스티비로 보내고, 이 표는 신청·동의 기록과 스티비 주소록 동기화 상태를 담아요.

export type TopickStatus = "pending" | "active" | "unsubscribed";
export type TopickSource = "to_apply" | "to_site" | "stibee";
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
  stibee_status: string | null;
  stibee_synced_at: string | null;
  stibee_error: string | null;
  created_at: string;
  updated_at: string;
};

export const TOPICK_STATUS_LABEL: Record<TopickStatus, { label: string; bg: string; fg: string }> = {
  pending: { label: "확인 대기", bg: "#fff1e6", fg: "#a12a00" },
  active: { label: "받는 중", bg: "#e9f7ee", fg: "#11552a" },
  unsubscribed: { label: "수신거부", bg: "#f1efeb", fg: "#555" },
};
export const TOPICK_SOURCE_LABEL: Record<TopickSource, string> = {
  to_apply: "TO 상담 신청서",
  to_site: "티오 사이트 구독 칸",
  stibee: "스티비 주소록",
};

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
export const listTopick = (limit = 5000) => rest<TopickSub[]>(`topick_subscribers?select=*&order=created_at.desc&limit=${limit}`);

export type SyncLog = { id: number; list: string; kind: string; ok: boolean; summary: Record<string, unknown> | null; error: string | null; created_at: string };
export async function logSync(kind: string, ok: boolean, summary?: Record<string, unknown>, error?: string) {
  await rest("newsletter_sync_log", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ list: "topick", kind, ok, summary: summary ?? null, error: error ? error.slice(0, 500) : null }),
  }).catch(() => {});
}
export const recentSyncLogs = (limit = 8) => rest<SyncLog[]>(`newsletter_sync_log?list=eq.topick&select=*&order=created_at.desc&limit=${limit}`);
