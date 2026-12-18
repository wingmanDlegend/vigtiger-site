"use client";

import { useId, useState } from "react";

type SubmitResult = { ok: boolean; message: string };
type Copy = { title: string; body: string; consent: string; privacyHref: string };
const INSIGHT_COPY: Copy = {
  title: "매일 아침 메일로 받아 보기",
  body: "평일 오전, 그날의 업계 동향과 Hot Contents를 한 통으로 정리해 보내 드립니다. 메일 하단 링크로 언제든 수신거부할 수 있습니다.",
  consent: "[필수] 이메일 주소를 인사이트 메일 발송 목적으로만 이용하는 데 동의합니다. 수신거부 시 30일 이내에 파기합니다.",
  privacyHref: "/privacy",
};

// 뉴스레터 구독 칸 — 기본은 인사이트 매일 메일(인사이트 첫 화면·목록·글 아래).
// copy·onSubmit을 넘기면 다른 뉴스레터(티오픽)에도 씀. onSubmit은 서버 액션 (to.vigtiger.com에선 /api 경로를 못 씀)
export default function InsightSubscribe({
  source,
  compact = false,
  copy = INSIGHT_COPY,
  onSubmit,
}: {
  source: string;
  compact?: boolean;
  copy?: Copy;
  onSubmit?: (input: { email: string; consent: boolean; source: string; website: string }) => Promise<SubmitResult>;
}) {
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
      setMessage(copy === INSIGHT_COPY ? "개인정보 수집·이용에 동의해 주십시오." : "개인정보 수집·이용에 동의해 주세요.");
      return;
    }
    setState("sending");
    setMessage("");
    try {
      const j: { ok?: boolean; message?: string } = onSubmit
        ? await onSubmit({ email, consent, source, website })
        : await fetch("/api/insights/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, consent, source, website }),
          }).then((res) => res.json().catch(() => ({})));
      setState(j.ok ? "done" : "error");
      setMessage(j.message ?? (j.ok ? "신청이 완료되었습니다." : "신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주십시오."));
    } catch {
      setState("error");
      setMessage("연결이 끊겼습니다. 잠시 후 다시 시도해 주십시오.");
    }
  }

  return (
    <section className={`isub ${compact ? "is-compact" : ""}`} aria-labelledby={`${id}-t`}>
      <div className="isub-text">
        <h2 id={`${id}-t`}>{copy.title}</h2>
        <p>{copy.body}</p>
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
              {copy.consent}{" "}
              <a href={copy.privacyHref} target="_blank">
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
