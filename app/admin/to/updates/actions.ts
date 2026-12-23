"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { actorOf, requireAdmin } from "@/lib/partners/auth";
import {
  getBrand,
  getProduct,
  getProductUpdate,
  getUserById,
  deletePendingIfSame,
  insertProductUpdate,
  listProductUpdates,
  logEvent,
  nextSerial,
  patchProductIfSame,
  patchProductUpdateIfSame,
  restoreProductUpdate,
} from "@/lib/partners/db";
import {
  cleanChecks,
  cleanProduct,
  diffKeys,
  draftToRow,
  fieldLabel,
  fieldText,
  PRODUCT_FIELDS,
  isProductField,
  productToDraft,
  type ProductDraft,
  type ToProduct,
  type UpdateCheck,
} from "@/lib/partners/model";
import { TO_SITE_TAG } from "@/lib/tosite/data";
import { approveBrandAction, approveProductAction, approveVisibilityAction, rejectBrandAction, rejectProductAction, rejectVisibilityAction } from "../actions";
import type { BulkTarget } from "./bulk";

// 우리가 올린 제품 수정안 — 직원이 올리고, 상품 담당자가 값을 확인한 항목만 골라 반영
export type UpdateResult = { ok: boolean; message: string; errors?: string[]; finished?: boolean };
type Key = keyof ProductDraft;

const STALE = "그사이 내용이 바뀌었어요. 화면을 새로 고친 뒤 다시 확인해 주세요.";
const fail = (e: unknown): UpdateResult => ({ ok: false, message: e instanceof Error ? e.message : "처리하지 못했어요." });

function refresh() {
  for (const p of ["/admin/to", "/admin/to/review", "/admin/to/products", "/admin/to/catalog", "/admin/to/promo", "/admin/dashboard", "/partners/my", "/partners/catalog"]) revalidatePath(p);
  revalidateTag(TO_SITE_TAG, { expire: 0 });
}

/** 지금 제품 값 위에 바꿀 값만 얹어, 제품 저장과 같은 규칙으로 검사 */
function check(p: ToProduct, raw: Record<string, unknown>, keys: Key[]) {
  const picked = Object.fromEntries(keys.map((k) => [k, raw[k]]));
  const { value, errors } = cleanProduct({ ...productToDraft(p), ...picked });
  return { value: Object.fromEntries(keys.map((k) => [k, value[k]])) as Partial<ProductDraft>, errors };
}
const short = (s: string) => (s.length > 40 ? `${s.slice(0, 40)}…` : s);

export async function proposeUpdateAction(productId: string, raw: Record<string, unknown>): Promise<UpdateResult> {
  const s = await requireAdmin();
  let newId = "";
  try {
    const p = await getProduct(productId);
    if (!p) throw new Error("제품을 찾을 수 없어요.");
    const { value, errors } = cleanProduct(raw);
    if (errors.length) return { ok: false, message: "입력 내용을 확인해 주세요.", errors };
    const before = productToDraft(p);
    const keys = diffKeys(before, value);
    const checks = cleanChecks(raw.checks).map((c) => ({ ...c, done: false }));
    if (!keys.length && !checks.length) return { ok: false, message: "바뀐 내용이 없어요. 고칠 항목이나 확인할 점을 적어 주세요." };
    if ((await listProductUpdates({ productId, status: "pending" })).length) return { ok: false, message: "이 제품에는 이미 승인 대기 중인 수정안이 있어요. 그 수정안에서 고쳐 주세요." };
    const u = await insertProductUpdate({
      product_id: p.id,
      brand_id: p.brand_id,
      changes: Object.fromEntries(keys.map((k) => [k, value[k]])),
      checks,
      source: String(raw.source ?? "").trim().replace(/\s+/g, " ").slice(0, 200) || null,
      status: "pending",
      created_by: s.userId,
      created_label: actorOf(s).actor_label,
    });
    newId = u.id;
    await logEvent({ ...actorOf(s), action: "update_proposed", brand_id: p.brand_id, product_id: p.id, detail: { name: p.name, serial: p.serial, fields: keys.map(fieldLabel) } });
  } catch (e) {
    return fail(e);
  }
  refresh();
  redirect(`/to/updates/${newId}`);
}

