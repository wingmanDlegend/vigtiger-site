"use server";

import { confirmTopickToken, subscribeFromSite, unsubscribeTopickToken } from "@/lib/topick/service";

// to.vigtiger.com 티오픽 메일 신청 (티오 사이트에서는 /api 경로가 /tosite 아래로 바뀌어 서버 액션으로 받음)
const ALREADY = "이미 티오픽 메일을 받고 있는 주소예요.";
const DONE = "신청했어요. 매월 2주차·4주차 화요일에 보내 드릴게요.";

export async function subscribeTopickAction(input: { email: string; consent: boolean; source: string; website: string }): Promise<{ ok: boolean; message: string }> {
  if (!input || typeof input !== "object") return { ok: false, message: "요청을 읽지 못했어요." };
  if (typeof input.website === "string" && input.website.trim()) return { ok: true, message: DONE }; // 자동 등록 막기
  if (input.consent !== true) return { ok: false, message: "개인정보 수집·이용에 동의해 주세요." };
  try {
    const r = await subscribeFromSite(input.email);
    if (!r.ok) return { ok: false, message: r.error };
    if (r.state === "already") return { ok: true, message: ALREADY };
    return { ok: true, message: r.mailed ? "신청했어요. 가장 최근 티오픽을 방금 메일로 보내 드렸어요. 앞으로 매월 2주차·4주차 화요일에 받아 보실 수 있어요." : DONE };
  } catch (e) {
    console.error("[topick-subscribe]", e instanceof Error ? e.message : e);
    return { ok: false, message: "신청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요." };
  }
}

export async function confirmTopickAction(token: string): Promise<{ ok: boolean }> {
  try {
    return { ok: !!(await confirmTopickToken(token)) };
  } catch {
    return { ok: false };
  }
}

export async function unsubscribeTopickAction(token: string): Promise<{ ok: boolean }> {
  try {
    return { ok: !!(await unsubscribeTopickToken(token)) };
  } catch {
    return { ok: false };
  }
}
