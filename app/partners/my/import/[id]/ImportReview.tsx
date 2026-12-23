"use client";

import { useState, useTransition } from "react";
import { Editor, FieldTag, type Key } from "@/components/partners/FieldEditor";
import { Thumb } from "@/components/partners/ui";
import { PRODUCT_FIELDS, fieldLabel, fieldText, type ProductDraft } from "@/lib/partners/model";
import type { ImportItem, ImportSaved } from "@/lib/partners/proposal/types";
import { saveImportAction, submitImportAction } from "../actions";

type Mode = "new" | "update";
type State = { on: boolean; open: boolean; mode: Mode; values: Record<Mode, ProductDraft> };
const SHOW: Key[] = ["feature", "sponsor", "rental", "list_price", "online_price", "groupbuy_price", "commission_rate", "gift", "extra_note"];

/** 분석 결과 확인 — 제품마다 고치고, 고른 제품만 한 번에 등록·수정 요청 */
export default function ImportReview({ id, items, saved }: { id: string; items: ImportItem[]; saved?: ImportSaved }) {
  const [st, setSt] = useState<Record<string, State>>(() =>
    Object.fromEntries(items.map((i) => [i.key, { on: true, mode: i.existing ? "update" : "new", values: { new: i.fresh, update: i.existing?.merged ?? i.fresh }, ...saved?.picks[i.key], open: false }])),
  );
  const [visible, setVisible] = useState(saved?.visible ?? true);
  const [msg, setMsg] = useState<{ message: string; errors?: string[] } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: string, v: Partial<State>) => setSt((o) => ({ ...o, [k]: { ...o[k], ...v } }));
  const on = items.filter((i) => st[i.key].on);
  const nNew = on.filter((i) => st[i.key].mode === "new").length;
  const label = [nNew ? `새 제품 ${nNew}개 등록` : "", on.length - nNew ? `정보 수정 ${on.length - nNew}개` : ""].filter(Boolean).join(" · ");

  const submit = () =>
    start(async () => {
      setMsg(null);
      setMsg(await submitImportAction(id, on.map((i) => ({ key: i.key, mode: st[i.key].mode, values: st[i.key].values[st[i.key].mode] })), visible));
    });

  // 제안서에 협찬·대여가 없던 새 제품 — 한 번에 정하기
  const ask = items.filter((i) => st[i.key].mode === "new" && i.warnings.some((w) => w.field === "sponsor" || w.field === "rental"));
  const setAll = (k: "sponsor" | "rental", v: boolean) =>
    setSt((o) => ({ ...o, ...Object.fromEntries(ask.map((i) => [i.key, { ...o[i.key], values: { ...o[i.key].values, new: { ...o[i.key].values.new, [k]: v } } }])) }));

  const later = () =>
    start(async () => {
      setMsg(null);
      setMsg(await saveImportAction(id, Object.fromEntries(items.map((i) => [i.key, { on: st[i.key].on, mode: st[i.key].mode, values: st[i.key].values }])), visible));
    });

  return (
    <>
      {ask.length > 0 && (
        <section className="a-card a-sec">
          <h2>협찬·대여를 정해 주세요</h2>
          <p className="a-sub">제안서에 없어 새 제품 {ask.length}개를 &lsquo;불가&rsquo;로 두었어요. 여기서 한 번에 바꾸고, 다른 제품은 아래에서 따로 고칠 수 있어요.</p>
          <div className="p-avail">
            {(["sponsor", "rental"] as const).map((k) => (
              <label className="gb-check" key={k}>
                <input type="checkbox" checked={ask.every((i) => st[i.key].values.new[k])} onChange={(e) => setAll(k, e.target.checked)} /> 모두 {fieldLabel(k)} 가능
              </label>
            ))}
          </div>
        </section>
      )}
      <ul className="pi-items">
        {items.map((i) => {
          const s = st[i.key];
          const v = s.values[s.mode];
          const warns = i.warnings.filter((w) => !(s.mode === "new" && (w.field === "sponsor" || w.field === "rental")));
          return (
            <li key={i.key} className={`a-card a-sec ${s.on ? "" : "is-skip"}`}>
              <div className="pi-head">
                <label className="gb-check">
                  <input type="checkbox" checked={s.on} aria-label={`${v.name} 등록하기`} onChange={(e) => set(i.key, { on: e.target.checked })} />
                </label>
                <Thumb src={v.image_url} />
                <div className="pu-main">
                  <h2>{v.name || "(제품명 없음)"}</h2>
                  {i.existing ? (
                    <span className="pi-mode">
                      <span className="p-tag is-edit">이미 등록된 제품</span> {i.existing.serial}
                      <select className="a-select" aria-label={`${v.name} 처리 방법`} value={s.mode} onChange={(e) => set(i.key, { mode: e.target.value as Mode })}>
                        <option value="update">정보 수정 요청</option>
                        <option value="new">새 제품으로 등록</option>
                      </select>
                    </span>
                  ) : (
                    <span><span className="p-tag is-new">새 제품</span></span>
                  )}
                </div>
                <button type="button" className="a-btn is-ghost" aria-expanded={s.open} onClick={() => set(i.key, { open: !s.open })}>{s.open ? "접기" : "내용 고치기"}</button>
              </div>
              {warns.length > 0 && (
                <div className="pi-warn">
                  <b>확인해 주세요</b>
                  <ul>{warns.map((w, n) => <li key={n}>{w.field ? <b>{fieldLabel(w.field)} </b> : null}{w.text}</li>)}</ul>
                </div>
              )}
              {s.open ? (
                <div className="pu-rows">
                  {PRODUCT_FIELDS.map(({ key, label: l }) => (
                    <div className="pu-row is-new" key={key}>
                      <div className="pu-field"><b>{l}</b><FieldTag k={key} /></div>
                      <div className="pu-after"><Editor k={key} v={v[key]} of={i.key} onChange={(x) => set(i.key, { values: { ...s.values, [s.mode]: { ...v, [key]: x } } })} /></div>
                    </div>
                  ))}
                </div>
              ) : (
                <dl className="pi-sum">
                  {SHOW.map((k) => (
                    <div key={k} className={k === "feature" || k === "extra_note" || k === "gift" ? "is-wide" : ""}>
                      <dt>{fieldLabel(k)}{s.mode === "update" && i.existing && fieldText(k, i.existing.before[k]) !== fieldText(k, v[k]) && <span className="p-tag is-edit">바뀜</span>}</dt>
                      <dd className="p-pre">{fieldText(k, v[k])}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          );
        })}
      </ul>
      {nNew > 0 && (
        <label className="gb-check">
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> 새 제품은 승인되면 크리에이터용 TO 제품 리스트에 보여 주기
        </label>
      )}
      <div className="gb-actions pu-bar">
        <button type="button" className="a-btn" disabled={pending || !on.length} onClick={submit}>{pending ? "요청 중…" : on.length ? `${label} 요청` : "등록할 제품을 골라 주세요"}</button>
        <button type="button" className="a-btn is-ghost" disabled={pending} onClick={later}>저장하고 나중에 요청</button>
        <a className="a-btn is-ghost" href="/my">저장하지 않고 돌아가기</a>
        {msg && (
          <div className="a-error" role="alert">
            {msg.message}
            {msg.errors && <ul>{msg.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
          </div>
        )}
      </div>
    </>
  );
}
