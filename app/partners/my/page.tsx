import type { Metadata } from "next";
import { requireBrand } from "@/lib/partners/auth";
import { getBrand, listProducts, listReadyImports } from "@/lib/partners/db";
import { SUPPORT_LABEL, supportNote, CATEGORY_LABEL, PRODUCT_FIELDS, STAGES, fieldText, fmtDate, fmtDay, stageOf, type ToProduct } from "@/lib/partners/model";
import PTop, { PHead } from "../PTop";
import { RequestTags, StageBar, Thumb } from "@/components/partners/ui";
import { KEEP_DAYS } from "@/lib/partners/proposal/types";
import { BulkAll, BulkCheck } from "@/components/partners/BulkSelect";
import Bulk from "./Bulk";
import RequestAll from "./RequestAll";
import RowActions from "./RowActions";
import VisToggle from "./VisToggle";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "제품 관리" };

type SP = Promise<{ sent?: string; status?: string; pw?: string; n?: string; e?: string; sort?: string }>;

type Row = Pick<ToProduct, "status" | "pending_changes" | "delete_requested" | "to_visible">;
/** 단계 네 개 + 전체·반려·숨김. 승인 요청 단계에는 승인된 제품의 수정·삭제 요청도 함께 셈 */
const matches = (key: string, p: Row, active: boolean) =>
  key === "waiting" ? p.status === "pending" || !!p.pending_changes || p.delete_requested
  : key === "rejected" || key === "hidden" ? p.status === key
  : key === "" ? true
  : stageOf(p, active) === STAGES.find((x) => x.key === key)?.no;
const TABS = [{ key: "", label: "전체" }, { key: "rejected", label: "반려" }, { key: "hidden", label: "담당자가 내림" }];