/**
 * 수정안 저장 + 고른 항목 반영.
 * apply가 비어 있으면 값·확인 표시만 저장. 남은 항목과 확인할 점이 모두 끝나면 '승인'으로 끝남
 */
export async function saveUpdateAction(
  id: string,
  input: { values: Record<string, unknown>; checks: UpdateCheck[]; apply: string[]; seenUpdate: string; seenProduct: string },
): Promise<UpdateResult> {
  const s = await requireAdmin();
  const by = actorOf(s).actor_label;
  try {
    const u = await getProductUpdate(id);
    if (!u) throw new Error("수정안을 찾을 수 없어요.");
    if (u.status !== "pending") return { ok: false, message: "이미 처리된 수정안이에요." };
    const p = await getProduct(u.product_id);
    if (!p) throw new Error("제품을 찾을 수 없어요.");
    if (u.updated_at !== input.seenUpdate) return { ok: false, message: STALE };

    const keys = Object.keys(input.values ?? {}).filter(isProductField);
    const { value, errors } = check(p, input.values, keys);
    if (errors.length) return { ok: false, message: "입력 내용을 확인해 주세요.", errors };
    const checks = cleanChecks(input.checks);
    const apply = keys.filter((k) => (input.apply ?? []).includes(k));
    const blocked = apply.filter((k) => checks.some((c) => c.field === k && !c.done));
    if (blocked.length) return { ok: false, message: `${blocked.map(fieldLabel).join(", ")}: 확인할 점을 먼저 확인해 주세요.` };
    if (apply.length && p.updated_at !== input.seenProduct) return { ok: false, message: STALE };

    const before = productToDraft(p);
    const fields = Object.fromEntries(apply.map((k) => [k, { from: before[k], to: value[k] }]));
    const rest = Object.fromEntries(keys.filter((k) => !apply.includes(k)).map((k) => [k, value[k]]));
    const done = Object.keys(rest).length === 0 && checks.every((c) => c.done);
    const now = new Date().toISOString();
    // 수정안을 먼저 잡아 두고(동시에 두 번 처리되지 않게) 제품을 고침. 제품 저장이 안 되면 되돌림
    const claimed = await patchProductUpdateIfSame(id, u.updated_at, {
      changes: rest,
      checks,
      applied: apply.length ? [...u.applied, { at: now, by, fields }] : u.applied,
      ...(done ? { status: "done", decided_at: now, decided_label: by } : {}),
    });
    if (!claimed) return { ok: false, message: STALE };
    if (apply.length) {
      let saved: ToProduct | null = null;
      try {
        saved = await patchProductIfSame(p.id, p.updated_at, draftToRow(Object.fromEntries(apply.map((k) => [k, value[k]]))));
      } catch (e) {
        await restoreProductUpdate(u);
        throw e;
      }
      if (!saved) {
        await restoreProductUpdate(u);
        return { ok: false, message: STALE };
      }
      const summary = apply.map((k) => `${fieldLabel(k)} ${short(fieldText(k, before[k]))} → ${short(fieldText(k, value[k]))}`).join(" / ");
      await logEvent({ ...actorOf(s), action: "update_applied", brand_id: p.brand_id, product_id: p.id, detail: { name: p.name, serial: p.serial, fields: apply.map(fieldLabel), summary } });
    } else if (done) {
      await logEvent({ ...actorOf(s), action: "update_closed", brand_id: p.brand_id, product_id: p.id, detail: { name: p.name, serial: p.serial } });
    }
    refresh();
    revalidatePath(`/admin/to/updates/${id}`);
    const left = Object.keys(rest).length;
    if (!apply.length) return { ok: true, finished: done, message: done ? "확인을 마쳤어요." : "저장했어요. 아직 승인 전이라 기존 정보가 그대로 보여요." };
    return { ok: true, finished: done, message: left ? `${apply.map(fieldLabel).join(", ")} 승인했어요. 남은 ${left}개 항목은 승인 대기에 있어요.` : done ? "승인했어요. 새 정보로 바뀌었어요." : "승인했어요. 확인할 점이 아직 남아 있어요." };
  } catch (e) {
    return fail(e);
  }
}

