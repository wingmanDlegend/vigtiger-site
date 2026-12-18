import { unsubscribeTopickToken } from "@/lib/topick/service";

// 메일 앱의 '구독 취소' 버튼(List-Unsubscribe-Post 한 번 누르기) → 티오픽 수신거부
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[0-9a-f]{48}$/.test(t)) return new Response("bad request", { status: 400 });
  try {
    await unsubscribeTopickToken(t);
    return new Response("ok");
  } catch {
    return new Response("error", { status: 500 });
  }
}