export default async function MyProducts({ searchParams }: { searchParams: SP }) {
  const s = await requireBrand();
  const sp = await searchParams;
  const [brand, all, drafts] = await Promise.all([
    getBrand(s.brandId),
    listProducts({ brandId: s.brandId, drafts: true }),
    listReadyImports(s.brandId, new Date(Date.now() - KEEP_DAYS * 86400_000).toISOString()).catch(() => []),
  ]);
  const active = brand?.active !== false;
  const key = [...STAGES, ...TABS].find((x) => x.key === (sp.status ?? ""))?.key ?? "";
  const count = (k: string) => all.filter((p) => matches(k, p, active)).length;
  const old = sp.sort === "old";
  const changedAt = (p: ToProduct) => p.change_requested_at ?? p.updated_at;
  const rows = all.filter((p) => matches(key, p, active));
  if (old) rows.sort((a, b) => Date.parse(changedAt(a)) - Date.parse(changedAt(b)));
  const link = (k: string, o: boolean) => { const q = new URLSearchParams({ ...(k && { status: k }), ...(o && { sort: "old" }) }).toString(); return q ? `/my?${q}` : "/my"; };
  const waiting = count("waiting");
  const saved = all.filter((p) => p.status === "draft").length;
  const rejected = all.filter((p) => p.status === "rejected").length;

  return (
    <>
      <PTop s={s} current="products" brandName={brand?.name_ko} />
      <main className="a-wrap">
        <PHead
          crumb={brand ? `${brand.name_ko} · ${CATEGORY_LABEL[brand.category]}` : undefined}
          title="제품 관리"
          desc="저장한 제품은 담당자 승인을 요청해야 확인이 시작돼요. 'TO 노출'은 승인 없이 바로 켜고 끌 수 있어요."
          actions={
            <>
              <a className="a-btn is-ghost" href="/my/import">상품 제안서를 AI가 분석해 제품 등록하기</a>
              <a className="a-btn" href="/my/new">+ 제품 등록</a>
            </>
          }
        />
        {brand && !brand.active && (
          <p className="a-note" role="note">
            아직 TO 서비스에 노출되지 않는 브랜드예요. 제품이 승인돼도 크리에이터에게 보이지 않으니 <a href="/my/profile">브랜드 정보</a>에서 노출을 신청해 주세요.
          </p>
        )}
        {sp.pw && <p className="a-saved" role="status">비밀번호를 바꿨어요.</p>}
        {sp.sent === "new" && <p className="a-saved" role="status">담당자 승인을 요청했어요. 승인되면 일련번호가 붙고 TO 서비스에 노출할 수 있어요.</p>}
        {sp.sent === "import" && (
          <p className="a-saved" role="status">
            담당자 승인을 요청했어요: {[Number(sp.n) ? `새 제품 ${Number(sp.n)}개` : "", Number(sp.e) ? `정보 수정 ${Number(sp.e)}개` : ""].filter(Boolean).join(", ")}.
          </p>
        )}
        {sp.sent === "edit" && <p className="a-saved" role="status">수정 승인을 요청했어요. 승인 전까지는 지금 내용이 그대로 보여요.</p>}
        {sp.sent === "again" && <p className="a-saved" role="status">고친 내용으로 담당자 승인을 다시 요청했어요.</p>}
        {sp.sent === "pending" && <p className="a-saved" role="status">고친 내용을 저장했어요. 담당자가 새 내용으로 확인해요.</p>}
        {sp.sent === "saved" && <p className="a-saved" role="status">{Number(sp.n) ? `제품 ${Number(sp.n)}개를 저장했어요.` : "저장했어요."} 담당자 승인은 아직 요청하지 않았어요.</p>}
        {drafts.length > 0 && (
          <p className="a-note" role="note">
            확인을 마치지 않은 상품 제안서 분석 결과가 {drafts.length}건 있어요. <a href={drafts.length === 1 ? `/my/import/${drafts[0].id}` : "/my/import"}>이어서 하기</a>
          </p>
        )}
        {rejected > 0 && (
          <p className="a-note" role="note">
            반려된 제품이 {rejected}개 있어요. 사유를 확인하고 고쳐서 다시 승인을 요청해 주세요.
          </p>
        )}

        <nav className="pi-stages" aria-label="진행 단계">
          <ol>
            {STAGES.map((x) => (
              <li key={x.key}>
                <a href={link(x.key, old)} aria-current={key === x.key ? "page" : undefined}>
                  <span className="pi-stage-no" aria-hidden="true">{x.no}</span>
                  <span className="pi-stage-t"><b>{x.label}</b><small>{x.sub}</small></span>
                  <strong>{count(x.key)}</strong>
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <nav className="a-tabs" aria-label="그 밖의 보기">
          {TABS.map((x) => (
            <a key={x.key} className="a-tab" href={link(x.key, old)} aria-current={key === x.key ? "page" : undefined}>
              {x.label} <b>{count(x.key)}</b>
            </a>
          ))}
          <a className="pi-sort" href={link(key, !old)}>{old ? "기본 순서로 보기" : "오래된 순으로 보기"}</a>
        </nav>

        {saved > 0 && key === "draft" && <RequestAll n={saved} />}

        <Bulk
          key={`${key}-${old}`}
          items={rows.map((p) => ({ id: p.id, name: p.name, draft: p.status === "draft", live: p.status === "approved" || p.status === "hidden", locked: p.delete_requested }))}
        >
        <section className="a-card" aria-label="제품 목록">
          <div className="a-table-box">
            <table className="a-table p-table pi-list">
              <thead>
                <tr>
                  <th scope="col"><BulkAll /></th>
                  <th scope="col">제품</th>
                  <th scope="col">가격 · 수수료</th>
                  <th scope="col">제품 지원</th>
                  <th scope="col">TO 노출</th>
                  <th scope="col">진행 단계</th>
                  <th scope="col" aria-sort={old ? "ascending" : undefined}>최근 변경</th>
                  <th scope="col"><span className="sr-only">작업</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td><BulkCheck id={p.id} name={p.name} /></td>
                    <td>
                      <div className="p-prod">
                        <Thumb src={p.image_url} />
                        <div>
                          <a className="a-name" href={`/my/${p.id}`}>{p.name}</a>
                          {p.serial && <div className="a-sub">{p.serial}</div>}
                          {p.section && <div className="a-sub">{p.section}</div>}
                          {p.status === "approved" && (
                            <a className="a-sub pi-block" href={`/promo?product=${p.id}`}>
                              {p.pick_week || p.hot_deal ? `${p.pick_week ? "이번 주 추천" : ""}${p.pick_week && p.hot_deal ? "·" : ""}${p.hot_deal ? "핫딜" : ""} 진행 중` : "추천·핫딜 신청 →"}
                            </a>
                          )}
                          {p.status === "rejected" && p.reject_reason && <div className="p-reason">반려 사유: {p.reject_reason}</div>}
                          {p.status !== "rejected" && p.reject_reason && !p.pending_changes && !p.delete_requested && (
                            <div className="p-reason">지난 요청이 반려됐어요: {p.reject_reason}</div>
                          )}
                          {p.pending_changes && (
                            <div className="a-sub">
                              바꾸려는 항목: {PRODUCT_FIELDS.filter((x) => x.key in (p.pending_changes ?? {})).map((x) => x.label).join(", ")}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="a-nowrap">
                      {p.groupbuy_price !== null || p.online_price !== null ? (
                        <>
                          <div>공구가 {fieldText("groupbuy_price", p.groupbuy_price)}</div>
                          <div className="a-sub">
                            판매가 {fieldText("online_price", p.online_price)} · 수수료 {fieldText("commission_rate", p.commission_rate)}
                          </div>
                        </>
                      ) : (
                        <a className="a-sub" href={`/my/${p.id}`}>가격 입력하기</a>
                      )}
                    </td>
                    <td className="p-support">{p.support ? SUPPORT_LABEL[p.support] : <span className="a-sub">미정</span>}{supportNote(p) && <div className="a-sub">{supportNote(p)}</div>}</td>
                    <td className="a-nowrap">
                      <VisToggle id={p.id} name={p.name} on={p.to_visible !== false} />
                    </td>
                    <td className="a-nowrap">
                      <StageBar p={p} active={active} />
                      {(p.pending_changes || p.delete_requested) && <div className="pi-tags"><RequestTags p={p} /></div>}
                    </td>
                    <td className="a-nowrap a-sub" title={fmtDate(changedAt(p))}>{fmtDay(changedAt(p))}</td>
                    <td className="a-nowrap">
                      <RowActions id={p.id} name={p.name} draft={p.status === "draft"} live={p.status === "approved" || p.status === "hidden"} hasRequest={!!p.pending_changes || p.delete_requested} />
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="a-empty">
                      {all.length === 0 ? "아직 등록한 제품이 없어요. 상품 제안서를 올리거나 '+ 제품 등록'으로 시작해 주세요." : "이 단계의 제품이 없어요."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
        </Bulk>
        {waiting > 0 && <p className="a-sub">승인을 기다리는 요청 {waiting}건은 보통 영업일 1~2일 안에 확인해요.</p>}
      </main>
    </>
  );
}
