import { timingSafeEqual } from "node:crypto";
import { applyStibeeWebhook } from "@/lib/topick/service";

// 스티비 주소록 웹훅 → 티오픽 수신자 상태 반영 (수신거부·구독·삭제·정보 변경)
// 스티비 웹훅에는 서명이 없어서, 스티비에 등록하는 주소 끝에 ?key=<STIBEE_WEBHOOK_SECRET>를 붙여 확인해요.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function keyOk(req: Request) {
  const secret = process.env.STIBEE_WEBHOOK_SECRET ?? "";
  const got = new URL(req.url).searchParams.get("key") ?? "";
  if (secret.length < 16 || got.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

export async function POST(req: Request) {
  if (!keyOk(req)) return new Response("Unauthorized", { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response("bad request", { status: 400 });
  }
  try {
    const r = await applyStibeeWebhook(body);
    console.log("[stibee-webhook]", JSON.stringify(r));
    return Response.json({ ok: true, ...r });
  } catch (e) {
    console.error("[stibee-webhook]", e instanceof Error ? e.message : e);
    return Response.json({ ok: false }, { status: 500 }); // 스티비가 10분 뒤 다시 보냄
  }
}
