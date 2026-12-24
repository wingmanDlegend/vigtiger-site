"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { actorOf, requireAdmin } from "@/lib/partners/auth";
import {
  getAdminImport,
  getBrand,
  getProduct,
  insertProducts,
  insertProductUpdate,
  listProductUpdates,
  logEvent,
  maxSort,
  moveImport,
  nextSerial,
  patchProductIfSame,
  patchProductUpdateIfSame,
} from "@/lib/partners/db";
import { TO_SITE_TAG } from "@/lib/tosite/data";
import { cleanChecks, cleanProduct, diffKeys, draftToRow, fieldLabel, fieldText, productToDraft, pruneChecks, type ProductDraft, type ToProduct, type UpdateCheck } from "@/lib/partners/model";
import { analyzeImport, fail, prepareImport } from "@/lib/partners/proposal/run";
import type { Fail, ImportPick, PickInput, Prepared, UploadMeta } from "@/lib/partners/proposal/types";
import { IMPORT_FROM, type ImportFrom } from "./from";

// 계정이 없는 브랜드의 제안서를 직원이 올려 분석 → 확인한 제품만 승인 대기로 (제품 관리에서 올렸으면 바로 반영)
const baseOf = (from: ImportFrom) => IMPORT_FROM[from === "products" ? "products" : "review"].base;
const refreshImports = () => ["/admin/to/updates/import", "/admin/to/products/import"].forEach((p) => revalidatePath(p));
async function who() {
  const s = await requireAdmin();
  return { userId: s.userId, actor: actorOf(s), admin: true };
}

export async function prepareAdminImportAction(files: UploadMeta[], brandId: string): Promise<Prepared> {
  const a = await who();
  const b = /^[0-9a-f-]{36}$/i.test(String(brandId)) ? await getBrand(String(brandId)) : null;
  if (!b) return fail("브랜드를 골라 주세요.");
  return prepareImport(b.id, a, files);
}
export async function analyzeAdminImportAction(id: string): Promise<{ ok: true } | Fail> {
  const a = await who();
  return analyzeImport(await getAdminImport(id), a);
}
export async function discardAdminImportAction(id: string): Promise<{ ok: boolean }> {
  await requireAdmin();
  const ok = !!(await getAdminImport(id)) && !!(await moveImport(id, "ready", { status: "discarded" }));
  refreshImports();
  return { ok };
}

