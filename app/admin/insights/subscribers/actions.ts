"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { deleteSubscriber, isEmail, normalizeEmail, patchSubscriber } from "@/lib/insightmail/db";
import { buildDaily, mailHeaders, postsOf, runDaily } from "@/lib/insightmail/service";
import { mailConfigured, sendMail } from "@/lib/mail";
import { todayKst } from "@/lib/tomail/schedule";

type Result = { ok: boolean; message: string };

async function guard() {
  if (!(await isAuthed())) redirect("/login");
}
const err = (e: unknown, f: string) => {
  console.error("[insub]", e);
  return e instanceof Error ? e.message : f;
};

export async function unsubscribeSubAction(id: string): Promise<Result> {
  await guard();
  try {
    await patchSubscriber(id, { status: "unsubscribed", unsubscribed_at: new Date().toISOString() });
    revalidatePath("/admin/insights/subscribers");
    return { ok: true, message: "수신거부로 바꿨어요. 내일부터 메일이 가지 않아요." };
  } catch (e) {
    return { ok: false, message: err(e, "바꾸지 못했어요.") };
  }
}

export async function deleteSubAction(id: string): Promise<Result> {
  await guard();
  try {
    await deleteSubscriber(id);
    revalidatePath("/admin/insights/subscribers");
    return { ok: true, message: "구독자 정보를 지웠어요." };
  } catch (e) {
    return { ok: false, message: err(e, "지우지 못했어요.") };
  }
}

/** 가장 최근 게시일의 메일을 입력한 주소로 한 통 보내 보기 (발송 기록에는 남기지 않음) */
export async function testSendAction(rawEmail: string, date: string): Promise<Result> {
  await guard();
  const email = normalizeEmail(rawEmail);
  if (!isEmail(email)) return { ok: false, message: "받을 이메일 주소를 확인해 주세요." };
  if (!mailConfigured()) return { ok: false, message: "메일 발송 설정(GMAIL_USER, GMAIL_APP_PASSWORD)이 없어요." };
  try {
    const posts = await postsOf(date);
    if (!posts.length) return { ok: false, message: `${date}에 게시된 글이 없어요.` };
    const token = "0".repeat(48); // 테스트용: 수신거부 링크는 동작하지 않음
    const m = buildDaily(date, posts, token);
    const r = await sendMail({ to: email, ...m, subject: `[테스트] ${m.subject}`, headers: mailHeaders(token) });
    return r.sent ? { ok: true, message: `${email}로 테스트 메일을 보냈어요.` } : { ok: false, message: "보내지 못했어요. 메일 발송 설정을 확인해 주세요." };
  } catch (e) {
    return { ok: false, message: err(e, "보내지 못했어요.") };
  }
}

/** 오늘 메일을 아직 못 받은 구독자에게 지금 보내기 (예약 발송이 실패했을 때) */
export async function sendNowAction(): Promise<Result> {
  await guard();
  try {
    const r = await runDaily(todayKst(), { final: true, budgetMs: 200_000 });
    revalidatePath("/admin/insights/subscribers");
    if ("skipped" in r && r.skipped) return { ok: false, message: r.skipped };
    if (!("sent" in r)) return { ok: false, message: "보내지 못했어요." };
    if (r.subscribers === 0) return { ok: false, message: "구독 중인 사람이 없어요." };
    if (r.sent === 0 && !r.failed && !r.left) return { ok: true, message: `구독 중 ${r.subscribers}명 모두 오늘 메일을 이미 받았어요.` };
    const parts = [`${r.sent}명에게 보냈어요.`];
    if (r.alreadySent) parts.push(`이미 받은 ${r.alreadySent}명은 건너뛰었어요.`);
    if (r.failed) parts.push(`${r.failed}명은 실패했어요.`);
    if (r.left) parts.push(`시간이 모자라 ${r.left}명이 남았어요. 한 번 더 눌러 주세요.`);
    return { ok: !r.failed, message: parts.join(" ") };
  } catch (e) {
    return { ok: false, message: err(e, "보내지 못했어요.") };
  }
}
