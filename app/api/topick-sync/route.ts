import { refreshRecentStats } from "@/lib/tomail/performance";
import { cleanupTopick, syncWithStibee } from "@/lib/topick/service";

// 매일 새벽 티오픽 수신자 ↔ 스티비 주소록 맞추기 + 오래된 개인정보 정리 + 최근 티오픽 스티비 숫자 갱신 (버셀 예약 실행)
export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

async function run(req: Request) {
  const secret = process.env.CRON_SECRET;
  const ok = secret ? req.headers.get("authorization") === `Bearer ${secret}` : (req.headers.get("user-agent") ?? "").startsWith("vercel-cron/");
  if (!ok) return new Response("Unauthorized", { status: 401 });
  // 수신자 맞추기가 실패해도 성과 숫자는 따로 갱신
  const stats = await refreshRecentStats().catch((e) => ({ error: e instanceof Error ? e.message : "갱신 실패" }));
  try {
    const sync = await syncWithStibee({ budgetMs: 220_000 });
    const cleaned = await cleanupTopick().catch((e) => ({ error: e instanceof Error ? e.message : "정리 실패" }));
    console.log("[topick-sync]", JSON.stringify(sync), JSON.stringify(cleaned), JSON.stringify(stats));
    return Response.json({ ok: sync.ok, sync, cleaned, stats });
  } catch (e) {
    const message = e instanceof Error ? e.message : "실패";
    console.error("[topick-sync]", message);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
