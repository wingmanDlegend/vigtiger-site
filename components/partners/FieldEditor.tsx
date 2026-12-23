"use client";

import ImageField from "@/components/partners/ImageField";
import { OWN_MALL_LABEL, PRICE_KEYS, SUPPORTS, SUPPORT_LABEL, fieldLabel, type OwnMall, type ProductDraft, type UpdateCheck } from "@/lib/partners/model";

// 승인 상세 화면(새 제품·정보 수정)과 제안서 분석 결과 화면이 함께 쓰는 입력 칸·확인할 점
export type Key = keyof ProductDraft;
const MONEY: string[] = ["list_price", "online_price", "groupbuy_price"];
const LONG: Partial<Record<Key, number>> = { feature: 500, extra_note: 1000 };
const MAX: Partial<Record<Key, number>> = { name: 120, section: 40, note: 60, gift: 200, commission_rate: 6 };

export function Editor({ k, v, onChange, of }: { k: Key; v: unknown; onChange: (v: unknown) => void; of?: string }) {
  // of: 한 화면에 여러 제품이 있을 때 구분용 이름
  const label = `${of ? `${of} ` : ""}${fieldLabel(k)} 바꿀 내용`;
  if (k === "image_url") return <ImageField id={of ? `pu-image-${of.replace(/\W+/g, "")}` : "pu-image"} label="제품 이미지" value={String(v ?? "")} onChange={onChange} />;
  if (k === "support")
    return (
      <select className="a-select" aria-label={label} value={String(v ?? "")} onChange={(e) => onChange(e.target.value)}>
        <option value="">미정</option>
        {SUPPORTS.map((o) => <option key={o} value={o}>{SUPPORT_LABEL[o]}</option>)}
      </select>
    );
  if (k === "own_mall_groupbuy")
    return (
      <select className="a-select" aria-label={label} value={String(v ?? "")} onChange={(e) => onChange(e.target.value)}>
        <option value="">미정</option>
        {(Object.keys(OWN_MALL_LABEL) as OwnMall[]).map((o) => <option key={o} value={o}>{OWN_MALL_LABEL[o]}</option>)}
      </select>
    );
  if (MONEY.includes(k) || k === "commission_rate") {
    const money = k !== "commission_rate";
    return (
      <span className="p-unit">
        <input
          className="a-input"
          aria-label={label}
          inputMode="decimal"
          value={v === null || v === undefined || v === "" ? "" : money ? Number(v).toLocaleString("ko-KR") : String(v)}
          onChange={(e) => {
            if (!money) return onChange(e.target.value.replace(/[^\d.]/g, "").slice(0, 6));
            const d = e.target.value.replace(/\D/g, "").slice(0, 10);
            onChange(d ? Number(d) : null);
          }}
        />
        <span>{money ? "원" : "%"}</span>
      </span>
    );
  }
  if (LONG[k])
    return (
      <>
        <textarea className="a-textarea" aria-label={label} rows={k === "extra_note" ? 9 : 4} maxLength={LONG[k]} value={String(v ?? "")} onChange={(e) => onChange(e.target.value)} />
        <span className="a-sub">{String(v ?? "").length}/{LONG[k]}</span>
      </>
    );
  return <input className="a-input p-wide" aria-label={label} maxLength={MAX[k]} value={String(v ?? "")} onChange={(e) => onChange(e.target.value)} />;
}

export function FieldTag({ k }: { k: Key }) {
  const inner = PRICE_KEYS.includes(k);
  return <span className={`p-tag ${inner ? "is-off" : "is-brand"}`}>{inner ? "내부용" : "티오에 공개"}</span>;
}

export function ChecksBox({ checks, onToggle }: { checks: UpdateCheck[]; onToggle: (i: number) => void }) {
  if (checks.length === 0) return null;
  return (
    <section className="a-card a-sec">
      <h2>확인할 점</h2>
      <ul className="pu-checks">
        {checks.map((c, i) => (
          <li key={i}>
            <label className="gb-check">
              <input type="checkbox" checked={c.done} onChange={() => onToggle(i)} />
              <span>{c.field && <b>{fieldLabel(c.field)} </b>}{c.text}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
