import type { Metadata } from "next";
import { requireBrand } from "@/lib/partners/auth";
import { getBrand, listReadyImports } from "@/lib/partners/db";
import { fmtDate } from "@/lib/partners/model";
import PTop, { PHead } from "../../PTop";
import { KEEP_DAYS } from "@/lib/partners/proposal/types";
import Discard from "@/components/partners/import/Discard";
import UploadBox from "@/components/partners/import/UploadBox";
import { analyzeImportAction, discardImportAction, prepareImportAction } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
export const metadata: Metadata = { title: "상품 제안서로 제품 등록" };

export default async function ImportPage() {
  const s = await requireBrand();
  const [brand, open] = await Promise.all([getBrand(s.brandId), listReadyImports(s.brandId, new Date(Date.now() - KEEP_DAYS * 86400_000).toISOString())]);
  return (
    <>
      <PTop s={s} current="products" brandName={brand?.name_ko} />
      <main className="a-wrap">
        <PHead crumb="제품 관리 · 제품 등록" title="상품 제안서를 AI가 분석해 제품 등록하기" desc="제안서를 올리면 AI가 제품명, 특징, 가격, 조건을 찾아 등록란을 채워요. 내용을 확인한 뒤 저장하거나 담당자 승인을 요청할 수 있어요." />
        {open.length > 0 && (
          <section className="a-card a-sec">
            <h2>확인을 마치지 않은 제안서</h2>
            <ul className="pu-list">
              {open.map((i) => (
                <li key={i.id} className="pi-open">
                  <a href={`/my/import/${i.id}`}>
                    <span className="pu-main">
                      <b>{i.files.map((f) => f.name).join(", ")}</b>
                      <span className="a-sub">제품 {i.result?.items.length ?? 0}개 · {i.result?.saved ? `저장 ${fmtDate(i.result.saved.at)}` : `분석 ${fmtDate(i.created_at)}`}</span>
                    </span>
                    <span className="pu-go">이어서 하기 →</span>
                  </a>
                  <Discard discard={discardImportAction.bind(null, i.id)} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <UploadBox prepare={prepareImportAction} analyze={analyzeImportAction} base="/my/import" direct="/my/new" />
      </main>
    </>
  );
}
