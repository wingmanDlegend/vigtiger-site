"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  topickAddBulkAction,
  topickAddOneAction,
  topickDeleteAction,
  topickRepushAction,
  topickSyncAction,
  topickUnsubscribeAction,
  topickUpdateAction,
} from "./topickActions";

type Msg = { ok: boolean; message: string } | null;
const CUT = { ok: false, message: "서버 응답이 끊겼어요. 새로 고쳐 확인해 주세요." };

function FromSelect({ value, onChange, options, id }: { value: string; onChange: (v: string) => void; options: readonly string[]; id: string }) {
  return (
    <select id={id} className="a-input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">고르지 않음</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

/** 수신자 추가: 한 명 / 여러 명 붙여넣기 */
export function TopickAdd({ fromOptions }: { fromOptions: readonly string[] }) {
  const [mode, setMode] = useState<"one" | "bulk">("one");
  const [one, setOne] = useState({ email: "", channel: "", channelUrl: "" });
  const [text, setText] = useState("");
  const [from, setFrom] = useState("");
  const [memo, setMemo] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).length;
  const submit = () =>
    start(async () => {
      setMsg(null);
      try {
        const r =
          mode === "one"
            ? await topickAddOneAction({ ...one, collectedFrom: from, memo })
            : await topickAddBulkAction({ text, collectedFrom: from, memo });
        setMsg(r);
        if (r.ok) {
          setOne({ email: "", channel: "", channelUrl: "" });
          setText("");
        }
      } catch {
        setMsg(CUT);
      }
      router.refresh();
    });
  return (
    <div className="nl-add">
      <div className="nl-seg" role="tablist" aria-label="추가 방법">
        <button type="button" role="tab" aria-selected={mode === "one"} className={mode === "one" ? "is-on" : ""} onClick={() => setMode("one")}>한 명 추가</button>
        <button type="button" role="tab" aria-selected={mode === "bulk"} className={mode === "bulk" ? "is-on" : ""} onClick={() => setMode("bulk")}>여러 명 붙여넣기</button>
      </div>
      {mode === "one" ? (
        <div className="nl-grid">
          <label>
            <span>이메일 <b className="nl-req">필수</b></span>
            <input className="a-input" type="email" value={one.email} onChange={(e) => setOne({ ...one, email: e.target.value })} placeholder="contact@channel.com" />
          </label>
          <label>
            <span>채널명</span>
            <input className="a-input" value={one.channel} onChange={(e) => setOne({ ...one, channel: e.target.value })} placeholder="채널 이름" />
          </label>
          <label className="nl-wide">
            <span>채널 주소</span>
            <input className="a-input" value={one.channelUrl} onChange={(e) => setOne({ ...one, channelUrl: e.target.value })} placeholder="https://www.youtube.com/@channel" />
          </label>
        </div>
      ) : (
        <label className="nl-bulk">
          <span>
            한 줄에 한 명씩 붙여 넣으세요. <b>이메일, 채널명, 채널 주소</b> 순서이고 이메일만 있어도 돼요. 스프레드시트에서 세 칸을 복사해 붙여 넣어도 돼요.
          </span>
          <textarea className="a-input" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={"contact@channel.com, 채널 이름, https://www.youtube.com/@channel\nbiz@other.com"} />
          <small className="a-sub">{lines ? `${lines}줄` : ""}</small>
        </label>
      )}
      <div className="nl-grid">
        <label>
          <span>주소를 찾은 곳</span>
          <FromSelect id="nl-from" value={from} onChange={setFrom} options={fromOptions} />
        </label>
        <label>
          <span>메모</span>
          <input className="a-input" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 12월 리빙 카테고리 조사" />
        </label>
      </div>
      <div className="a-row">
        <button type="button" className="a-btn" disabled={pending || (mode === "one" ? !one.email.trim() : !lines)} onClick={submit}>
          {pending ? "추가하는 중…" : mode === "one" ? "추가하기" : `${lines || ""}줄 추가하기`}
        </button>
        <span className="a-sub">추가하면 스티비 주소록에도 바로 들어가요. 수신거부한 주소는 다시 넣지 않아요.</span>
      </div>
      {msg && <p className={msg.ok ? "a-saved" : "a-error"} role={msg.ok ? "status" : "alert"}>{msg.message}</p>}
    </div>
  );
}

/** 스티비와 지금 맞추기 */
export function TopickSync() {
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="nl-sync">
      <button
        type="button"
        className="a-btn is-ghost"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg(null);
            try {
              setMsg(await topickSyncAction());
            } catch {
              setMsg(CUT);
            }
            router.refresh();
          })
        }
      >
        {pending ? "스티비와 맞추는 중…" : "스티비와 지금 맞추기"}
      </button>
      {msg && <p className={msg.ok ? "a-saved" : "a-error"} role={msg.ok ? "status" : "alert"}>{msg.message}</p>}
    </div>
  );
}

