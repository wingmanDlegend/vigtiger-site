import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireBrand } from "@/lib/partners/auth";
import { getBrand, getImport } from "@/lib/partners/db";
import PTop, { PHead } from "../../../PTop";
import ImportReview from "@/components/partners/import/ImportReview";
import { submitImportAction } from "../actions";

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
        <div className="pi-guide" role="note">
          <b>AI가 상품 제안서를 분석해서 채운 내용이에요.</b>
          <p>세부 정보가 틀릴 수 있으니 저장하거나 승인을 요청하기 전에 확인해 주세요. 틀린 내용이 있으면 제품마다 있는 <b>내용 고치기</b> 버튼을 눌러 수정하면 돼요.</p>
        </div>
        {imp.result.note && <p className="a-note" role="note">{imp.result.note}</p>}
        <ImportReview submit={submitImportAction.bind(null, imp.id)} back="/my" items={imp.result.items} saved={imp.result.saved} />
      </main>
    </>
  );
}
