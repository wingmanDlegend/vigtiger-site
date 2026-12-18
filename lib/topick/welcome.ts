import "server-only";
import { cfg } from "@/lib/admin/db";
import { buildMailHtml } from "@/lib/tomail/build";
import type { ToMail } from "@/lib/tomail/db";
import { addDays, koDate, nextSendDate, todayKst } from "@/lib/tomail/schedule";
import { TO_URL, WWW_URL } from "@/lib/tosite/site";

// 티오픽을 신청하자마자 보내는 첫 메일 — 가장 최근에 보낸 티오픽 회차 + 맨 위 인사
// (평소 회차는 스티비로 보내고, 이 한 통만 회사 구글 계정으로 보냄)

export const topickUnsubscribeUrl = (token: string) => `${TO_URL}/topick/unsubscribe?t=${token}`;
export const topickOneClickUrl = (token: string) => `${WWW_URL}/api/topick/unsubscribe?t=${token}`;

const FONT = "'Apple SD Gothic Neo','AppleSDGothicNeo','Pretendard','Malgun Gothic','맑은 고딕','Noto Sans KR',sans-serif";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function latestSentMail(): Promise<ToMail | null> {
  const { url, headers } = cfg();
  const r = await fetch(`${url}/rest/v1/to_mails?status=eq.sent&select=*&order=send_date.desc&limit=1`, { headers, cache: "no-store" });
  const rows: ToMail[] = r.ok ? await r.json() : [];
  return rows[0] ?? null;
}

export async function topickWelcomeMail(token: string) {
  const next = koDate(nextSendDate(addDays(todayKst(), 1)));
  const unsub = topickUnsubscribeUrl(token);
  const hello = `<b>티오픽을 신청해 주셔서 고마워요.</b> 가장 최근 티오픽을 먼저 보내 드려요. 다음 티오픽은 <b>${esc(next)}</b>에 도착해요.`;
  const mail = await latestSentMail().catch(() => null);
  if (mail && mail.doc?.sections?.some((s) => s.items.length)) {
    let html = buildMailHtml(mail.send_date, mail.doc);
    // '웹에서 보기'(스티비 전용) 자리에 인사를 넣고, 수신거부 치환자를 실제 주소로
    html = html.replace(
      /<tr><td[^>]*><a href="\$%permalink%\$"[^>]*>웹에서 보기<\/a><\/td><\/tr>/,
      `<tr><td style="padding:18px 20px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#E0E9FE;border-radius:12px;"><tr><td style="padding:14px 16px;font-family:${FONT};font-size:15px;line-height:1.7;color:#273143;word-break:keep-all;">${hello}</td></tr></table></td></tr>`,
    );
    html = html.split("$%unsubscribe%$").join(esc(unsub)).split("$%permalink%$").join(TO_URL);
    const doc = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>티오픽</title></head><body style="margin:0;padding:0;background:#EFF1F6;">${html}</body></html>`;
    const text = [
      `티오픽을 신청해 주셔서 고마워요. 가장 최근 티오픽(${koDate(mail.send_date)})을 먼저 보내 드려요. 다음 티오픽은 ${next}에 도착해요.`,
      "",
      ...mail.doc.sections.flatMap((s) => [`[${s.title}]`, ...s.items.map((it) => `- ${it.brandName} ${it.productName}`), ""]),
      `제품 전체 보기: ${TO_URL}/products`,
      `수신거부: ${unsub}`,
    ].join("\n");
    return { subject: mail.subject || "[티오픽] 신청해 주셔서 고마워요", html: doc, text };
  }
  // 아직 보낸 회차가 없으면 짧은 인사만
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#EFF1F6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EFF1F6;"><tr><td align="center" style="padding:16px 8px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:16px;border-collapse:separate;">
<tr><td style="padding:22px 20px 12px;border-bottom:2px solid #0E0E0E;font-family:${FONT};font-size:18px;font-weight:800;color:#0E0E0E;">TO PICK <span style="font-size:14px;font-weight:600;color:#6B778C;">· 대범한사람들</span></td></tr>
<tr><td style="padding:28px 20px;font-family:${FONT};font-size:16px;line-height:1.75;color:#273143;word-break:keep-all;">${hello.replace("가장 최근 티오픽을 먼저 보내 드려요. ", "")}<br><br><a href="${TO_URL}/products" style="color:#102AE0;font-weight:700;">지금 써 볼 수 있는 제품 보기</a></td></tr>
<tr><td style="padding:16px 20px 28px;border-top:1px solid #DBE2EC;font-family:${FONT};font-size:13px;line-height:1.7;color:#6B778C;"><a href="${esc(unsub)}" style="color:#6B778C;">수신거부</a> · (주)대범한사람들 · 서울특별시 강남구 논현로115길 71, 604호</td></tr>
</table></td></tr></table></body></html>`;
  return { subject: "[티오픽] 신청해 주셔서 고마워요", html, text: `티오픽을 신청해 주셔서 고마워요. 다음 티오픽은 ${next}에 도착해요.\n제품 보기: ${TO_URL}/products\n수신거부: ${unsub}` };
}

