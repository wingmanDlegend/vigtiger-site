import "server-only";
import { aiConfigured, callClaude, tidy } from "./ai";
import { byCategory, PARTIAL_VISITS_DATE, type GroupPerf, type MailPerf } from "./attribution";
import { patchMail, type MailReview } from "./db";
import { optionLabel } from "@/lib/admin/stats";
import { loadPerformance, loadProductCategories } from "./performance";
import { koDate } from "./schedule";

// 티오픽 성과 분석: 회차 숫자 → AI 분석(무엇이 반응했나·다음 회차에 반영할 점) → 다음 초안에 자동 반영
// AI에는 회차·제품·건수만 보냅니다. 신청자의 이름·이메일·연락처·채널명은 보내지 않습니다.

const pct = (n: number | null) => (n === null ? "모름" : `${n.toFixed(1)}%`);
const tally = (vals: string[]) => {
  const m = new Map<string, number>();
  for (const v of vals) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ") || "없음";
};

function perfText(p: MailPerf) {
  const s = p.mail.stats;
  const d = p.inquiries.map((q) => q.app).filter((a) => a.type === "to");
  return `■ ${koDate(p.mail.send_date)} "${p.mail.subject}"
발송 성공 ${s?.success ?? "모름"} / 오픈율 ${pct(p.openRate)} / 클릭률 ${pct(p.clickRate)} / 티오 방문 ${p.visits} / 문의 ${p.inquiries.length}건(확인 ${p.linked}, 추정 ${p.guessed}) / 진행 확정 ${p.confirmed}건${p.mail.send_date === PARTIAL_VISITS_DATE ? "\n주의: 이 회차는 발송 몇 시간 뒤부터 방문을 세기 시작해 방문 수가 실제보다 적습니다. 방문이 적다는 이유로 약했다고 판단하지 마세요." : ""}
제품별 (순서 | 주제 | 제품 | 태그 | 방문 | 문의)
${p.items.map((i) => `${i.position} | ${i.section} | ${i.brandName} ${i.productName} | ${i.tag} | ${i.visits} | ${i.inquiries}`).join("\n")}
제품이 아닌 버튼 방문: 상단 ${p.otherVisits.hero}, 하단 전체 보기 ${p.otherVisits.all}
메일에 없던 제품 문의: ${p.outside.map((o) => `${o.label} ${o.inquiries}`).join(", ") || "없음"}
문의한 채널 분류: ${tally(d.map((a) => optionLabel("to", "category", String(a.details?.category ?? ""))))}
문의한 채널 규모: ${tally(d.map((a) => optionLabel("to", "subscribers", String(a.details?.subscribers ?? ""))))}
희망 콘텐츠: ${tally(d.flatMap((a) => (Array.isArray(a.details?.contentType) ? a.details.contentType : [])).map((v) => optionLabel("to", "contentType", v)))}`;
}

const groupText = (g: GroupPerf[]) => g.map((x) => `${x.label}: ${x.shown}번 실음, 방문 ${x.visits}, 문의 ${x.inquiries}`).join("\n") || "없음";

const LIST = { type: "array", items: { type: "string" } };
const SCHEMA = {
  type: "object",
  properties: { summary: { type: "string" }, good: LIST, weak: LIST, next: LIST },
  required: ["summary", "good", "weak", "next"],
  additionalProperties: false,
};

const SYSTEM = `당신은 (주)대범한사람들 티오팀의 뉴스레터 성과 분석 담당자입니다. 티오픽은 유튜브 크리에이터에게 월 2회 보내는 무료 제품 대여 제안 메일이고, 목표는 제휴 문의(상담 신청)입니다.
- 주어진 숫자에서만 판단합니다. 없는 원인을 지어내지 않습니다. '모름'은 숫자를 아직 모른다는 뜻이고 0이 아닙니다.
- 문의는 회차마다 몇 건뿐일 수 있습니다. 한두 건으로 단정하지 말고 "아직 적지만"처럼 표본이 작다는 점을 밝힙니다. 방문 수가 있으면 함께 봅니다.
- 앞에 실린 제품은 원래 더 눌리기 쉬우니 순서의 영향도 고려합니다.
- 추정 문의는 메일 영향이 확실하지 않으니 확인 문의보다 가볍게 봅니다.
- 직전 3회 메일에 실은 제품은 다시 실을 수 없습니다. 같은 제품을 또 넣으라고 하지 말고 비슷한 분류·장면으로 제안합니다.
- 말투는 해요체, 담백하게. 줄표(—)와 이모지는 쓰지 않습니다.
[제출 JSON]
summary: 이번 회차 결과 요약 2문장
good: 반응이 있었던 점 0~3개 (숫자 포함, 한 문장씩)
weak: 반응이 약했던 점 0~3개 (숫자 포함, 한 문장씩)
next: 다음 회차 초안에 반영할 점 2~4개. 제품 분류, 주제 장면, 순서, 제목, 소개 문구 중 무엇을 어떻게 할지 바로 쓸 수 있는 한 문장(80자 이내)으로. 한 번에 여러 가지를 바꾸면 효과를 알 수 없으니 확인해 볼 점은 1~2개로 좁힙니다.`;

