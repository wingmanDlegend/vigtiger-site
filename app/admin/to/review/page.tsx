import type { Metadata } from "next";
import { requireAdmin } from "@/lib/partners/auth";
import { listBrandChangeRequests, listBrands, listProductUpdates, listProducts, listReviewQueue } from "@/lib/partners/db";
import { PriceTerms } from "@/components/partners/ui";
import { BRAND_FIELDS, PRODUCT_FIELDS, PRICE_KEYS, UPDATE_STATUS_LABEL, fieldLabel, fieldText, brandToProfile, fmtDate, productToDraft, type BrandProfile, type ProductDraft } from "@/lib/partners/model";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead as PHead } from "@/app/admin/SubNav";
import { CatalogCell, Thumb } from "@/components/partners/ui";
import ReviewActions from "./ReviewActions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "승인 대기" };

function show(v: unknown) {
  if (typeof v === "boolean") return v ? "가능" : "-";
  if (v === null || v === undefined || v === "") return <span className="a-sub">(비어 있음)</span>;
  return String(v);
}
function Value({ k, v }: { k: string; v: unknown }) {
  if ((k === "image_url" || k === "hero_url") && typeof v === "string" && v) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="p-diff-img" src={v} alt="" />;
  }
  if (k === "product_url" && typeof v === "string" && v) {
    return <a href={v} target="_blank" rel="noopener noreferrer" className="p-break">{v}</a>;
  }
  if (k === "highlights" && Array.isArray(v)) {
    return (
      <ul className="p-hl-list">
        {(v as BrandProfile["highlights"]).map((h, i) => (
          <li key={i}><b>{h.title}</b> — {h.sub}</li>
        ))}
      </ul>
    );
  }
  if (PRICE_KEYS.includes(k)) return <span>{fieldText(k, v)}</span>;
  return <span className="p-pre">{show(v)}</span>;
}

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ done?: string; tab?: string }> }) {
  const s = await requireAdmin();
  const sp = await searchParams;
  const done = sp.done?.slice(0, 200);
  const tab = (["new", "edit", "etc", "done"] as const).find((t) => t === sp.tab) ?? "all";
  const [queueAll, brandReqAll, brands, updatesPending, closed, products] = await Promise.all([
    listReviewQueue(),
    listBrandChangeRequests(),
    listBrands(),
    listProductUpdates({ status: "pending" }),
    tab === "done" ? listProductUpdates({ status: "done,dismissed", limit: 100 }) : Promise.resolve([]),
    listProducts(),
  ]);
  const pmap = new Map(products.map((p) => [p.id, p]));
  // 새 제품에 딸린 확인할 점은 그 제품 카드 안에 보여 줌
  const isNew = (u: (typeof updatesPending)[number]) => pmap.get(u.product_id)?.status === "pending";
  const updatesAll = updatesPending.filter((u) => !isNew(u));
  const noteOf = new Map(updatesPending.filter(isNew).map((u) => [u.product_id, u]));
  const kind = (p: (typeof queueAll)[number]) => (p.delete_requested ? "delete" : p.status === "pending" ? "new" : "edit");
  const queue = queueAll.filter((p) => tab === "all" || (tab === "etc" ? kind(p) === "delete" : kind(p) === tab));
  const brandReq = tab === "all" || tab === "etc" ? brandReqAll : [];
  const updates = tab === "done" ? closed : tab === "all" || tab === "edit" ? updatesAll : [];
  const n = { new: queueAll.filter((p) => kind(p) === "new").length, edit: queueAll.filter((p) => kind(p) === "edit").length + updatesAll.length, etc: queueAll.filter((p) => kind(p) === "delete").length + brandReqAll.length };
  const TABS = [["all", "전체", n.new + n.edit + n.etc], ["new", "새 제품", n.new], ["edit", "정보 수정", n.edit], ["etc", "삭제·브랜드", n.etc], ["done", "처리한 수정안", null]] as const;
  const bmap = new Map(brands.map((b) => [b.id, b]));
  const visBrands = brandReq.filter((b) => b.visibility_request).map((b) => b.id);
  const liveCount = new Map<string, number>();
  if (visBrands.length) {
    for (const p of products) if (p.status === "approved" && p.to_visible !== false && visBrands.includes(p.brand_id)) liveCount.set(p.brand_id, (liveCount.get(p.brand_id) ?? 0) + 1);
  }
  const KIND = { new: { label: "새 제품", cls: "is-new" }, edit: { label: "정보 수정", cls: "is-edit" }, delete: { label: "삭제 요청", cls: "is-del" } } as const;

  return (
    <>
      <AdminTop current="to-review" />
      <main className="a-wrap">
        <PHead
          crumb="티오(TO)"
          title="승인 대기"
          actions={<a className="a-btn" href="/to/updates/new">+ 제품 정보 올리기</a>}
          tabs={
            <nav className="a-tabs" aria-label="종류">
              {TABS.map(([k, label, c]) => (
                <a key={k} className="a-tab" href={k === "all" ? "/to/review" : `/to/review?tab=${k}`} aria-current={tab === k ? "page" : undefined}>{label}{c === null ? "" : <> <b>{c}</b></>}</a>
              ))}
            </nav>
          }
        />
        {done && <p className="a-saved" role="status">{done}</p>}
        {queue.length + brandReq.length + updates.length === 0 && <section className="a-card a-sec"><p className="a-empty">{tab === "done" ? "처리한 수정안이 없어요." : "처리할 요청이 없어요. 👍"}</p></section>}

        {updates.length > 0 && (
          <section className="a-card" aria-label="우리가 올린 수정안">
            <ul className="pu-list">
              {updates.map((u) => {
                const p = pmap.get(u.product_id);
                const open = u.checks.filter((c) => !c.done).length;
                const names = Object.keys(tab === "done" ? Object.assign({}, ...u.applied.map((a) => a.fields)) : u.changes).map(fieldLabel);
                return (
                  <li key={u.id}>
                    <a href={`/to/updates/${u.id}`}>
                      <Thumb src={p?.image_url} />
                      <span className="pu-main">
                        <span><span className="p-tag is-edit">정보 수정</span> <b>{bmap.get(u.brand_id)?.name_ko}</b> · {p?.name} <span className="a-sub">{p?.serial}</span></span>
                        <span>{names.join(", ") || (tab === "done" ? "바뀐 항목 없음" : "확인할 점만 남음")}</span>
                        <span className="a-sub">{[u.source, u.created_label, fmtDate(u.created_at)].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="pu-tags">
                        {tab === "done" ? (
                          <span className={`p-tag ${u.status === "done" ? "is-ok" : "is-off"}`}>{UPDATE_STATUS_LABEL[u.status]}</span>
                        ) : (
                          <>
                            {open > 0 && <span className="p-tag is-new">확인할 점 {open}</span>}
                            {u.applied.length > 0 && <span className="p-tag is-ok">일부 승인</span>}
                            <span className="pu-go">확인하기 →</span>
                          </>
                        )}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {queue.map((p) => {
          const k = kind(p);
          const b = bmap.get(p.brand_id);
          const before = productToDraft(p);
          const shown = p.to_visible !== false && b?.active !== false;
          const live = shown && p.status === "approved";
          const act = {
            new: { ok: shown ? "승인 · 노출 시작" : "승인 (노출은 꺼져 있음)", no: "반려 · 노출 안 함" },
            edit: { ok: live ? "승인 · 새 정보로 노출" : "승인 · 정보 바꾸기", no: live ? "반려 · 기존 정보 계속 노출" : "반려 · 기존 정보 유지" },
            delete: { ok: "삭제 승인", no: live ? "반려 · 계속 노출" : "반려 · 제품 유지" },
          }[k];
          const memo = noteOf.get(p.id);
          const after = { ...before, ...(p.pending_changes ?? {}) } as ProductDraft;
          const keys = PRODUCT_FIELDS.filter((f) => p.pending_changes && f.key in p.pending_changes);
          return (
            <section key={p.id} className="a-card a-sec p-req" aria-label={`${KIND[k].label} ${p.name}`}>
              <div className="p-req-head">
                <span className={`p-tag ${KIND[k].cls}`}>{KIND[k].label}</span>
                <b>{b?.name_ko ?? "?"}</b>
                <span className="a-sub">{p.serial ?? "일련번호 승인 시 부여"}</span>
                <span className="a-sub">· 요청 {fmtDate(p.change_requested_at ?? p.created_at)}</span>
                <a className="a-sub p-push" href={`/to/products/${p.id}`}>직접 고치기 →</a>
              </div>
              {k === "edit" ? (
                <div className="a-table-box">
                  <table className="a-table p-diff">
                    <thead>
                      <tr>
                        <th scope="col">항목</th>
                        <th scope="col">지금</th>
                        <th scope="col">바꿀 내용</th>
                      </tr>
                    </thead>
                    <tbody>
                      {keys.map((f) => (
                        <tr key={f.key}>
                          <th scope="row">{f.label}</th>
                          <td><Value k={f.key} v={before[f.key]} /></td>
                          <td className="is-after"><Value k={f.key} v={after[f.key]} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="c-preview">
                  <CatalogCell p={before} serial={p.serial} />
                  {p.section && <p className="a-sub">분류: {p.section}</p>}
                  <PriceTerms d={before} />
                  {p.to_visible === false && <p className="a-sub">브랜드가 TO 노출을 꺼 두었어요 (승인해도 크리에이터 리스트에는 안 보여요).</p>}
                </div>
              )}
              {memo && (
                <div className="pu-memo">
                  <p><b>확인할 점</b>{memo.source ? <span className="a-sub"> · {memo.source}</span> : null}</p>
                  <ul className="pu-checks">
                    {memo.checks.map((c, i) => <li key={i}>{c.done ? "✓ " : "□ "}{c.field && <b>{fieldLabel(c.field)} </b>}{c.text}</li>)}
                  </ul>
                  <a className="pu-go" href={`/to/updates/${memo.id}`}>확인 표시·내용 고치기 →</a>
                </div>
              )}
              <ReviewActions id={p.id} target="product" approveLabel={act.ok} rejectLabel={act.no} />
            </section>
          );
        })}

        {brandReq
          .filter((b) => b.visibility_request)
          .map((b) => {
            const show = b.visibility_request === "show";
            const n = liveCount.get(b.id) ?? 0;
            return (
              <section key={`v-${b.id}`} className="a-card a-sec p-req" aria-label={`${b.name_ko} 노출 ${show ? "신청" : "중지 신청"}`}>
                <div className="p-req-head">
                  <span className={`p-tag ${show ? "is-new" : "is-del"}`}>{show ? "TO 노출 신청" : "TO 노출 중지 신청"}</span>
                  <b>{b.name_ko}</b>
                  <span className="a-sub">· 신청 {fmtDate(b.visibility_requested_at)}</span>
                  <a className="a-sub p-push" href={`/to/brands/${b.id}`}>브랜드 보기 →</a>
                </div>
                <p>
                  지금 <b>{b.active ? "노출 중" : "노출 안 함"}</b> → 승인하면 <b>{show ? "노출 시작" : "노출 중지"}</b>.{" "}
                  <span className="a-sub">
                    {show
                      ? `게시 중이면서 TO 노출을 켠 제품 ${n}개가 to.vigtiger.com·제품 리스트에 나타나요.`
                      : `지금 보이는 제품 ${n}개가 to.vigtiger.com·제품 리스트·인쇄에서 빠져요. 추천·핫딜에 올라 있던 제품도 함께 안 보여요.`}
                  </span>
                </p>
                <ReviewActions id={b.id} target="visibility" approveLabel={show ? "승인 · 노출 시작" : "승인 · 노출 중지"} rejectLabel={show ? "반려 · 노출 안 함" : "반려 · 계속 노출"} />
              </section>
            );
          })}

        {brandReq.filter((b) => b.pending_changes).map((b) => {
          const before = brandToProfile(b);
          const ch = b.pending_changes ?? {};
          const keys = BRAND_FIELDS.filter((f) => f.key in ch);
          return (
            <section key={b.id} className="a-card a-sec p-req" aria-label={`브랜드 정보 수정 ${b.name_ko}`}>
              <div className="p-req-head">
                <span className="p-tag is-brand">브랜드 정보</span>
                <b>{b.name_ko}</b>
                <span className="a-sub">· 요청 {fmtDate(b.change_requested_at)}</span>
                <a className="a-sub p-push" href={`/to/brands/${b.id}`}>직접 고치기 →</a>
              </div>
              <div className="a-table-box">
                <table className="a-table p-diff">
                  <thead>
                    <tr>
                      <th scope="col">항목</th>
                      <th scope="col">지금</th>
                      <th scope="col">바꿀 내용</th>
                    </tr>
                  </thead>
                  <tbody>
                    {keys.map((f) => (
                      <tr key={f.key}>
                        <th scope="row">{f.label}</th>
                        <td><Value k={f.key} v={before[f.key]} /></td>
                        <td className="is-after"><Value k={f.key} v={(ch as Record<string, unknown>)[f.key]} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ReviewActions id={b.id} target="brand" approveLabel="승인 · 새 정보로 바꾸기" rejectLabel="반려 · 기존 정보 유지" />
            </section>
          );
        })}
      </main>
    </>
  );
}
