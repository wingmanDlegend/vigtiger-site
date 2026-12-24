import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/partners/auth";
import { getAdminImport, getBrand } from "@/lib/partners/db";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead } from "@/app/admin/SubNav";
import ImportReview from "@/components/partners/import/ImportReview";
import { saveAdminImportAction, submitAdminImportAction } from "./actions";
import { IMPORT_FROM, type ImportFrom } from "./from";

/** 분석 결과 확인 화면 — 승인 대기와 제품 관리가 함께 씀 */
export default async function ImportResult({ from, params }: { from: ImportFrom; params: Promise<{ id: string }> }) {
  await requireAdmin();
  const f = IMPORT_FROM[from];
  const imp = await getAdminImport((await params).id);
  if (!imp) notFound();
  if (imp.status === "submitted") redirect(f.done);
  if (imp.status !== "ready" || !imp.result) redirect(f.base);
  const brand = await getBrand(imp.brand_id);
  return (
    <>
      <AdminTop current={f.nav} />
      <main className="a-wrap">
        <PageHead crumb={`${f.menu} · ${brand?.name_ko ?? ""}`} title={`제품 ${imp.result.items.length}개를 찾았어요`} desc={imp.files.map((x) => x.name).join(", ")} />
        {imp.result.note && <p className="a-note" role="note">{imp.result.note}</p>}
        <ImportReview submit={submitAdminImportAction.bind(null, from, imp.id)} save={saveAdminImportAction.bind(null, from, imp.id)} back={f.base} direct={from === "products"} items={imp.result.items} saved={imp.result.saved} />
      </main>
    </>
  );
}
