"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { TO_SITE_TAG } from "@/lib/tosite/data";
import { redirect } from "next/navigation";
import { actorOf, requireBrand } from "@/lib/partners/auth";
import { deleteUnapproved, getBrand, getProduct, getDraftMemo, insertProduct, listBrands, listProducts, logEvent, maxSort, patchBrand, patchDraftMemo, patchProduct, requestDeletes, requestDraft } from "@/lib/partners/db";
import {
  brandDuplicates,
  brandToProfile,
  cleanBrandProfile,
  cleanProduct,
  diffKeys,
  draftToRow,
  productToDraft,
  pruneChecks,
  type ProductDraft,
  type ToProduct,
} from "@/lib/partners/model";
import { notifyPartners } from "@/lib/partners/storage";

export type ActionResult = { ok: boolean; message: string; errors?: string[] };

// 브랜드 담당자 작업 — 모든 변경은 관리자 승인 후 반영됩니다.
// - 아직 승인 전(승인 대기·반려) 제품: 바로 고치고 다시 '승인 대기'
// - 저장만 한 제품(draft): 바로 고침. 승인을 요청해야 관리자에게 보임
// - 승인된 제품: 바뀐 항목만 '수정 요청'으로 보관, 승인되면 반영
// - 삭제: 승인 전 제품은 바로 삭제, 승인된 제품은 '삭제 승인 요청'

async function brandSession() {
  const s = await requireBrand();
  return s as typeof s & { brandId: string };
}
async function ownProduct(brandId: string, id: string) {
  const p = await getProduct(id);
  if (!p || p.brand_id !== brandId) throw new Error("이 브랜드의 제품이 아니에요.");
  return p;
}
function done() {
  revalidatePath("/partners/my");
  revalidatePath("/admin/to/review");
  revalidatePath("/admin/dashboard");
}

export async function createProductAction(raw: Record<string, unknown>): Promise<ActionResult> {
  const s = await brandSession();
  const { value, errors } = cleanProduct(raw);
  if (errors.length) return { ok: false, message: "입력 내용을 확인해 주세요.", errors };
  const only = raw.save_only === true;
  let id = "";
  try {
    // 브랜드 '리스트 노출'이 꺼져 있어도 등록 요청은 받습니다 (노출 여부는 관리자가 따로 정함)
    const brand = await getBrand(s.brandId);
    if (!brand) return { ok: false, message: "브랜드 정보를 찾을 수 없어요. 관리자에게 문의해 주세요." };
    const to_visible = raw.to_visible !== false && raw.to_visible !== "false";
    const p = await insertProduct({ ...draftToRow(value), to_visible, brand_id: s.brandId, status: only ? "draft" : "pending", created_by: s.userId, sort: (await maxSort(s.brandId)) + 10 });
    id = p.id;
    if (!only) {
      await logEvent({ ...actorOf(s), action: "product_submitted", brand_id: s.brandId, product_id: p.id, detail: { name: value.name } });
      await notifyPartners(`${brand.name_ko} — 새 제품 승인 요청: ${value.name}`);
    }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "저장하지 못했어요." };
  }
  done();
  redirect(only ? "/my?status=draft&sent=saved&n=1" : `/my?sent=new&id=${id}`);
}