export async function dismissUpdateAction(id: string, reason: string, seenUpdate: string): Promise<UpdateResult> {
  const s = await requireAdmin();
  const r = String(reason ?? "").trim().replace(/\s+/g, " ").slice(0, 300);
  if (!r) return { ok: false, message: "반려 사유를 적어 주세요." };
  try {
    const u = await getProductUpdate(id);
    if (!u) throw new Error("수정안을 찾을 수 없어요.");
    const p = await getProduct(u.product_id);
    const ok = await patchProductUpdateIfSame(id, seenUpdate, { status: "dismissed", dismiss_reason: r, decided_at: new Date().toISOString(), decided_label: actorOf(s).actor_label });
    if (!ok) return { ok: false, message: STALE };
    await logEvent({ ...actorOf(s), action: "update_dismissed", brand_id: u.brand_id, product_id: u.product_id, detail: { name: p?.name, serial: p?.serial, reason: r } });
  } catch (e) {
    return fail(e);
  }
  refresh();
  revalidatePath(`/admin/to/updates/${id}`);
  return { ok: true, finished: true, message: "반려했어요. 기존 정보가 그대로 유지돼요." };
}

/** 반려한 수정안을 고쳐서 다시 올리기 */
export async function reopenUpdateAction(id: string): Promise<UpdateResult> {
  const s = await requireAdmin();
  try {
    const u = await getProductUpdate(id);
    if (!u || u.status !== "dismissed") return { ok: false, message: "반려한 수정안만 다시 올릴 수 있어요." };
    if ((await listProductUpdates({ productId: u.product_id, status: "pending" })).length) return { ok: false, message: "이 제품에는 이미 승인 대기 중인 수정안이 있어요." };
    await restoreProductUpdate({ ...u, status: "pending", dismiss_reason: null, decided_at: null, decided_label: null });
    const p = await getProduct(u.product_id);
    await logEvent({ ...actorOf(s), action: "update_reopened", brand_id: u.brand_id, product_id: u.product_id, detail: { name: p?.name, serial: p?.serial } });
  } catch (e) {
    return fail(e);
  }
  refresh();
  revalidatePath(`/admin/to/updates/${id}`);
  return { ok: true, message: "다시 승인 대기로 올렸어요." };
}

/** 새 제품 상세: 고친 내용 저장, 또는 저장하면서 승인(노출 시작). 반려는 기존 제품 반려와 같은 동작을 씀 */
export async function saveNewProductAction(
  id: string,
  input: { values: Record<string, unknown>; checks: UpdateCheck[]; approve: boolean; seenProduct: string },
): Promise<UpdateResult> {
  const s = await requireAdmin();
  try {
    const p = await getProduct(id);
    if (!p) throw new Error("제품을 찾을 수 없어요.");
    if (p.status !== "pending") return { ok: false, message: "이미 처리된 제품이에요." };
    if (p.updated_at !== input.seenProduct) return { ok: false, message: STALE };
    const keys = PRODUCT_FIELDS.map((f) => f.key);
    const { value, errors } = check(p, { ...productToDraft(p), ...input.values }, keys);
    if (errors.length) return { ok: false, message: "입력 내용을 확인해 주세요.", errors };
    const changed = diffKeys(productToDraft(p), value);
    const brand = input.approve ? await getBrand(p.brand_id) : null;
    const serial = input.approve && brand ? (p.serial ?? (await nextSerial(brand.id, brand.code))) : p.serial;
    const saved = await patchProductIfSame(id, p.updated_at, {
      ...draftToRow(value),
      ...(input.approve ? { status: "approved", serial, approved_at: new Date().toISOString(), reject_reason: null, change_requested_at: null } : {}),
    });
    if (!saved) return { ok: false, message: STALE };
    // 딸린 확인할 점: 값이 채워진 항목은 빼고, 모두 확인했으면 승인할 때 함께 끝냄
    const memo = (await listProductUpdates({ productId: id, status: "pending" }))[0];
    let open = 0;
    if (memo) {
      const checks = cleanChecks(input.checks);
      open = checks.filter((c) => !c.done).length;
      const waiting = (k: string) => checks.some((c) => c.field === k && !c.done);
      const changes = Object.fromEntries(Object.entries(memo.changes).filter(([k]) => waiting(k)).map(([k]) => [k, value[k as Key]]));
      const end = input.approve && open === 0;
      await patchProductUpdateIfSame(memo.id, memo.updated_at, { checks, changes, ...(end ? { status: "done", decided_at: new Date().toISOString(), decided_label: actorOf(s).actor_label } : {}) });
    }
    const base = { ...actorOf(s), brand_id: p.brand_id, product_id: id };
    if (changed.length) await logEvent({ ...base, action: "admin_edited", detail: { serial, name: value.name, fields: changed.map(fieldLabel) } });
    if (input.approve) await logEvent({ ...base, action: "product_approved", detail: { serial, name: value.name } });
    refresh();
    revalidatePath(`/admin/to/review/${id}`);
    if (!input.approve) return { ok: true, message: "저장했어요. 아직 승인 전이에요." };
    const shown = p.to_visible !== false && brand?.active !== false;
    return { ok: true, finished: true, message: `${serial ?? ""} ${value.name} — 승인했어요.${shown ? " 노출을 시작했어요." : ""}${open ? ` 확인할 점 ${open}개는 정보 수정에 남아 있어요.` : ""}` };
  } catch (e) {
    return fail(e);
  }
}

