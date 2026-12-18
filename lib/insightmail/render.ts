// 인사이트 메일 HTML·텍스트 (구독 확인 메일, 매일 아침 메일)
// 메일 프로그램마다 지원이 달라 한 겹 표 + 인라인 스타일로, 휴대폰 기준(본문 16px)으로 짭니다.
import { cleanItemTitle, formatKoDate, KIND_META, postPath, safeUrl, type InsightPost } from "@/lib/insights";

export const SITE = "https://www.vigtiger.com";

const C = { bg: "#F4F4F2", ink: "#111111", body: "#2B2B2B", sub: "#555555", muted: "#707070", line: "#E2E2E2", accent: "#FF6A1F", accentBg: "#FFF1E8", card: "#FAFAF8" };
const FONT = "'Apple SD Gothic Neo','AppleSDGothicNeo','Pretendard','Malgun Gothic','맑은 고딕','Noto Sans KR',sans-serif";
const COMPANY = "(주)대범한사람들 · 서울특별시 강남구 논현로115길 71, 604호 · 02-544-6290";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function track(url: string, campaign: string, content: string) {
  const u = new URL(url);
  u.searchParams.set("utm_source", "insight_mail");
  u.searchParams.set("utm_medium", "email");
  u.searchParams.set("utm_campaign", campaign);
  u.searchParams.set("utm_content", content);
  return u.toString();
}

function button(href: string, label: string, bg = C.ink) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td bgcolor="${bg}" style="background:${bg};border-radius:10px;"><a href="${esc(href)}" target="_blank" style="display:block;padding:14px 22px;font-family:${FONT};font-size:15px;line-height:1.3;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">${esc(label)}&nbsp;&rarr;</a></td></tr></table>`;
}

const p = (t: string, style = "") =>
  `<p style="margin:0;font-family:${FONT};font-size:16px;line-height:1.75;color:${C.body};word-break:keep-all;${style}">${t}</p>`;

function shell(inner: string, preheader: string, footer: string) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>대범한사람들 인사이트</title></head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${C.bg};">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg};"><tr><td align="center" style="padding:16px 8px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:16px;border-collapse:separate;">
  <tr><td style="padding:22px 20px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom:2px solid ${C.ink};"><tr>
      <td style="padding:0 0 12px;font-family:${FONT};font-size:17px;line-height:1.4;font-weight:800;color:${C.ink};">대범한사람들 <span style="color:${C.accent};">인사이트</span></td>
    </tr></table>
  </td></tr>
  ${inner}
  <tr><td style="padding:8px 20px 28px;font-family:${FONT};font-size:13px;line-height:1.7;color:${C.muted};word-break:keep-all;border-top:1px solid ${C.line};">
    <div style="height:16px;line-height:16px;">&nbsp;</div>${footer}<br>${esc(COMPANY)}
  </td></tr>
</table></td></tr></table></body></html>`;
}

/** 구독 확인 메일 */
export function confirmMail(confirmUrl: string) {
  const subject = "[대범한사람들 인사이트] 구독 확인을 눌러 주세요";
  const inner = `
  <tr><td style="padding:32px 20px 8px;">
    <h1 style="margin:0 0 12px;font-family:${FONT};font-size:24px;line-height:1.4;font-weight:800;color:${C.ink};word-break:keep-all;">아래 버튼을 누르면<br>구독이 시작돼요</h1>
    ${p("업계 동향과 Hot Contents를 평일 아침마다 이 주소로 보내 드려요. 버튼을 누르기 전에는 메일이 가지 않아요.", "margin:0 0 22px;")}
    ${button(confirmUrl, "구독 확인", C.accent)}
    ${p(`버튼이 안 눌리면 이 주소를 브라우저에 붙여 넣어 주세요.<br><span style="font-size:13px;color:${C.muted};word-break:break-all;">${esc(confirmUrl)}</span>`, "margin:22px 0 24px;font-size:14px;")}
  </td></tr>`;
  const footer = "직접 신청하지 않으셨다면 이 메일은 무시해 주세요. 확인하지 않으면 구독되지 않아요.";
  const text = `대범한사람들 인사이트 구독 확인

아래 주소를 열면 구독이 시작돼요. 업계 동향과 Hot Contents를 평일 아침마다 보내 드려요.
${confirmUrl}

직접 신청하지 않으셨다면 이 메일은 무시해 주세요.
${COMPANY}`;
  return { subject, html: shell(inner, "버튼을 누르면 평일 아침마다 업계 동향과 Hot Contents를 받아 보실 수 있어요.", footer), text };
}