export async function updateProductAction(id: string, raw: Record<string, unknown>): Promise<ActionResult> {
  const s = await brandSession();
  const { value, errors } = cleanProduct(raw);
  if (errors.length) return { ok: false, message: "입력 내용을 확인해 주세요.", errors };
  let to = `/my?sent=edit&id=${id}`;
  try {
    const p = await ownProduct(s.brandId, id);
    const brand = await getBrand(s.brandId);
    if (p.status === "draft") {
      const memo = await getDraftMemo(id);
      if (memo) await patchDraftMemo(memo.id, pruneChecks(memo.checks, diffKeys(productToDraft(p), value)));
      if (raw.save_only === true) {
        await patchProduct(id, draftToRow(value));
        to = "/my?status=draft&sent=saved&n=1";
      } else {
        if (!(await requestDraft(s.brandId, id, draftToRow(value)))) return { ok: false, message: "이미 승인을 요청한 제품이에요. 화면을 새로 고쳐 주세요." };
        await logEvent({ ...actorOf(s), action: "product_submitted", brand_id: s.brandId, product_id: id, detail: { name: value.name } });
        await notifyPartners(`${brand?.name_ko} — 새 제품 승인 요청: ${value.name}`);
        to = `/my?sent=new&id=${id}`;
      }
    } else if (p.status === "pending" || p.status === "rejected") {
      await patchProduct(id, { ...draftToRow(value), status: "pending", reject_reason: null, change_requested_at: new Date().toISOString() });
      await logEvent({ ...actorOf(s), action: "product_resubmitted", brand_id: s.brandId, product_id: id, detail: { name: value.name } });
      to = p.status === "rejected" ? "/my?sent=again" : "/my?status=waiting&sent=pending";
      if (p.status === "rejected") await notifyPartners(`${brand?.name_ko} — 반려된 제품 다시 승인 요청: ${value.name}`);
    } else {
      const before = productToDraft(p);
      const keys = diffKeys(before, value);
      if (keys.length === 0) {
        if (p.pending_changes) {
          await patchProduct(id, { pending_changes: null, change_requested_at: null });
          done();
          return { ok: true, message: "지금 내용과 같아서 수정 요청을 취소했어요." };
        }
        return { ok: true, message: "바뀐 내용이 없어요." };
      }
      const changes = Object.fromEntries(keys.map((k) => [k, value[k]])) as Partial<ProductDraft>;
      await patchProduct(id, { pending_changes: changes, change_requested_at: new Date().toISOString(), reject_reason: null });
      await logEvent({ ...actorOf(s), action: "change_requested", brand_id: s.brandId, product_id: id, detail: { fields: keys } });
      await notifyPartners(`${brand?.name_ko} — 제품 수정 승인 요청: ${p.serial ?? ""} ${p.name}`);
    }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "저장하지 못했어요." };
  }
  done();
  redirect(to);
}

const BULK_MAX = 200;
const manyNames = (list: { name: string }[]) => `${list[0].name}${list.length > 1 ? ` 외 ${list.length - 1}개` : ""}`;
type Session = Awaited<ReturnType<typeof brandSession>>;

async function requestMany(s: Session, ids: string[]): Promise<ActionResult> {
  const sent: { name: string }[] = [];
  let failed = "";
  try {
    for (const id of ids) {
      const p = await requestDraft(s.brandId, id);
      if (!p) continue;
      sent.push(p);
      await logEvent({ ...actorOf(s), action: "product_submitted", brand_id: s.brandId, product_id: id, detail: { name: p.name } });
    }
  } catch (e) {
    failed = e instanceof Error ? e.message : "요청하지 못했어요.";
  }
  if (sent.length) {
    const brand = await getBrand(s.brandId).catch(() => null);
    await notifyPartners(`${brand?.name_ko ?? ""} — 새 제품 승인 요청: ${manyNames(sent)}`);
  }
  done();
  if (failed) return { ok: false, message: sent.length ? `${sent.length}개만 요청했어요. 나머지는 다시 요청해 주세요.` : failed };
  return sent.length ? { ok: true, message: `${sent.length}개 제품의 담당자 승인을 요청했어요.` } : { ok: false, message: "요청할 제품이 없어요. 이미 요청했는지 확인해 주세요." };
}

/** 저장만 한 제품의 담당자 승인 요청 — 하나 또는 전부 */
export async function requestDraftsAction(which: string | "all"): Promise<ActionResult> {
  const s = await brandSession();
  return requestMany(s, which === "all" ? (await listProducts({ brandId: s.brandId, status: "draft" })).map((p) => p.id) : [String(which)]);
}
/** 고른 제품만 담당자 승인 요청 */
export async function bulkRequestAction(ids: string[]): Promise<ActionResult> {
  const s = await brandSession();
  if (!Array.isArray(ids) || !ids.length) return { ok: false, message: "제품을 골라 주세요." };
  if (ids.length > BULK_MAX) return { ok: false, message: `한 번에 ${BULK_MAX}개까지 할 수 있어요.` };
  return requestMany(s, ids.map(String));
}

