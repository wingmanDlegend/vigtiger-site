"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelRequestAction, deleteProductAction, requestDraftsAction } from "./actions";

export default function RowActions({ id, name, live, hasRequest, draft }: { id: string; name: string; live: boolean; hasRequest: boolean; draft?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    start(async () => {
      const r = await fn();
      setMsg(r.message);
      setAsking(false);
      router.refresh();
    });

  if (asking) {
    return (
      <span className="p-confirm" role="group" aria-label={`${name} 삭제 확인`}>
        <span>{draft ? "저장한 제품을 지울까요?" : live ? "삭제 승인을 요청할까요?" : "승인 요청을 취소하고 지울까요?"}</span>
        <button type="button" className="a-btn is-danger" disabled={pending} onClick={() => run(() => deleteProductAction(id))}>
          {live ? "삭제 승인 요청" : "지우기"}
        </button>
        <button type="button" className="a-btn is-ghost" onClick={() => setAsking(false)}>아니요</button>
      </span>
    );
  }
  return (
    <span className="p-actions">
      {draft && <button type="button" className="a-btn p-sm" disabled={pending} aria-label={`${name} 담당자 승인 요청`} onClick={() => run(() => requestDraftsAction(id))}>승인 요청</button>}
      <a className="a-btn is-ghost p-sm" href={`/my/${id}`}>수정</a>
      {hasRequest ? (
        <button type="button" className="a-btn is-ghost p-sm" disabled={pending} onClick={() => run(() => cancelRequestAction(id))}>요청 취소</button>
      ) : (
        <button type="button" className="a-btn is-danger-ghost p-sm" onClick={() => setAsking(true)}>삭제</button>
      )}
      {msg && <span className="a-sub" role="status">{msg}</span>}
    </span>
  );
}
