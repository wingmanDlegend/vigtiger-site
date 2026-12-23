import "server-only";
import { cfg, isUuid } from "@/lib/admin/db";
import type { ProductImport } from "./proposal/types";
import type { PartnerBrand, PartnerUser, ProductUpdate, PromoRequest, ToProduct } from "./model";
import seed from "@/data/partners-seed.json";

// partners 사이트 — Supabase(PostgREST)를 비밀 키로 호출 (서버 전용)

async function rest<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
  const { url, headers } = cfg();
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { ...headers, ...(init.prefer ? { Prefer: init.prefer } : {}), ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    const t = await res.text();
    if (res.status === 409 || t.includes("23505")) throw new Error("이미 같은 값이 있어요. (중복)");
    throw new Error(`DB 오류 (${res.status}): ${t.slice(0, 300)}`);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
const enc = encodeURIComponent;
const USER_COLS = "id,email,name,phone,role,brand_id,must_change_password,failed_attempts,locked_until,active,token_version,last_login_at,created_at";

// ---------- 계정 ----------
export async function getUserById(id: string) {
  if (!isUuid(id)) return null;
  const rows = await rest<PartnerUser[]>(`partner_users?id=eq.${id}&select=${USER_COLS}`);
  return rows[0] ?? null;
}
export async function getUserForLogin(email: string) {
  const rows = await rest<(PartnerUser & { password_hash: string })[]>(
    `partner_users?email=ilike.${enc(email.replace(/[%_*\\]/g, ""))}&select=${USER_COLS},password_hash&limit=2`,
  );
  return rows.length === 1 ? rows[0] : null;
}
/** 로그인 실패 1회 기록 (DB 함수로 원자적으로 증가, 5회째 15분 잠금). 잠겼으면 true */
export async function loginFailed(id: string) {
  return rest<boolean>(`rpc/partner_login_failed`, { method: "POST", body: JSON.stringify({ uid: id }) });
}
export async function getPasswordHash(id: string) {
  const rows = await rest<{ password_hash: string }[]>(`partner_users?id=eq.${id}&select=password_hash`);
  return rows[0]?.password_hash ?? null;
}
export async function listUsers(brandId?: string) {
  const f = brandId ? `&brand_id=eq.${brandId}` : "";
  return rest<PartnerUser[]>(`partner_users?select=${USER_COLS}${f}&order=role.asc,created_at.asc&limit=1000`);
}
export async function insertUser(row: Record<string, unknown>) {
  const rows = await rest<PartnerUser[]>(`partner_users?select=${USER_COLS}`, { method: "POST", body: JSON.stringify(row), prefer: "return=representation" });
  return rows[0];
}
export async function patchUser(id: string, row: Record<string, unknown>) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const rows = await rest<PartnerUser[]>(`partner_users?id=eq.${id}&select=${USER_COLS}`, {
    method: "PATCH",
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
    prefer: "return=representation",
  });
  if (!rows[0]) throw new Error("계정을 찾을 수 없어요.");
  return rows[0];
}
export async function deleteUser(id: string) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  await rest(`partner_users?id=eq.${id}`, { method: "DELETE" });
}

// ---------- 브랜드 ----------
export async function listBrands() {
  return rest<PartnerBrand[]>(`partner_brands?select=*&order=sort.asc,name_ko.asc&limit=1000`);
}
export async function getBrand(id: string) {
  if (!isUuid(id)) return null;
  const rows = await rest<PartnerBrand[]>(`partner_brands?id=eq.${id}&select=*`);
  return rows[0] ?? null;
}
export async function insertBrand(row: Record<string, unknown>) {
  const rows = await rest<PartnerBrand[]>(`partner_brands`, { method: "POST", body: JSON.stringify(row), prefer: "return=representation" });
  return rows[0];
}
export async function patchBrand(id: string, row: Record<string, unknown>) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const rows = await rest<PartnerBrand[]>(`partner_brands?id=eq.${id}`, {
    method: "PATCH",
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
    prefer: "return=representation",
  });
  if (!rows[0]) throw new Error("브랜드를 찾을 수 없어요.");
  return rows[0];
}
export async function deleteBrand(id: string) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  await rest(`partner_brands?id=eq.${id}`, { method: "DELETE" });
}

