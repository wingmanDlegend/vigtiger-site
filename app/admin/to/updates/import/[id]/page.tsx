import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/partners/auth";
import { getAdminImport, getBrand } from "@/lib/partners/db";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead } from "@/app/admin/SubNav";
import ImportReview from "@/components/partners/import/ImportReview";
import { saveAdminImportAction, submitAdminImportAction } from "../actions";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
export const metadata: Metadata = { title: "제안서 분석 결과" };

export default async function AdminImportResult({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const imp = await getAdminImport((await params).id);
  if (!imp) notFound();
  if (imp.status === "submitted") redirect("/to/review");
  if (imp.status !== "ready" || !imp.result) redirect("/to/updates/import");
  const brand = await getBrand(imp.brand_id);
  return (
    <>
      <AdminTop current="to-review" />
      <main className="a-wrap">
        <PageHead crumb={`승인 대기 · ${brand?.name_ko ?? ""}`} title={`제품 ${imp.result.items.length}개를 찾았어요`} desc={imp.files.map((f) => f.name).join(", ")} />
        {imp.result.note && <p className="a-note" role="note">{imp.result.note}</p>}
        <ImportReview submit={submitAdminImportAction.bind(null, imp.id)} save={saveAdminImportAction.bind(null, imp.id)} back="/to/updates/import" items={imp.result.items} saved={imp.result.saved} />
      </main>
    </>
  );
}
