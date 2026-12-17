"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { aiConfigured, replaceItem } from "@/lib/tomail/ai";
import { loadCandidates } from "@/lib/tomail/candidates";
import { cleanDoc, deleteMail, getMail, patchMail, type DocItem, type MailDocData, type MailStatus } from "@/lib/tomail/db";
import { defaultLabel } from "@/lib/tomail/schedule";
import { draftFor } from "@/lib/tomail/service";

type Result = { ok: boolean; message: string };

async function guard() {
  if (!(await isAuthed())) redirect("/login");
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

/** 내용 저장 (+ 선택: 상태 바꾸기) */
export async function saveMailAction(id: string, subject: string, doc: MailDocData, status?: MailStatus): Promise<Result & { status?: MailStatus }> {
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
    const message =
      status === "ready" ? "검토 끝으로 표시했어요." : status === "sent" ? "발송함으로 표시했어요. 다음 회차에서 이 제품들은 빠집니다." : status === "draft" ? "검토 대기로 되돌렸어요." : "저장했어요.";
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
    if (m.status !== "draft") return { ok: false, message: "검토 대기 상태에서만 다시 만들 수 있어요. 상태를 먼저 되돌려 주세요." };
    const r = await draftFor(m.send_date, { instruction: instruction.trim(), overwrite: true });
    revalidatePath("/admin/mails");
    return { ok: true, message: "AI 초안을 새로 만들었어요.", subject: r.mail.subject, doc: r.mail.doc, note: r.mail.ai_note };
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

export async function deleteMailAction(id: string): Promise<Result> {
  await guard();
  try {
    await deleteMail(id);
  } catch (e) {
    return { ok: false, message: errMsg(e, "삭제하지 못했습니다.") };
  }
  revalidatePath("/admin/mails");
  redirect("/mails?deleted=1");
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