// ---------- 제품 ----------
/** drafts: 저장만 한 제품까지 (브랜드 화면용). 기본은 뺌 — 관리 사이트에는 보이지 않게 */
export async function listProducts(q: { brandId?: string; status?: string; ids?: string[]; drafts?: boolean } = {}) {
  const p = new URLSearchParams({ select: "*", order: "sort.asc,created_at.asc", limit: "5000" });
  if (q.brandId) p.set("brand_id", `eq.${q.brandId}`);
  if (q.status) p.set("status", `eq.${q.status}`);
  else if (!q.drafts) p.set("status", "neq.draft");
  return rest<ToProduct[]>(`to_products?${p}`);
}
/** 승인 대기: 새 제품 + 수정 요청 + 삭제 요청 */
export async function listReviewQueue() {
  return rest<ToProduct[]>(
    `to_products?select=*&or=(status.eq.pending,pending_changes.not.is.null,delete_requested.is.true)&order=change_requested_at.asc.nullslast,created_at.asc&limit=1000`,
  );
}
export async function listBrandChangeRequests() {
  return rest<PartnerBrand[]>(`partner_brands?select=*&or=(pending_changes.not.is.null,visibility_request.not.is.null)&order=change_requested_at.asc.nullslast`);
}
export async function getProduct(id: string) {
  if (!isUuid(id)) return null;
  const rows = await rest<ToProduct[]>(`to_products?id=eq.${id}&select=*`);
  return rows[0] ?? null;
}
export async function insertProduct(row: Record<string, unknown>) {
  const rows = await rest<ToProduct[]>(`to_products`, { method: "POST", body: JSON.stringify(row), prefer: "return=representation" });
  return rows[0];
}
/** 여러 제품을 한 번에 추가 (모두 들어가거나 모두 안 들어감) */
export async function insertProducts(rows: Record<string, unknown>[]) {
  if (!rows.length) return [];
  return rest<ToProduct[]>(`to_products`, { method: "POST", body: JSON.stringify(rows), prefer: "return=representation" });
}
export async function patchProduct(id: string, row: Record<string, unknown>) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const rows = await rest<ToProduct[]>(`to_products?id=eq.${id}`, {
    method: "PATCH",
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
    prefer: "return=representation",
  });
  if (!rows[0]) throw new Error("제품을 찾을 수 없어요.");
  return rows[0];
}
/** 화면에서 본 뒤 제품이 바뀌지 않았을 때만 고침. 그사이 바뀌었으면 null */
export async function patchProductIfSame(id: string, seenUpdatedAt: string, row: Record<string, unknown>) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const rows = await rest<ToProduct[]>(`to_products?id=eq.${id}&updated_at=eq.${enc(seenUpdatedAt)}`, {
    method: "PATCH",
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
    prefer: "return=representation",
  });
  return rows[0] ?? null;
}

const idList = (ids: string[]) => `in.(${ids.filter(isUuid).join(",")})`;
/** 승인 전(저장됨·승인 요청 중·반려) 제품만 지움. 그사이 승인됐으면 지우지 않음. 지운 제품을 돌려줌 */
export async function deleteUnapproved(brandId: string, ids: string[]) {
  if (!ids.some(isUuid)) return [];
  return rest<ToProduct[]>(`to_products?id=${idList(ids)}&brand_id=eq.${brandId}&status=in.(draft,pending,rejected)`, { method: "DELETE", prefer: "return=representation" });
}
/** 승인된 제품에 삭제 승인 요청 표시. 이미 요청한 제품은 건너뜀 */
export async function requestDeletes(brandId: string, ids: string[]) {
  if (!ids.some(isUuid)) return [];
  const now = new Date().toISOString();
  return rest<ToProduct[]>(`to_products?id=${idList(ids)}&brand_id=eq.${brandId}&status=in.(approved,hidden)&delete_requested=is.false`, {
    method: "PATCH",
    body: JSON.stringify({ delete_requested: true, change_requested_at: now, updated_at: now, reject_reason: null }),
    prefer: "return=representation",
  });
}

