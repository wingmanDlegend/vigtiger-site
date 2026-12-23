"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actorOf, requireBrand } from "@/lib/partners/auth";
import { getBrand, getDraftMemo, getImport, getProduct, insertImport, insertProducts, insertProductUpdate, listImports, listProducts, logEvent, maxSort, moveImport, patchDraftMemo, patchProduct, requestDraft } from "@/lib/partners/db";
import { cleanChecks, cleanProduct, diffKeys, draftToRow, productToDraft, pruneChecks, type ProductDraft, type ToProduct } from "@/lib/partners/model";
import { notifyPartners } from "@/lib/partners/storage";
import { analyzeProposal } from "@/lib/partners/proposal/analyze";
import { download, removeFiles, signUpload } from "@/lib/partners/proposal/files";
import { FileError } from "@/lib/partners/proposal/read";
import { DAILY_LIMIT, FILE_EXTS, MAX_FILES, MAX_TOTAL_BYTES, fileExt } from "@/lib/partners/proposal/types";

// 상품 제안서로 제품 등록: 1) 올릴 주소 받기 → 2) 분석 → 3) 담당자가 확인한 제품만 등록·수정 요청
type Fail = { ok: false; message: string; errors?: string[] };
const fail = (message: string, errors?: string[]): Fail => ({ ok: false, message, errors });

async function session() {
  const s = await requireBrand();
  return s as typeof s & { brandId: string };
}

