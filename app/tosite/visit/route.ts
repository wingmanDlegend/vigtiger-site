import { cfg } from "@/lib/admin/db";
import { getMailByDate } from "@/lib/tomail/db";
import { todayKst } from "@/lib/tomail/schedule";
import { campaignDate, cleanContent } from "@/lib/tomail/source";

// to.vigtiger.com/visit — 티오픽 메일 링크로 들어온 방문 1건 기록 (회차·누른 자리·시각만, 개인을 알아볼 값은 저장하지 않음)
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BOT = /bot|crawl|spider|preview|headless|scanner/i;

export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== req.headers.get("host")) return new Response(null, { status: 403 });
    if (BOT.test(req.headers.get("user-agent") ?? "")) return new Response(null, { status: 204 });
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const date = typeof b.campaign === "string" ? campaignDate(b.campaign) : null;
    // 실제로 있는 회차이고 발송일이 됐을 때만 (보내기 전 담당자의 미리 보기 클릭은 세지 않음)
    if (!date || date > todayKst() || !(await getMailByDate(date))) return new Response(null, { status: 204 });
    const { url, headers } = cfg();
    const res = await fetch(`${url}/rest/v1/topick_visits`, {
      method: "POST",
      headers: { ...headers, Prefer: "return=minimal" },
      body: JSON.stringify({ send_date: date, content: cleanContent(b.content) }),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
    return new Response(null, { status: 204 });
  } catch (e) {
    console.error("[topick-visit]", e instanceof Error ? e.message : e);
    return new Response(null, { status: 500 });
  }
}
