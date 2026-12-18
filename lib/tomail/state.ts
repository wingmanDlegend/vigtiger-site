// 회차가 지금 어떤 상태인지 (목록·편집 화면 공용, 서버·브라우저 어디서나)
// writing = 담당자가 직접 만들기로 시작한 회차 (AI로 다시 만들면 draft로 바뀜)
import type { ToMail } from "./db";

export type MailStateKey = "empty" | "failed" | "writing" | "draft" | "ready" | "sent";

export const MAIL_STATE: Record<MailStateKey, { label: string; bg: string; fg: string }> = {
  empty: { label: "비어 있음", bg: "#f1efeb", fg: "#555" },
  failed: { label: "만들기 실패", bg: "#fdecec", fg: "#a3191c" },
  writing: { label: "직접 작성 중", bg: "#f1ecfb", fg: "#55309c" },
  draft: { label: "검토 대기", bg: "#fff1e6", fg: "#a12a00" },
  ready: { label: "검토 끝", bg: "#e8efff", fg: "#1c3fb8" },
  sent: { label: "발송함", bg: "#e9f7ee", fg: "#11552a" },
};

export const itemCount = (m: Pick<ToMail, "doc">) => (m.doc?.sections ?? []).reduce((k, s) => k + (s.items?.length ?? 0), 0);

export const isEmptyMail = (m: Pick<ToMail, "subject" | "doc">) => !m.subject && itemCount(m) === 0;

export const lastError = (m: Pick<ToMail, "ai_meta">) => {
  const e = m.ai_meta?.error;
  return typeof e === "string" && e ? e : null;
};

export function mailState(m: Pick<ToMail, "status" | "subject" | "doc" | "ai_meta">): MailStateKey {
  if (m.status === "sent") return "sent";
  if (m.status === "ready") return "ready";
  if (m.ai_meta?.manual) return "writing";
  if (isEmptyMail(m)) return lastError(m) ? "failed" : "empty";
  return "draft";
}
