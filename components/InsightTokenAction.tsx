"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { confirmAction, unsubscribeAction } from "@/app/[lang]/insights/subscribe/actions";

// 메일 속 링크로 들어온 구독 확인·수신거부 화면의 버튼
// (메일 보안 프로그램이 링크를 미리 열어 보기만 해도 처리되지 않도록, 사람이 버튼을 눌러야 처리)
export default function InsightTokenAction({ kind, token, email }: { kind: "confirm" | "unsubscribe"; token: string; email: string }) {
  const [done, setDone] = useState<null | boolean>(null);
  const [pending, start] = useTransition();
  const isConfirm = kind === "confirm";

  if (done === true)
    return isConfirm ? (
      <div className="isub-result" role="status">
        <h1>구독이 시작됐어요</h1>
        <p>
          <b>{email}</b>로 평일 아침마다 업계 동향과 Hot Contents를 보내 드릴게요. 첫 메일은 다음 평일 아침에 도착해요.
        </p>
        <Link className="btn btn-accent" href="/insights">오늘의 인사이트 보기</Link>
      </div>
    ) : (
      <div className="isub-result" role="status">
        <h1>수신거부했어요</h1>
        <p>
          <b>{email}</b>로는 더 이상 인사이트 메일을 보내지 않아요. 다시 받고 싶으면 인사이트 페이지에서 언제든 구독할 수 있어요.
        </p>
        <Link className="btn btn-outline" href="/insights">인사이트 페이지로</Link>
      </div>
    );

  return (
    <div className="isub-result">
      <h1>{isConfirm ? "구독을 시작할까요?" : "인사이트 메일을 그만 받을까요?"}</h1>
      <p>
        <b>{email}</b>
        {isConfirm ? "로 평일 아침마다 업계 동향과 Hot Contents를 보내 드려요." : "로 보내는 인사이트 메일을 멈춰요. 언제든 다시 구독할 수 있어요."}
      </p>
      <button
        type="button"
        className={`btn ${isConfirm ? "btn-accent" : "btn-outline"}`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = isConfirm ? await confirmAction(token) : await unsubscribeAction(token);
            setDone(r.ok);
          })
        }
      >
        {pending ? "처리하는 중…" : isConfirm ? "구독 시작하기" : "수신거부"}
      </button>
      {done === false && (
        <p className="isub-error" role="alert">
          처리하지 못했어요. 잠시 뒤 다시 시도하거나 cs@vigtiger.com으로 알려 주세요.
        </p>
      )}
    </div>
  );
}
