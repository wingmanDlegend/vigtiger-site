// 티오픽 구독 확인 메일 (티오 사이트 구독 칸에서 신청했을 때만 보냄)
// 메일 프로그램마다 지원이 달라 한 겹 표 + 인라인 스타일, 휴대폰 기준(본문 16px)
const C = { bg: "#EFF1F6", ink: "#0E0E0E", body: "#273143", muted: "#6B778C", line: "#DBE2EC", accent: "#102AE0" }; // 티오픽 메일과 같은 색
const FONT = "'Apple SD Gothic Neo','AppleSDGothicNeo','Pretendard','Malgun Gothic','맑은 고딕','Noto Sans KR',sans-serif";
const COMPANY = "(주)대범한사람들 · 서울특별시 강남구 논현로115길 71, 604호 · 02-544-6290";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function topickConfirmMail(confirmUrl: string) {
  const subject = "[티오픽] 메일 받기 확인을 눌러 주세요";
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>티오픽</title></head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${C.bg};">버튼을 누르면 월 2회 티오픽 추천 메일을 받아요.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg};"><tr><td align="center" style="padding:16px 8px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:16px;border-collapse:separate;">
  <tr><td style="padding:22px 20px 12px;border-bottom:2px solid ${C.ink};font-family:${FONT};font-size:17px;line-height:1.4;font-weight:800;color:${C.ink};">TO PICK <span style="color:${C.accent};">티오픽</span></td></tr>
  <tr><td style="padding:32px 20px 8px;">
    <h1 style="margin:0 0 12px;font-family:${FONT};font-size:24px;line-height:1.4;font-weight:800;color:${C.ink};word-break:keep-all;">아래 버튼을 누르면<br>티오픽 메일을 받아요</h1>
    <p style="margin:0 0 22px;font-family:${FONT};font-size:16px;line-height:1.75;color:${C.body};word-break:keep-all;">매월 2주차·4주차 화요일에 지금 써 보기 좋은 티오(TO) 제품을 골라 보내 드려요. 버튼을 누르기 전에는 메일이 가지 않아요.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td bgcolor="${C.accent}" style="background:${C.accent};border-radius:10px;"><a href="${esc(confirmUrl)}" target="_blank" style="display:block;padding:14px 22px;font-family:${FONT};font-size:15px;line-height:1.3;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">메일 받기 확인&nbsp;&rarr;</a></td></tr></table>
    <p style="margin:22px 0 24px;font-family:${FONT};font-size:14px;line-height:1.75;color:${C.body};word-break:keep-all;">버튼이 안 눌리면 이 주소를 브라우저에 붙여 넣어 주세요.<br><span style="font-size:13px;color:${C.muted};word-break:break-all;">${esc(confirmUrl)}</span></p>
  </td></tr>
  <tr><td style="padding:16px 20px 28px;font-family:${FONT};font-size:13px;line-height:1.7;color:${C.muted};word-break:keep-all;border-top:1px solid ${C.line};">직접 신청하지 않으셨다면 이 메일은 무시해 주세요. 확인하지 않으면 메일이 가지 않고, 7일 뒤 주소가 지워져요.<br>${esc(COMPANY)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `티오픽 메일 받기 확인

아래 주소를 열면 매월 2주차·4주차 화요일에 티오픽 추천 메일을 받아요.
${confirmUrl}

직접 신청하지 않으셨다면 이 메일은 무시해 주세요.
${COMPANY}`;
  return { subject, html, text };
}
