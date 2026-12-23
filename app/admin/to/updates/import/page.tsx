import type { Metadata } from "next";
import { requireAdmin } from "@/lib/partners/auth";
import { listAdminReadyImports, listBrands } from "@/lib/partners/db";
import { fmtDate } from "@/lib/partners/model";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead } from "@/app/admin/SubNav";
import Discard from "@/components/partners/import/Discard";
import UploadBox from "@/components/partners/import/UploadBox";
import { KEEP_DAYS } from "@/lib/partners/proposal/types";
import { analyzeAdminImportAction, discardAdminImportAction, prepareAdminImportAction } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
export const metadata: Metadata = { title: "상품 제안서 AI 분석" };

export default async function AdminImport({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireAdmin();
  const [{ saved }, brands, open] = await Promise.all([searchParams, listBrands(), listAdminReadyImports(new Date(Date.now() - KEEP_DAYS * 86400_000).toISOString())]);
  const bname = new Map(brands.map((b) => [b.id, b.name_ko]));
  return (
    <>
      <AdminTop current="to-review" />
      <main className="a-wrap">
        <PageHead crumb="티오(TO) · 승인 대기" title="상품 제안서 AI 분석으로 올리기" />
        {saved && <p className="a-saved" role="status">저장했어요.</p>}
        {open.length > 0 && (
          <section className="a-card a-sec">
            <h2>승인 대기에 올리지 않은 제안서</h2>
            <ul className="pu-list">
              {open.map((i) => (
                <li key={i.id} className="pi-open">
                  <a href={`/to/updates/import/${i.id}`}>
                    <span className="pu-main">
                      <span><b>{bname.get(i.brand_id)}</b> · {i.files.map((f) => f.name).join(", ")}</span>
                      <span className="a-sub">제품 {i.result?.items.length ?? 0}개 · {i.created_label} · {i.result?.saved ? `저장 ${fmtDate(i.result.saved.at)}` : `분석 ${fmtDate(i.created_at)}`}</span>
                    </span>
                    <span className="pu-go">이어서 하기 →</span>
                  </a>
                  <Discard discard={discardAdminImportAction.bind(null, i.id)} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <UploadBox prepare={prepareAdminImportAction} analyze={analyzeAdminImportAction} base="/to/updates/import" brands={brands.map((b) => ({ id: b.id, label: `${b.name_ko} (${b.code})` }))} />
      </main>
    </>
  );
}
