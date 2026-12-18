import "server-only";
import { cfg } from "@/lib/admin/db";
import { isEmail, newToken, normalizeEmail } from "@/lib/insightmail/db";
import { COLLECTED_FROM, createTopick, deleteTopick, getTopick, getTopickByEmail, getTopickByEmails, insertTopickMany, listTopickAll, logSync, patchTopick, type TopickSub } from "./db";
import { stibeeConfigured, stibeeListId, stibeeDelete, stibeeListAll, stibeeSubscribe, stibeeTime, stibeeUnsubscribe, StibeeError, type StibeeSubscriber } from "./stibee";

// 티오픽 수신자 = 채널이 협업 제안 수신용으로 공개한 이메일을 대범한사람들이 직접 모아 입력한 목록.
// 업무 시스템에서 입력 → 스티비 주소록에 추가. 수신거부는 어느 쪽에서 생기든 항상 우선(다시 발송 대상으로 되돌리지 않음).
// 스티비에서 생긴 수신거부는 웹훅(바로)과 매일 새벽 맞추기(놓친 것)로 가져와요.

const now = () => new Date().toISOString();
/** 스티비가 이미 받아 준 주소용 느슨한 검사 (직접 입력은 isEmail로 엄격하게) */
const looseEmail = (e: string) => e.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(e);
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "") || null;
const cleanUrl = (v: unknown) => {
  const u = clip(v, 300);
  if (!u) return null;
  const withScheme = /^https?:\/\//i.test(u) ? u : /^[\w.-]+\.[a-z]{2,}\//i.test(u) || /^(www\.|youtube\.com|instagram\.com|tiktok\.com)/i.test(u) ? `https://${u}` : null;
  return withScheme && /^https?:\/\/[^\s]+$/i.test(withScheme) ? withScheme : null;
};
const fromOk = (v: unknown) => (typeof v === "string" && (COLLECTED_FROM as readonly string[]).includes(v) ? v : null);

/** 스티비에 지금 상태를 반영하고 결과를 기록. 실패해도 예외를 던지지 않음 (다음 맞추기 때 다시 시도) */
export async function pushToStibee(sub: TopickSub): Promise<TopickSub> {
  if (!stibeeConfigured() || sub.status === "pending") return sub;
  try {
    if (sub.status === "active") {
      const r = await stibeeSubscribe(sub.email, sub.channel || sub.name);
      // 이미 주소록에 있던 주소: 수신거부 상태일 수 있어 건드리지 않고, 맞추기 때 스티비 상태를 가져옴
      return await patchTopick(sub.id, { stibee_status: r === "added" ? "subscribed" : "exists", stibee_synced_at: now(), stibee_error: null });
    }
    await stibeeUnsubscribe(sub.email);
    return await patchTopick(sub.id, { stibee_status: "unsubscribed", stibee_synced_at: now(), stibee_error: null });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[topick] stibee push", sub.email, msg);
    return patchTopick(sub.id, { stibee_error: msg.slice(0, 300) }).catch(() => sub);
  }
}

export type RecipientInput = { email: string; channel?: string; channelUrl?: string };
export type AddResult = {
  added: number;
  updated: number;
  skippedUnsub: string[];
  invalid: string[];
  duplicated: number;
  pushed: number;
  pushFailed: number;
  /** 스티비 주소록에 이미 있던 주소 (수신거부 상태일 수 있어 맞추기로 확인) */
  existed: number;
  left: number;
};

/** 한 줄씩 붙여 넣은 목록 → 수신자. 쉼표·탭으로 이메일, 채널명, 채널 주소 (순서 상관없이 이메일·주소는 알아봄) */
export function parseRecipientLines(text: string): { rows: RecipientInput[]; invalid: string[] } {
  const rows: RecipientInput[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/\r?\n/).slice(0, 5000)) {
    const line = raw.trim();
    if (!line || /^(이메일|email)\b/i.test(line)) continue;
    const parts = line.split(/\t|,|;/).map((x) => x.trim().replace(/^"|"$/g, "")).filter(Boolean);
    const email = parts.find((x) => isEmail(normalizeEmail(x.replace(/^mailto:/i, ""))));
    if (!email) {
      invalid.push(line.slice(0, 80));
      continue;
    }
    const rest = parts.filter((x) => x !== email);
    const url = rest.find((x) => cleanUrl(x));
    const channel = rest.find((x) => x !== url);
    rows.push({ email: email.replace(/^mailto:/i, ""), channel, channelUrl: url });
  }
  return { rows, invalid };
}

/**
 * 관리자가 모은 주소 추가.
 * - 새 주소: 발송 대상으로 넣고 스티비 주소록에 추가
 * - 이미 발송 대상: 비어 있던 채널명·주소만 채움
 * - 수신거부한 주소: 다시 넣지 않음 (본인 뜻이 우선)
 */
