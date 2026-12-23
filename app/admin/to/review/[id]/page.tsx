import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/partners/auth";
import { getBrand, getProduct, listProductUpdates } from "@/lib/partners/db";
import { PRODUCT_FIELDS, fmtDate, productToDraft, type ProductDraft } from "@/lib/partners/model";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead } from "@/app/admin/SubNav";
import { CatalogCell, PriceTerms } from "@/components/partners/ui";
import ReviewActions from "../ReviewActions";
import { DiffTable } from "../Value";
import NewReview from "./NewReview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "승인 상세" };

/** 제품 요청 상세 — 새 제품 / 브랜드가 올린 정보 수정 / 삭제 요청 */
export default async function ReviewDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const p = await getProduct((await params).id);
  if (!p) notFound();
  const kind = p.delete_requested ? "del" : p.status === "pending" ? "new" : p.pending_changes ? "edit" : null;
  if (!kind) redirect(`/to/products/${p.id}`);
  const [b, updates] = await Promise.all([getBrand(p.brand_id), listProductUpdates({ productId: p.id, status: "pending" })]);
  const memo = kind === "new" ? updates[0] : undefined;
  const shown = p.to_visible !== false && b?.active !== false;
  const live = shown && p.status === "approved";
  const before = productToDraft(p);
  const after = { ...before, ...(p.pending_changes ?? {}) } as ProductDraft;

  return (
    <>
      <AdminTop current="to-review" />
      <main className="a-wrap">
        <PageHead
          crumb={`티오(TO) · 승인 대기 · ${{ new: "새 제품", edit: "정보 수정", del: "삭제 요청" }[kind]}`}
          title={`${b?.name_ko ?? ""} · ${p.name}`}
          desc={[p.serial, memo?.source, memo?.created_label, fmtDate(p.change_requested_at ?? p.created_at)].filter(Boolean).join(" · ")}
          actions={<a className="a-btn is-ghost" href={`/to/products/${p.id}`}>제품 보기</a>}
        />
        {kind === "new" ? (
          <NewReview key={p.updated_at + (memo?.updated_at ?? "")} id={p.id} initial={before} checks={memo?.checks ?? []} seen={p.updated_at} shown={shown} />
        ) : (
          <>
            {kind === "edit" && (
              <DiffTable rows={PRODUCT_FIELDS.filter((f) => f.key in (p.pending_changes ?? {})).map((f) => ({ ...f, before: before[f.key], after: after[f.key] }))} />
            )}
            <section className="a-card a-sec">
              <h2>크리에이터에게 보이는 모습</h2>
              <div className="pu-preview">
                <div><p className="pu-cap">{live ? "지금 노출 중" : "지금 정보 (노출 안 함)"}</p><CatalogCell p={before} serial={p.serial} /></div>
                {kind === "edit" && <div className="is-after"><p className="pu-cap">승인하면</p><CatalogCell p={after} serial={p.serial} /></div>}
              </div>
              {kind === "del" && <PriceTerms d={before} />}
            </section>
            <ReviewActions
              id={p.id}
              target="product"
              approveLabel={kind === "del" ? "승인 · 제품 삭제" : live ? "승인 · 새 정보로 노출" : "승인 · 정보 바꾸기"}
              rejectLabel={kind === "del" ? (live ? "반려 · 계속 노출" : "반려 · 제품 유지") : live ? "반려 · 기존 정보 계속 노출" : "반려 · 기존 정보 유지"}
            />
          </>
        )}
      </main>
    </>
  );
}
