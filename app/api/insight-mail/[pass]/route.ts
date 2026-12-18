import { cleanupSubscribers } from "@/lib/insightmail/cleanup";
import { runDaily } from "@/lib/insightmail/service";
import { todayKst } from "@/lib/tomail/schedule";

// 평일 아침 인사이트 메일 발송 (버셀 예약 실행)
//  /api/insight-mail/first  09:47 — 업계 동향·Hot Contents 둘 다 게시됐으면 발송
//  /api/insight-mail/final  10:17 — 하나라도 게시됐으면 발송 + 첫 번째에서 못 보낸 사람 마저 + 오래된 개인정보 정리
export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

async function run(req: Request, { params }: { params: Promise<{ pass: string }> }) {
  const secret = process.env.CRON_SECRET;
  const ok = secret ? req.headers.get("authorization") === `Bearer ${secret}` : (req.headers.get("user-agent") ?? "").startsWith("vercel-cron/");
  if (!ok) return new Response("Unauthorized", { status: 401 });
  const { pass } = await params;
  if (pass !== "first" && pass !== "final") return new Response("not found", { status: 404 });
  const date = todayKst();
  try {
    const r = await runDaily(date, { final: pass === "final" });
    const cleaned = pass === "final" ? await cleanupSubscribers().catch(() => null) : null;
    console.log("[insight-mail]", pass, JSON.stringify(r), cleaned ? JSON.stringify(cleaned) : "");
    return Response.json({ ok: true, pass, ...r, cleaned });
  } catch (e) {
    const message = e instanceof Error ? e.message : "실패";
    console.error("[insight-mail]", pass, message);
    return Response.json({ ok: false, pass, error: message }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
