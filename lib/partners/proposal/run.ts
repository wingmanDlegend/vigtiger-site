import "server-only";
import { randomUUID } from "node:crypto";
import { countAdminImports, getBrand, insertImport, listImports, listProducts, logEvent, moveImport } from "../db";
import { analyzeProposal } from "./analyze";
import { download, removeFiles, signUpload } from "./files";
import { FileError } from "./read";
import { ADMIN_DAILY_LIMIT, DAILY_LIMIT, FILE_EXTS, MAX_FILES, MAX_ONE_BYTES, MAX_RAW_BYTES, MAX_SENT_BYTES, MAX_TOTAL_BYTES, PACK_EXT, fileExt, type Fail, type Prepared, type ProductImport, type UploadMeta } from "./types";

// 제안서 올리기·분석 — 브랜드 화면과 관리 사이트가 함께 씀
type Actor = { userId: string | null; actor: { actor_id: string | null; actor_label: string }; admin: boolean };
export const fail = (message: string, errors?: string[]): Fail => ({ ok: false, message, errors });

export async function prepareImport(brandId: string, a: Actor, files: UploadMeta[]): Promise<Prepared> {
  const list = (Array.isArray(files) ? files : []).map((f) => ({
    name: String(f?.name ?? "").replace(/[\u0000-\u001f]/g, "").normalize("NFC").slice(-120),
    size: Number(f?.size) || 0,
    sent: Number(f?.sent) || 0,
    packed: f?.packed === true,
  }));
  if (!list.length) return fail("상품 제안서를 골라 주세요.");
  if (list.length > MAX_FILES) return fail(`파일은 ${MAX_FILES}개까지 올릴 수 있어요.`);
  const bad = list.find((f) => !FILE_EXTS.includes(fileExt(f.name)) || (f.packed && fileExt(f.name) !== "pdf"));
  if (bad) return fail(`'${bad.name}'은(는) 읽을 수 없는 형식이에요. PDF로 저장해 올려 주세요.`);
  if (list.some((f) => f.size <= 0 || f.sent <= 0)) return fail("빈 파일이 있어요. 파일을 확인해 주세요.");
  const sum = (x: number[]) => x.reduce((n, v) => n + v, 0);
  if (sum(list.map((f) => f.size)) > MAX_RAW_BYTES) return fail("파일은 모두 합쳐 500MB까지 올릴 수 있어요.");
  if (sum(list.map((f) => f.sent)) > MAX_SENT_BYTES || list.some((f) => f.sent > MAX_ONE_BYTES) || sum(list.filter((f) => !f.packed && fileExt(f.name) === "pdf").map((f) => f.sent)) > MAX_TOTAL_BYTES)
    return fail("파일을 줄여도 아직 너무 커요. 파일을 나눠서 올려 주세요.");
  try {
    const day = new Date(Date.now() - 86400_000).toISOString();
    const recent = await listImports(brandId, day);
    if (a.admin ? (await countAdminImports(day)) >= ADMIN_DAILY_LIMIT : recent.filter((r) => !r.by_admin).length >= DAILY_LIMIT)
      return fail(`제안서 분석은 하루 ${a.admin ? ADMIN_DAILY_LIMIT : DAILY_LIMIT}번까지 할 수 있어요. 내일 다시 이용하거나 직접 등록해 주세요.`);
    // 올리다 만 예전 파일 정리
    await removeFiles(recent.filter((r) => r.status === "uploading" && Date.now() - Date.parse(r.created_at) > 3600_000).flatMap((r) => r.files.map((f) => f.path)));
    const id = randomUUID();
    const rows = list.map(({ packed, ...f }, i) => ({ ...f, path: `${brandId}/${id}/${i + 1}.${packed ? PACK_EXT : fileExt(f.name)}` }));
    const urls = await Promise.all(rows.map((r) => signUpload(r.path)));
    await insertImport({ id, brand_id: brandId, by_admin: a.admin, created_by: a.userId, created_label: a.actor.actor_label, status: "uploading", files: rows });
    return { ok: true, id, urls };
  } catch (e) {
    console.error("[proposal] prepare", e);
    return fail("파일을 올릴 준비를 하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
}

export async function analyzeImport(imp: ProductImport | null, a: Actor): Promise<{ ok: true } | Fail> {
  if (!imp || !(await moveImport(imp.id, "uploading", { status: "analyzing" }))) return fail("이미 처리한 파일이에요. 처음부터 다시 올려 주세요.");
  try {
    const files: { name: string; bytes: Uint8Array }[] = [];
    let total = 0;
    for (const f of imp.files) {
      const bytes = await download(f.path);
      if (!bytes?.length) throw new FileError(`'${f.name}' 파일이 제대로 올라오지 않았어요. 다시 올려 주세요.`);
      total += bytes.length;
      if (total > MAX_SENT_BYTES) throw new FileError("파일이 너무 커요. 나눠서 올려 주세요.");
      files.push({ name: fileExt(f.path) === PACK_EXT ? `${f.name}.${PACK_EXT}` : f.name, bytes });
    }
    const [brand, products] = await Promise.all([getBrand(imp.brand_id), listProducts({ brandId: imp.brand_id, drafts: !a.admin })]);
    if (!brand) throw new FileError("브랜드 정보를 찾을 수 없어요. 관리자에게 문의해 주세요.");
    const result = await analyzeProposal({
      files,
      brandName: [brand.name_ko, brand.name_en].filter(Boolean).join(" / "),
      sections: [...new Set(products.map((p) => p.section).filter(Boolean) as string[])],
      products: products.filter((p) => !p.delete_requested),
      plainBase: a.admin,
    });
    await moveImport(imp.id, "analyzing", { status: "ready", result });
    await logEvent({ ...a.actor, action: "proposal_analyzed", brand_id: imp.brand_id, product_id: null, detail: { files: imp.files.map((f) => f.name), products: result.items.length } });
    return { ok: true };
  } catch (e) {
    console.error("[proposal] analyze", e);
    const msg = e instanceof Error ? e.message : String(e);
    // 파일 문제는 담당자에게 그대로, 연결 문제는 관리 사이트 '시스템 설정'에서만 자세히
    await moveImport(imp.id, "analyzing", { status: "failed", error: msg.slice(0, 500) }).catch(() => null);
    return fail(e instanceof FileError ? msg : "지금은 분석을 끝내지 못했어요. 잠시 뒤 다시 시도하거나 직접 등록해 주세요.");
  } finally {
    await removeFiles(imp.files.map((f) => f.path));
  }
}
