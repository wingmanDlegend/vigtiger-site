"use client";

import { useId, useState } from "react";

// 인사이트 매일 메일 구독 칸 (인사이트 첫 화면·목록·글 아래)
export default function InsightSubscribe({ source, compact = false }: { source: string; compact?: boolean }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(""); // 자동 등록 막기용 (사람에게는 안 보임)
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) {
      setState("error");
      setMessage("개인정보 수집·이용에 동의해 주세요.");
      return;
    }
    setState("sending");
    setMessage("");
    try {
      const res = await fetch("/api/insights/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, consent, source, website }),
      });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      setState(j.ok ? "done" : "error");
      setMessage(j.message ?? (j.ok ? "확인 메일을 보냈어요." : "구독 신청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요."));
    } catch {
      setState("error");
      setMessage("연결이 끊겼어요. 잠시 뒤 다시 시도해 주세요.");
    }
  }

  return (
    <section className={`isub ${compact ? "is-compact" : ""}`} aria-labelledby={`${id}-t`}>
      <div className="isub-text">
        <h2 id={`${id}-t`}>매일 아침 메일로 받아 보기</h2>
        <p>평일 아침, 그날의 업계 동향과 Hot Contents를 한 통으로 보내 드려요. 언제든 메일 아래 링크로 수신거부할 수 있어요.</p>
      </div>
      {state === "done" ? (
        <p className="isub-done" role="status">
          {message}
        </p>
      ) : (
        <form className="isub-form" onSubmit={submit} noValidate>
          <div className="isub-row">
            <label htmlFor={`${id}-e`} className="sr-only">
              이메일 주소
            </label>
            <input
              id={`${id}-e`}
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              placeholder="이메일 주소"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={state === "error" ? true : undefined}
              aria-describedby={message ? `${id}-m` : undefined}
            />
            <button type="submit" className="btn btn-dark" disabled={state === "sending" || !email.trim()}>
              {state === "sending" ? "보내는 중…" : "구독하기"}
            </button>
          </div>
          <label className="isub-consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              [필수] 이메일 주소를 인사이트 메일 발송에만 쓰는 데 동의해요. 수신거부하면 30일 안에 지워요.{" "}
              <a href="/privacy" target="_blank">
                개인정보처리방침
              </a>
            </span>
          </label>
          <div className="isub-hp" aria-hidden="true">
            <label>
              웹사이트
              <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
          {message && (
            <p id={`${id}-m`} className={state === "error" ? "isub-error" : "isub-note"} role={state === "error" ? "alert" : "status"}>
              {message}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