type Row = { id: string; email: string; status: string; channel: string; channelUrl: string; collectedFrom: string; memo: string };

/** 수신자 한 줄의 관리 버튼 */
export function TopickRowActions({ row, needsPush, canPush, fromOptions }: { row: Row; needsPush: boolean; canPush: boolean; fromOptions: readonly string[] }) {
  const [ask, setAsk] = useState<null | "unsub" | "delete" | "edit">(null);
  const [f, setF] = useState({ channel: row.channel, channelUrl: row.channelUrl, collectedFrom: row.collectedFrom, memo: row.memo });
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    start(async () => {
      try {
        const r = await fn();
        setMsg(r);
        if (r.ok) setAsk(null);
      } catch {
        setMsg(CUT);
      }
      router.refresh();
    });
  const active = row.status === "active";
  return (
    <div className="tm-acts">
      {!ask && (
        <div className="tm-act-row">
          {needsPush && canPush && (
            <button type="button" className="a-btn is-ghost tm-act" disabled={pending} onClick={() => run(() => topickRepushAction(row.id))}>
              {pending ? "반영하는 중…" : "스티비에 다시 반영"}
            </button>
          )}
          {active && <button type="button" className="a-btn is-ghost tm-act" onClick={() => setAsk("edit")}>정보 수정</button>}
          {active && <button type="button" className="a-btn is-ghost tm-act" onClick={() => setAsk("unsub")}>수신거부 처리</button>}
          {active && <button type="button" className="a-btn is-danger-ghost tm-act" onClick={() => setAsk("delete")}>삭제</button>}
        </div>
      )}
      {ask === "edit" && (
        <div className="tm-confirm nl-edit" role="group" aria-label={`${row.email} 정보 수정`}>
          <label><span>채널명</span><input className="a-input" value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })} /></label>
          <label><span>채널 주소</span><input className="a-input" value={f.channelUrl} onChange={(e) => setF({ ...f, channelUrl: e.target.value })} placeholder="https://" /></label>
          <label><span>주소를 찾은 곳</span><FromSelect id={`nl-from-${row.id}`} value={f.collectedFrom} onChange={(v) => setF({ ...f, collectedFrom: v })} options={fromOptions} /></label>
          <label><span>메모</span><input className="a-input" value={f.memo} onChange={(e) => setF({ ...f, memo: e.target.value })} /></label>
          <div className="a-row">
            <button type="button" className="a-btn" disabled={pending} onClick={() => run(() => topickUpdateAction(row.id, f))}>{pending ? "저장하는 중…" : "저장"}</button>
            <button type="button" className="a-btn is-ghost" onClick={() => setAsk(null)}>취소</button>
          </div>
        </div>
      )}
      {(ask === "unsub" || ask === "delete") && (
        <div className={`tm-confirm ${ask === "delete" ? "is-danger" : ""}`} role="group">
          <p>
            {ask === "unsub" ? (
              <><b>{row.email}</b>을(를) 수신거부로 바꿀까요? 스티비에도 수신거부로 반영되고, 나중에 다시 모아도 넣지 않아요.</>
            ) : (
              <><b>{row.email}</b>을(를) 잘못 넣었나요? 목록과 스티비 주소록에서 지워요. 받지 않겠다고 한 주소라면 삭제 대신 <b>수신거부 처리</b>를 해 주세요.</>
            )}
          </p>
          <div className="a-row">
            <button
              type="button"
              className={`a-btn ${ask === "delete" ? "is-danger" : ""}`}
              disabled={pending}
              onClick={() => run(() => (ask === "unsub" ? topickUnsubscribeAction(row.id) : topickDeleteAction(row.id)))}
            >
              {pending ? "처리하는 중…" : ask === "unsub" ? "수신거부로 바꾸기" : "삭제"}
            </button>
            <button type="button" className="a-btn is-ghost" onClick={() => setAsk(null)}>그대로 두기</button>
          </div>
        </div>
      )}
      {msg && !msg.ok && <p className="a-error" role="alert">{msg.message}</p>}
    </div>
  );
}
