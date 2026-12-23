"use client";

import { PRODUCT_FIELDS, type ProductDraft, type UpdateCheck } from "@/lib/partners/model";

/** 확인할 점 입력 — 항목을 고르면, 확인 표시 전에는 그 항목을 반영할 수 없음 */
export default function ChecksEditor({ checks, onChange }: { checks: UpdateCheck[]; onChange: (c: UpdateCheck[]) => void }) {
  const set = (i: number, c: Partial<UpdateCheck>) => onChange(checks.map((x, j) => (j === i ? { ...x, ...c } : x)));
  return (
    <div className="gb-field">
      <span className="a-label">확인할 점</span>
      {checks.map((c, i) => (
        <div className="pu-check-edit" key={i}>
          <select className="a-select" aria-label={`확인할 점 ${i + 1} 관련 항목`} value={c.field ?? ""} onChange={(e) => set(i, { field: (e.target.value || undefined) as keyof ProductDraft | undefined })}>
            <option value="">제품 전체</option>
            {PRODUCT_FIELDS.map((f) => (
              <option key={f.key} value={f.key}>{f.label}</option>
            ))}
          </select>
          <input className="a-input" aria-label={`확인할 점 ${i + 1}`} value={c.text} maxLength={300} onChange={(e) => set(i, { text: e.target.value })} placeholder="예: 수수료율을 브랜드에 확인" />
          <button type="button" className="p-link" aria-label={`확인할 점 ${i + 1} 지우기`} onClick={() => onChange(checks.filter((_, j) => j !== i))}>지우기</button>
        </div>
      ))}
      {checks.length < 12 && (
        <div>
          <button type="button" className="a-btn is-ghost" onClick={() => onChange([...checks, { text: "", done: false }])}>+ 확인할 점 추가</button>
        </div>
      )}
    </div>
  );
}
