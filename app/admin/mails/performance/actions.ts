"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { aiConfigured } from "@/lib/tomail/ai";
import { getMail, patchMail } from "@/lib/tomail/db";
import { loadPerformance, loadProductCategories, refreshStats } from "@/lib/tomail/performance";
import { createReview } from "@/lib/tomail/review";

type Result = { ok: boolean; message: string };

async function guard() {
  if (!(await isAuthed())) redirect("/login");
}
const fail = (e: unknown, fallback: string): Result => {
  console.error("[topick-perf]", e);
  return { ok: false, message: e instanceof Error ? e.message : fallback };
};
const done = () => revalidatePath("/admin/mails/performance");

/** 스티비에서 발송 성공·오픈·클릭 수 가져오기 */
export async function refreshStatsAction(id: string): Promise<Result> {
  await guard();
  try {
    const m = await getMail(id);
    if (!m) return { ok: false, message: "회차를 찾을 수 없습니다." };
    const s = await refreshStats(m);
    done();
    return s.error ? { ok: false, message: "스티비에서 가져오지 못했어요. 숫자를 직접 넣어 주세요." } : { ok: true, message: "스티비 숫자를 가져왔어요." };
  } catch (e) {
    return fail(e, "가져오지 못했습니다.");
  }
}

/** 스티비 화면에서 본 숫자를 직접 저장 */
export async function saveStatsAction(id: string, input: { success: string; opens: string; clicks: string }): Promise<Result> {
  await guard();
  try {
    const n = (v: string) => (/^\d{1,8}$/.test(v.replace(/[,\s]/g, "")) ? Number(v.replace(/[,\s]/g, "")) : NaN);
    const [success, opens, clicks] = [n(input.success), n(input.opens), n(input.clicks)];
    if (![success, opens, clicks].every(Number.isFinite) || success < 1) return { ok: false, message: "발송 성공, 오픈, 클릭 수를 숫자로 넣어 주세요." };
    if (opens > success || clicks > success) return { ok: false, message: "오픈·클릭한 사람 수는 발송 성공 수보다 클 수 없어요." };
    const m = await getMail(id);
    if (!m) return { ok: false, message: "회차를 찾을 수 없습니다." };
    await patchMail(id, { stats: { ...(m.stats ?? {}), source: "manual", success, opens, clicks, at: new Date().toISOString() } });
    done();
    return { ok: true, message: "저장했어요." };
  } catch (e) {
    return fail(e, "저장하지 못했습니다.");
  }
}

/** 이 회차 성과를 AI로 분석 */
export async function reviewAction(id: string): Promise<Result> {
  await guard();
  try {
    if (!aiConfigured()) return { ok: false, message: "클로드 API가 연결되지 않았어요." };
    const m = await getMail(id);
    if (!m) return { ok: false, message: "회차를 찾을 수 없습니다." };
    const [perfs, cat] = await Promise.all([loadPerformance(24), loadProductCategories()]);
    await createReview(m.send_date, perfs, cat);
    done();
    return { ok: true, message: "분석했어요." };
  } catch (e) {
    return fail(e, "분석하지 못했습니다.");
  }
}

/** 다음 회차에 반영할 점 고치기 (한 줄에 하나) */
export async function saveNextAction(id: string, text: string): Promise<Result> {
  await guard();
  try {
    const m = await getMail(id);
    if (!m) return { ok: false, message: "회차를 찾을 수 없습니다." };
    const next = text.split("\n").map((t) => t.replace(/^[-•\s]+/, "").trim().slice(0, 300)).filter(Boolean).slice(0, 8);
    const now = new Date().toISOString();
    const base = m.review ?? { summary: "", good: [], weak: [], next: [], at: now, basis: { visits: 0, inquiries: 0 } };
    await patchMail(id, { review: { ...base, next, edited_at: now } });
    done();
    return { ok: true, message: "저장했어요. 다음 초안을 만들 때 반영해요." };
  } catch (e) {
    return fail(e, "저장하지 못했습니다.");
  }
}
