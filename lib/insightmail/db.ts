import "server-only";
import { randomBytes } from "node:crypto";
import { cfg, isUuid } from "@/lib/admin/db";

// 인사이트 매일 메일 구독자 (insight_subscribers) · 발송 기록 (insight_mail_log) — 비밀 키, 서버 전용

export type SubStatus = "pending" | "active" | "unsubscribed";
export type Subscriber = {
  id: string;
  email: string;
  status: SubStatus;
  token: string;
  source: string | null;
  consent_at: string;
  confirm_sent_at: string | null;
  confirmed_at: string | null;
  unsubscribed_at: string | null;
  last_sent_date: string | null;
  created_at: string;
  updated_at: string;
};
export type MailLog = { send_date: string; subscriber_id: string; ok: boolean; error: string | null; sent_at: string };

export const SUB_STATUS_LABEL: Record<SubStatus, { label: string; bg: string; fg: string }> = {
  pending: { label: "확인 대기", bg: "#fff1e6", fg: "#a12a00" },
  active: { label: "구독 중", bg: "#e9f7ee", fg: "#11552a" },
  unsubscribed: { label: "해지", bg: "#f1efeb", fg: "#555" },
};

export const normalizeEmail = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
export const isEmail = (e: string) => e.length <= 254 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i.test(e);
export const newToken = () => randomBytes(24).toString("hex");
export const isToken = (t: unknown): t is string => typeof t === "string" && /^[0-9a-f]{48}$/.test(t);

async function rest<T>(path: string, init?: RequestInit): Promise<T> {
  const { url, headers } = cfg();
  const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init?.headers ?? {}) }, cache: "no-store" });
  if (!res.ok) throw new Error(`구독 처리 실패 (${res.status}): ${(await res.text()).slice(0, 200)}`);
  if (res.status === 204) return undefined as T;
  const t = await res.text();
  return (t ? JSON.parse(t) : undefined) as T;
}

export async function getSubscriberByEmail(email: string): Promise<Subscriber | null> {
  const rows = await rest<Subscriber[]>(`insight_subscribers?email=eq.${encodeURIComponent(email)}&select=*&limit=1`);
  return rows[0] ?? null;
}
export async function getSubscriberByToken(token: string): Promise<Subscriber | null> {
  if (!isToken(token)) return null;
  const rows = await rest<Subscriber[]>(`insight_subscribers?token=eq.${token}&select=*&limit=1`);
  return rows[0] ?? null;
}
export async function createSubscriber(row: Partial<Subscriber> & { email: string }): Promise<Subscriber> {
  const rows = await rest<Subscriber[]>("insight_subscribers", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ token: newToken(), ...row }),
  });
  return rows[0];
}
export async function patchSubscriber(id: string, row: Partial<Subscriber>): Promise<Subscriber> {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const rows = await rest<Subscriber[]>(`insight_subscribers?id=eq.${id}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
  });
  if (!rows[0]) throw new Error("구독자를 찾을 수 없어요.");
  return rows[0];
}
export async function deleteSubscriber(id: string) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  await rest(`insight_subscribers?id=eq.${id}`, { method: "DELETE" });
}

export const listSubscribers = (limit = 2000) => rest<Subscriber[]>(`insight_subscribers?select=*&order=created_at.desc&limit=${limit}`);
export const activeSubscribers = () => rest<Subscriber[]>("insight_subscribers?status=eq.active&select=id,email,token&order=created_at.asc&limit=10000");

export const logsFor = (date: string) => rest<MailLog[]>(`insight_mail_log?send_date=eq.${date}&select=*&limit=10000`);
export const recentLogs = (sinceDate: string) => rest<MailLog[]>(`insight_mail_log?send_date=gte.${sinceDate}&select=send_date,ok,error&limit=20000`);

export async function logSend(send_date: string, subscriber_id: string, ok: boolean, error?: string) {
  await rest("insight_mail_log", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ send_date, subscriber_id, ok, error: error ? error.slice(0, 300) : null, sent_at: new Date().toISOString() }),
  });
}
