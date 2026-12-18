"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { topickDeleteAction, topickRepushAction, topickSyncAction, topickUnsubscribeAction } from "./topickActions";

type Msg = { ok: boolean; message: string } | null;
const CUT = { ok: false, message: "서버 응답이 끊겼어요. 새로 고쳐 확인해 주세요." };

/** 스티비와 지금 맞추기 */
export function TopickSync({ disabled }: { disabled: boolean }) {
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="nl-sync">
      <button
        type="button"
        className="a-btn is-ghost"
        disabled={disabled || pending}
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

/** 수신자 한 줄의 관리 버튼 */
export function TopickRowActions({ id, email, status, stibeeError, canPush }: { id: string; email: string; status: string; stibeeError: boolean; canPush: boolean }) {
  const [ask, setAsk] = useState<null | "unsub" | "delete">(null);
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
  return (
    <div className="tm-acts">
      {!ask && (
        <div className="tm-act-row">
          {stibeeError && canPush && status !== "pending" && (
            <button type="button" className="a-btn is-ghost tm-act" disabled={pending} onClick={() => run(() => topickRepushAction(id))}>
              {pending ? "반영하는 중…" : "스티비에 다시 반영"}
            </button>
          )}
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
              <><b>{email}</b>을(를) 수신거부로 바꿀까요? 스티비 주소록에도 수신거부로 반영돼 다음 티오픽부터 메일이 가지 않아요.</>
            ) : (
              <><b>{email}</b> 정보를 지울까요? 스티비 주소록에서도 완전히 지워지고 되돌릴 수 없어요.</>
            )}
          </p>
          <div className="a-row">
            <button
              type="button"
              className={`a-btn ${ask === "delete" ? "is-danger" : ""}`}
              disabled={pending}
              onClick={() => run(() => (ask === "unsub" ? topickUnsubscribeAction(id) : topickDeleteAction(id)))}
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
