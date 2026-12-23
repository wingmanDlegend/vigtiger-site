// TO 제안 메일(티오픽) → 스티비 "HTML 에디터로 만들기"에 붙여 넣는 HTML
//
// 스티비 HTML 에디터 제약: <style>/<head>/<body>/<script> 등을 쓸 수 없어 화면 폭별 스타일(미디어 쿼리)이 불가능합니다.
// 그래서 휴대폰 기준으로 짜고(한 겹 표, 여백 한 번만, 본문 16px), PC에서는 최대 600px로만 넓어지게 합니다.
// 치환자: $%unsubscribe%$(수신거부), $%permalink%$(웹에서 보기), 미리보기 문구는 id="$stb-htmlv3$" 표.

export type MailItem = {
  productId: string;
  brandId: string;
  brandName: string;
  productName: string;
  tag: string; // 카드 맨 위 한 줄 (예: "눈비에 젖은 신발, 다음 날 또 신어야 할 때")
  desc: string; // 두 문장 안팎 소개
  image?: string | null; // 절대 주소 (없으면 사진 칸 없이)
};

export type MailSection = { title: string; desc: string; items: MailItem[] };

export type MailDoc = {
  label: string; // 머리말 오른쪽 (예: "12월 2주차")
  preheader: string; // 받은 편지함 미리 보기 문구
  heroTitle: string; // 줄바꿈(\n) 가능
  heroSub: string;
  hero?: { src: string; alt: string } | null; // 회차 대표 이미지 (부제와 버튼 사이)
  greeting: string;
  intro: string[]; // 문단
  sections: MailSection[];
  closingTitle: string;
  closingBody: string;
  showImages: boolean;
  campaign: string; // 링크 추적용 회차 이름 (예: topick_20261223)
};

const C = {
  bg: "#EFF1F6",
  card: "#F6F9FB",
  line: "#DBE2EC",
  ink: "#0E0E0E",
  body: "#273143",
  sub: "#47546B",
  muted: "#6B778C",
  blue: "#102AE0",
  chipBg: "#E0E9FE",
  noteBg: "#FFFBE6",
  noteLine: "#FCE278",
  noteInk: "#8A3608",
  howBg: "#F0F4FB",
  howLine: "#D4DEF7",
};

const FONT =
  "'Apple SD Gothic Neo','AppleSDGothicNeo','Pretendard','Malgun Gothic','맑은 고딕','Noto Sans KR',sans-serif";

const TO_URL = "https://to.vigtiger.com";

