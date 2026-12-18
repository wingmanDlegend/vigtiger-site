import { unsubscribeByToken } from "@/lib/insightmail/service";

// 메일 프로그램의 '구독 취소' 버튼(원클릭 수신거부, List-Unsubscribe-Post)이 부르는 주소
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  try {
    await unsubscribeByToken(t);
  } catch (e) {
    console.error("[insight-unsubscribe]", e instanceof Error ? e.message : e);
    return new Response("error", { status: 500 });
  }
  return new Response("ok", { status: 200 });
}
