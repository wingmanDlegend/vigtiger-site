"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CatalogCell } from "@/components/partners/ui";
import { PRODUCT_FIELDS, type ProductDraft, type UpdateCheck } from "@/lib/partners/model";
import { rejectProductAction } from "../../actions";
import { saveNewProductAction, type UpdateResult } from "../../updates/actions";
import { ChecksBox, Editor, FieldTag } from "@/components/partners/FieldEditor";

/** 새 제품 승인 상세 — 정보 수정 상세와 같은 순서(확인할 점 → 내용 → 보이는 모습 → 처리 단추) */
export default function NewReview({ id, initial, checks: initialChecks, seen, shown }: { id: string; initial: ProductDraft; checks: UpdateCheck[]; seen: string; shown: boolean }) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, unknown>>(initial);
  const [checks, setChecks] = useState(initialChecks);
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<UpdateResult | null>(null);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify([values, checks]) !== JSON.stringify([initial, initialChecks]);
  const toList = (m: string) => router.push(`/to/review?done=${encodeURIComponent(m)}`);

  const save = (approve: boolean) =>
    start(async () => {
      const r = await saveNewProductAction(id, { values, checks, approve, seenProduct: seen });
      if (r.ok && r.finished) return toList(r.message);
      if (r.ok) router.refresh();
      setMsg(r);
    });
  const reject = () =>
    start(async () => {
      const r = await rejectProductAction(id, reason);
      if (r.ok) toList("반려했어요. 노출하지 않아요.");
      else setMsg(r);
    });

  return (
    <>
      <ChecksBox checks={checks} onToggle={(i) => setChecks(checks.map((c, j) => (j === i ? { ...c, done: !c.done } : c)))} />
      <section className="a-card a-sec">
        <h2>제품 정보</h2>
        <div className="pu-rows">
          {PRODUCT_FIELDS.map(({ key, label }) => (
            <div className="pu-row is-new" key={key}>
              <div className="pu-field">
                <b>{label}</b>
                <FieldTag k={key} />
                {checks.some((c) => c.field === key && !c.done) && <span className="p-tag is-new">확인 필요</span>}
              </div>
              <div className="pu-after"><Editor k={key} v={values[key]} onChange={(v) => setValues((o) => ({ ...o, [key]: v }))} /></div>
            </div>
          ))}
        </div>
      </section>
      <section className="a-card a-sec" aria-label="크리에이터에게 보이는 모습">
        <h2>크리에이터에게 보이는 모습</h2>
        <div className="pu-preview">
          <div className="is-after"><p className="pu-cap">{shown ? "승인하면" : "승인해도 노출은 꺼져 있음"}</p><CatalogCell p={values as ProductDraft} serial={null} /></div>
        </div>
      </section>
      <div className="gb-actions pu-bar">
        {!closing ? (
          <>
            <button type="button" className="a-btn" disabled={pending} onClick={() => save(true)}>{pending ? "처리 중…" : shown ? "승인 · 노출 시작" : "승인 (노출은 꺼져 있음)"}</button>
            <button type="button" className="a-btn is-ghost" disabled={pending} onClick={() => setClosing(true)}>반려 · 노출 안 함</button>
            {dirty && <button type="button" className="a-btn is-ghost" disabled={pending} onClick={() => save(false)}>고친 내용 저장</button>}
            <a className="a-btn is-ghost" href="/to/review">변경 없이 리스트로 돌아가기</a>
          </>
        ) : (
          <div className="p-reject">
            <label className="a-label" htmlFor="nr-reason">반려 사유</label>
            <textarea id="nr-reason" className="a-textarea p-short" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
            <div className="a-row">
              <button type="button" className="a-btn is-danger" disabled={pending} onClick={reject}>반려하기</button>
              <button type="button" className="a-btn is-ghost" onClick={() => setClosing(false)}>취소</button>
            </div>
          </div>
        )}
        {msg && (
          <div className={msg.ok ? "a-saved" : "a-error"} role="status">
            {msg.message}
            {msg.errors && <ul>{msg.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
          </div>
        )}
      </div>
    </>
  );
}
