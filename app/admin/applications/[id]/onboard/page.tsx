import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getApplication } from "@/lib/admin/db";
import { detailRows } from "@/lib/admin/format";
import { draftFromApplication } from "@/lib/admin/onboard";
import { requireAdmin } from "@/lib/partners/auth";
import { getBrand, listBrands } from "@/lib/partners/db";
import { CATEGORIES } from "@/lib/partners/model";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead as PHead } from "@/app/admin/SubNav";
import OnboardForm from "./OnboardForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "브랜드·담당자 계정 만들기" };

export default async function OnboardPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const app = await getApplication(id);
  if (!app || app.type !== "partner") notFound();
  const linked = app.partner_brand_id ? await getBrand(app.partner_brand_id) : null;
  const brands = await listBrands();
  const draft = draftFromApplication(app, brands);

  return (
    <>
      <AdminTop current="applications" />
      <main className="a-wrap">
        <a className="a-back" href={`/applications/${app.id}`}>&larr; 신청서로</a>
        <PHead
          crumb="제휴 신청 · 상품 파트너"
          title="브랜드·담당자 계정 만들기"
          desc={`${app.company ?? app.name}의 입점 신청 내용으로 티오 브랜드와 파트너스 담당자 계정을 한 번에 만들어요.`}
        />
        {/* 저장 직후 화면이 새로 그려져도(연결됨) 결과 안내가 사라지지 않도록, 연결 여부는 폼 안에서 처리 */}
        <div className="ob-wrap">
          <OnboardForm
            appId={app.id}
            draft={draft}
            categories={CATEGORIES.map((c) => ({ key: c.key, label: c.label }))}
            linked={linked ? { id: linked.id, name: linked.name_ko, code: linked.code } : null}
          />
          <aside className="a-card a-sec ob-src" aria-label="신청서 원본">
            <h2>신청서 원본</h2>
            <dl className="a-dl">
              <div><dt>담당자</dt><dd>{app.name}</dd></div>
              <div><dt>이메일</dt><dd>{app.email}</dd></div>
              <div><dt>연락처</dt><dd>{app.phone ?? "-"}</dd></div>
              {detailRows(app).map((r) => (
                <div key={r.label}>
                  <dt>{r.label}</dt>
                  <dd>{/^https?:\/\//.test(r.value) ? <a href={r.value} target="_blank" rel="noopener noreferrer">{r.value}</a> : r.value || "-"}</dd>
                </div>
              ))}
              {app.message && <div><dt>남긴 메시지</dt><dd className="a-msg">{app.message}</dd></div>}
            </dl>
          </aside>
        </div>
      </main>
    </>
  );
}
