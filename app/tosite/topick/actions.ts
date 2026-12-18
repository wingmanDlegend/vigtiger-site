"use server";

import { confirmTopickToken, subscribeFromSite } from "@/lib/topick/service";

// to.vigtiger.com 티오픽 메일 신청 (티오 사이트에서는 /api 경로가 /tosite 아래로 바뀌어 서버 액션으로 받음)
const MSG = {
  sent: "확인 메일을 보냈어요. 메일의 ‘메일 받기 확인’ 버튼을 누르면 다음 티오픽부터 받아 보실 수 있어요.",
  recent: "조금 전에 확인 메일을 보냈어요. 받은편지함과 스팸함을 확인해 주세요.",
  already: "이미 티오픽 메일을 받고 있는 주소예요.",
};

export async function subscribeTopickAction(input: { email: string; consent: boolean; source: string; website: string }): Promise<{ ok: boolean; message: string }> {
  if (!input || typeof input !== "object") return { ok: false, message: "요청을 읽지 못했어요." };
  if (typeof input.website === "string" && input.website.trim()) return { ok: true, message: MSG.sent }; // 자동 등록 막기
  if (input.consent !== true) return { ok: false, message: "개인정보 수집·이용에 동의해 주세요." };
  try {
    const r = await subscribeFromSite(input.email);
    return r.ok ? { ok: true, message: MSG[r.state] } : { ok: false, message: r.error };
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
