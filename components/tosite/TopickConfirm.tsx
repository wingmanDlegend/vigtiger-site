"use client";

import { useState, useTransition } from "react";
import { confirmTopickAction } from "@/app/tosite/topick/actions";

// 메일 속 확인 링크로 들어온 화면의 버튼 (메일 보안 프로그램이 링크를 미리 열어도 처리되지 않게, 사람이 눌러야 처리)
export default function TopickConfirm({ token, email }: { token: string; email: string }) {
  const [done, setDone] = useState<null | boolean>(null);
  const [pending, start] = useTransition();
  if (done === true)
    return (
      <div className="isub-result" role="status">
        <h1>티오픽 메일을 받아요</h1>
        <p>
          <b>{email}</b>로 매월 2주차·4주차 화요일에 추천 제품을 보내 드릴게요.
        </p>
        <a className="btn btn-dark" href="/products">지금 제품 둘러보기</a>
      </div>
    );
  return (
    <div className="isub-result">
      <h1>티오픽 메일을 받을까요?</h1>
      <p>
        <b>{email}</b>로 매월 2주차·4주차 화요일에 지금 써 보기 좋은 티오 제품을 골라 보내 드려요.
      </p>
      <button type="button" className="btn btn-dark" disabled={pending} onClick={() => start(async () => setDone((await confirmTopickAction(token)).ok))}>
        {pending ? "처리하는 중…" : "메일 받기 시작"}
      </button>
      {done === false && (
        <p className="isub-error" role="alert">
          처리하지 못했어요. 잠시 뒤 다시 시도하거나 cs@vigtiger.com으로 알려 주세요.
        </p>
      )}
    </div>
  );
}
