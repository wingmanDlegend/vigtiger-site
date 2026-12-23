import type { Metadata } from "next";
import { requireBrand } from "@/lib/partners/auth";
import { getBrand, listProducts } from "@/lib/partners/db";
import ProductBoard from "@/components/partners/ProductBoard";
import PTop, { PHead } from "../PTop";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "크리에이터 화면 보기" };

export default async function BrandCatalog() {
  const s = await requireBrand();
  const b = await getBrand(s.brandId);
  const products = b ? (await listProducts({ brandId: b.id, status: "approved" })).filter((p) => p.to_visible !== false) : [];
  return (
    <>
      <PTop s={s} current="catalog" brandName={b?.name_ko} />
      <main className="a-wrap">
        <PHead
          crumb="제품 관리"
          title="크리에이터 화면 보기"
          desc="승인되고 TO 노출을 켠 제품이 크리에이터에게 이렇게 보여요."
          actions={<a className="a-btn" href="/catalog/print">인쇄/PDF로 보기</a>}
        />
        {b && !b.active && <p className="a-note" role="note">아직 TO 서비스에 노출되지 않는 브랜드라 지금은 크리에이터에게 보이지 않아요. <a href="/my/profile">브랜드 정보</a>에서 노출을 신청해 주세요.</p>}
        {b && <ProductBoard brands={[b]} products={products} showBrandHead={false} />}
      </main>
    </>
  );
}
