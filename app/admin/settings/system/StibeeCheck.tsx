"use client";

import { useState, useTransition } from "react";
import { stibeeTestAction } from "./actions";

export default function StibeeCheck() {
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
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
              setMsg(await stibeeTestAction());
            } catch {
              setMsg({ ok: false, message: "서버 응답이 끊겼어요. 다시 눌러 주세요." });
            }
          })
        }
      >
        {pending ? "확인하는 중…" : "연결 확인"}
      </button>
      {msg && <p className={msg.ok ? "a-saved" : "a-error"} role={msg.ok ? "status" : "alert"}>{msg.message}</p>}
    </div>
  );
}
