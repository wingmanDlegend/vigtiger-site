import "server-only";
import { cfg } from "@/lib/admin/db";

// 개인정보 정리: 수신거부 30일 지난 주소, 7일 동안 확인하지 않은 신청은 지움 (개인정보처리방침과 같은 기준)
export async function cleanupSubscribers() {
  const { url, headers } = cfg();
  const d30 = new Date(Date.now() - 30 * 86400_000).toISOString();
  const d7 = new Date(Date.now() - 7 * 86400_000).toISOString();
  const del = async (q: string) => {
    const r = await fetch(`${url}/rest/v1/insight_subscribers?${q}`, { method: "DELETE", headers: { ...headers, Prefer: "return=representation" }, cache: "no-store" });
    return r.ok ? ((await r.json()) as unknown[]).length : 0;
  };
  const unsub = await del(`status=eq.unsubscribed&unsubscribed_at=lt.${encodeURIComponent(d30)}`);
  const pending = await del(`status=eq.pending&created_at=lt.${encodeURIComponent(d7)}&confirmed_at=is.null`);
  return { unsub, pending };
}