export const MAIL_FIXED = {
  notice: {
    title: "신청 전 확인해 주세요",
    body: "메일 회신으로는 신청 접수가 누락될 수 있어요. 공동구매로 소개하고 싶은 제품이 있다면 각 제품의 ‘이 제품 문의하기’ 버튼을 눌러 신청서로 접수해 주세요.",
  },
  how: {
    eyebrow: "티오 이용 방법",
    title: "마음에 드는 제품을 골라\n공동구매로 소개하세요",
    lead: "상담 신청부터 공동구매 오픈까지 4단계로 간단하게 진행돼요.",
    steps: [
      ["상담 신청", "공동구매로 소개할 제품을 골라 신청서를 보내요."],
      ["조건·일정 협의", "판매 조건과 일정, 제품을 받는 방식을 정해요."],
      ["제품 확인·콘텐츠 준비", "제품을 직접 써 보고 소개할 내용을 정해요."],
      ["공동구매 오픈", "공동구매를 열고, 진행하는 동안 도와 드려요."],
    ] as [string, string][],
  },
  story: {
    eyebrow: "티오픽 성공 사례",
    title: "이로운살림 채널의 스팀 에어프라이어 공동구매",
    stats: [
      ["4차", "공동구매 연속 진행"],
      ["700대+", "누적 판매"],
    ] as [string, string][],
    body: "청소가 쉬운 ‘풀무원 스팀 에어프라이어’를 직접 골라 실사용 중심으로 리뷰하고, 쇼츠로 사전 예고해 관심을 끌어올렸습니다. 과장 없는 콘텐츠와 구독자 혜택이 더해져",
    bodyStrong: "4차 공동구매, 700여 대 이상 판매",
    bodyTail: "로 이어졌어요.",
  },
  contacts: [
    ["신청 접수", "티오 공동구매 상담 신청", `${TO_URL}/products`],
    ["전화 문의", "02-544-6290", "tel:025446290"],
    ["메일 문의", "sales@vigtiger.co.kr", "mailto:sales@vigtiger.co.kr"],
    ["카톡 문의", "비즈니스 파트너 카카오채널", "http://pf.kakao.com/_RXfrG/chat"],
    ["홈페이지", "vigtiger.com", "https://vigtiger.com/"],
  ] as [string, string, string][],
  company: "(주)대범한사람들",
  address: "서울특별시 강남구 논현로115길 71, 604호",
  phone: "02-544-6290",
  email: "sales@vigtiger.co.kr",
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const br = (s: string) => esc(s).replace(/\n/g, "<br>");

function track(url: string, campaign: string, content?: string) {
  if (!url.startsWith(TO_URL)) return url;
  const u = new URL(url);
  u.searchParams.set("utm_source", "stibee");
  u.searchParams.set("utm_medium", "email");
  u.searchParams.set("utm_campaign", campaign);
  if (content) u.searchParams.set("utm_content", content);
  return u.toString();
}

export function applyUrl(it: Pick<MailItem, "brandId" | "productId">) {
  return `${TO_URL}/apply?brand=${encodeURIComponent(it.brandId)}&product=${encodeURIComponent(it.productId)}`;
}

/** 표 한 칸짜리 버튼 (스티비·Gmail·네이버 메일에서 모두 누르기 쉬운 크기) */
function button(href: string, label: string, opts: { bg?: string; full?: boolean; size?: number } = {}) {
  const bg = opts.bg ?? C.blue;
  const width = opts.full ? 'width="100%" ' : "";
  return `<table role="presentation" ${width}cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;${opts.full ? "width:100%;" : "margin:0 auto;"}"><tr><td align="center" bgcolor="${bg}" style="background:${bg};border-radius:10px;"><a href="${esc(href)}" target="_blank" style="display:block;padding:15px 26px;font-family:${FONT};font-size:${opts.size ?? 16}px;line-height:1.3;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">${esc(label)}&nbsp;&rarr;</a></td></tr></table>`;
}

const p = (text: string, style = "") =>
  `<p style="margin:0;font-family:${FONT};font-size:16px;line-height:1.75;color:${C.body};word-break:keep-all;${style}">${text}</p>`;

function card(it: MailItem, campaign: string, showImages: boolean) {
  const href = track(applyUrl(it), campaign, it.productId.slice(0, 8));
  const head = `
    <p style="margin:0 0 8px;"><span style="display:inline-block;padding:4px 10px;border-radius:6px;background:${C.chipBg};font-family:${FONT};font-size:13px;line-height:1.5;font-weight:700;color:${C.blue};word-break:keep-all;">${esc(it.tag)}</span></p>
    <p style="margin:0 0 2px;font-family:${FONT};font-size:14px;line-height:1.5;font-weight:600;color:${C.muted};">${esc(it.brandName)}</p>
    <p style="margin:0;font-family:${FONT};font-size:18px;line-height:1.45;font-weight:800;color:${C.ink};word-break:keep-all;">${esc(it.productName)}</p>`;
  const top =
    showImages && it.image
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td width="92" valign="top" style="width:92px;padding:0 14px 0 0;"><a href="${esc(href)}" target="_blank"><img src="${esc(it.image)}" width="92" height="92" alt="${esc(it.productName)}" style="display:block;width:92px;height:92px;border-radius:10px;border:1px solid ${C.line};background:#FFFFFF;object-fit:contain;"></a></td>
          <td valign="middle">${head}</td></tr></table>`
      : head;
  return `
  <tr><td style="padding:0 0 14px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:${C.card};border:1px solid ${C.line};border-radius:14px;">
      <tr><td style="padding:18px 18px 18px;">
        ${top}
        ${p(esc(it.desc), "margin:12px 0 16px;font-size:15.5px;")}
        ${button(href, "이 제품 문의하기", { bg: C.ink, full: true, size: 15 })}
      </td></tr>
    </table>
  </td></tr>`;
}

function section(s: MailSection, i: number, campaign: string, showImages: boolean) {
  return `
  <tr><td style="padding:${i === 0 ? 8 : 26}px 20px 4px;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td width="30" height="30" align="center" bgcolor="${C.blue}" style="width:30px;height:30px;background:${C.blue};border-radius:8px;font-family:${FONT};font-size:15px;font-weight:800;color:#FFFFFF;">${i + 1}</td>
      <td style="padding-left:10px;font-family:${FONT};font-size:21px;line-height:1.4;font-weight:800;color:${C.ink};word-break:keep-all;">${esc(s.title)}</td>
    </tr></table>
    ${s.desc ? p(esc(s.desc), `margin:10px 0 16px;font-size:15.5px;color:${C.sub};`) : `<div style="height:14px;line-height:14px;">&nbsp;</div>`}
  </td></tr>
  <tr><td style="padding:0 20px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      ${s.items.map((it) => card(it, campaign, showImages)).join("")}
    </table>
  </td></tr>`;
}

const divider = `<tr><td style="padding:0 20px;"><div style="height:1px;line-height:1px;background:${C.line};">&nbsp;</div></td></tr>`;

export function renderMail(d: MailDoc): string {
  const F = MAIL_FIXED;
  const camp = d.campaign;
  const steps = F.how.steps
    .map(
      ([t, desc], i) => `
      <tr><td style="padding:0 0 8px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:#FFFFFF;border:1px solid ${C.howLine};border-radius:10px;"><tr>
          <td width="64" valign="top" style="width:64px;padding:14px 0 14px 14px;font-family:${FONT};font-size:12px;line-height:1.6;font-weight:800;color:${C.blue};letter-spacing:0.04em;">STEP ${String(i + 1).padStart(2, "0")}</td>
          <td style="padding:12px 14px 12px 6px;"><p style="margin:0;font-family:${FONT};font-size:16px;line-height:1.5;font-weight:800;color:${C.ink};">${esc(t)}</p>${p(esc(desc), `font-size:15px;line-height:1.6;color:${C.sub};`)}</td>
        </tr></table>
      </td></tr>`,
    )
    .join("");
  const stats = F.story.stats
    .map(
      ([n, l], i) => `<td width="50%" valign="top" style="width:50%;padding:${i === 0 ? "0 5px 0 0" : "0 0 0 5px"};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:${C.howBg};border:1px solid ${C.howLine};border-radius:10px;"><tr><td style="padding:14px 16px;">
          <p style="margin:0;font-family:${FONT};font-size:26px;line-height:1.25;font-weight:800;color:${C.blue};">${esc(n)}</p>
          <p style="margin:2px 0 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${C.sub};">${esc(l)}</p>
        </td></tr></table></td>`,
    )
    .join("");
  const contacts = F.contacts
    .map(
      ([k, v, href]) => `<tr>
        <td width="84" valign="top" style="width:84px;padding:11px 0;border-top:1px solid ${C.line};font-family:${FONT};font-size:14px;line-height:1.6;font-weight:700;color:${C.muted};">${esc(k)}</td>
        <td valign="top" style="padding:11px 0;border-top:1px solid ${C.line};font-family:${FONT};font-size:15px;line-height:1.6;"><a href="${esc(track(href, camp, "contact"))}" target="_blank" style="color:${C.ink};text-decoration:underline;">${esc(v)}</a></td>
      </tr>`,
    )
    .join("");

  return `<table id="$stb-htmlv3$" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="display:none;visibility:hidden;mso-hide:all;height:0;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;"><tr><td>${esc(d.preheader)}</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg};">
<tr><td align="center" style="padding:16px 8px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:16px;border-collapse:separate;">

  <tr><td style="padding:12px 20px 0;text-align:right;font-family:${FONT};font-size:12px;line-height:1.5;"><a href="$%permalink%$" target="_blank" style="color:${C.muted};text-decoration:underline;">웹에서 보기</a></td></tr>

  <tr><td style="padding:10px 20px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom:2px solid ${C.ink};"><tr>
      <td style="padding:0 0 12px;font-family:${FONT};font-size:18px;line-height:1.4;font-weight:800;color:${C.ink};">TO PICK <span style="font-size:14px;font-weight:600;color:${C.muted};">· 대범한사람들</span></td>
      <td align="right" style="padding:0 0 12px;font-family:${FONT};font-size:14px;line-height:1.4;font-weight:700;color:${C.ink};white-space:nowrap;">${esc(d.label)}</td>
    </tr></table>
  </td></tr>

  <tr><td align="center" style="padding:36px 20px 8px;">
    <h1 style="margin:0;font-family:${FONT};font-size:29px;line-height:1.38;font-weight:800;color:${C.ink};letter-spacing:-0.02em;word-break:keep-all;">${br(d.heroTitle)}</h1>
    ${p(br(d.heroSub), `margin:12px 0 0;font-size:16px;color:${C.sub};text-align:center;`)}
  </td></tr>
  ${
    d.hero
      ? `<tr><td align="center" style="padding:24px 20px 0;"><img src="${esc(d.hero.src)}" width="560" alt="${esc(d.hero.alt)}" style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:14px;"></td></tr>`
      : ""
  }
  <tr><td style="padding:${d.hero ? 24 : 20}px 20px 32px;">${button(track(`${TO_URL}/`, camp, "hero"), "티오 서비스 알아보기", { size: 15 })}</td></tr>

  ${divider}

  <tr><td style="padding:28px 20px 28px;">
    <p style="margin:0 0 14px;font-family:${FONT};font-size:18px;line-height:1.55;font-weight:800;color:${C.ink};word-break:keep-all;">${esc(d.greeting)}</p>
    ${d.intro.map((t, i) => p(esc(t), i < d.intro.length - 1 ? "margin:0 0 12px;" : "")).join("")}
  </td></tr>

  ${divider}
  <tr><td style="height:20px;line-height:20px;font-size:1px;">&nbsp;</td></tr>

  ${d.sections.map((s, i) => section(s, i, camp, d.showImages)).join("")}

  <tr><td style="padding:16px 20px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:${C.noteBg};border:1px solid ${C.noteLine};border-radius:12px;"><tr><td style="padding:16px 18px;">
      <p style="margin:0 0 6px;font-family:${FONT};font-size:15px;line-height:1.5;font-weight:800;color:${C.noteInk};">${esc(F.notice.title)}</p>
      ${p(esc(F.notice.body), "font-size:15px;line-height:1.7;")}
    </td></tr></table>
  </td></tr>

  <tr><td style="padding:28px 20px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:${C.howBg};border:1px solid ${C.howLine};border-radius:14px;"><tr><td style="padding:22px 16px 14px;">
      <p style="margin:0 0 6px;font-family:${FONT};font-size:13px;line-height:1.5;font-weight:800;color:${C.blue};">${esc(F.how.eyebrow)}</p>
      <p style="margin:0 0 8px;font-family:${FONT};font-size:21px;line-height:1.45;font-weight:800;color:${C.ink};word-break:keep-all;">${br(F.how.title)}</p>
      ${p(esc(F.how.lead), `margin:0 0 14px;font-size:15px;color:${C.sub};`)}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${steps}</table>
    </td></tr></table>
  </td></tr>

  <tr><td style="padding:28px 20px 0;">
    <p style="margin:0 0 6px;font-family:${FONT};font-size:13px;line-height:1.5;font-weight:800;color:${C.blue};">${esc(F.story.eyebrow)}</p>
    <p style="margin:0 0 14px;font-family:${FONT};font-size:20px;line-height:1.45;font-weight:800;color:${C.ink};word-break:keep-all;">${esc(F.story.title)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${stats}</tr></table>
    ${p(`${esc(F.story.body)} <strong style="color:${C.ink};">${esc(F.story.bodyStrong)}</strong>${esc(F.story.bodyTail)}`, "margin:14px 0 0;")}
  </td></tr>

  <tr><td style="padding:32px 20px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;background:${C.howBg};border-radius:14px;"><tr><td style="padding:24px 18px;">
      <p style="margin:0 0 8px;font-family:${FONT};font-size:21px;line-height:1.45;font-weight:800;color:${C.ink};word-break:keep-all;">${esc(d.closingTitle)}</p>
      ${p(esc(d.closingBody), "margin:0 0 18px;")}
      ${button(track(`${TO_URL}/products`, camp, "all"), "티오 제품 보러 가기", { full: true })}
    </td></tr></table>
  </td></tr>

  <tr><td style="padding:32px 20px 24px;">
    <p style="margin:0 0 10px;font-family:${FONT};font-size:16px;line-height:1.5;font-weight:800;color:${C.ink};">(주)대범한사람들 유튜브 파트너팀</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom:1px solid ${C.line};">${contacts}</table>
  </td></tr>

  <tr><td style="padding:0 20px 28px;font-family:${FONT};font-size:13px;line-height:1.7;color:${C.muted};word-break:keep-all;">
    ${esc(F.company)} · ${esc(F.email)} · ${esc(F.phone)}<br>${esc(F.address)}<br>
    이 메일은 티오(TO) 서비스 소식 수신에 동의하신 분께 발송됩니다.<br>
    <a href="$%unsubscribe%$" target="_blank" style="color:${C.muted};text-decoration:underline;">수신거부</a>&nbsp;&nbsp;<a href="$%unsubscribe%$" target="_blank" style="color:${C.muted};text-decoration:underline;">Unsubscribe</a>
  </td></tr>

</table>
</td></tr>
</table>`;
}
