"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CatalogCell } from "@/components/partners/ui";
import { PRODUCT_FIELDS, fieldText, type ProductDraft, type ProductUpdate, type UpdateCheck } from "@/lib/partners/model";
import { ChecksBox, Editor, FieldTag, type Key } from "@/components/partners/FieldEditor";
import { dismissUpdateAction, saveUpdateAction, type UpdateResult } from "../actions";

export default function UpdateReview({ update, before, productUpdatedAt, serial, live }: { update: ProductUpdate; before: ProductDraft; productUpdatedAt: string; serial: string | null; live: boolean }) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, unknown>>(update.changes);
  const [checks, setChecks] = useState<UpdateCheck[]>(update.checks);
  const isOpen = (k: string, cs = checks) => cs.some((c) => c.field === k && !c.done);
  const [picked, setPicked] = useState<string[]>(() => Object.keys(update.changes).filter((k) => !isOpen(k, update.checks)));
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<UpdateResult | null>(null);
  const [pending, start] = useTransition();
  const rows = PRODUCT_FIELDS.filter((f) => f.key in values);
  const apply = picked.filter((k) => k in values && !isOpen(k));

  // 승인하면 크리에이터에게 보일 모습 (고른 항목만 얹음)
  const after = { ...before, ...Object.fromEntries(apply.map((k) => [k, values[k]])) } as ProductDraft;
  const publicChange = (["name", "feature", "image_url", "product_url", "note", "support", "support_note", "section"] as Key[]).some((k) => (after[k] ?? "") !== (before[k] ?? ""));
  const partial = apply.length < rows.length;
  // 값이나 확인 표시를 고쳤을 때만 저장 버튼을 보여 줌 (승인은 하지 않음)
  const dirty = JSON.stringify([values, checks]) !== JSON.stringify([update.changes, update.checks]);

  const run = (fn: () => Promise<UpdateResult>) =>
    start(async () => {
      const r = await fn();
      // 다 끝나면 목록으로, 일부만 승인했으면 이 화면에 남음
      if (r.ok && r.finished) return router.push(`/to/review?done=${encodeURIComponent(r.message)}`);
      if (r.ok) router.refresh();
      setMsg(r);
    });
  const save = (keys: string[]) => run(() => saveUpdateAction(update.id, { values, checks, apply: keys, seenUpdate: update.updated_at, seenProduct: productUpdatedAt }));
  const toggleCheck = (i: number) => {
    const next = checks.map((c, j) => (j === i ? { ...c, done: !c.done } : c));
    setChecks(next);
    const f = checks[i].field;
    if (f) setPicked((p) => (isOpen(f, next) ? p.filter((x) => x !== f) : [...new Set([...p, f])]));
  };

  return (
    <>
      <ChecksBox checks={checks} onToggle={toggleCheck} />
      <section className="a-card a-sec">
        <h2>바꿀 내용</h2>
        <div className="pu-rows">
          {rows.map(({ key, label }) => {
            const blocked = isOpen(key);
            return (
              <div className={`pu-row ${apply.includes(key) ? "is-on" : ""}`} key={key}>
                <div className="pu-field">
                  <label className="gb-check">
                    <input type="checkbox" disabled={blocked} checked={apply.includes(key)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, key] : p.filter((x) => x !== key)))} />
                    <b>{label}</b>
                  </label>
                  <FieldTag k={key} />
                  {blocked && <span className="p-tag is-new">확인 필요</span>}
                </div>
                <div className="pu-before">
                  <span className="a-label">지금</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {key === "image_url" && before.image_url ? <img className="p-diff-img" src={before.image_url} alt="" /> : <span className="p-pre p-break">{fieldText(key, before[key])}</span>}
                </div>
                <div className="pu-after">
                  <span className="a-label">바꿀 내용</span>
                  <Editor k={key} v={values[key]} onChange={(v) => setValues((o) => ({ ...o, [key]: v }))} />
                </div>
              </div>
            );
          })}
          {rows.length === 0 && <p className="a-sub">남은 항목이 없어요.</p>}
        </div>
        {rows.length < PRODUCT_FIELDS.length && (
          <select
            className="a-select pu-add"
            aria-label="고칠 항목 추가"
            value=""
            onChange={(e) => {
              const k = e.target.value as Key;
              if (!k) return;
              setValues((o) => ({ ...o, [k]: before[k] }));
              setPicked((p) => [...p, k]);
            }}
          >
            <option value="">+ 고칠 항목 추가</option>
            {PRODUCT_FIELDS.filter((f) => !(f.key in values)).map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
        )}
      </section>
      <section className="a-card a-sec" aria-label="크리에이터에게 보이는 모습">
        <h2>크리에이터에게 보이는 모습</h2>
        {publicChange ? (
          <div className="pu-preview">
            <div><p className="pu-cap">{live ? "지금 노출 중" : "지금 정보 (노출 안 함)"}</p><CatalogCell p={before} serial={serial} /></div>
            <div className="is-after"><p className="pu-cap">승인하면</p><CatalogCell p={after} serial={serial} /></div>
          </div>
        ) : (
          <p>{apply.length ? "공개 화면은 그대로예요. 내부용 정보만 바뀌어요." : "승인할 항목을 고르면 바뀔 모습이 보여요."}</p>
        )}
      </section>
      <div className="gb-actions pu-bar">
        {!closing ? (
          <>
            <button type="button" className="a-btn" disabled={pending || apply.length === 0} onClick={() => save(apply)}>{pending ? "처리 중…" : partial ? `고른 ${apply.length}개만 승인` : live && publicChange ? "승인 · 새 정보로 노출" : "승인 · 정보 바꾸기"}</button>
            <button type="button" className="a-btn is-ghost" disabled={pending} onClick={() => setClosing(true)}>{update.applied.length ? "나머지 반려" : live ? "반려 · 기존 정보 계속 노출" : "반려 · 기존 정보 유지"}</button>
            {dirty && <button type="button" className="a-btn is-ghost" disabled={pending} onClick={() => save([])}>고친 내용 저장</button>}
            <a className="a-btn is-ghost" href="/to/review">변경 없이 리스트로 돌아가기</a>
          </>
        ) : (
          <div className="p-reject">
            <label className="a-label" htmlFor="pu-reason">반려 사유</label>
            <textarea id="pu-reason" className="a-textarea p-short" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
            <div className="a-row">
              <button type="button" className="a-btn is-danger" disabled={pending} onClick={() => run(() => dismissUpdateAction(update.id, reason, update.updated_at))}>반려하기</button>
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
