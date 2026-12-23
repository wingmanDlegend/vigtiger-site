import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireBrand } from "@/lib/partners/auth";
import { getBrand, getImport } from "@/lib/partners/db";
import PTop, { PHead } from "../../../PTop";
import ImportReview from "./ImportReview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "제안서 분석 결과" };

export default async function ImportResultPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireBrand();
  const imp = await getImport(s.brandId, (await params).id);
  if (!imp) notFound();
  if (imp.status === "submitted") redirect("/my?status=waiting");
  if (imp.status !== "ready" || !imp.result) redirect("/my/import");
  const brand = await getBrand(s.brandId);
  return (
    <>
      <PTop s={s} current="products" brandName={brand?.name_ko} />
      <main className="a-wrap">
        <PHead crumb="제품 관리 · 상품 제안서로 등록" title={`제품 ${imp.result.items.length}개를 찾았어요`} desc={imp.files.map((f) => f.name).join(", ")} />
        {imp.result.note && <p className="a-note" role="note">{imp.result.note}</p>}
        <ImportReview id={imp.id} items={imp.result.items} />
      </main>
    </>
  );
}
