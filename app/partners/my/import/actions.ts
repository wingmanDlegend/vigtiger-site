"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actorOf, requireBrand } from "@/lib/partners/auth";
import { getBrand, getDraftMemo, getImport, getProduct, insertProducts, insertProductUpdate, logEvent, maxSort, moveImport, patchDraftMemo, patchProduct, requestDraft } from "@/lib/partners/db";
import { cleanChecks, cleanProduct, diffKeys, draftToRow, productToDraft, pruneChecks, type ProductDraft, type ToProduct } from "@/lib/partners/model";
import { notifyPartners } from "@/lib/partners/storage";
import { analyzeImport, fail, prepareImport } from "@/lib/partners/proposal/run";
import type { Fail, PickInput, Prepared, UploadMeta } from "@/lib/partners/proposal/types";

// 상품 제안서로 제품 등록: 1) 올릴 주소 받기 → 2) 분석 → 3) 담당자가 확인한 제품만 등록·수정 요청
async function session() {
  const s = await requireBrand();
  return s as typeof s & { brandId: string };
}
const who = (s: Awaited<ReturnType<typeof session>>) => ({ userId: s.userId, actor: actorOf(s), admin: false });

export async function prepareImportAction(files: UploadMeta[]): Promise<Prepared> {
  const s = await session();
  return prepareImport(s.brandId, who(s), files);
}
export async function analyzeImportAction(id: string): Promise<{ ok: true } | Fail> {
  const s = await session();
  return analyzeImport(await getImport(s.brandId, id), who(s));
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
  picks: PickInput[],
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
