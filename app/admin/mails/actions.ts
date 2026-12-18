"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminSession, isAuthed } from "@/lib/admin/auth";
import { actorOf } from "@/lib/partners/auth";
import { applyMailPicks } from "@/lib/tomail/picks";
import { aiConfigured, replaceItem } from "@/lib/tomail/ai";
import { loadCandidates } from "@/lib/tomail/candidates";
import { cleanDoc, deleteMail, getMail, patchMail, type DocItem, type MailDocData, type MailStatus } from "@/lib/tomail/db";
import { defaultLabel } from "@/lib/tomail/schedule";
import { createManual, draftFor } from "@/lib/tomail/service";

type Result = { ok: boolean; message: string };

async function guard() {
  if (!(await isAuthed())) redirect("/login");
}

async function actor() {
  const s = await adminSession();
  return s ? actorOf(s) : { actor_id: null, actor_label: "관리자" };
}

/** 추천 교체 결과 문구 */
function picksMsg(r: { applied: number; removed: number; skipped: number }) {
  return `TO 사이트 이번 주 추천을 이 메일 제품 ${r.applied}개로 바꿨어요.${r.removed ? ` 기존 추천 ${r.removed}개는 내렸어요.` : ""}${r.skipped ? ` 지금 티오에 보이지 않는 제품 ${r.skipped}개는 건너뛰었어요.` : ""}`;
}

const errMsg = (e: unknown, fallback: string) => {
  console.error("[tomail]", e);
  return e instanceof Error ? e.message : fallback;
};

/** 목록에서 "초안 만들기" */
export async function createDraftAction(sendDate: string): Promise<Result & { id?: string }> {
  await guard();
  try {
    const r = await draftFor(sendDate);
    revalidatePath("/admin/mails");
    if (r.skipped) return { ok: true, message: r.skipped, id: r.mail.id };
    return {
      ok: true,
      id: r.mail.id,
      message: r.ai ? "AI 초안을 만들었어요." : "빈 초안을 만들었어요. 클로드 API 키를 넣으면 AI가 채워 줍니다.",
    };
  } catch (e) {
    return { ok: false, message: errMsg(e, "초안을 만들지 못했습니다.") };
  }
}

/** 직접 만들기: 틀만 있는 회차를 만들고(또는 비어 있는 회차를 직접 작성으로 바꾸고) 편집 화면으로 */
export async function createManualAction(sendDate: string): Promise<Result & { id?: string }> {
  await guard();
  try {
    const r = await createManual(sendDate);
    revalidatePath("/admin/mails");
    return { ok: true, id: r.mail.id, message: r.opened ? "이미 있는 회차를 열어요." : "직접 만들 회차를 준비했어요." };
  } catch (e) {
    return { ok: false, message: errMsg(e, "회차를 만들지 못했습니다.") };
  }
}

/** 내용 저장 (+ 선택: 상태 바꾸기) */
export async function saveMailAction(
  id: string,
  subject: string,
  doc: MailDocData,
  status?: MailStatus,
  opts: { replacePicks?: boolean } = {},
): Promise<Result & { status?: MailStatus; picksAppliedAt?: string }> {
  await guard();
  try {
    const before = await getMail(id);
    if (!before) return { ok: false, message: "회차를 찾을 수 없습니다." };
    const clean = cleanDoc(doc, defaultLabel(before.send_date));
    const patch: Parameters<typeof patchMail>[1] = { subject: subject.trim().slice(0, 120), doc: clean };
    if (status) {
      if (status !== "draft") {
        const n = clean.sections.reduce((k, s) => k + s.items.length, 0);
        if (!patch.subject) return { ok: false, message: "메일 제목을 입력해 주세요." };
        if (n === 0) return { ok: false, message: "제품이 1개 이상 있어야 해요." };
      }
      patch.status = status;
      patch.sent_at = status === "sent" ? before.sent_at ?? new Date().toISOString() : null;
    }
    const after = await patchMail(id, patch);
    revalidatePath("/admin/mails");
    if (status === "sent" && opts.replacePicks) {
      try {
        const r = await applyMailPicks(after, await actor());
        return { ok: true, message: `발송함으로 표시했어요. ${picksMsg(r)}`, status: after.status, picksAppliedAt: new Date().toISOString() };
      } catch (e) {
        return { ok: false, message: `발송함으로는 표시했지만 추천은 바꾸지 못했어요. ${errMsg(e, "")}`, status: after.status };
      }
    }
    const message =
      status === "ready" ? "저장하고 검토 끝으로 표시했어요." : status === "sent" ? "발송함으로 표시했어요. 다음 회차부터 이 제품들은 빠져요." : status === "draft" ? "검토 대기로 되돌렸어요." : "저장했어요.";
    return { ok: true, message, status: after.status };
  } catch (e) {
    return { ok: false, message: errMsg(e, "저장하지 못했습니다.") };
  }
}

