"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

/** 등록하지 않을 분석 결과를 목록에서 지우기 (한 번 더 확인) */
export default function Discard({ discard }: { discard: () => Promise<unknown> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <details className="pi-discard">
      <summary className="p-link">지우기</summary>
      <button type="button" className="a-btn is-danger" disabled={pending} onClick={() => start(async () => { await discard(); router.refresh(); })}>
        저장한 내용 지우기
      </button>
    </details>
  );
}
