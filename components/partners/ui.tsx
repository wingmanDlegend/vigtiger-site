import { SUPPORT_LABEL, supportNote, PRICE_KEYS, PRODUCT_FIELDS, STAGES, STATUS_LABEL, stageOf, discountPct, fieldText, type ProductDraft, type ProductStatus, type ToProduct } from "@/lib/partners/model";

const STATUS_STYLE: Record<ProductStatus, { bg: string; fg: string }> = {
  draft: { bg: "#e8eefc", fg: "#1f3f8f" },
  pending: { bg: "#fff1e6", fg: "#9a3412" },
  approved: { bg: "#e9f7ee", fg: "#11552a" },
  rejected: { bg: "#fde8e8", fg: "#9b1c1c" },
  hidden: { bg: "#eeeeee", fg: "#444444" },
};

export function StatusBadge({ status }: { status: ProductStatus }) {
  const s = STATUS_STYLE[status];
  return <span className="a-badge" style={{ background: s.bg, color: s.fg }}>{STATUS_LABEL[status]}</span>;
}

/** 게시 중 제품에 걸린 요청 표시 */
export function RequestTags({ p }: { p: ToProduct }) {
  return (
    <>
      {p.pending_changes && <span className="p-tag is-edit">수정 승인 요청 중</span>}
      {p.delete_requested && <span className="p-tag is-del">삭제 승인 요청 중</span>}
    </>
  );
}

export function Thumb({ src, size = 56 }: { src: string | null | undefined; size?: number }) {
  return (
    <span className="p-thumb" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" loading="lazy" /> : null}
    </span>
  );
}

/** 출력물과 같은 모양의 제품 칸 */
export function CatalogCell({ p, serial }: { p: Pick<ProductDraft, "name" | "feature" | "product_url" | "image_url" | "note"> & { support_note?: string | null; support: ProductDraft["support"] | null }; serial: string | null }) {
  return (
    <article className="c-cell">
      <header className="c-cell-head">
        <span className="c-label">제품명</span>
        <b className="c-name">{p.name}</b>
        {p.product_url ? (
          <a className="c-link" href={p.product_url} target="_blank" rel="noopener noreferrer">보러가기</a>
        ) : p.note ? (
          <span className="c-note">{p.note}</span>
        ) : null}
      </header>
      <div className="c-cell-body">
        <div className="c-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.image_url ? <img src={p.image_url} alt="" /> : null}
        </div>
        <div className="c-text">
          <p className="c-serial">티오 일련번호 : {serial ?? "승인 시 부여"}</p>
          {p.feature && <p className="c-feature">특징 : {p.feature}</p>}
          <div className="c-avail">
            <span className="c-k">제품 지원</span>
            <span className="c-v">{p.support ? SUPPORT_LABEL[p.support] : "상담 시 안내"}{supportNote(p) && ` (${supportNote(p)})`}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

/** 가격·판매 조건 요약 (관리자 승인 화면용) — 비어 있으면 안내 문구 */
export function PriceTerms({ d }: { d: ProductDraft }) {
  const rows = PRODUCT_FIELDS.filter((f) => PRICE_KEYS.includes(f.key) && d[f.key] !== null && d[f.key] !== "");
  if (rows.length === 0) return <p className="a-sub">가격·판매 조건: 입력 안 함</p>;
  return (
    <dl className="p-terms">
      {rows.map((f) => (
        <div key={f.key}>
          <dt>{f.label}</dt>
          <dd>
            {fieldText(f.key, d[f.key])}
            {f.key === "groupbuy_price" && discountPct(d.list_price, d.groupbuy_price) !== null && <small> (정가 대비 {discountPct(d.list_price, d.groupbuy_price)}%↓)</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** 제품이 지금 어느 단계인지 — 저장됨 → 담당자 승인 요청 → 담당자 승인 → TO 서비스 노출 */
export function StageBar({ p, active }: { p: Pick<ToProduct, "status" | "to_visible">; active: boolean }) {
  const no = stageOf(p, active);
  if (!no) return p.status === "hidden" ? <span className="p-tag is-off">담당자가 내림</span> : <StatusBadge status={p.status} />;
  const s = STAGES[no - 1];
  return (
    <span className="pi-bar" data-no={no}>
      <span className="pi-dots" aria-hidden="true">{STAGES.map((x) => <i key={x.no} className={x.no <= no ? "is-on" : ""} />)}</span>
      <b>{s.label}</b>
      <span className="sr-only">4단계 중 {no}단계</span>
      {no === 3 && <small>{active ? "TO 노출이 꺼져 있음" : "브랜드 노출 신청 필요"}</small>}
    </span>
  );
}
