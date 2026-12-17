import "server-only";
import { aiConfigured, generateDraft } from "./ai";
import { loadCandidates } from "./candidates";
import { createMail, emptyDoc, getMailByDate, patchMail, recentMailsBefore, type ToMail } from "./db";
import { defaultLabel, sendOrdinal } from "./schedule";

/**
 * 발송일 회차의 초안을 만듭니다.
 * - 회차가 없으면 새로 만들고, 있으면 (검토 대기 상태일 때만) 내용을 AI 초안으로 바꿉니다.
 * - AI 키가 없으면 빈 초안만 만듭니다.
 */
export async function draftFor(sendDate: string, opts: { instruction?: string; overwrite?: boolean } = {}): Promise<{ mail: ToMail; ai: boolean; skipped?: string }> {
  if (!sendOrdinal(sendDate)) throw new Error("둘째·넷째 화요일만 발송일로 만들 수 있어요.");
  const label = defaultLabel(sendDate);
  let mail = await getMailByDate(sendDate);
  if (mail && mail.status !== "draft") return { mail, ai: false, skipped: "이미 검토가 끝났거나 발송한 회차라 그대로 두었어요." };
  const isEmpty = (m: ToMail) => !m.subject && !(m.doc?.sections ?? []).some((s) => (s.items ?? []).length > 0);
  if (mail && !opts.overwrite && !isEmpty(mail)) return { mail, ai: false, skipped: "이미 초안이 있어요." };
  if (!mail) mail = await createMail({ send_date: sendDate, doc: emptyDoc(label), subject: "" });
  if (!aiConfigured()) return { mail, ai: false };

  try {
    const [candidates, recent] = await Promise.all([loadCandidates(sendDate), recentMailsBefore(sendDate, 3).catch(() => [])]);
    const r = await generateDraft({ sendDate, label, candidates, recent, instruction: opts.instruction });
    mail = await patchMail(mail.id, { subject: r.subject, doc: r.doc, ai_note: r.note, ai_meta: { ...r.meta, instruction: opts.instruction || null } });
    return { mail, ai: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error("[tomail] AI 초안 실패", sendDate, message);
    // 실패 이유를 회차에 남겨 편집 화면에서 보이게 함
    await patchMail(mail.id, { ai_meta: { ...(mail.ai_meta ?? {}), error: message.slice(0, 500), error_at: new Date().toISOString() } }).catch(() => {});
    throw e;
  }
}