/** 고르고 고친 상태를 그대로 저장 — 나중에 이어서 */
export async function saveAdminImportAction(from: ImportFrom, id: string, picks: Record<string, ImportPick>, visible: boolean): Promise<Fail> {
  await requireAdmin();
  try {
    const imp = await getAdminImport(id);
    if (!imp?.result || imp.status !== "ready") return fail("이미 처리한 제안서예요.");
    const clean = Object.fromEntries(
      imp.result.items.flatMap((i) => {
        const p = picks?.[i.key];
        // 쓰다 만 값도 남기되 모양은 제품 규칙에 맞춤
        return p ? [[i.key, { on: p.on !== false, mode: p.mode === "update" && i.existing ? "update" : "new", values: { new: cleanProduct({ ...p.values?.new }).value, update: cleanProduct({ ...p.values?.update }).value } }]] : [];
      }),
    );
    if (!(await moveImport(id, "ready", { result: { ...imp.result, saved: { at: new Date().toISOString(), visible: visible !== false, picks: clean } } }))) return fail("이미 처리한 제안서예요.");
  } catch (e) {
    console.error("[proposal] admin save", e);
    return fail("저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
  refreshImports();
  redirect(`${baseOf(from)}?saved=1`);
}

export async function submitAdminImportAction(from: ImportFrom, id: string, picks: PickInput[], visible: boolean): Promise<Fail> {
  const a = await who();
  const direct = from === "products";
  const by = { created_by: a.userId, created_label: a.actor.actor_label };
  let made = 0;
  let edited = 0;
  let brandId = "";
  try {
    const imp = await getAdminImport(id);
    if (!imp?.result) return fail("분석 결과를 찾을 수 없어요.");
    brandId = imp.brand_id;
    if (imp.status !== "ready") return fail("이미 처리한 제안서예요.");
    if (!Array.isArray(picks) || !picks.length) return fail("제품을 골라 주세요.");
    const errors: string[] = [];
    const news: { value: ProductDraft; checks: UpdateCheck[] }[] = [];
    const edits: { p: ToProduct; value: ProductDraft; keys: (keyof ProductDraft)[]; checks: UpdateCheck[] }[] = [];
    const seen = new Set<string>();
    for (const x of picks) {
      const item = imp.result.items.find((i) => i.key === x.key);
      if (!item || seen.has(x.key)) return fail("분석 결과와 맞지 않아요. 화면을 새로 고쳐 주세요.");
      seen.add(x.key);
      const { value, errors: er } = cleanProduct(x.values ?? {});
      er.forEach((e) => errors.push(`${value.name || item.fresh.name}: ${e}`));
      if (x.mode === "update" && item.existing) {
        const p = await getProduct(item.existing.id);
        if (!p || p.brand_id !== imp.brand_id || p.delete_requested) {
          errors.push(`${item.existing.name}: 지금은 수정할 수 없는 제품이에요.`);
          continue;
        }
        const now = diffKeys(productToDraft(p), value);
        const keys = diffKeys(item.existing.before, value).filter((k) => now.includes(k));
        // 바로 반영할 때는 분석 뒤에 다른 사람이 고친 항목을 덮어쓰지 않음
        const clash = direct ? diffKeys(item.existing.before, productToDraft(p)).filter((k) => keys.includes(k)) : [];
        if (clash.length) {
          errors.push(`${p.name}: 분석한 뒤 ${clash.map(fieldLabel).join(", ")} 정보가 바뀌었어요. 이 제품은 체크를 빼고, 제품 화면에서 직접 고쳐 주세요.`);
          continue;
        }
        // 바꾸지 않는 항목에 걸린 확인할 점은 남기되, 직원이 직접 고친 항목의 것은 뺌
        if (keys.length) edits.push({ p, value, keys, checks: cleanChecks(pruneChecks(item.warnings, diffKeys(item.existing.merged, value))) });
      } else news.push({ value, checks: cleanChecks(pruneChecks(item.warnings, diffKeys(item.fresh, value))) });
    }
    if (errors.length) return fail("입력 내용을 확인해 주세요.", errors);
    if (!news.length && !edits.length) return fail("지금 정보와 달라진 내용이 없어요.");

    // 두 번 눌러도 한 번만 올라가게 먼저 잡아 둠
    if (!(await moveImport(id, "ready", { status: "submitted", created_count: news.length + edits.length }))) return fail("이미 처리한 제안서예요.");
    const at = new Date().toISOString();
    const source = `상품 제안서 AI 분석: ${imp.files.map((f) => f.name).join(", ")}`.slice(0, 200);
    let rows: ToProduct[] = [];
    let numbers: string[] = [];
    try {
      const sort = await maxSort(imp.brand_id);
      if (direct && news.length) {
        const brand = await getBrand(imp.brand_id);
        if (!brand) throw new Error("브랜드 없음");
        const [, code, no] = (await nextSerial(brand.id, brand.code)).match(/^(.*)-(\d+)$/)!;
        numbers = news.map((_, i) => `${code}-${Number(no) + i}`);
      }
      rows = await insertProducts(news.map((n, i) => ({ ...draftToRow(n.value), to_visible: visible !== false, brand_id: imp.brand_id, created_by: a.userId, sort: sort + (i + 1) * 10, ...(direct ? { status: "approved", serial: numbers[i], approved_at: at } : { status: "pending", change_requested_at: at }) })));
    } catch (e) {
      await moveImport(id, "submitted", { status: "ready", created_count: 0 });
      throw e;
    }
    made = rows.length;
    for (const [i, p] of rows.entries()) {
      if (direct) {
        await logEvent({ ...a.actor, action: "admin_created", brand_id: p.brand_id, product_id: p.id, detail: { serial: p.serial, name: p.name, source } });
        continue;
      }
      await insertProductUpdate({ product_id: p.id, brand_id: p.brand_id, changes: {}, checks: news[i].checks, source, status: "pending", ...by }).catch((e) => console.error("[proposal] memo", e));
      await logEvent({ ...a.actor, action: "product_submitted", brand_id: p.brand_id, product_id: p.id, detail: { name: p.name, source } });
    }
    const missed: string[] = [];
    for (const { p, value, keys, checks } of edits) {
      try {
        const changes = Object.fromEntries(keys.map((k) => [k, value[k]]));
        const open = (await listProductUpdates({ productId: p.id, status: "pending" }))[0];
        if (direct) {
          if (!(await patchProductIfSame(p.id, p.updated_at, draftToRow(changes)))) throw new Error("그사이 바뀜");
          const before = productToDraft(p);
          const fields = Object.fromEntries(keys.map((k) => [k, { from: before[k], to: value[k] }]));
          const over = { status: "done", decided_at: at, decided_label: a.actor.actor_label };
          // 승인 대기 중인 수정안은 방금 고친 항목만 빼고 남김. 바꾼 내용은 처리한 수정안에 기록
          if (open) {
            const rest = Object.fromEntries(Object.entries(open.changes).filter(([k]) => !keys.includes(k as keyof ProductDraft)));
            const left = pruneChecks(open.checks, keys);
            await patchProductUpdateIfSame(open.id, open.updated_at, { changes: rest, checks: left, ...(p.status !== "pending" && !Object.keys(rest).length && left.every((c) => c.done) ? over : {}) }).catch((e) => console.error("[proposal] memo", e));
          }
          await insertProductUpdate({ product_id: p.id, brand_id: p.brand_id, changes: {}, checks: checks.map((c) => ({ ...c, done: true })), source, applied: [{ at, by: a.actor.actor_label, fields }], ...over, ...by }).catch((e) => console.error("[proposal] memo", e));
          const cut = (t: string) => (t.length > 40 ? `${t.slice(0, 40)}…` : t);
          await logEvent({ ...a.actor, action: "update_applied", brand_id: p.brand_id, product_id: p.id, detail: { name: p.name, serial: p.serial, fields: keys.map(fieldLabel), summary: keys.map((k) => `${fieldLabel(k)} ${cut(fieldText(k, before[k]))} → ${cut(fieldText(k, value[k]))}`).join(" / "), source } });
          edited++;
          continue;
        }
        if (p.status === "pending") {
          // 아직 승인 전인 새 제품이면 그 제품 자체를 고침
          if (!(await patchProductIfSame(p.id, p.updated_at, draftToRow(changes)))) throw new Error("그사이 바뀜");
          if (open) await patchProductUpdateIfSame(open.id, open.updated_at, { checks: cleanChecks([...pruneChecks(open.checks, keys), ...checks]), source });
          else if (checks.length) await insertProductUpdate({ product_id: p.id, brand_id: p.brand_id, changes: {}, checks, source, status: "pending", ...by });
        } else if (open) {
          // 이미 승인 대기 중인 수정안이 있으면 거기에 합침 (제품마다 하나)
          const merged = await patchProductUpdateIfSame(open.id, open.updated_at, { changes: { ...open.changes, ...changes }, checks: cleanChecks([...pruneChecks(open.checks, keys), ...checks]), source: [open.source, source].filter(Boolean).join(" / ").slice(0, 200) });
          if (!merged) throw new Error("그사이 바뀜");
        } else await insertProductUpdate({ product_id: p.id, brand_id: p.brand_id, changes, checks, source, status: "pending", ...by });
        await logEvent({ ...a.actor, action: "update_proposed", brand_id: p.brand_id, product_id: p.id, detail: { name: p.name, serial: p.serial, fields: keys.map(fieldLabel), source } });
        edited++;
      } catch (e) {
        console.error("[proposal] admin edit", e);
        missed.push(p.name);
      }
    }
    for (const p of ["/admin/to", "/admin/to/review", "/admin/to/products", "/admin/dashboard"]) revalidatePath(p);
    refreshImports();
    if (direct) {
      for (const p of ["/admin/to/catalog", "/admin/to/promo", "/partners/my", "/partners/catalog"]) revalidatePath(p);
      revalidateTag(TO_SITE_TAG, { expire: 0 });
    }
    if (missed.length && direct) return fail(`새 제품 ${made}개, 정보 수정 ${edited}개를 반영했어요. 다음 제품은 반영하지 못했으니 제품 화면에서 직접 고쳐 주세요.`, missed);
    if (missed.length) return fail(`새 제품 ${made}개, 정보 수정 ${edited}개를 올렸어요. 다음 제품은 올리지 못했으니 '제품 정보 올리기'에서 직접 올려 주세요.`, missed);
  } catch (e) {
    console.error("[proposal] admin submit", e);
    return fail(`${direct ? "반영하지" : "승인 대기에 올리지"} 못했어요. 잠시 뒤 다시 시도해 주세요.`);
  }
  if (direct) redirect(`/to/products?brand=${brandId}&added=${made}&edited=${edited}`);
  redirect(`/to/review?done=${encodeURIComponent(`제안서에서 ${[made ? `새 제품 ${made}개` : "", edited ? `정보 수정 ${edited}개` : ""].filter(Boolean).join(", ")}를 승인 대기에 올렸어요.`)}`);
}
