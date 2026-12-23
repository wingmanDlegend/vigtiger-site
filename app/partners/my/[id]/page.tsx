import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireBrand } from "@/lib/partners/auth";
import { getBrand, getDraftMemo, getProduct, listProducts } from "@/lib/partners/db";
import { fieldLabel, productToDraft } from "@/lib/partners/model";
import PTop, { PHead } from "../../PTop";
import ProductForm from "@/components/partners/ProductForm";
import { CatalogCell, RequestTags, StageBar } from "@/components/partners/ui";
import { updateProductAction } from "../actions";
import VisToggle from "../VisToggle";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "제품 수정" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireBrand();
  const { id } = await params;
  const p = await getProduct(id);
  if (!p || p.brand_id !== s.brandId) notFound();
  const [brand, products] = await Promise.all([getBrand(s.brandId), listProducts({ brandId: s.brandId })]);
  const sections = [...new Set(products.map((x) => x.section).filter(Boolean) as string[])];
  const live = productToDraft(p);
  const initial = { ...live, ...(p.pending_changes ?? {}) };
  const isDraft = p.status === "draft";
  const checks = isDraft ? ((await getDraftMemo(p.id))?.checks ?? []) : [];
  const isLive = p.status === "approved" || p.status === "hidden";

  return (
    <>
      <PTop s={s} current="products" brandName={brand?.name_ko} />
      <main className="a-wrap">
        <PHead
          crumb="제품 관리"
          title={p.name}
          desc={
            isDraft
              ? "저장만 한 제품이에요. '담당자 승인 요청'을 눌러야 확인이 시작돼요."
              : isLive
              ? "승인된 제품이에요. 고친 내용은 담당자가 승인한 뒤에 바뀌고, 그 전까지는 지금 내용이 그대로 보여요."
              : p.status === "rejected"
              ? "반려된 제품이에요. 고친 뒤 다시 승인을 요청해 주세요."
              : "담당자 확인을 기다리는 제품이에요. 고친 내용은 바로 저장되고, 담당자가 새 내용으로 확인해요."
          }
          actions={
            <span className="p-actions">
              <StageBar p={p} active={brand?.active !== false} /> <RequestTags p={p} />
            </span>
          }
        />
        {checks.length > 0 && (
          <div className="pi-warn">
            <b>확인해 주세요</b>
            <ul>{checks.map((c, i) => <li key={i}>{c.field ? <b>{fieldLabel(c.field)} </b> : null}{c.text}</li>)}</ul>
          </div>
        )}
        {p.reject_reason && <p className="a-error" role="note">반려 사유: {p.reject_reason}</p>}
        {p.delete_requested && <p className="a-note" role="note">삭제 승인을 요청한 제품이에요. 목록에서 '요청 취소'를 누르면 되돌릴 수 있어요.</p>}
        <section className="a-card a-sec p-vis-sec">
          <h2>TO 서비스 노출</h2>
          <VisToggle id={p.id} name={p.name} on={p.to_visible !== false} withText />
          <p className="a-sub">
            {isLive ? "켜 두면 크리에이터용 TO 제품 리스트(to.vigtiger.com·인쇄)에 보여요." : "승인된 뒤부터 적용돼요."} 켜고 끄는 건 승인 없이 바로 반영돼요.
          </p>
        </section>
        {isLive && (
          <section className="a-card a-sec">
            <h2>크리에이터에게 보이는 모습</h2>
            <div className="c-preview">
              <CatalogCell p={live} serial={p.serial} />
            </div>
          </section>
        )}
        <ProductForm
          initial={initial}
          submit={updateProductAction.bind(null, p.id)}
          sections={sections}
          submitLabel={isDraft ? "담당자 승인 요청" : isLive ? "수정 승인 요청" : p.status === "rejected" ? "다시 승인 요청" : "고친 내용 저장"}
          saveOnly={isDraft ? "저장만 하기" : undefined}
          cancelHref="/my"
        />
      </main>
    </>
  );
}