export async function addRecipients(
  input: RecipientInput[],
  meta: { collectedFrom?: string; memo?: string; actor: string; source: "admin" | "bulk"; budgetMs?: number },
): Promise<AddResult> {
  const started = Date.now();
  const res: AddResult = { added: 0, updated: 0, skippedUnsub: [], invalid: [], duplicated: 0, pushed: 0, pushFailed: 0, existed: 0, left: 0 };
  const seen = new Map<string, RecipientInput>();
  for (const r of input) {
    const email = normalizeEmail(r.email);
    if (!isEmail(email)) {
      res.invalid.push(String(r.email).slice(0, 80));
      continue;
    }
    if (seen.has(email)) res.duplicated++;
    else seen.set(email, r);
  }
  const emails = [...seen.keys()];
  if (!emails.length) return res;
  const existing = new Map((await getTopickByEmails(emails)).map((x) => [x.email, x]));
  const collected_from = fromOk(meta.collectedFrom);
  const memo = clip(meta.memo, 300);
  const toInsert: (Partial<TopickSub> & { email: string })[] = [];
  for (const [email, r] of seen) {
    const ex = existing.get(email);
    const channel = clip(r.channel, 120);
    const channel_url = cleanUrl(r.channelUrl);
    if (!ex) {
      toInsert.push({ email, channel, channel_url, collected_from, memo, status: "active", source: meta.source, consent_at: null, confirmed_at: now(), added_by: clip(meta.actor, 80) });
      continue;
    }
    if (ex.status === "unsubscribed") {
      res.skippedUnsub.push(email);
      continue;
    }
    const fill: Partial<TopickSub> = {};
    if (!ex.channel && channel) fill.channel = channel;
    if (!ex.channel_url && channel_url) fill.channel_url = channel_url;
    if (!ex.collected_from && collected_from) fill.collected_from = collected_from;
    if (!ex.memo && memo) fill.memo = memo;
    if (ex.status === "pending") fill.status = "active";
    if (Object.keys(fill).length) {
      await patchTopick(ex.id, fill);
      res.updated++;
    }
  }
  const inserted = toInsert.length ? await insertTopickMany(toInsert) : [];
  res.added = inserted.length;
  // 스티비 주소록에 추가 (분당 1,000회 제한 안에서 5개씩). 시간이 모자라면 남은 것은 다음 맞추기 때 반영
  if (stibeeConfigured()) {
    const budget = meta.budgetMs ?? 150_000;
    for (let i = 0; i < inserted.length; i += 5) {
      if (Date.now() - started > budget || i >= 800) {
        res.left = inserted.length - i;
        break;
      }
      const done = await Promise.all(inserted.slice(i, i + 5).map(pushToStibee));
      for (const d of done) {
        if (d.stibee_error) res.pushFailed++;
        else if (d.stibee_status === "exists") res.existed++;
        else res.pushed++;
      }
    }
  }
  return res;
}

/** 관리자: 채널 정보·메모 고치기 */
export async function updateRecipient(id: string, f: { channel?: string; channelUrl?: string; collectedFrom?: string; memo?: string }) {
  const s = await getTopick(id);
  if (!s) throw new Error("수신자를 찾을 수 없어요.");
  if (f.channelUrl && !cleanUrl(f.channelUrl)) throw new Error("채널 주소를 확인해 주세요. (https://로 시작하는 주소)");
  return patchTopick(id, { channel: clip(f.channel, 120), channel_url: cleanUrl(f.channelUrl), collected_from: fromOk(f.collectedFrom), memo: clip(f.memo, 300) });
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

/** 관리자: 잘못 넣은 주소 지우기 (스티비 주소록에서도). 수신거부 기록은 지우지 않음 — 다시 모아도 보내지 않기 위해 */
export async function adminDelete(id: string) {
  const s = await getTopick(id);
  if (!s) return;
  if (s.status === "unsubscribed") throw new Error("수신거부한 주소는 다시 보내지 않도록 기록을 남겨 둬요. 지울 수 없어요.");
  if (stibeeConfigured() && s.stibee_status && s.stibee_status !== "exists") await stibeeDelete([s.email]);
  await deleteTopick(id);
}

// ── 스티비와 맞추기 ──

/** 스티비 주소록의 사용자 정의 칸에서 채널명·채널 주소를 찾음 ($로 시작하는 스티비 내부 칸은 뺌) */
function fieldsOf(r: StibeeSubscriber) {
  const raw = (r.fields ?? {}) as Record<string, unknown>;
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k.startsWith("$") || v === null || v === undefined || v === "") continue;
    fields[k.slice(0, 40)] = String(v).slice(0, 300);
  }
  const pick = (...keys: string[]) => keys.map((k) => fields[k]).find((v) => v && v.trim());
  const channel = clip(pick("name", "채널명", "채널", "channel", "channel_name", "이름") ?? null, 120);
  const urlVal = Object.values(fields).find((v) => /^(https?:\/\/|www\.|youtube\.com|instagram\.com|tiktok\.com)/i.test(v.trim()));
  const channel_url = urlVal ? cleanUrl(urlVal) : null;
  return { fields: Object.keys(fields).length ? fields : null, channel, channel_url };
}
const recentEnough = (iso: string | null | undefined) => !!iso && Date.now() - Date.parse(iso) < 30 * 86400_000;

