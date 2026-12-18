import "server-only";
import { cfg } from "@/lib/admin/db";
import { isEmail, newToken, normalizeEmail } from "@/lib/insightmail/db";
import { mailConfigured, sendMail } from "@/lib/mail";
import { createTopick, deleteTopick, getTopick, getTopickByEmail, getTopickByToken, listTopick, logSync, patchTopick, type TopickSub } from "./db";
import { topickOneClickUrl, topickWelcomeMail } from "./welcome";
import { stibeeConfigured, stibeeDelete, stibeeListAll, stibeeSubscribe, stibeeTime, stibeeUnsubscribe, StibeeError, type StibeeSubscriber } from "./stibee";

// 티오픽 수신자: 신청(티오 사이트 신청 칸 · TO 상담 신청서) → 바로 받는 중 + 첫 메일 → 스티비 주소록에 반영
// 스티비에서 생긴 수신거부는 웹훅(바로)과 매일 새벽 맞추기(놓친 것)로 가져와요.

const now = () => new Date().toISOString();
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "") || null;

/** 스티비에 지금 상태를 반영하고 결과를 기록. 실패해도 예외를 던지지 않음 (다음 맞추기 때 다시 시도) */
export async function pushToStibee(sub: TopickSub): Promise<TopickSub> {
  if (!stibeeConfigured() || sub.status === "pending") return sub;
  try {
    if (sub.status === "active") await stibeeSubscribe(sub.email, sub.name);
    else await stibeeUnsubscribe(sub.email);
    return await patchTopick(sub.id, { stibee_status: sub.status === "active" ? "subscribed" : "unsubscribed", stibee_synced_at: now(), stibee_error: null });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[topick] stibee push", sub.email, msg);
    return patchTopick(sub.id, { stibee_error: msg.slice(0, 300) }).catch(() => sub);
  }
}

export type TopickSubscribeResult = { ok: true; state: "subscribed"; mailed: boolean } | { ok: true; state: "already" } | { ok: false; error: string };