/** 저장만 한 제품을 승인 대기로 올림. 이미 올렸거나 이 브랜드 것이 아니면 null */
export async function requestDraft(brandId: string, id: string, row: Record<string, unknown> = {}) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const now = new Date().toISOString();
  const rows = await rest<ToProduct[]>(`to_products?id=eq.${id}&brand_id=eq.${brandId}&status=eq.draft`, {
    method: "PATCH",
    body: JSON.stringify({ ...row, status: "pending", reject_reason: null, change_requested_at: now, updated_at: now }),
    prefer: "return=representation",
  });
  if (rows[0]) await rest(`to_product_updates?product_id=eq.${id}&status=eq.draft`, { method: "PATCH", body: JSON.stringify({ status: "pending", updated_at: now }) });
  return rows[0] ?? null;
}
/** 저장만 한 제품에 딸린 확인할 점 */
export async function getDraftMemo(productId: string) {
  return (await listProductUpdates({ productId, status: "draft" }))[0] ?? null;
}
export async function patchDraftMemo(id: string, checks: ProductUpdate["checks"]) {
  await rest(`to_product_updates?id=eq.${id}&status=eq.draft`, { method: "PATCH", body: JSON.stringify({ checks, updated_at: new Date().toISOString() }) });
}

// ---------- 우리가 올린 제품 수정안 (상품 담당자 확인) ----------
export async function listProductUpdates(q: { status?: string; productId?: string; limit?: number } = {}) {
  const p = new URLSearchParams({ select: "*", order: q.status === "pending" ? "created_at.asc" : "updated_at.desc", limit: String(q.limit ?? 200) });
  if (q.status) p.set("status", q.status.includes(",") ? `in.(${q.status})` : `eq.${q.status}`);
  if (q.productId) p.set("product_id", `eq.${q.productId}`);
  return rest<ProductUpdate[]>(`to_product_updates?${p}`);
}
export async function getProductUpdate(id: string) {
  if (!isUuid(id)) return null;
  const rows = await rest<ProductUpdate[]>(`to_product_updates?id=eq.${id}&select=*`);
  return rows[0] ?? null;
}
export async function insertProductUpdate(row: Record<string, unknown>) {
  const rows = await rest<ProductUpdate[]>(`to_product_updates`, { method: "POST", body: JSON.stringify(row), prefer: "return=representation" });
  return rows[0];
}
/** 화면에서 본 상태 그대로일 때만 저장 (두 사람이 같이 처리해도 한 번만). 그사이 바뀌었으면 null */
export async function patchProductUpdateIfSame(id: string, seenUpdatedAt: string, row: Record<string, unknown>) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const rows = await rest<ProductUpdate[]>(`to_product_updates?id=eq.${id}&status=eq.pending&updated_at=eq.${enc(seenUpdatedAt)}`, {
    method: "PATCH",
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
    prefer: "return=representation",
  });
  return rows[0] ?? null;
}
/** 제품 저장에 실패했을 때 수정안을 원래대로 되돌림 */
export async function restoreProductUpdate(u: ProductUpdate) {
  const { id, changes, checks, applied, status, dismiss_reason, decided_at, decided_label } = u;
  await rest(`to_product_updates?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ changes, checks, applied, status, dismiss_reason, decided_at, decided_label, updated_at: new Date().toISOString() }) });
}

// ---------- 상품 제안서 AI 분석 ----------
export async function insertImport(row: Record<string, unknown>) {
  const rows = await rest<ProductImport[]>(`to_product_imports`, { method: "POST", body: JSON.stringify(row), prefer: "return=representation" });
  return rows[0];
}
export async function getImport(brandId: string, id: string) {
  if (!isUuid(id)) return null;
  const rows = await rest<ProductImport[]>(`to_product_imports?id=eq.${id}&brand_id=eq.${brandId}&by_admin=is.false&select=*`);
  return rows[0] ?? null;
}
/** 직원이 올린 제안서 (관리 사이트) */
export async function getAdminImport(id: string) {
  if (!isUuid(id)) return null;
  const rows = await rest<ProductImport[]>(`to_product_imports?id=eq.${id}&by_admin=is.true&select=*`);
  return rows[0] ?? null;
}
export async function listAdminReadyImports(sinceIso: string) {
  return rest<ProductImport[]>(`to_product_imports?by_admin=is.true&status=eq.ready&created_at=gte.${enc(sinceIso)}&select=*&order=updated_at.desc&limit=100`);
}
export const countAdminImports = (sinceIso: string) => countWhere("to_product_imports", `by_admin=is.true&created_at=gte.${enc(sinceIso)}`);
export async function listImports(brandId: string, sinceIso: string) {
  return rest<ProductImport[]>(`to_product_imports?brand_id=eq.${brandId}&created_at=gte.${enc(sinceIso)}&select=*&order=created_at.desc&limit=50`);
}
/** 등록 요청 전인 분석 결과 수 (제품 관리 안내용) */
export async function listReadyImports(brandId: string, sinceIso: string) {
  return rest<ProductImport[]>(`to_product_imports?brand_id=eq.${brandId}&by_admin=is.false&status=eq.ready&created_at=gte.${enc(sinceIso)}&select=*&order=updated_at.desc&limit=50`);
}
/** 지금 상태가 from일 때만 바꿈 (두 번 눌러도 한 번만). 아니면 null */
export async function moveImport(id: string, from: ProductImport["status"], row: Record<string, unknown>) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const rows = await rest<ProductImport[]>(`to_product_imports?id=eq.${id}&status=eq.${from}`, {
    method: "PATCH",
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
    prefer: "return=representation",
  });
  return rows[0] ?? null;
}

// ---------- 추천·핫딜 신청 (브랜드 → 관리자) ----------
export async function listPromoRequests(q: { brandId?: string; status?: string; limit?: number } = {}) {
  const p = new URLSearchParams({ select: "*", order: "created_at.desc", limit: String(q.limit ?? 200) });
  if (q.brandId) p.set("brand_id", `eq.${q.brandId}`);
  if (q.status) p.set("status", `eq.${q.status}`);
  return rest<PromoRequest[]>(`to_promo_requests?${p}`);
}
export async function getPromoRequest(id: string) {
  if (!isUuid(id)) return null;
  const rows = await rest<PromoRequest[]>(`to_promo_requests?id=eq.${id}&select=*`);
  return rows[0] ?? null;
}
export async function insertPromoRequest(row: Record<string, unknown>) {
  const rows = await rest<PromoRequest[]>(`to_promo_requests`, { method: "POST", body: JSON.stringify(row), prefer: "return=representation" });
  return rows[0];
}
export async function patchPromoRequest(id: string, row: Record<string, unknown>) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  await rest(`to_promo_requests?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(row) });
}