const lines = (v: unknown, n: number) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string").map((x) => tidy(x.trim().slice(0, 300))).filter(Boolean).slice(0, n);

const hasSignal = (p: MailPerf) => p.visits + p.inquiries.length > 0 || !!p.mail.stats?.success;

/** 한 회차 분석을 새로 만들어 저장 */
export async function createReview(sendDate: string, perfs: MailPerf[], cat: Map<string, string>): Promise<MailReview> {
  const i = perfs.findIndex((p) => p.mail.send_date === sendDate);
  const p = perfs[i];
  if (!p) throw new Error("발송한 회차를 찾지 못했어요.");
  if (!hasSignal(p)) throw new Error("아직 방문이나 문의가 없어 분석할 숫자가 없어요.");
  const past = perfs.slice(i + 1, i + 4);
  const user = `[분석할 회차]
${perfText(p)}

[이전 회차 (비교용)]
${past.length ? past.map(perfText).join("\n\n") : "없음 (첫 측정 회차)"}

[분류별 누적]
${groupText(byCategory(perfs.slice(i), (id) => cat.get(id)))}`;
  const { data } = await callClaude(SYSTEM, user, SCHEMA, 8000, 90_000);
  const next = lines(data.next, 5);
  const summary = typeof data.summary === "string" ? tidy(data.summary.trim().slice(0, 600)) : "";
  if (!summary || !next.length) throw new Error("AI 분석을 읽지 못했어요. 다시 시도해 주세요.");
  const review: MailReview = { summary, good: lines(data.good, 3), weak: lines(data.weak, 3), next, at: new Date().toISOString(), basis: { visits: p.visits, inquiries: p.inquiries.length }, edited_at: null };
  await patchMail(p.mail.id, { review });
  p.mail.review = review;
  return review;
}

/**
 * 다음 초안에 넣을 성과 자료. 직전 회차 분석이 없거나 그 뒤로 숫자가 바뀌었으면 새로 분석합니다.
 * 담당자가 고친 '반영할 점'은 덮어쓰지 않습니다. 측정된 숫자가 없으면 null.
 */
export async function learningFor(sendDate: string): Promise<{ text: string; meta: Record<string, unknown> } | null> {
  const all = await loadPerformance(8, sendDate);
  const perfs = all.filter(hasSignal);
  if (!perfs.length) return null;
  const cat = await loadProductCategories();
  const last = perfs[0];
  const r = last.mail.review;
  const stale = !r || (!r.edited_at && (r.basis.visits !== last.visits || r.basis.inquiries !== last.inquiries.length));
  if (stale && aiConfigured()) await createReview(last.mail.send_date, perfs, cat).catch((e) => console.error("[tomail] 성과 분석 실패", e instanceof Error ? e.message : e));
  const review = last.mail.review;
  const text = `[지난 티오픽 성과 (방문=메일에서 티오로 들어온 수, 문의=상담 신청 수)]
${perfs.slice(0, 4).map(perfText).join("\n\n")}

[분류별 누적]
${groupText(byCategory(perfs, (id) => cat.get(id)))}
${review?.next.length ? `\n[이번 회차에 반영할 점]\n${review.next.map((t) => `- ${t}`).join("\n")}\n` : ""}
성과를 쓰는 법: 위 '반영할 점'을 이번 계절·주제에 맞는 범위에서 따릅니다. 건수가 적으면 우연일 수 있으니 전체를 한쪽으로 몰지 않습니다. 담당자 요청이 있으면 그 요청이 우선입니다. note에는 지난 성과에서 무엇을 반영했는지 한 문장을 꼭 넣고, 메일 본문에는 성과나 신청 수를 쓰지 않습니다.`;
  return { text, meta: { from: last.mail.send_date, mails: perfs.length, visits: last.visits, inquiries: last.inquiries.length, next: review?.next ?? [] } };
}
