import { subscribe } from "@/lib/insightmail/service";

// 인사이트 매일 메일 구독 신청 → 확인 메일 발송
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MSG = {
  sent: "확인 메일을 보냈어요. 메일의 ‘구독 확인’ 버튼을 누르면 다음 평일 아침부터 받아 보실 수 있어요.",
  recent: "조금 전에 확인 메일을 보냈어요. 받은편지함과 스팸함을 확인해 주세요.",
  already: "이미 구독 중인 주소예요. 평일 아침마다 보내 드리고 있어요.",
};

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, message: "요청을 읽지 못했어요." }, { status: 400 });
  }
  // 자동 등록 막기: 사람에게는 보이지 않는 칸이 채워져 있으면 성공한 척하고 끝냄
  if (typeof body.website === "string" && body.website.trim()) return Response.json({ ok: true, message: MSG.sent });
  if (body.consent !== true) return Response.json({ ok: false, message: "개인정보 수집·이용에 동의해 주세요." }, { status: 400 });
  const source = typeof body.source === "string" ? body.source : "";
  try {
    const r = await subscribe(body.email, source);
    if (!r.ok) return Response.json({ ok: false, message: r.error }, { status: 400 });
    return Response.json({ ok: true, state: r.state, message: MSG[r.state] });
  } catch (e) {
    console.error("[insight-subscribe]", e instanceof Error ? e.message : e);
    return Response.json({ ok: false, message: "구독 신청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요." }, { status: 500 });
  }
}
