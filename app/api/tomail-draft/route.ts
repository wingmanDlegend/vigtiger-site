import { addDays, DRAFT_LEAD_DAYS, koDate, sendOrdinal, todayKst } from "@/lib/tomail/schedule";
import { draftFor } from "@/lib/tomail/service";

// 매주 목요일 오전(한국 시간) 버셀 예약 실행이 부릅니다.
// 5일 뒤가 둘째·넷째 화요일이면 그 회차의 TO 제안 메일 초안을 AI로 만듭니다. (이미 있으면 건너뜀)
// 예약 실행만 부를 수 있도록 CRON_SECRET 확인.
export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

async function slack(text: string, path: string) {
  const hook = process.env.SLACK_WEBHOOK_URL;
  if (!hook || !/^https:\/\/hooks\.slack\.com\//.test(hook)) return;
  const admin = process.env.ADMIN_URL || "https://admin.vigtiger.com";
  try {
    await fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        blocks: [
          { type: "section", text: { type: "mrkdwn", text: `✉️ *TO 제안 메일* — ${text}` } },
          { type: "actions", elements: [{ type: "button", text: { type: "plain_text", text: "초안 검토하기" }, url: `${admin}${path}` }] },
        ],
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    /* 알림 실패는 무시 */
  }
}

async function run(req: Request) {
  // CRON_SECRET이 있으면 반드시 확인. 없으면 버셀 예약 실행 표시가 있는 요청만 받음
  // (어느 쪽이든 같은 회차는 한 번만 만들어지고, 발송 5일 전 목요일에만 동작해 남용 여지가 작음)
  const secret = process.env.CRON_SECRET;
  const ok = secret
    ? req.headers.get("authorization") === `Bearer ${secret}`
    : (req.headers.get("user-agent") ?? "").startsWith("vercel-cron/");
  if (!ok) return new Response("Unauthorized", { status: 401 });
  const target = addDays(todayKst(), DRAFT_LEAD_DAYS);
  if (!sendOrdinal(target)) return Response.json({ ok: true, skipped: `${target}은 발송일이 아님` });
  try {
    const r = await draftFor(target);
    if (!r.skipped) {
      await slack(`${koDate(target)} 발송분 초안이 만들어졌어요${r.ai ? "" : " (AI 키가 없어 빈 초안)"}. 확인해 주세요.`, `/mails/${r.mail.id}`);
    }
    return Response.json({ ok: true, target, id: r.mail.id, ai: r.ai, skipped: r.skipped ?? null });
  } catch (e) {
    const message = e instanceof Error ? e.message : "실패";
    await slack(`${koDate(target)} 발송분 초안을 만들지 못했어요: ${message}`, "/mails");
    return Response.json({ ok: false, target, error: message }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