/** 첫 메일(가장 최근 티오픽 + 인사) 보내기 */
async function sendWelcome(sub: TopickSub) {
  if (!mailConfigured()) return false;
  try {
    const m = await topickWelcomeMail(sub.token);
    const r = await sendMail({
      to: sub.email,
      ...m,
      headers: { "List-Unsubscribe": `<${topickOneClickUrl(sub.token)}>, <mailto:cs@vigtiger.com?subject=unsubscribe>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    return r.sent;
  } catch (e) {
    console.error("[topick] welcome", e instanceof Error ? e.message : e);
    return false;
  }
}

/** 받는 중으로 (새로 받기 시작했으면 true) */
async function activate(email: string, extra: Partial<TopickSub>, source: TopickSub["source"]): Promise<{ sub: TopickSub; started: boolean }> {
  const existing = await getTopickByEmail(email);
  if (existing?.status === "active") {
    const fill: Partial<TopickSub> = {};
    if (!existing.name && extra.name) fill.name = extra.name;
    if (!existing.channel && extra.channel) fill.channel = extra.channel;
    if (!existing.application_id && extra.application_id) fill.application_id = extra.application_id;
    return { sub: Object.keys(fill).length ? await patchTopick(existing.id, fill) : existing, started: false };
  }
  const base = { status: "active" as const, consent_at: now(), confirmed_at: now(), unsubscribed_at: null, unsub_by: null };
  if (!existing) return { sub: await createTopick({ email, source, ...extra, ...base }), started: true };
  return {
    sub: await patchTopick(existing.id, {
      ...base,
      name: existing.name || extra.name || null,
      channel: existing.channel || extra.channel || null,
      application_id: existing.application_id || extra.application_id || null,
      ...(existing.status === "unsubscribed" ? { token: newToken() } : {}),
    }),
    started: true,
  };
}

/** 티오 사이트 신청 칸 → 바로 받는 중 + 스티비 반영 + 가장 최근 티오픽을 지금 보냄 (본인이 직접 적고 동의한 신청) */
export async function subscribeFromSite(rawEmail: unknown): Promise<TopickSubscribeResult> {
  const email = normalizeEmail(rawEmail);
  if (!isEmail(email)) return { ok: false, error: "이메일 주소를 다시 확인해 주세요." };
  const { sub, started } = await activate(email, {}, "to_site");
  if (!started) return { ok: true, state: "already" };
  const pushed = await pushToStibee(sub);
  return { ok: true, state: "subscribed", mailed: await sendWelcome(pushed) };
}

/** 예전 확인 메일 링크(확인 단계를 없애기 전에 보낸 것) → 받는 중 */
export async function confirmTopickToken(token: string): Promise<TopickSub | null> {
  const s = await getTopickByToken(token);
  if (!s) return null;
  if (s.status === "active") return s;
  const next = await patchTopick(s.id, { status: "active", confirmed_at: now(), unsubscribed_at: null, unsub_by: null });
  const pushed = await pushToStibee(next);
  await sendWelcome(pushed);
  return pushed;
}

/** TO 상담 신청서에서 "티오픽 메일 받기"에 체크 → 바로 받는 중 + 첫 메일 */
export async function optInFromApplication(a: { email: string; name?: string; channel?: string; applicationId?: string }) {
  const email = normalizeEmail(a.email);
  if (!isEmail(email)) return null;
  const { sub, started } = await activate(email, { name: clip(a.name, 100), channel: clip(a.channel, 120), application_id: a.applicationId ?? null }, "to_apply");
  const pushed = await pushToStibee(sub);
  if (started) await sendWelcome(pushed);
  return pushed;
}

/** 메일 속 수신거부 링크 */
export async function unsubscribeTopickToken(token: string): Promise<TopickSub | null> {
  const s = await getTopickByToken(token);
  if (!s) return null;
  if (s.status === "unsubscribed") return s;
  return pushToStibee(await patchTopick(s.id, { status: "unsubscribed", unsubscribed_at: now(), unsub_by: "subscriber" }));
}

/** 관리자: 수신거부로 바꾸기 */
export async function adminUnsubscribe(id: string) {
  const s = await getTopick(id);
  if (!s) throw new Error("수신자를 찾을 수 없어요.");
  const next = s.status === "unsubscribed" ? s : await patchTopick(id, { status: "unsubscribed", unsubscribed_at: now(), unsub_by: "admin" });
  return pushToStibee(next);
}

/** 관리자: 스티비에 다시 보내기 */
export async function adminRepush(id: string) {
  const s = await getTopick(id);
  if (!s) throw new Error("수신자를 찾을 수 없어요.");
  if (!stibeeConfigured()) throw new Error("스티비 연결 설정(STIBEE_API_KEY, STIBEE_LIST_ID)이 없어요.");
  return pushToStibee(s);
}

/** 관리자: 완전히 지우기 (스티비 주소록에서도) */
export async function adminDelete(id: string) {
  const s = await getTopick(id);
  if (!s) return;
  if (stibeeConfigured() && s.stibee_status) await stibeeDelete([s.email]);
  await deleteTopick(id);
}

// ── 스티비와 맞추기 ──

const mapStatus = (st: string): "active" | "unsubscribed" | null => (st === "subscribed" ? "active" : st === "unsubscribed" || st === "archived" ? "unsubscribed" : null);
const localChangedAt = (s: TopickSub) => Date.parse((s.status === "unsubscribed" ? s.unsubscribed_at : s.confirmed_at) ?? s.updated_at) || 0;

async function bulk(path: string, init: RequestInit) {
  const { url, headers } = cfg();
  const r = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, cache: "no-store" });
  if (!r.ok) throw new Error(`수신자 일괄 처리 실패 (${r.status}): ${(await r.text()).slice(0, 200)}`);
}

/**
 * 스티비 주소록 ↔ 업무 시스템.
 * - 스티비에만 있는 '구독 중' 주소: 가져옴 (출처: 스티비 주소록)
 * - 상태가 다르면 더 나중에 바뀐 쪽을 따름 (스티비에서 수신거부 → 여기도 수신거부)
 * - 여기서 받는 중인데 스티비에 없거나 반영에 실패한 주소: 스티비에 다시 보냄
 */
export async function syncWithStibee(opts: { budgetMs?: number } = {}) {
  const started = Date.now();
  const budget = opts.budgetMs ?? 200_000;
  if (!stibeeConfigured()) return { ok: false as const, error: "스티비 연결 설정(STIBEE_API_KEY, STIBEE_LIST_ID)이 없어요." };
  const summary = { stibee: 0, imported: 0, toLocalActive: 0, toLocalUnsub: 0, pushed: 0, pushFailed: 0, left: 0 };
  try {
    const [remote, local] = await Promise.all([stibeeListAll(), listTopick(20000)]);
    summary.stibee = remote.length;
    const byEmail = new Map(local.map((s) => [s.email, s]));
    const seen = new Set<string>();
    const sync: Record<string, string[]> = {};
    const imports: Partial<TopickSub>[] = [];
    const pushes: TopickSub[] = [];

    for (const r of remote as StibeeSubscriber[]) {
      const email = normalizeEmail(r.email);
      if (!isEmail(email) || seen.has(email)) continue;
      seen.add(email);
      const want = mapStatus(r.status);
      const s = byEmail.get(email);
      if (!s) {
        if (want === "active") {
          const nm = typeof r.fields?.name === "string" ? (r.fields.name as string) : null;
          imports.push({ email, name: clip(nm, 100), status: "active", source: "stibee", token: newToken(), stibee_status: "subscribed", stibee_synced_at: now(), confirmed_at: r.createdTime ? new Date(stibeeTime(r.createdTime) || Date.now()).toISOString() : now() });
        }
        continue;
      }
      if (!want || s.status === want || (s.status === "pending" && want === "unsubscribed")) {
        if (s.stibee_status !== r.status || s.stibee_error) (sync[r.status] ??= []).push(email);
        continue;
      }
      // 상태가 다름: 더 나중에 바뀐 쪽을 따름 (확인 대기인데 스티비에서 구독 중이면 받는 중으로)
      if (s.status !== "pending" && localChangedAt(s) > stibeeTime(r.modifiedTime)) {
        pushes.push(s);
      } else if (want === "active") {
        await patchTopick(s.id, { status: "active", confirmed_at: s.confirmed_at ?? now(), unsubscribed_at: null, unsub_by: null, stibee_status: r.status, stibee_synced_at: now(), stibee_error: null });
        summary.toLocalActive++;
      } else {
        await patchTopick(s.id, { status: "unsubscribed", unsubscribed_at: now(), unsub_by: "stibee", stibee_status: r.status, stibee_synced_at: now(), stibee_error: null });
        summary.toLocalUnsub++;
      }
    }
    // 여기서는 받는 중인데 스티비 주소록에 없는 주소
    for (const s of local) if (s.status === "active" && !seen.has(s.email)) pushes.push(s);

    for (let i = 0; i < imports.length; i += 500) {
      await bulk("topick_subscribers", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(imports.slice(i, i + 500)) });
    }
    summary.imported = imports.length;
    for (const [st, emails] of Object.entries(sync)) {
      for (let i = 0; i < emails.length; i += 100) {
        const list = emails.slice(i, i + 100).map((e) => `"${e.replace(/"/g, "")}"`).join(",");
        await bulk(`topick_subscribers?email=in.(${encodeURIComponent(list)})`, {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ stibee_status: st, stibee_synced_at: now(), stibee_error: null }),
        });
      }
    }
    for (let i = 0; i < pushes.length; i++) {
      if (Date.now() - started > budget || i >= 400) {
        summary.left = pushes.length - i;
        break;
      }
      const r = await pushToStibee(pushes[i]);
      if (r.stibee_error) summary.pushFailed++;
      else summary.pushed++;
    }
    await logSync("sync", summary.pushFailed === 0, summary);
    return { ok: true as const, ...summary };
  } catch (e) {
    const msg = e instanceof StibeeError || e instanceof Error ? e.message : String(e);
    await logSync("sync", false, summary, msg);
    return { ok: false as const, error: msg };
  }
}

