"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createDraftAction } from "./actions";

export default function CreateDraftButton({ sendDate, ai }: { sendDate: string; ai: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const router = useRouter();
  return (
    <div className="tm-next-row">
      <button
        type="button"
        className="a-btn"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg("");
            try {
              const r = await createDraftAction(sendDate);
              if (r.ok && r.id) router.push(`/mails/${r.id}`);
              else {
                setMsg(r.message);
                router.refresh();
              }
            } catch {
              setMsg("서버 응답이 끊겼어요. 시간이 오래 걸렸을 수 있어요. 목록을 새로 고친 뒤 회차를 열어 확인해 주세요.");
              router.refresh();
            }
          })
        }
      >
        {pending ? (ai ? "AI가 초안을 만드는 중… 1분 안팎" : "만드는 중…") : ai ? "AI로 초안 만들기" : "빈 초안 만들기"}
      </button>
      {msg && <span className="a-error" role="alert">{msg}</span>}
    </div>
  );
}
