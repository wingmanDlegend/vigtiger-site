"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createDraftAction, createManualAction } from "./actions";

/** 회차가 아직 없는 발송일: 직접 만들기 / AI로 초안 만들기 */
export default function CreateDraftButton({ sendDate, ai }: { sendDate: string; ai: boolean }) {
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<"manual" | "ai" | null>(null);
  const [msg, setMsg] = useState("");
  const router = useRouter();
  const go = (k: "manual" | "ai") =>
    start(async () => {
      setMsg("");
      setKind(k);
      try {
        const r = k === "manual" ? await createManualAction(sendDate) : await createDraftAction(sendDate);
        if (r.ok && r.id) router.push(`/mails/${r.id}`);
        else {
          setMsg(r.message);
          router.refresh();
        }
      } catch {
        setMsg("서버 응답이 끊겼어요. 목록을 새로 고친 뒤 회차를 열어 확인해 주세요.");
        router.refresh();
      } finally {
        setKind(null);
      }
    });
  return (
    <div className="tm-next-row">
      <button type="button" className="a-btn" disabled={pending} onClick={() => go("manual")}>
        {pending && kind === "manual" ? "준비하는 중…" : "직접 만들기"}
      </button>
      {ai && (
        <button type="button" className="a-btn is-ghost" disabled={pending} onClick={() => go("ai")}>
          {pending && kind === "ai" ? "AI가 초안을 만드는 중… 1분 안팎" : "AI로 초안 만들기"}
        </button>
      )}
      {msg && <span className="a-error" role="alert">{msg}</span>}
    </div>
  );
}

/** 다가오는 두 회차 말고 다른 발송일(특집 등)을 직접 만들기 */
export function OtherDateCreate({ dates }: { dates: { value: string; label: string }[] }) {
  const [date, setDate] = useState(dates[0]?.value ?? "");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const router = useRouter();
  if (!dates.length) return null;
  return (
    <div className="tm-other">
      <label className="a-sub" htmlFor="tm-other-date">다른 발송일</label>
      <select id="tm-other-date" className="a-input" value={date} onChange={(e) => setDate(e.target.value)}>
        {dates.map((d) => (
          <option key={d.value} value={d.value}>
            {d.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="a-btn is-ghost"
        disabled={pending || !date}
        onClick={() =>
          start(async () => {
            setMsg("");
            try {
              const r = await createManualAction(date);
              if (r.ok && r.id) router.push(`/mails/${r.id}`);
              else setMsg(r.message);
            } catch {
              setMsg("서버 응답이 끊겼어요. 다시 시도해 주세요.");
            }
          })
        }
      >
        {pending ? "준비하는 중…" : "직접 만들기"}
      </button>
      {msg && <span className="a-error" role="alert">{msg}</span>}
    </div>
  );
}