// ── 스티비 웹훅 ──

type WebhookBody = { id?: number | string; action?: string; eventOccurredBy?: string; subscribers?: Record<string, unknown>[] };

export async function applyStibeeWebhook(body: WebhookBody) {
  const listId = process.env.STIBEE_LIST_ID;
  if (listId && body.id !== undefined && String(body.id) !== listId) return { ignored: "다른 주소록" };
  const action = String(body.action ?? "").toUpperCase();
  const subs = Array.isArray(body.subscribers) ? body.subscribers.slice(0, 1000) : [];
  const bySubscriber = body.eventOccurredBy === "SUBSCRIBER";
  let changed = 0;
  for (const row of subs) {
    const email = normalizeEmail(row.email);
    if (!isEmail(email)) continue;
    const s = await getTopickByEmail(email);
    if (action === "SUBSCRIBED" || action === "RESUBSCRIBED") {
      const name = clip(row.name, 100);
      if (!s) {
        await createTopick({ email, name, status: "active", source: "stibee", confirmed_at: now(), stibee_status: "subscribed", stibee_synced_at: now() });
        changed++;
      } else if (s.status !== "active") {
        await patchTopick(s.id, { status: "active", confirmed_at: now(), unsubscribed_at: null, unsub_by: null, stibee_status: "subscribed", stibee_synced_at: now(), stibee_error: null });
        changed++;
      }
    } else if (action === "UNSUBSCRIBED" || action === "DELETED" || action === "PURGED") {
      if (s && s.status !== "unsubscribed") {
        await patchTopick(s.id, {
          status: "unsubscribed",
          unsubscribed_at: now(),
          unsub_by: bySubscriber ? "subscriber" : "stibee",
          stibee_status: action === "UNSUBSCRIBED" ? "unsubscribed" : action === "DELETED" ? "archived" : null,
          stibee_synced_at: now(),
          stibee_error: null,
        });
        changed++;
      }
    } else if (action === "UPDATED") {
      const old = normalizeEmail(row.old_email);
      if (old && old !== email && isEmail(old)) {
        const prev = await getTopickByEmail(old);
        if (prev && !s) {
          await patchTopick(prev.id, { email });
          changed++;
        }
      }
      const name = clip(row.name, 100);
      const cur = s ?? (await getTopickByEmail(email));
      if (cur && name && cur.name !== name) await patchTopick(cur.id, { name });
    }
  }
  if (changed) await logSync(`webhook:${action}`, true, { changed, count: subs.length });
  return { action, count: subs.length, changed };
}