export async function prepareImportAction(files: { name: string; size: number }[]): Promise<{ ok: true; id: string; urls: string[] } | Fail> {
  const s = await session();
  const list = (Array.isArray(files) ? files : []).map((f) => ({ name: String(f?.name ?? "").replace(/[\u0000-\u001f]/g, "").normalize("NFC").slice(-120), size: Number(f?.size) || 0 }));
  if (!list.length) return fail("상품 제안서를 골라 주세요.");
  if (list.length > MAX_FILES) return fail(`파일은 ${MAX_FILES}개까지 올릴 수 있어요.`);
  const bad = list.find((f) => !FILE_EXTS.includes(fileExt(f.name)));
  if (bad) return fail(`'${bad.name}'은(는) 읽을 수 없는 형식이에요. PDF로 저장해 올려 주세요.`);
  if (list.some((f) => f.size <= 0)) return fail("빈 파일이 있어요. 파일을 확인해 주세요.");
  if (list.reduce((n, f) => n + f.size, 0) > MAX_TOTAL_BYTES) return fail("파일은 모두 합쳐 20MB까지 올릴 수 있어요.");
  try {
    const recent = await listImports(s.brandId, new Date(Date.now() - 86400_000).toISOString());
    if (recent.length >= DAILY_LIMIT) return fail(`제안서 분석은 하루 ${DAILY_LIMIT}번까지 할 수 있어요. 내일 다시 이용하거나 직접 등록해 주세요.`);
    // 올리다 만 예전 파일 정리
    await removeFiles(recent.filter((r) => r.status === "uploading" && Date.now() - Date.parse(r.created_at) > 3600_000).flatMap((r) => r.files.map((f) => f.path)));
    const id = randomUUID();
    const rows = list.map((f, i) => ({ ...f, path: `${s.brandId}/${id}/${i + 1}.${fileExt(f.name)}` }));
    const urls = await Promise.all(rows.map((r) => signUpload(r.path)));
    await insertImport({ id, brand_id: s.brandId, created_by: s.userId, created_label: actorOf(s).actor_label, status: "uploading", files: rows });
    return { ok: true, id, urls };
  } catch (e) {
    console.error("[proposal] prepare", e);
    return fail("파일을 올릴 준비를 하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
}

export async function analyzeImportAction(id: string): Promise<{ ok: true } | Fail> {
  const s = await session();
  const imp = await getImport(s.brandId, id);
  if (!imp || !(await moveImport(id, "uploading", { status: "analyzing" }))) return fail("이미 처리한 파일이에요. 처음부터 다시 올려 주세요.");
  try {
    const files: { name: string; bytes: Uint8Array }[] = [];
    let total = 0;
    for (const f of imp.files) {
      const bytes = await download(f.path);
      if (!bytes?.length) throw new FileError(`'${f.name}' 파일이 제대로 올라오지 않았어요. 다시 올려 주세요.`);
      total += bytes.length;
      if (total > MAX_TOTAL_BYTES) throw new FileError("파일은 모두 합쳐 20MB까지 올릴 수 있어요.");
      files.push({ name: f.name, bytes });
    }
    const [brand, products] = await Promise.all([getBrand(s.brandId), listProducts({ brandId: s.brandId, drafts: true })]);
    if (!brand) throw new FileError("브랜드 정보를 찾을 수 없어요. 관리자에게 문의해 주세요.");
    const result = await analyzeProposal({
      files,
      brandName: [brand.name_ko, brand.name_en].filter(Boolean).join(" / "),
      sections: [...new Set(products.map((p) => p.section).filter(Boolean) as string[])],
      products: products.filter((p) => !p.delete_requested),
    });
    await moveImport(id, "analyzing", { status: "ready", result });
    await logEvent({ ...actorOf(s), action: "proposal_analyzed", brand_id: s.brandId, product_id: null, detail: { files: imp.files.map((f) => f.name), products: result.items.length } });
    return { ok: true };
  } catch (e) {
    console.error("[proposal] analyze", e);
    const user = e instanceof FileError;
    const msg = e instanceof Error ? e.message : String(e);
    // 파일 문제는 담당자에게 그대로, 연결 문제는 관리 사이트 '시스템 설정'에서만 자세히
    await moveImport(id, "analyzing", { status: "failed", error: msg.slice(0, 500) }).catch(() => null);
    return fail(user ? msg : "지금은 분석을 끝내지 못했어요. 잠시 뒤 다시 시도하거나 직접 등록해 주세요.");
  } finally {
    await removeFiles(imp.files.map((f) => f.path));
  }
}

export async function discardImportAction(id: string): Promise<{ ok: true } | Fail> {
  const s = await session();
  try {
    if (!(await getImport(s.brandId, id)) || !(await moveImport(id, "ready", { status: "discarded" }))) return fail("이미 처리한 제안서예요.");
  } catch {
    return fail("지우지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
  refresh();
  return { ok: true };
}

/** later: 새 제품을 '저장됨' 상태로 제품 목록에 넣기만 하고, 등록 요청은 나중에 */
export async function submitImportAction(
  id: string,
  picks: { key: string; mode: "new" | "update"; values: Record<string, unknown> }[],
  toVisible: boolean,
  later = false,
): Promise<Fail> {
  const s = await session();
  let made = 0;
  let edited = 0;
  try {
    const imp = await getImport(s.brandId, id);
    if (!imp?.result) return fail("분석 결과를 찾을 수 없어요.");
    if (imp.status !== "ready") return fail("이미 처리한 제안서예요. 제품 관리에서 확인해 주세요.");
    if (!Array.isArray(picks) || !picks.length) return fail("제품을 골라 주세요.");

    // 1) 모두 검사한 뒤에만 저장
    const errors: string[] = [];
    const news: { value: ProductDraft; warnings: { text: string; field?: keyof ProductDraft }[] }[] = [];
    const edits: { p: ToProduct; value: ProductDraft; keys: (keyof ProductDraft)[] }[] = [];
    const seen = new Set<string>();
    for (const x of picks) {
      const item = imp.result.items.find((i) => i.key === x.key);
      if (!item || seen.has(x.key)) return fail("분석 결과와 맞지 않아요. 화면을 새로 고쳐 주세요.");
      seen.add(x.key);
      const { value, errors: er } = cleanProduct(x.values ?? {});
      er.forEach((e) => errors.push(`${value.name || item.fresh.name}: ${e}`));
      if (x.mode === "update" && item.existing) {
        const p = await getProduct(item.existing.id);
        if (!p || p.brand_id !== s.brandId || p.delete_requested) errors.push(`${item.existing.name}: 지금은 수정할 수 없는 제품이에요.`);
        else {
          // 담당자가 이 화면에서 바꾼 항목만 — 저장해 둔 사이 제품이 따로 바뀌었어도 되돌리지 않음
          const now = diffKeys(productToDraft(p), value);
          const keys = diffKeys(item.existing.before, value).filter((k) => now.includes(k));
          if (keys.length) edits.push({ p, value, keys });
        }
      } else {
        // 담당자가 이미 고치거나 채운 항목의 확인할 점은 넘기지 않음
        news.push({ value, warnings: pruneChecks(item.warnings, diffKeys(item.fresh, value)) });
      }
    }
    if (errors.length) return fail("입력 내용을 확인해 주세요.", errors);
    if (!news.length && !edits.length) return fail("지금 정보와 달라진 내용이 없어요.");

    // 2) 두 번 눌러도 한 번만 등록되게 먼저 잡아 둠
    if (!(await moveImport(id, "ready", { status: "submitted", created_count: news.length + edits.length }))) return fail("이미 처리한 제안서예요. 제품 관리에서 확인해 주세요.");
    const now = new Date().toISOString();
    // 저장만 할 때: 이미 게시된 제품의 수정은 요청해야 남으므로, 그 제품들만 분석 결과에 남겨 둠
    const held = later ? edits.filter((e) => e.p.status !== "draft") : [];
    const doing = edits.filter((e) => !held.includes(e));
    const brand = await getBrand(s.brandId);
    let rows: ToProduct[] = [];
    try {
      const sort = await maxSort(s.brandId);
      rows = await insertProducts(news.map((n, i) => ({ ...draftToRow(n.value), to_visible: toVisible !== false, brand_id: s.brandId, status: later ? "draft" : "pending", created_by: s.userId, sort: sort + (i + 1) * 10, change_requested_at: later ? null : now })));
    } catch (e) {
      await moveImport(id, "submitted", { status: "ready", created_count: 0 });
      throw e;
    }
    made = rows.length;
    const source = `상품 제안서 AI 분석: ${imp.files.map((f) => f.name).join(", ")}`.slice(0, 200);
    for (const [i, p] of rows.entries()) {
      // 승인하는 직원이 볼 근거 자료·확인할 점
      await insertProductUpdate({ product_id: p.id, brand_id: s.brandId, changes: {}, checks: cleanChecks(news[i].warnings), source, status: later ? "draft" : "pending", created_by: s.userId, created_label: actorOf(s).actor_label }).catch((e) => console.error("[proposal] memo", e));
      if (!later) await logEvent({ ...actorOf(s), action: "product_submitted", brand_id: s.brandId, product_id: p.id, detail: { name: p.name, source } });
    }
    const missed: string[] = [];
    for (const { p, value, keys } of doing) {
      try {
        const row = draftToRow(Object.fromEntries(keys.map((k) => [k, value[k]])));
        if (p.status === "draft") {
          const memo = await getDraftMemo(p.id);
          if (memo) await patchDraftMemo(memo.id, pruneChecks(memo.checks, keys));
          if (later) await patchProduct(p.id, row);
          else if (await requestDraft(s.brandId, p.id, row)) await logEvent({ ...actorOf(s), action: "product_submitted", brand_id: s.brandId, product_id: p.id, detail: { name: p.name, source } });
          edited++;
          continue;
        }
        if (p.status === "pending" || p.status === "rejected") await patchProduct(p.id, { ...row, status: "pending", reject_reason: null, change_requested_at: now });
        else await patchProduct(p.id, { pending_changes: Object.fromEntries(keys.map((k) => [k, value[k]])), change_requested_at: now, reject_reason: null });
        await logEvent({ ...actorOf(s), action: "change_requested", brand_id: s.brandId, product_id: p.id, detail: { fields: keys, source } });
        edited++;
      } catch (e) {
        console.error("[proposal] edit", e);
        missed.push(p.name);
      }
    }
    if (held.length) {
      // 고친 내용을 그대로 이어서 쓸 수 있게 저장
      const keep = imp.result.items.filter((x) => held.some((h) => h.p.id === x.existing?.id));
      const saved = {
        at: now,
        visible: toVisible !== false,
        picks: Object.fromEntries(keep.map((x) => [x.key, { on: true, mode: "update" as const, values: { new: x.fresh, update: held.find((h) => h.p.id === x.existing?.id)!.value } }])),
      };
      await moveImport(id, "submitted", { status: "ready", result: { ...imp.result, items: keep, saved } });
    }
    if (!later) await notifyPartners(`${brand?.name_ko} — 상품 제안서로 승인 요청: 새 제품 ${made}개, 정보 수정 ${edited}개`);
    refresh();
    if (missed.length) return fail(`새 제품 ${made}개, 정보 수정 ${edited}개를 처리했어요. 다음 제품은 수정하지 못했으니 제품 관리에서 직접 고쳐 주세요.`, missed);
  } catch (e) {
    console.error("[proposal] submit", e);
    return fail(later ? "저장하지 못했어요. 잠시 뒤 다시 시도해 주세요." : "승인을 요청하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
  redirect(later ? `/my?${made ? "status=draft&" : ""}sent=saved&n=${made}` : `/my?sent=import&n=${made}&e=${edited}`);
}

function refresh() {
  for (const p of ["/partners/my", "/partners/my/import", "/admin/to", "/admin/to/review", "/admin/dashboard"]) revalidatePath(p);
}