/** to.vigtiger.com 이번 주 추천·핫딜을 한꺼번에 내리기 */
export async function clearPromo(kind: "pick" | "hot") {
  const row = kind === "pick" ? { pick_week: false, pick_sort: 0 } : { hot_deal: false, hot_sort: 0, hot_note: null, hot_until: null };
  const rows = await rest<{ id: string }[]>(`to_products?${kind === "pick" ? "pick_week" : "hot_deal"}=is.true&select=id`, {
    method: "PATCH",
    body: JSON.stringify(row),
    prefer: "return=representation",
  });
  return rows.length;
}
export async function deleteProduct(id: string) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  await rest(`to_products?id=eq.${id}`, { method: "DELETE" });
}
/** 승인 대기 중인 새 제품만, 화면에서 본 뒤 바뀌지 않았을 때 지움 */
export async function deletePendingIfSame(id: string, seenUpdatedAt: string) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const rows = await rest<ToProduct[]>(`to_products?id=eq.${id}&status=eq.pending&delete_requested=is.false&updated_at=eq.${enc(seenUpdatedAt)}`, { method: "DELETE", prefer: "return=representation" });
  return rows[0] ?? null;
}
/** 브랜드 코드 다음 일련번호 (예: OA-16) */
export async function nextSerial(brandId: string, code: string) {
  const rows = await rest<{ serial: string | null }[]>(`to_products?brand_id=eq.${brandId}&serial=not.is.null&select=serial&limit=5000`);
  const all = await rest<{ serial: string }[]>(`to_products?serial=like.${enc(code + "-*")}&select=serial&limit=5000`);
  const used = new Set([...rows, ...all].map((r) => r.serial));
  let max = 0;
  for (const s of used) {
    const m = s?.match(/-(\d+)$/);
    if (m && s!.startsWith(code + "-")) max = Math.max(max, Number(m[1]));
  }
  return `${code}-${max + 1}`;
}
export async function maxSort(brandId: string) {
  const rows = await rest<{ sort: number }[]>(`to_products?brand_id=eq.${brandId}&select=sort&order=sort.desc&limit=1`);
  return rows[0]?.sort ?? 0;
}