const mapStatus = (st: string): "active" | "unsubscribed" | null => (st === "subscribed" ? "active" : st === "unsubscribed" || st === "archived" ? "unsubscribed" : null);

async function bulk(path: string, init: RequestInit) {
  const { url, headers } = cfg();
  const r = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, cache: "no-store" });
  if (!r.ok) throw new Error(`수신자 일괄 처리 실패 (${r.status}): ${(await r.text()).slice(0, 200)}`);
}

/**
 * 스티비 주소록 ↔ 업무 시스템.
 * - 스티비에만 있는 '구독 중' 주소: 가져옴 (출처: 스티비 주소록)
 * - 상태가 다르면 수신거부가 우선 (스티비에서 수신거부 → 여기도 수신거부, 여기서 수신거부 → 스티비도 수신거부)
 * - 여기서 발송 대상인데 스티비에 없거나 반영에 실패한 주소: 스티비에 다시 보냄
 */
export async function syncWithStibee(opts: { budgetMs?: number } = {}) {
  const started = Date.now();
  const budget = opts.budgetMs ?? 200_000;
  if (!stibeeConfigured()) return { ok: false as const, error: "스티비 연결 설정(STIBEE_API_KEY, STIBEE_LIST_ID)이 없어요." };
  const summary = { stibee: 0, stibeeSubscribed: 0, imported: 0, importedUnsub: 0, toLocalActive: 0, toLocalUnsub: 0, pushed: 0, pushFailed: 0, left: 0, skipped: [] as string[], skippedCount: 0, filled: 0 };
  try {
    const [remote, local] = await Promise.all([stibeeListAll(), listTopickAll()]);
    summary.stibee = remote.length;
    summary.stibeeSubscribed = remote.filter((r) => r.status === "subscribed").length;
    const byEmail = new Map(local.map((s) => [s.email, s]));
    const seen = new Set<string>();
    const sync: Record<string, string[]> = {};
    const imports: Partial<TopickSub>[] = [];
    const pushes: TopickSub[] = [];
    const fills: Pick<TopickSub, "id" | "email" | "token" | "channel" | "name" | "channel_url" | "stibee_fields">[] = [];

    for (const r of remote as StibeeSubscriber[]) {
      const email = normalizeEmail(r.email);
      // 스티비가 받아 준 주소는 형식 검사를 느슨하게 (스티비 명단과 숫자가 어긋나지 않게)
      if (!looseEmail(email) || seen.has(email)) {
        // 형식이 맞지 않거나(대소문자만 다른 같은 주소 포함) 겹쳐서 가져오지 못한 주소 → 시스템 설정에서 확인
        summary.skippedCount++;
        if (summary.skipped.length < 20) summary.skipped.push(`${String(r.email).slice(0, 80)} (${seen.has(email) ? "대소문자만 다른 같은 주소가 이미 있음" : "주소 형식 확인 필요"}, 스티비: ${r.status})`);
        continue;
      }
      seen.add(email);
      const want = mapStatus(r.status);
      const s = byEmail.get(email);
      if (!s) {
        const f = fieldsOf(r);
        if (want === "active") {
          imports.push({ email, name: f.channel, channel: f.channel, channel_url: f.channel_url, stibee_fields: f.fields, status: "active", source: "stibee", token: newToken(), stibee_status: "subscribed", stibee_synced_at: now(), unsubscribed_at: null, unsub_by: null, confirmed_at: r.createdTime ? new Date(stibeeTime(r.createdTime) || Date.now()).toISOString() : now() });
        } else if (want === "unsubscribed") {
          // 스티비에서 이미 수신거부한 주소도 기록으로 가져옴 → 나중에 같은 주소를 넣어도 바로 걸러짐
          // 채널 정보는 수신거부 30일 안일 때만 (개인정보 정리 기준과 같게)
          const at = stibeeTime(r.modifiedTime);
          const atIso = at ? new Date(at).toISOString() : now();
          const keep = recentEnough(atIso);
          imports.push({ email, name: keep ? f.channel : null, channel: keep ? f.channel : null, channel_url: keep ? f.channel_url : null, stibee_fields: keep ? f.fields : null, status: "unsubscribed", source: "stibee", token: newToken(), stibee_status: r.status, stibee_synced_at: now(), unsubscribed_at: atIso, unsub_by: "stibee", confirmed_at: null });
        }
        continue;
      }
      // 비어 있는 채널 정보는 스티비 주소록 값으로 채움 (직접 넣은 값은 덮어쓰지 않음, 오래된 수신거부는 채우지 않음)
      if (!s.stibee_fields || !s.channel || (!s.channel_url && s.channel)) {
        const f = fieldsOf(r);
        const allowed = s.status !== "unsubscribed" || recentEnough(s.unsubscribed_at);
        if (allowed && (f.fields || f.channel || f.channel_url)) {
          const next = { id: s.id, email: s.email, token: s.token, channel: s.channel || f.channel, name: s.name || f.channel, channel_url: s.channel_url || f.channel_url, stibee_fields: f.fields ?? s.stibee_fields };
          if (next.channel !== s.channel || next.channel_url !== s.channel_url || JSON.stringify(next.stibee_fields) !== JSON.stringify(s.stibee_fields)) fills.push(next);
        }
      }
      if (!want || s.status === want) {
        if (s.stibee_status !== r.status || s.stibee_error) (sync[r.status] ??= []).push(email);
        continue;
      }
      // 상태가 다름: 수신거부가 항상 우선
      if (want === "unsubscribed") {
        await patchTopick(s.id, { status: "unsubscribed", unsubscribed_at: now(), unsub_by: "stibee", stibee_status: r.status, stibee_synced_at: now(), stibee_error: null });
        summary.toLocalUnsub++;
      } else if (s.status === "unsubscribed") {
        pushes.push(s); // 스티비에 수신거부로 반영
      } else {
        await patchTopick(s.id, { status: "active", stibee_status: r.status, stibee_synced_at: now(), stibee_error: null });
        summary.toLocalActive++;
      }
    }
    // 여기서는 발송 대상인데 스티비 주소록에 없는 주소
    for (const s of local) if (s.status === "active" && !seen.has(s.email)) pushes.push(s);

    // 한 번에 넣는 줄은 칸 구성이 같아야 해서 발송 대상·수신거부를 나눠 넣음
    for (const group of [imports.filter((x) => x.status === "active"), imports.filter((x) => x.status !== "active")]) {
      for (let i = 0; i < group.length; i += 500) {
        await bulk("topick_subscribers", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(group.slice(i, i + 500)) });
      }
    }
    // 채널 정보 채우기: 이미 있는 줄을 id로 덮어쓰기(같은 칸 구성으로 500줄씩)
    for (let i = 0; i < fills.length; i += 500) {
      await bulk("topick_subscribers?on_conflict=id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(fills.slice(i, i + 500)) });
    }
    summary.filled = fills.length;
    summary.imported = imports.filter((x) => x.status === "active").length;
    summary.importedUnsub = imports.length - summary.imported;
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
  const listId = stibeeListId();
  if (listId && body.id !== undefined && String(body.id) !== listId) return { ignored: "다른 주소록" };
  const action = String(body.action ?? "").toUpperCase();
  const subs = Array.isArray(body.subscribers) ? body.subscribers.slice(0, 1000) : [];
  const bySubscriber = body.eventOccurredBy === "SUBSCRIBER";
  let changed = 0;
  for (const row of subs) {
    const email = normalizeEmail(row.email);
    if (!looseEmail(email)) continue;
    const s = await getTopickByEmail(email);
    if (action === "SUBSCRIBED" || action === "RESUBSCRIBED") {
      const name = clip(row.name, 100);
      if (!s) {
        await createTopick({ email, name, channel: name, status: "active", source: "stibee", confirmed_at: now(), stibee_status: "subscribed", stibee_synced_at: now() });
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
      if (old && old !== email && looseEmail(old)) {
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

// ── 개인정보 정리 ──
// 수신거부 30일이 지나면 채널명·주소·메모를 지우고 이메일 주소만 '수신거부 기록'으로 남김
// (다시 모으더라도 보내지 않기 위해. 스티비 주소록의 수신거부 상태도 그대로 둠)
export async function cleanupTopick() {
  const { url, headers } = cfg();
  const d30 = new Date(Date.now() - 30 * 86400_000).toISOString();
  const r = await fetch(`${url}/rest/v1/topick_subscribers?status=eq.unsubscribed&unsubscribed_at=lt.${encodeURIComponent(d30)}&or=(name.not.is.null,channel.not.is.null,channel_url.not.is.null,memo.not.is.null)`, {
    method: "PATCH",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({ name: null, channel: null, channel_url: null, memo: null, updated_at: now() }),
    cache: "no-store",
  });
  return { minimized: r.ok ? ((await r.json()) as unknown[]).length : 0 };
}
