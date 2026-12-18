import { formatKoDate } from "@/lib/insights";
import { subscribe } from "@/lib/insightmail/service";

// 인사이트 매일 메일 구독 신청 → 바로 구독 + 가장 최근 메일 발송
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALREADY = "이미 구독 중인 주소입니다. 평일 오전마다 발송되고 있습니다.";
const DONE = "구독이 완료되었습니다. 평일 오전마다 이 주소로 발송됩니다.";

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, message: "요청을 확인하지 못했습니다." }, { status: 400 });
  }
  // 자동 등록 막기: 사람에게는 보이지 않는 칸이 채워져 있으면 성공한 척하고 끝냄
  if (typeof body.website === "string" && body.website.trim()) return Response.json({ ok: true, message: DONE });
  if (body.consent !== true) return Response.json({ ok: false, message: "개인정보 수집·이용에 동의해 주십시오." }, { status: 400 });
  const source = typeof body.source === "string" ? body.source : "";
  try {
    const r = await subscribe(body.email, source);
    if (!r.ok) return Response.json({ ok: false, message: r.error }, { status: 400 });
    if (r.state === "already") return Response.json({ ok: true, state: r.state, message: ALREADY });
    const message = r.mailed && r.sentDate ? `구독이 완료되었습니다. ${formatKoDate(r.sentDate)} 발행본을 방금 발송했습니다. 앞으로 평일 오전마다 받아 보실 수 있습니다.` : DONE;
    return Response.json({ ok: true, state: r.state, message });
  } catch (e) {
    console.error("[insight-subscribe]", e instanceof Error ? e.message : e);
    return Response.json({ ok: false, message: "신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주십시오." }, { status: 500 });
  }
}