// ---------- 작업 기록 ----------
export type PartnerEvent = {
  id: number;
  created_at: string;
  actor_id: string | null;
  actor_label: string | null;
  action: string;
  brand_id: string | null;
  product_id: string | null;
  detail: Record<string, unknown> | null;
};
export async function logEvent(e: Omit<PartnerEvent, "id" | "created_at">) {
  try {
    await rest(`partner_events`, { method: "POST", body: JSON.stringify(e) });
  } catch (err) {
    console.error("partner_events", err);
  }
}
export async function listEvents(q: { brandId?: string; productId?: string; limit?: number } = {}) {
  const p = new URLSearchParams({ select: "*", order: "created_at.desc", limit: String(q.limit ?? 50) });
  if (q.brandId) p.set("brand_id", `eq.${q.brandId}`);
  if (q.productId) p.set("product_id", `eq.${q.productId}`);
  return rest<PartnerEvent[]>(`partner_events?${p}`);
}

// ---------- 초기 데이터 (티오 제품 리스트 PDF) ----------
type SeedBrand = (typeof seed.brands)[number];
/** 브랜드가 하나도 없을 때만 한 번 넣습니다. 여러 번 불려도 중복되지 않습니다. */
export async function ensureSeeded() {
  const head = await rest<{ id: string }[]>(`partner_brands?select=id&limit=1`);
  if (head.length) return false;
  const brands = (seed.brands as SeedBrand[]).map((b, i) => ({
    code: b.code,
    name_ko: b.name_ko,
    name_en: b.name_en,
    category: b.category,
    highlights: b.highlights,
    description: b.description,
    notice: b.notice,
    hero_url: b.hero_url,
    sort: (i + 1) * 10,
  }));
  const saved = await rest<{ id: string; code: string }[]>(`partner_brands?on_conflict=code&select=id,code`, {
    method: "POST",
    body: JSON.stringify(brands),
    prefer: "return=representation,resolution=ignore-duplicates",
  });
  const idOf = new Map(saved.map((b) => [b.code, b.id]));
  const now = new Date().toISOString();
  const products = (seed.brands as SeedBrand[]).flatMap((b) =>
    b.products.map((p, j) => ({
      brand_id: idOf.get(b.code),
      serial: p.serial,
      name: p.name,
      feature: p.feature,
      section: p.section,
      support: !p.sponsor && p.rental ? "rental_only" : null,
      product_url: p.product_url,
      image_url: p.image_url,
      note: p.note,
      sort: (j + 1) * 10,
      status: "approved",
      approved_at: now,
    })),
  ).filter((p) => p.brand_id);
  for (let i = 0; i < products.length; i += 200) {
    await rest(`to_products?on_conflict=serial`, {
      method: "POST",
      body: JSON.stringify(products.slice(i, i + 200)),
      prefer: "return=minimal,resolution=ignore-duplicates",
    });
  }
  await logEvent({ actor_id: null, actor_label: "시스템", action: "seed", brand_id: null, product_id: null, detail: { brands: brands.length, products: products.length, source: seed.source } });
  return true;
}

// ---------- 집계 ----------
export async function countWhere(table: string, filter: string) {
  const { url, headers } = cfg();
  const res = await fetch(`${url}/rest/v1/${table}?select=id&${filter}`, {
    method: "HEAD",
    headers: { ...headers, Prefer: "count=exact" },
    cache: "no-store",
  });
  return Number(res.headers.get("content-range")?.split("/")[1] ?? 0) || 0;
}