const few = (l: string[]) => `${l.slice(0, 3).join(", ")}${l.length > 3 ? ` 외 ${l.length - 3}개` : ""}`;

/** 승인 대기에서 고른 요청을 한 번에 승인. 화면에서 본 뒤 바뀐 것은 건너뛰고, 확인할 점이 남은 항목은 반영하지 않음 */
export async function bulkApproveAction(targets: BulkTarget[]): Promise<UpdateResult> {
  await requireAdmin();
  if (!Array.isArray(targets) || !targets.length) return { ok: false, message: "승인할 요청을 골라 주세요." };
  if (targets.length > 100) return { ok: false, message: "한 번에 100개까지 승인할 수 있어요." };
  let done = 0;
  let part = 0;
  let held = 0;
  const changed: string[] = [];
  const failed: string[] = [];
  for (const t of targets) {
    const name = String(t.name ?? "").slice(0, 80);
    const id = String(t.id);
    try {
      if (t.kind === "product") {
        const p = await getProduct(id);
        if (!p || p.updated_at !== t.seen) { changed.push(name); continue; }
        const r = await approveProductAction(id);
        if (!r.ok) { failed.push(name); continue; }
        if (p.status === "pending" && !p.delete_requested) {
          // 새 제품에 딸린 확인할 점: 다 확인했으면 함께 끝냄, 남았으면 정보 수정에 남김
          const memo = (await listProductUpdates({ productId: id, status: "pending" }))[0];
          if (memo?.checks.some((c) => !c.done)) part++;
          else if (memo) await patchProductUpdateIfSame(memo.id, memo.updated_at, { changes: {}, status: "done", decided_at: new Date().toISOString() });
        }
        done++;
      } else if (t.kind === "update") {
        const u = await getProductUpdate(id);
        const p = u && (await getProduct(u.product_id));
        if (!u || !p || u.status !== "pending" || u.updated_at !== t.seen) { changed.push(name); continue; }
        const open = u.checks.filter((c) => !c.done);
        const apply = Object.keys(u.changes).filter((k) => !open.some((c) => c.field === k));
        if (!apply.length && open.length) { held++; continue; }
        const r = await saveUpdateAction(id, { values: u.changes, checks: u.checks, apply, seenUpdate: u.updated_at, seenProduct: p.updated_at });
        if (!r.ok) { failed.push(name); continue; }
        done++;
        if (!r.finished) part++;
      } else {
        const b = await getBrand(id);
        const at = t.kind === "visibility" ? b?.visibility_requested_at : b?.change_requested_at;
        if (!b || at !== t.seen) { changed.push(name); continue; }
        const r = await (t.kind === "visibility" ? approveVisibilityAction(id) : approveBrandAction(id));
        if (r.ok) done++; else failed.push(name);
      }
    } catch (e) {
      console.error("[review] bulk", t.kind, id, e);
      failed.push(name);
    }
  }
  refresh();
  const message = [
    done ? `${done}건을 승인했어요.` : "",
    part ? `그중 ${part}건은 확인할 점이 남아 정보 수정에 남겨 뒀어요.` : "",
    held ? `${held}건은 확인할 점을 먼저 봐야 해서 승인하지 않았어요.` : "",
    changed.length ? `그사이 바뀐 요청은 건너뛰었어요: ${few(changed)}.` : "",
    failed.length ? `승인하지 못한 요청이 있어요: ${few(failed)}. 확인하기에서 봐 주세요.` : "",
  ].filter(Boolean).join(" ");
  return { ok: done > 0, message };
}