/** 승인 전 제품은 바로 지우고, 승인된 제품은 삭제 승인을 요청 */
async function deleteMany(s: Session, ids: string[]): Promise<ActionResult> {
  let gone: ToProduct[] = [];
  let asked: ToProduct[] = [];
  let failed = "";
  try {
    // 승인된 것부터: 지우는 사이 승인된 제품이 확인 없이 삭제 요청되지 않게
    asked = await requestDeletes(s.brandId, ids);
    gone = await deleteUnapproved(s.brandId, ids);
  } catch (e) {
    failed = e instanceof Error ? e.message : "처리하지 못했어요.";
  }
  const logs = [
    ...gone.filter((p) => p.status !== "draft").map((p) => ({ action: "product_withdrawn", product_id: null, detail: { name: p.name } })),
    ...asked.map((p) => ({ action: "delete_requested", product_id: p.id, detail: { serial: p.serial, name: p.name } })),
  ];
  for (let i = 0; i < logs.length; i += 20) {
    await Promise.all(logs.slice(i, i + 20).map((x) => logEvent({ ...actorOf(s), brand_id: s.brandId, ...x }).catch(() => undefined)));
  }
  if (asked.length) {
    const brand = await getBrand(s.brandId).catch(() => null);
    await notifyPartners(`${brand?.name_ko ?? ""} — 제품 삭제 승인 요청: ${manyNames(asked)}`);
  }
  done();
  const parts = [gone.length ? `${gone.length}개를 삭제했어요.` : "", asked.length ? `승인된 ${asked.length}개는 삭제 승인을 요청했어요.` : ""].filter(Boolean).join(" ");
  if (failed) return { ok: false, message: parts ? `${parts} 나머지는 다시 해 주세요.` : failed };
  return parts ? { ok: true, message: parts } : { ok: false, message: "삭제할 제품이 없어요. 이미 처리됐는지 확인해 주세요." };
}

export async function deleteProductAction(id: string): Promise<ActionResult> {
  return deleteMany(await brandSession(), [String(id)]);
}
/** 고른 제품 한 번에 삭제 */
export async function bulkDeleteAction(ids: string[]): Promise<ActionResult> {
  const s = await brandSession();
  if (!Array.isArray(ids) || !ids.length) return { ok: false, message: "제품을 골라 주세요." };
  if (ids.length > BULK_MAX) return { ok: false, message: `한 번에 ${BULK_MAX}개까지 할 수 있어요.` };
  return deleteMany(s, ids.map(String));
}

/** TO 서비스 노출 켜기/끄기 — 브랜드가 바로 정함 (승인 없음) */
export async function setToVisibleAction(id: string, on: boolean): Promise<ActionResult> {
  const s = await brandSession();
  try {
    const p = await ownProduct(s.brandId, id);
    if (p.to_visible === on) return { ok: true, message: on ? "이미 노출 중이에요." : "이미 숨겨져 있어요." };
    await patchProduct(id, { to_visible: !!on });
    await logEvent({ ...actorOf(s), action: on ? "to_visible_on" : "to_visible_off", brand_id: s.brandId, product_id: id, detail: { name: p.name } });
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "처리하지 못했어요." };
  }
  done();
  revalidateTag(TO_SITE_TAG, { expire: 0 });
  revalidatePath("/partners/catalog");
  revalidatePath("/admin/to/catalog");
  return { ok: true, message: on ? "TO 서비스에 노출해요." : "TO 서비스에서 숨겼어요." };
}

export async function cancelRequestAction(id: string): Promise<ActionResult> {
  const s = await brandSession();
  try {
    const p = await ownProduct(s.brandId, id);
    await patchProduct(id, { pending_changes: null, delete_requested: false, change_requested_at: null });
    await logEvent({ ...actorOf(s), action: "request_canceled", brand_id: s.brandId, product_id: id, detail: { name: p.name } });
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "처리하지 못했어요." };
  }
  done();
  return { ok: true, message: "요청을 취소했어요." };
}

