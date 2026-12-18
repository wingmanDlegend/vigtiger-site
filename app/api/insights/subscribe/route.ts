import { formatKoDate } from "@/lib/insights";
import { subscribe } from "@/lib/insightmail/service";

// 인사이트 매일 메일 구독 신청 → 바로 구독 + 가장 최근 메일 발송
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALREADY = "이미 구독 중인 주소예요. 평일 아침마다 보내 드리고 있어요.";
const DONE = "구독했어요. 평일 아침마다 이 주소로 보내 드릴게요.";

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, message: "요청을 읽지 못했어요." }, { status: 400 });
  }
  // 자동 등록 막기: 사람에게는 보이지 않는 칸이 채워져 있으면 성공한 척하고 끝냄
  if (typeof body.website === "string" && body.website.trim()) return Response.json({ ok: true, message: DONE });
  if (body.consent !== true) return Response.json({ ok: false, message: "개인정보 수집·이용에 동의해 주세요." }, { status: 400 });
  const source = typeof body.source === "string" ? body.source : "";
  try {
    const r = await subscribe(body.email, source);
    if (!r.ok) return Response.json({ ok: false, message: r.error }, { status: 400 });
    if (r.state === "already") return Response.json({ ok: true, state: r.state, message: ALREADY });
    const message = r.mailed && r.sentDate ? `구독했어요. ${formatKoDate(r.sentDate)} 메일을 방금 보내 드렸어요. 앞으로 평일 아침마다 받아 보실 수 있어요.` : DONE;
    return Response.json({ ok: true, state: r.state, message });
  } catch (e) {
    console.error("[insight-subscribe]", e instanceof Error ? e.message : e);
    return Response.json({ ok: false, message: "구독 신청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요." }, { status: 500 });
  }
}
