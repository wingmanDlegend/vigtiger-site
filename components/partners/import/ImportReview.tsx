"use client";

import { useState, useTransition } from "react";
import { Editor, FieldTag, type Key } from "@/components/partners/FieldEditor";
import { Thumb } from "@/components/partners/ui";
import { SUPPORTS, SUPPORT_LABEL, SUPPORT_NOTE_MAX, hasSupportNote, PRODUCT_FIELDS, fieldLabel, fieldText, type ProductDraft } from "@/lib/partners/model";
import type { Fail, ImportItem, ImportSaved, PickInput } from "@/lib/partners/proposal/types";

type Mode = "new" | "update";
type State = { on: boolean; open: boolean; mode: Mode; values: Record<Mode, ProductDraft> };
const SHOW: Key[] = ["feature", "support", "support_note", "list_price", "online_price", "groupbuy_price", "commission_rate", "gift", "extra_note"];

/** 분석 결과 확인 — 제품마다 고치고, 고른 제품만 한 번에 등록·수정 요청 */
type Props = {
  submit: (picks: PickInput[], visible: boolean, later: boolean) => Promise<Fail>;
  back: string;
  items: ImportItem[];
  saved?: ImportSaved;
  /** 관리 사이트: 저장은 고르고 고친 상태를 그대로 남김 (제품 목록에는 넣지 않음) */
  save?: (picks: ImportSaved["picks"], visible: boolean) => Promise<Fail>;
  /** 제품 관리에서 올림: 승인 없이 바로 반영 */
  direct?: boolean;
};
export default function ImportReview({ submit: send, back, items, saved, save, direct }: Props) {
  const [st, setSt] = useState<Record<string, State>>(() =>
    Object.fromEntries(items.map((i) => [i.key, { on: true, mode: i.existing ? "update" : "new", values: { new: i.fresh, update: i.existing?.merged ?? i.fresh }, ...saved?.picks[i.key], open: false }])),
  );
  const [visible, setVisible] = useState(saved?.visible ?? true);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState<{ message: string; errors?: string[] } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: string, v: Partial<State>) => {
    setSure(false);
    setSt((o) => ({ ...o, [k]: { ...o[k], ...v } }));
  };
  const warnsOf = (i: ImportItem) => i.warnings.filter((w) => !(st[i.key].mode === "new" && w.field === "support"));
  const on = items.filter((i) => st[i.key].on);
  const nNew = on.filter((i) => st[i.key].mode === "new").length;
  const label = [nNew ? `새 제품 ${nNew}개` : "", on.length - nNew ? `정보 수정 ${on.length - nNew}개` : ""].filter(Boolean).join(" · ");

  // 바로 반영하면 승인 단계가 없으니, 확인할 점이 남아 있으면 한 번 더 물어봄
  const unsure = direct ? on.filter((i) => warnsOf(i).length || (st[i.key].mode === "new" && !st[i.key].values.new.support)).length : 0;

  const submit = (later: boolean) => {
    if (!later && unsure && !sure) return setSure(true);
    start(async () => {
      setMsg(null);
      if (later && save) return setMsg(await save(Object.fromEntries(items.map((i) => [i.key, { on: st[i.key].on, mode: st[i.key].mode, values: st[i.key].values }])), visible));
      setMsg(await send(on.map((i) => ({ key: i.key, mode: st[i.key].mode, values: st[i.key].values[st[i.key].mode] })), visible, later));
    });
  };

  // 제안서에 제품 지원 방식이 없던 새 제품 — 한 번에 정하기
  const ask = items.filter((i) => st[i.key].mode === "new" && i.warnings.some((w) => w.field === "support"));
  const setAll = (patch: Partial<Pick<ProductDraft, "support" | "support_note">>) =>
    setSt((o) => ({ ...o, ...Object.fromEntries(ask.map((i) => [i.key, { ...o[i.key], values: { ...o[i.key].values, new: { ...o[i.key].values.new, ...patch } } }])) }));

  return (
    <>
      {ask.length > 0 && (
        <section className="a-card a-sec">
          <h2>제품 지원 방식을 정해 주세요</h2>
          <p className="a-sub">제안서에 없어 새 제품 {ask.length}개를 비워 두었어요. 여기서 고르면 한 번에 들어가고, 제품마다 아래에서 따로 고칠 수 있어요.</p>
          <div className="p-avail">
            {SUPPORTS.map((o) => (
              <label className="gb-check" key={o}>
                <input type="radio" name="pi-support" checked={ask.every((i) => st[i.key].values.new.support === o)} onChange={() => setAll({ support: o })} /> {SUPPORT_LABEL[o]}
              </label>
            ))}
            {ask.every((i) => hasSupportNote(st[i.key].values.new.support)) && (
              <input className="a-input p-cond" aria-label="지원 조건" value={st[ask[0].key].values.new.support_note} maxLength={SUPPORT_NOTE_MAX} onChange={(e) => setAll({ support_note: e.target.value })} placeholder="지원 조건 (예: 영상 2차 활용 동의 시)" />
            )}
          </div>
        </section>
      )}
      <ul className="pi-items">
        {items.map((i) => {
          const s = st[i.key];
          const v = s.values[s.mode];
          const warns = warnsOf(i);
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
                        <option value="update">정보 수정</option>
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
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> {direct ? "새 제품을" : "새 제품은 승인되면"} 크리에이터용 TO 제품 리스트에 보여 주기
        </label>
      )}
      <div className="gb-actions pu-bar">
        {sure && unsure > 0 && <p className="a-note" role="alert">확인할 점이 있거나 제품 지원 방식이 비어 있는 제품이 {unsure}개 있어요. 그대로 반영할까요?</p>}
        <button type="button" className="a-btn" disabled={pending || !on.length} onClick={() => submit(false)}>{pending ? direct ? "반영하는 중…" : save ? "올리는 중…" : "요청 중…" : on.length ? direct ? sure && unsure ? "네, 바로 반영하기" : `${label} 바로 반영하기` : save ? `${label} 승인 대기에 올리기` : `${label} 담당자 승인 요청` : "제품을 골라 주세요"}</button>
        <button type="button" className="a-btn is-ghost" disabled={pending || (!save && !on.length)} onClick={() => submit(true)}>저장만 하기</button>
        <a className="a-btn is-ghost" href={back}>저장하지 않고 돌아가기</a>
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