export async function updateProfileAction(raw: Record<string, unknown>): Promise<ActionResult> {
  const s = await brandSession();
  const { value, errors } = cleanBrandProfile(raw);
  if (errors.length) return { ok: false, message: "입력 내용을 확인해 주세요.", errors };
  try {
    const b = await getBrand(s.brandId);
    if (!b) throw new Error("브랜드를 찾을 수 없어요.");
    const keys = diffKeys(brandToProfile(b), value);
    if (keys.includes("name_en") && value.name_en) {
      const dup = brandDuplicates(await listBrands(), { id: b.id, name_en: value.name_en });
      if (dup.length) return { ok: false, message: "다른 브랜드와 겹치는 내용이 있어요. 확인 후 다시 입력해 주세요.", errors: dup };
    }
    if (keys.length === 0) {
      if (b.pending_changes) await patchBrand(b.id, { pending_changes: null, change_requested_at: null });
      revalidatePath("/partners/my/profile");
      return { ok: true, message: b.pending_changes ? "지금 내용과 같아서 수정 요청을 취소했어요." : "바뀐 내용이 없어요." };
    }
    const changes = Object.fromEntries(keys.map((k) => [k, value[k]]));
    await patchBrand(b.id, { pending_changes: changes, change_requested_at: new Date().toISOString(), reject_reason: null });
    await logEvent({ ...actorOf(s), action: "brand_change_requested", brand_id: b.id, product_id: null, detail: { fields: keys } });
    await notifyPartners(`${b.name_ko} — 브랜드 정보 수정 승인 요청`);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "저장하지 못했어요." };
  }
  revalidatePath("/partners/my/profile");
  revalidatePath("/admin/to/review");
  revalidatePath("/admin/dashboard");
  return { ok: true, message: "수정 승인을 요청했어요. 승인되면 반영돼요." };
}

// ---------- TO 서비스 노출 신청 (브랜드 단위) ----------
// 노출 여부는 브랜드가 '신청'하고, 대범한사람들 담당자가 확인한 뒤 진행합니다.
export async function requestVisibilityAction(): Promise<ActionResult> {
  const s = await brandSession();
  try {
    const b = await getBrand(s.brandId);
    if (!b) throw new Error("브랜드를 찾을 수 없어요.");
    if (b.visibility_request) return { ok: true, message: "이미 신청했어요. 담당자가 확인하고 있어요." };
    const want: "show" | "hide" = b.active ? "hide" : "show";
    await patchBrand(b.id, { visibility_request: want, visibility_requested_at: new Date().toISOString(), visibility_reject_reason: null });
    await logEvent({ ...actorOf(s), action: want === "show" ? "visibility_requested_show" : "visibility_requested_hide", brand_id: b.id, product_id: null, detail: null });
    await notifyPartners(`${b.name_ko} — TO 서비스 ${want === "show" ? "노출 신청" : "노출 중지 신청"}`);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "신청하지 못했어요." };
  }
  revalidatePath("/partners/my/profile");
  revalidatePath("/partners/my");
  revalidatePath("/admin/to/review");
  revalidatePath("/admin/dashboard");
  return { ok: true, message: "신청했어요. 담당자가 확인하고 진행해요." };
}

export async function cancelVisibilityRequestAction(): Promise<ActionResult> {
  const s = await brandSession();
  try {
    const b = await getBrand(s.brandId);
    if (!b?.visibility_request) return { ok: true, message: "취소할 신청이 없어요." };
    await patchBrand(b.id, { visibility_request: null, visibility_requested_at: null });
    await logEvent({ ...actorOf(s), action: "visibility_request_canceled", brand_id: b.id, product_id: null, detail: { was: b.visibility_request } });
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "처리하지 못했어요." };
  }
  revalidatePath("/partners/my/profile");
  revalidatePath("/admin/to/review");
  return { ok: true, message: "신청을 취소했어요." };
}

export async function cancelProfileRequestAction(): Promise<ActionResult> {
  const s = await brandSession();
  await patchBrand(s.brandId, { pending_changes: null, change_requested_at: null });
  revalidatePath("/partners/my/profile");
  return { ok: true, message: "수정 요청을 취소했어요." };
}