/** AI로 전체 다시 만들기 (검토 대기 상태에서만) */
export async function regenerateAction(id: string, instruction: string): Promise<Result & { subject?: string; doc?: MailDocData; note?: string | null }> {
  await guard();
  try {
    if (!aiConfigured()) return { ok: false, message: "클로드 API 키(ANTHROPIC_API_KEY)를 버셀 환경 변수에 넣어야 쓸 수 있어요." };
    const m = await getMail(id);
    if (!m) return { ok: false, message: "회차를 찾을 수 없습니다." };
    if (m.status !== "draft") return { ok: false, message: "검토 대기 상태에서만 AI로 다시 만들 수 있어요. 편집 화면에서 ‘검토 대기로 되돌리기’를 먼저 눌러 주세요." };
    const r = await draftFor(m.send_date, { instruction: instruction.trim(), overwrite: true });
    revalidatePath("/admin/mails");
    return { ok: true, message: "AI가 초안을 새로 만들었어요. 내용을 확인해 주세요.", subject: r.mail.subject, doc: r.mail.doc, note: r.mail.ai_note };
  } catch (e) {
    return { ok: false, message: errMsg(e, "AI 초안을 만들지 못했습니다.") };
  }
}

/** 제품 하나만 AI로 바꾸기 (저장하지 않고 편집 화면에만 반영) */
export async function replaceItemAction(id: string, doc: MailDocData, sectionIndex: number, itemIndex: number): Promise<Result & { item?: DocItem }> {
  await guard();
  try {
    if (!aiConfigured()) return { ok: false, message: "클로드 API 키(ANTHROPIC_API_KEY)를 버셀 환경 변수에 넣어야 쓸 수 있어요." };
    const m = await getMail(id);
    if (!m) return { ok: false, message: "회차를 찾을 수 없습니다." };
    const clean = cleanDoc(doc, defaultLabel(m.send_date));
    const candidates = await loadCandidates(m.send_date);
    const item = await replaceItem({ sendDate: m.send_date, doc: clean, sectionIndex, itemIndex, candidates });
    return { ok: true, message: `${item.brandName} ${item.productName}(으)로 바꿨어요. 저장을 눌러야 반영돼요.`, item };
  } catch (e) {
    return { ok: false, message: errMsg(e, "바꾸지 못했습니다.") };
  }
}

/** 회차 삭제. 목록에서 지우면(stay) 이동하지 않고 결과만 돌려줌 */
export async function deleteMailAction(id: string, stay = false): Promise<Result> {
  await guard();
  try {
    await deleteMail(id);
  } catch (e) {
    return { ok: false, message: errMsg(e, "삭제하지 못했습니다.") };
  }
  revalidatePath("/admin/mails");
  if (stay) return { ok: true, message: "회차를 삭제했어요." };
  redirect("/mails?deleted=1");
}

/** 목록에서 바로 "발송함으로 표시" (내용은 그대로). replacePicks면 TO 이번 주 추천도 이 회차 제품으로 교체 */
export async function markSentAction(id: string, replacePicks = true): Promise<Result> {
  await guard();
  try {
    const m = await getMail(id);
    if (!m) return { ok: false, message: "회차를 찾을 수 없습니다." };
    if (!m.subject || (m.doc?.sections ?? []).every((s) => !s.items?.length)) return { ok: false, message: "제목과 제품이 있어야 발송함으로 표시할 수 있어요. 먼저 수정해 주세요." };
    const after = await patchMail(id, { status: "sent", sent_at: m.sent_at ?? new Date().toISOString() });
    revalidatePath("/admin/mails");
    if (!replacePicks) return { ok: true, message: "발송함으로 표시했어요. 다음 회차부터 이 제품들은 빠져요." };
    try {
      const r = await applyMailPicks(after, await actor());
      return { ok: true, message: `발송함으로 표시했어요. ${picksMsg(r)}` };
    } catch (e) {
      return { ok: false, message: `발송함으로는 표시했지만 추천은 바꾸지 못했어요. ${errMsg(e, "")} ‘TO 추천으로 올리기’로 다시 시도할 수 있어요.` };
    }
  } catch (e) {
    return { ok: false, message: errMsg(e, "표시하지 못했습니다.") };
  }
}

/** 이미 보낸 회차의 제품으로 TO 이번 주 추천 교체 (다시 올리기) */
export async function applyPicksAction(id: string): Promise<Result> {
  await guard();
  try {
    const m = await getMail(id);
    if (!m) return { ok: false, message: "회차를 찾을 수 없습니다." };
    const r = await applyMailPicks(m, await actor());
    revalidatePath("/admin/mails");
    return { ok: true, message: picksMsg(r) };
  } catch (e) {
    return { ok: false, message: errMsg(e, "추천을 바꾸지 못했습니다.") };
  }
}

/** 대표 이미지 직접 올리기 (저장은 편집 화면의 "저장"에서) */
export async function uploadHeroAction(fd: FormData): Promise<Result & { url?: string }> {
  await guard();
  try {
    const { uploadMailImage } = await import("@/lib/tomail/storage");
    const url = await uploadMailImage(fd.get("file") as File);
    return { ok: true, message: "이미지를 올렸어요. 저장을 눌러야 반영돼요.", url };
  } catch (e) {
    return { ok: false, message: errMsg(e, "이미지를 올리지 못했습니다.") };
  }
}