// ── 개인정보 정리 (개인정보처리방침과 같은 기준) ──

export async function cleanupTopick() {
  const { url, headers } = cfg();
  const d30 = new Date(Date.now() - 30 * 86400_000).toISOString();
  const d7 = new Date(Date.now() - 7 * 86400_000).toISOString();
  const get = async (q: string) => {
    const r = await fetch(`${url}/rest/v1/topick_subscribers?${q}&select=id,email,stibee_status&limit=1000`, { headers, cache: "no-store" });
    return r.ok ? ((await r.json()) as { id: string; email: string; stibee_status: string | null }[]) : [];
  };
  const old = await get(`status=eq.unsubscribed&unsubscribed_at=lt.${encodeURIComponent(d30)}`);
  const inStibee = old.filter((x) => x.stibee_status).map((x) => x.email);
  if (inStibee.length && stibeeConfigured()) {
    try {
      await stibeeDelete(inStibee);
    } catch (e) {
      console.error("[topick] stibee cleanup", e);
      return { unsub: 0, pending: 0, error: e instanceof Error ? e.message : "스티비 삭제 실패" }; // 다음 날 다시 시도
    }
  }
  const del = async (q: string) => {
    const r = await fetch(`${url}/rest/v1/topick_subscribers?${q}`, { method: "DELETE", headers: { ...headers, Prefer: "return=representation" }, cache: "no-store" });
    return r.ok ? ((await r.json()) as unknown[]).length : 0;
  };
  const unsub = old.length ? await del(`id=in.(${old.map((x) => x.id).join(",")})`) : 0;
  const pending = await del(`status=eq.pending&created_at=lt.${encodeURIComponent(d7)}&confirmed_at=is.null`);
  return { unsub, pending };
}
