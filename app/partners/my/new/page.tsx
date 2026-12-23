import type { Metadata } from "next";
import { requireBrand } from "@/lib/partners/auth";
import { getBrand, listProducts } from "@/lib/partners/db";
import PTop, { PHead } from "../../PTop";
import ProductForm from "@/components/partners/ProductForm";
import { createProductAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "제품 등록" };

export default async function NewProduct() {
  const s = await requireBrand();
  const [brand, products] = await Promise.all([getBrand(s.brandId), listProducts({ brandId: s.brandId })]);
  const sections = [...new Set(products.map((p) => p.section).filter(Boolean) as string[])];
  return (
    <>
      <PTop s={s} current="products" brandName={brand?.name_ko} />
      <main className="a-wrap">
        <PHead crumb="제품 관리" title="제품 등록" desc="저장해 두고 나중에 승인을 요청할 수도 있어요. 승인되면 티오 일련번호가 붙고, TO 노출을 켠 제품이 크리에이터에게 보여요." />
        <a className="pi-link" href="/my/import">
          <span><b>상품 제안서를 AI가 분석해 제품 등록하기</b><span className="a-sub">제안서 파일을 올리면 여러 제품을 한 번에 채워 드려요</span></span>
          <span aria-hidden="true">→</span>
        </a>
        <ProductForm submit={createProductAction} sections={sections} submitLabel="저장하고 담당자 승인 요청" saveOnly="저장만 하기" cancelHref="/my" visibility />
      </main>
    </>
  );
}
