"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { SUBSCRIBED } from "@/components/InsightSubscribe";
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
        <h1>구독이 시작되었습니다</h1>
        <p>
          <b>{email}</b>로 평일 오전마다 업계 동향과 Hot Contents를 보내 드립니다.
        </p>
        <Link className="btn btn-accent" href="/insights">오늘의 인사이트 보기</Link>
      </div>
    ) : (
      <div className="isub-result" role="status">
        <h1>수신거부가 완료되었습니다</h1>
        <p>
          <b>{email}</b>로는 더 이상 인사이트 메일이 발송되지 않습니다. 인사이트 페이지에서 언제든 다시 구독하실 수 있습니다.
        </p>
        <Link className="btn btn-outline" href="/insights">인사이트 페이지로</Link>
      </div>
    );

  return (
    <div className="isub-result">
      <h1>{isConfirm ? "구독을 시작하시겠습니까?" : "인사이트 메일 수신을 중단하시겠습니까?"}</h1>
      <p>
        <b>{email}</b>
        {isConfirm ? "로 평일 오전마다 업계 동향과 Hot Contents를 보내 드립니다." : "로 발송되는 인사이트 메일을 중단합니다. 언제든 다시 구독하실 수 있습니다."}
      </p>
      <button
        type="button"
        className={`btn ${isConfirm ? "btn-accent" : "btn-outline"}`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = isConfirm ? await confirmAction(token) : await unsubscribeAction(token);
            if (r.ok) {
              // 이 브라우저의 구독 표시도 맞춤 (수신거부하면 신청 칸이 다시 보이게)
              try {
                if (isConfirm) window.localStorage.setItem(SUBSCRIBED, "1");
                else window.localStorage.removeItem(SUBSCRIBED);
              } catch {}
            }
            setDone(r.ok);
          })
        }
      >
        {pending ? "처리 중…" : isConfirm ? "구독 시작하기" : "수신거부"}
      </button>
      {done === false && (
        <p className="isub-error" role="alert">
          처리하지 못했습니다. 잠시 후 다시 시도하시거나 cs@vigtiger.com으로 알려 주십시오.
        </p>
      )}
    </div>
  );
}
