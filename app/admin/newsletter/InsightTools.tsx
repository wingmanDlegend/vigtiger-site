"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteSubAction, sendNowAction, testSendAction, unsubscribeSubAction } from "./insightActions";

type Msg = { ok: boolean; message: string } | null;
const CUT = { ok: false, message: "서버 응답이 끊겼어요. 새로 고쳐 확인해 주세요." };

/** 상단 도구: 테스트 발송 · 지금 보내기 */
export function SubTools({ latestDate, todayHasPosts, defaultEmail }: { latestDate: string | null; todayHasPosts: boolean; defaultEmail: string }) {
  const [email, setEmail] = useState(defaultEmail);
  const [msg, setMsg] = useState<Msg>(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState<"" | "test" | "now">("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (kind: "test" | "now") => {
    setMsg(null);
    setBusy(kind);
    setAsk(false);
    start(async () => {
      try {
        setMsg(kind === "test" ? await testSendAction(email, latestDate ?? "") : await sendNowAction());
      } catch {
        setMsg(CUT);
      }
      setBusy("");
      router.refresh();
    });
  };
  return (
    <div className="isa-tools">
      <div className="isa-tool">
        <h3>테스트 메일 보내기</h3>
        <p className="a-sub">{latestDate ? `가장 최근 게시일(${latestDate}) 메일을 한 통 보내 봐요. 발송 기록에는 남지 않아요.` : "아직 게시된 글이 없어요."}</p>
        <div className="tm-inline">
          <input className="a-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="받을 이메일 주소" aria-label="테스트 메일 받을 주소" />
          <button type="button" className="a-btn is-ghost" disabled={pending || !latestDate || !email.trim()} onClick={() => go("test")}>
            {busy === "test" ? "보내는 중…" : "테스트 보내기"}
          </button>
        </div>
      </div>
      <div className="isa-tool">
        <h3>오늘 메일 지금 보내기</h3>
        <p className="a-sub">평일 09:47·10:17에 자동으로 보내요. 자동 발송이 안 됐을 때만 쓰세요. 이미 받은 사람에게는 다시 보내지 않아요.</p>
        {!ask ? (
          <button type="button" className="a-btn is-ghost" disabled={pending || !todayHasPosts} onClick={() => setAsk(true)}>
            {busy === "now" ? "보내는 중… (몇 분 걸릴 수 있어요)" : todayHasPosts ? "지금 보내기" : "오늘 게시된 글이 없어요"}
          </button>
        ) : (
          <div className="tm-confirm" role="group" aria-label="지금 보내기 확인">
            <p><b>오늘 메일을 아직 못 받은 구독자에게 지금 보낼까요?</b> 보낸 메일은 되돌릴 수 없어요.</p>
            <div className="a-row">
              <button type="button" className="a-btn" onClick={() => go("now")}>지금 보내기</button>
              <button type="button" className="a-btn is-ghost" onClick={() => setAsk(false)}>그대로 두기</button>
            </div>
          </div>
        )}
      </div>
      {msg && <p className={msg.ok ? "a-saved" : "a-error"} role={msg.ok ? "status" : "alert"}>{msg.message}</p>}
    </div>
  );
}

/** 구독자 한 줄의 관리 버튼 */
export function SubRowActions({ id, email, status }: { id: string; email: string; status: string }) {
  const [ask, setAsk] = useState<null | "unsub" | "delete">(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (kind: "unsub" | "delete") =>
    start(async () => {
      try {
        const r = kind === "unsub" ? await unsubscribeSubAction(id) : await deleteSubAction(id);
        setMsg(r);
        if (r.ok) setAsk(null);
      } catch {
        setMsg(CUT);
      }
      router.refresh();
    });
  return (
    <div className="tm-acts">
      {!ask && (
        <div className="tm-act-row">
          {status === "active" && (
            <button type="button" className="a-btn is-ghost tm-act" onClick={() => setAsk("unsub")}>수신거부 처리</button>
          )}
          <button type="button" className="a-btn is-danger-ghost tm-act" onClick={() => setAsk("delete")}>삭제</button>
        </div>
      )}
      {ask && (
        <div className={`tm-confirm ${ask === "delete" ? "is-danger" : ""}`} role="group">
          <p>
            {ask === "unsub" ? (
              <><b>{email}</b>을(를) 수신거부로 바꿀까요? 내일부터 메일이 가지 않아요.</>
            ) : (
              <><b>{email}</b> 정보를 지울까요? 발송 기록도 함께 지워지고 되돌릴 수 없어요.</>
            )}
          </p>
          <div className="a-row">
            <button type="button" className={`a-btn ${ask === "delete" ? "is-danger" : ""}`} disabled={pending} onClick={() => run(ask)}>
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
