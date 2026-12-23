"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { requestDraftsAction } from "./actions";

/** 저장만 한 제품을 한 번에 승인 요청 (한 번 더 확인) */
export default function RequestAll({ n }: { n: number }) {
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="a-card pi-saved" role="group" aria-label="저장만 한 제품">
      <span>{asking ? `저장한 제품 ${n}개의 담당자 승인을 한 번에 요청할까요?` : <>저장만 하고 담당자 승인을 요청하지 않은 제품이 <b>{n}개</b> 있어요.</>}</span>
      <span className="p-actions">
        {asking ? (
          <>
            <button
              type="button"
              className="a-btn"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await requestDraftsAction("all");
                  if (r.ok) return router.push(`/my?sent=import&n=${n}`);
                  setMsg(r.message);
                  setAsking(false);
                  router.refresh();
                })
              }
            >
              {pending ? "요청 중…" : "네, 요청하기"}
            </button>
            <button type="button" className="a-btn is-ghost" onClick={() => setAsking(false)}>아니요</button>
          </>
        ) : (
          <button type="button" className="a-btn" onClick={() => setAsking(true)}>모두 승인 요청</button>
        )}
      </span>
      {msg && <span className="a-sub" role="alert">{msg}</span>}
    </div>
  );
}