/** 매일 아침 메일 — 그날 게시된 업계 동향·Hot Contents */
export function dailyMail(date: string, posts: InsightPost[], unsubscribeUrl: string) {
  const campaign = `insight_${date.replace(/-/g, "")}`;
  const ordered = (["trends", "hot"] as const).map((k) => posts.find((x) => x.kind === k)).filter((x): x is InsightPost => !!x);
  const first = ordered[0];
  const subject = `[대범한사람들 인사이트] ${first ? first.title : "오늘의 크리에이터 마케팅 이슈"}`;
  const preheader = ordered.map((x) => `${KIND_META[x.kind].label}: ${x.title}`).join(" · ");

  const section = (post: InsightPost, i: number) => {
    const m = KIND_META[post.kind];
    const url = track(`${SITE}${postPath(post)}`, campaign, post.kind);
    const items = post.items.slice(0, 5);
    const rows = items
      .map((it) => {
        const href = safeUrl(it.url);
        const title = esc(cleanItemTitle(it.title));
        const meta = post.kind === "hot" ? [it.platform, it.creator].filter(Boolean).join(" · ") : it.source;
        return `<tr><td style="padding:10px 0;border-top:1px solid ${C.line};">
          <p style="margin:0 0 2px;font-family:${FONT};font-size:12px;line-height:1.5;font-weight:700;color:${C.muted};">${esc(it.region)}${meta ? ` · ${esc(meta)}` : ""}</p>
          <p style="margin:0;font-family:${FONT};font-size:15.5px;line-height:1.55;font-weight:700;word-break:keep-all;">${href ? `<a href="${esc(href)}" target="_blank" style="color:${C.ink};text-decoration:none;">${title}</a>` : `<span style="color:${C.ink};">${title}</span>`}</p>
        </td></tr>`;
      })
      .join("");
    const more = post.items.length - items.length;
    return `
  <tr><td style="padding:${i === 0 ? 28 : 36}px 20px 0;">
    <p style="margin:0 0 6px;"><span style="display:inline-block;padding:4px 10px;border-radius:6px;background:${C.accentBg};font-family:${FONT};font-size:13px;line-height:1.5;font-weight:800;color:${C.accent};">${esc(m.label)}</span></p>
    <h2 style="margin:0 0 10px;font-family:${FONT};font-size:21px;line-height:1.45;font-weight:800;color:${C.ink};word-break:keep-all;"><a href="${esc(url)}" target="_blank" style="color:${C.ink};text-decoration:none;">${esc(post.title)}</a></h2>
    ${post.intro ? p(esc(post.intro), "margin:0 0 14px;") : ""}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>
    ${more > 0 ? p(`외 ${more}건은 전체 글에서 볼 수 있어요.`, `margin:8px 0 0;font-size:14px;color:${C.muted};`) : ""}
    <div style="height:16px;line-height:16px;">&nbsp;</div>
    ${button(url, `${m.label} 전체 읽기`)}
  </td></tr>`;
  };

  const inner = `
  <tr><td style="padding:24px 20px 0;">
    <p style="margin:0;font-family:${FONT};font-size:14px;line-height:1.5;font-weight:700;color:${C.muted};">${esc(formatKoDate(date))}</p>
    <h1 style="margin:4px 0 0;font-family:${FONT};font-size:25px;line-height:1.4;font-weight:800;color:${C.ink};letter-spacing:-0.02em;word-break:keep-all;">오늘의 크리에이터 마케팅 이슈</h1>
  </td></tr>
  ${ordered.map(section).join("")}
  <tr><td style="padding:36px 20px 24px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:${C.card};border:1px solid ${C.line};border-radius:12px;"><tr><td style="padding:18px;">
      ${p("크리에이터 광고·공동구매·제품 체험을 고민하고 계신가요? 대범한사람들과 이야기해 보세요.", "margin:0 0 12px;font-size:15px;")}
      <a href="${esc(track(`${SITE}/#contact`, campaign, "contact"))}" target="_blank" style="font-family:${FONT};font-size:15px;font-weight:700;color:${C.accent};text-decoration:underline;">협업 상담 신청하기</a>
    </td></tr></table>
  </td></tr>`;

  const footer = `대범한사람들 인사이트 메일을 구독하신 분께 보내 드려요.<br><a href="${esc(unsubscribeUrl)}" target="_blank" style="color:${C.muted};text-decoration:underline;">수신거부</a> · <a href="${esc(track(`${SITE}/insights`, campaign, "footer"))}" target="_blank" style="color:${C.muted};text-decoration:underline;">인사이트 전체 보기</a>`;

  const text = [
    `대범한사람들 인사이트 · ${formatKoDate(date)}`,
    "",
    ...ordered.flatMap((x) => [
      `[${KIND_META[x.kind].label}] ${x.title}`,
      x.intro ?? "",
      ...x.items.slice(0, 5).map((it) => `- ${cleanItemTitle(it.title)} (${it.region}${it.source ? `, ${it.source}` : ""})`),
      `전체 읽기: ${SITE}${postPath(x)}`,
      "",
    ]),
    `수신거부: ${unsubscribeUrl}`,
    COMPANY,
  ].join("\n");

  return { subject, html: shell(inner, preheader, footer), text };
}