/** 승인 대기에서 고른 것을 한 번에 삭제. 직원이 올린 새 제품은 지우고, 정보 수정은 요청만 닫음(처리한 수정안에 남음). 브랜드가 보낸 요청은 사유와 함께 반려 */
export async function bulkDeleteAction(targets: BulkTarget[], reason = ""): Promise<UpdateResult> {
  const s = await requireAdmin();
  if (!Array.isArray(targets) || !targets.length) return { ok: false, message: "삭제할 요청을 골라 주세요." };
  if (targets.length > 100) return { ok: false, message: "한 번에 100개까지 삭제할 수 있어요." };
  const why = String(reason ?? "").trim().replace(/\s+/g, " ").slice(0, 300);
  let gone = 0;
  let closed = 0;
  let sent = 0;
  const changed: string[] = [];
  const failed: string[] = [];
  for (const t of targets) {
    const name = String(t.name ?? "").slice(0, 80);
    const id = String(t.id);
    try {
      if (t.kind === "product") {
        const p = await getProduct(id);
        if (!p || p.updated_at !== t.seen) { changed.push(name); continue; }
        const by = p.created_by ? await getUserById(p.created_by) : null;
        if (p.status !== "pending" || p.delete_requested || by?.role === "brand") {
          if (!why) { failed.push(name); continue; }
          const r = await rejectProductAction(id, why);
          if (r.ok) sent++; else failed.push(name);
          continue;
        }
        if (!(await deletePendingIfSame(id, p.updated_at))) { changed.push(name); continue; }
        gone++;
        await logEvent({ ...actorOf(s), action: "review_deleted", brand_id: p.brand_id, product_id: null, detail: { name: p.name } }).catch((e) => console.error("[review] log", e));
      } else if (t.kind === "update") {
        const u = await getProductUpdate(id);
        if (!u || u.status !== "pending" || u.updated_at !== t.seen) { changed.push(name); continue; }
        const r = await dismissUpdateAction(id, "승인 대기 목록에서 삭제", u.updated_at);
        if (r.ok) closed++; else failed.push(name);
      } else {
        const b = await getBrand(id);
        const at = t.kind === "visibility" ? b?.visibility_requested_at : b?.change_requested_at;
        if (!b || at !== t.seen) { changed.push(name); continue; }
        const r = await (t.kind === "visibility" ? rejectVisibilityAction(id, why) : rejectBrandAction(id, why));
        if (r.ok) sent++; else failed.push(name);
      }
    } catch (e) {
      console.error("[review] bulk delete", t.kind, id, e);
      failed.push(name);
    }
  }
  refresh();
  const message = [
    gone ? `새 제품 ${gone}개를 삭제했어요.` : "",
    closed ? `정보 수정 ${closed}개를 삭제했어요. 제품은 지금 정보 그대로예요.` : "",
    sent ? `브랜드가 보낸 요청 ${sent}건을 반려했어요.` : "",
    changed.length ? `그사이 바뀐 요청은 건너뛰었어요: ${few(changed)}.` : "",
    failed.length ? `삭제하지 못한 요청이 있어요: ${few(failed)}.` : "",
  ].filter(Boolean).join(" ");
  return { ok: gone + closed + sent > 0, message };
}
