import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/partners/auth";
import { getBrand, listProducts } from "@/lib/partners/db";
import { BRAND_FIELDS, brandToProfile, fmtDate } from "@/lib/partners/model";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead } from "@/app/admin/SubNav";
import ReviewActions from "../../ReviewActions";
import { DiffTable } from "../../Value";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "브랜드 요청" };

/** 브랜드 요청 상세 — 티오 노출 신청 / 브랜드 정보 수정 (둘 다 있으면 노출 신청 먼저) */
export default async function BrandReview({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const b = await getBrand((await params).id);
  if (!b) notFound();
  if (!b.visibility_request && !b.pending_changes) redirect(`/to/brands/${b.id}`);
  const show = b.visibility_request === "show";
  const count = b.visibility_request ? (await listProducts({ brandId: b.id, status: "approved" })).filter((p) => p.to_visible !== false).length : 0;
  const before = brandToProfile(b) as Record<string, unknown>;
  const ch = (b.pending_changes ?? {}) as Record<string, unknown>;
  return (
    <>
      <AdminTop current="to-review" />
      <main className="a-wrap">
        <PageHead
          crumb="티오(TO) · 승인 대기 · 브랜드"
          title={b.name_ko}
          desc={fmtDate(b.visibility_requested_at ?? b.change_requested_at)}
          actions={<a className="a-btn is-ghost" href={`/to/brands/${b.id}`}>브랜드 보기</a>}
        />
        {b.visibility_request ? (
          <>
            <section className="a-card a-sec">
              <h2>{show ? "티오 노출 신청" : "티오 노출 중지 신청"}</h2>
              <p>지금 <b>{b.active ? "노출 중" : "노출 안 함"}</b> → 승인하면 <b>{show ? "노출 시작" : "노출 중지"}</b> (제품 {count}개)</p>
              {b.pending_changes && <p className="a-sub">브랜드 정보 수정 요청도 있어요. 이 신청을 처리하면 이어서 확인할 수 있어요.</p>}
            </section>
            <ReviewActions id={b.id} target="visibility" approveLabel={show ? "승인 · 노출 시작" : "승인 · 노출 중지"} rejectLabel={show ? "반려 · 노출 안 함" : "반려 · 계속 노출"} />
          </>
        ) : (
          <>
            <DiffTable rows={BRAND_FIELDS.filter((f) => f.key in ch).map((f) => ({ ...f, before: before[f.key], after: ch[f.key] }))} />
            <ReviewActions id={b.id} target="brand" approveLabel="승인 · 새 정보로 바꾸기" rejectLabel="반려 · 기존 정보 유지" />
          </>
        )}
      </main>
    </>
  );
}
