import "server-only";
import { jsonrepair } from "jsonrepair";
import { cfg } from "@/lib/admin/db";
import type { Candidate } from "./candidates";
import { GREETING, type DocItem, type MailDocData, type ToMail } from "./db";
import { koDate } from "./schedule";

// 클로드 API로 TO 제안 메일(티오픽) 초안을 만듭니다.
// AI는 "내용"(주제·제품 선택·문구)만 JSON으로 돌려주고, 메일 모양과 링크는 lib/tomail/render.ts가 만듭니다.
// 제품은 P1, P2… 번호로만 고르게 해서 없는 제품을 지어내지 못하게 합니다.

export const MODEL = process.env.TOMAIL_MODEL || "claude-sonnet-5-5";

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const STYLE = `
[티오픽 메일 작성 규칙]
- 받는 사람: 유튜브 채널 담당자(크리에이터). 목적: 티오(TO)에서 채널 구독자에게 공동구매로 소개하기 좋은 제품을 제안하고 "이 제품 문의하기"를 누르게 하는 것. "무료", "대여", "협찬"이라고 쓰지 않습니다(제품마다 지원 방식이 다름).
- 크리에이터는 물건을 사는 사람이 아니라 공동구매를 여는 사람입니다. "공동구매하세요", "공동구매하고 싶은 제품"처럼 쓰지 않고 "공동구매로 소개하기 좋은", "공동구매를 열어 보세요"처럼 씁니다. 메일마다 한두 번이면 충분합니다.
- 말투: 해요체. 담백하게. 과장·감탄·광고 문구 금지("역대급", "필수템", "강력 추천" 등). 가격·할인·효능 단정 금지.
- 제품 소개는 "어떤 장면에서 쓰면 좋은지"를 구체적인 생활 장면으로 씁니다. 둘째 문장은 채널에서 찍기 좋은 장면(전후 비교, 브이로그 한 장면 등)을 제안해도 좋습니다. 주어진 제품명·특징에 없는 기능을 지어내지 않습니다.
- 금지: 줄표(—, –), "~가 아니라 ~다" 식 대비 문장, 마지막 한 줄 요약 문장, 이모지.
- 띄어쓰기: "써 보고", "써 보세요", "안내해 드립니다"처럼 띄어 씁니다.
- 구성: 주제(섹션) 2~3개, 제품은 모두 7~9개, 섹션마다 3~4개. 한 브랜드는 한 메일에 최대 2개(되도록 1개).
- 계절·시기·요즘 이슈에 맞는 주제를 정하고, 그 주제의 장면에 맞는 제품을 고릅니다. 상담 신청이 많았거나 새로 올라온 제품, 핫딜 제품은 주제에 맞으면 우선합니다.
- 길이: 큰 제목(heroTitle)은 두 줄, 줄마다 14자 이내, 줄바꿈은 \\n. 부제(heroSub) 40자 안팎.
  인사 뒤 소개(intro) 2문단, 문단마다 1~2문장. 섹션 제목 20자 이내, 섹션 설명 1~2문장.
  제품 태그(tag)는 그 제품을 쓰는 장면 한 줄, 25자 이내. 제품 소개(desc)는 2문장, 90~150자.
- 메일 제목(subject): "[티오픽] " 뒤에 주제 장면 두 개를 잇고 "추천템 N가지"로 끝냅니다. 예) [티오픽] 여행부터 홈파티까지, 연말 콘텐츠에 담기 좋은 추천템 7가지
- 미리 보기 문구(preheader): 받은 편지함에 보일 한 문장, 50자 안팎.

[예시 1: 11월 4주차]
제목: [티오픽] 냉동실 정리부터 따뜻한 집밥까지, 겨울 주방 추천템 9가지
큰 제목: 냉동실 정리부터\\n따뜻한 저녁 한 끼까지 / 부제: 겨울 집밥을 준비하고, 먹고, 정리하는 데 어울리는 티오픽 9가지
소개: 이번 티오픽에서는 연말 장보기를 앞두고 냉동실을 정리하는 순간부터 따뜻한 저녁을 차리고 주방을 마무리하는 순간까지, 겨울 집밥에 어울리는 제품을 골랐어요. / 냉동실 정리 전후를 담은 살림 쇼츠나 따끈한 밀키트로 차리는 저녁 브이로그처럼, 채널에 어울리는 장면을 떠올리며 둘러보세요.
섹션: 1 냉동실 정리와 요리 준비(남은 식재료는 한 끼씩 나눠 두고, 필요할 때 한 통씩 꺼내 써요.) 2 집에서 먹는 따뜻한 한 끼(팬에 볶아 먹는 닭갈비부터 국물까지 떠먹는 낙곱새, 한 상에 곁들이기 좋은 사이다를 골랐어요.) 3 식사 후 주방 정리(조리대부터 싱크대, 설거지한 그릇까지 저녁 식사 뒤 손이 가는 곳을 차례로 정리해요.)
제품: 태그 "남은 재료는 한 끼씩" / 비트리 프레시 냉동용기 세트 / 조금씩 남은 대파나 채소를 한 끼 분량으로 나눠 담기 좋은 냉동용기예요. 봉지째 쌓여 있던 식재료를 정리하는 전후 모습을 담아 보세요.
제품: 태그 "뭐가 들었는지, 언제 담았는지 한눈에" / 모에모에 미니 라벨프린터기 / 소분한 재료의 이름과 날짜를 용기마다 붙여 두면 다음 요리 때 찾기 쉬워요. '볶음밥용 채소', '국거리 대파'처럼 용도까지 적어 두는 정리 팁도 함께 소개할 수 있어요.
제품: 태그 "조리대에 튄 양념과 기름 자국 정리" / 핑크스터프 주방 클리너 / 저녁을 차리고 난 뒤 조리대에 튄 양념과 기름 자국을 정리할 때 쓰기 좋은 제품이에요. 닦기 전후를 같은 구도로 담아 짧은 살림 영상으로 풀어 보세요.

[예시 2: 12월 연말 특집]
제목: [티오픽] 여행부터 홈파티까지, 연말 콘텐츠에 담기 좋은 추천템 7가지
큰 제목: 연말 콘텐츠에 담기 좋은\\n제품 7가지 / 부제: 겨울 여행을 준비할 때부터 친구들과 홈파티를 즐길 때까지
소개: 겨울 여행을 앞두고 꺼낸 니트에 보풀이 올라와 있거나, 친구들을 초대한 날 따뜻한 요리를 뭘 낼지 고민될 때가 있죠. / 이번 티오픽에서는 겨울 여행 전후에 쓰기 좋은 제품 4가지와 연말 홈파티에서 따뜻한 차와 요리를 준비하기 좋은 주방용품 3가지를 골랐어요.
제품: 태그 "눈비에 젖은 신발, 다음 날 또 신어야 할 때" / 소싱 제로 프로 신발건조기 / 겨울 여행에서 돌아왔는데 눈이나 비에 신발 안쪽까지 젖었다면, 벗어 둔 신발을 말릴 때 쓰기 좋아요. 여행 때 신었던 운동화를 다음 날 출근이나 외출에 또 신는 분께 추천해요.
`;

const OUTPUT = `
[제출] 완성한 초안은 아래 모양의 JSON으로 답합니다. 각 항목의 뜻은 아래와 같습니다.
{
  "label": "머리말 오른쪽 문구 (기본은 주어진 회차 이름, 특집이면 '12월 연말 특집'처럼)",
  "subject": "메일 제목",
  "preheader": "미리 보기 문구",
  "heroTitle": "첫 줄\\n둘째 줄",
  "heroSub": "부제",
  "intro": ["소개 1문단", "소개 2문단"],
  "sections": [
    { "title": "섹션 제목", "desc": "섹션 설명", "items": [ { "ref": "P12", "tag": "장면 한 줄", "desc": "두 문장 소개", "why": "고른 이유(관리자만 봄, 한 문장)" } ] }
  ],
  "closingTitle": "관심 있는 제품이 있나요?",
  "closingBody": "마무리 안내 1~2문장 (이번 주제에 맞춰, 업체 조건 확인 뒤 진행 방식과 일정을 안내한다는 내용 포함)",
  "note": "이번 회차를 이렇게 구성한 이유 2~3문장 (관리자만 봄)"
}`;

type InsightLite = { kind: string; post_date: string; title: string; intro: string | null };

async function recentInsights(): Promise<InsightLite[]> {
  try {
    const { url, headers } = cfg();
    const res = await fetch(`${url}/rest/v1/insight_posts?select=kind,post_date,title,intro&order=post_date.desc&limit=14`, {
      headers,
      cache: "no-store",
    });
    return res.ok ? res.json() : [];
  } catch {
    return [];
  }
}

function candidateLines(cands: Candidate[]) {
  return cands.map((c, i) => {
    const sig = [c.requests ? `신청${c.requests}` : "", c.isNew ? "신규" : "", c.hot ? "핫딜" : "", c.pick ? "추천" : "", c.reacted ? `지난 메일 방문${c.reacted.visits}·문의${c.reacted.inquiries}` : ""].filter(Boolean).join(",");
    return `P${i + 1} | ${c.category}${c.section ? `/${c.section}` : ""} | ${c.brandName} | ${c.name} | ${c.feature}${sig ? ` | ${sig}` : ""}`;
  });
}

// AI 답의 JSON 모양 (구조화 출력 schema)
const ITEM_SCHEMA = {
  type: "object",
  properties: {
    ref: { type: "string", description: "제품 번호 (예: P12)" },
    tag: { type: "string", description: "그 제품을 쓰는 장면 한 줄, 25자 이내" },
    desc: { type: "string", description: "두 문장 소개, 90~150자" },
    why: { type: "string", description: "고른 이유 한 문장 (관리자만 봄)" },
  },
  required: ["ref", "tag", "desc", "why"],
  additionalProperties: false,
};
const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    label: { type: "string" },
    subject: { type: "string" },
    preheader: { type: "string" },
    heroTitle: { type: "string", description: "두 줄, 줄바꿈은 \\n" },
    heroSub: { type: "string" },
    intro: { type: "array", items: { type: "string" } },
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: { title: { type: "string" }, desc: { type: "string" }, items: { type: "array", items: ITEM_SCHEMA } },
        required: ["title", "desc", "items"],
        additionalProperties: false,
      },
    },
    closingTitle: { type: "string" },
    closingBody: { type: "string" },
    note: { type: "string" },
  },
  required: ["label", "subject", "preheader", "heroTitle", "heroSub", "intro", "sections", "closingTitle", "closingBody", "note"],
  additionalProperties: false,
};

async function post(body: Record<string, unknown>, timeoutMs = 270_000) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("클로드 API 키(ANTHROPIC_API_KEY)가 아직 버셀 환경 변수에 없습니다.");
  return fetch(`${process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com"}/v1/messages`, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  }).catch((e: unknown) => {
    throw new Error(e instanceof Error && e.name === "TimeoutError" ? `클로드 API 응답이 ${Math.round(timeoutMs / 1000)}초 안에 오지 않았어요. 잠시 뒤 다시 시도해 주세요.` : `클로드 API에 연결하지 못했어요: ${e instanceof Error ? e.message : e}`);
  });
}

async function fail(res: Response): Promise<never> {
  const t = (await res.text()).slice(0, 400);
  const hint =
    res.status === 401 ? " · 키가 맞지 않아요. 버셀 환경 변수의 ANTHROPIC_API_KEY를 확인해 주세요."
    : res.status === 400 && /credit|balance/i.test(t) ? " · 콘솔의 사용 크레딧(결제)이 부족해요."
    : res.status === 404 ? ` · 모델 이름(${MODEL})을 찾지 못했어요.`
    : res.status === 429 || res.status === 529 ? " · 요청이 몰렸어요. 잠시 뒤 다시 시도해 주세요."
    : "";
  throw new Error(`클로드 API 호출 실패 (${res.status})${hint} ${t}`);
}

/**
 * AI 답을 정해진 JSON 모양(schema)으로 받습니다.
 * 1) 구조화 출력(output_config.format)으로 요청 → 항상 올바른 JSON
 * 2) 그 요청 방식이 거절되면(400) 일반 요청으로 다시 받고, 깨진 JSON은 고쳐서 읽음
 */
/** 사용자 메시지에 글 말고 PDF·사진을 함께 넣을 때 */
export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } }
  | { type: "document"; source: { type: "base64"; media_type: "application/pdf"; data: string }; title?: string };

export async function callClaude(
  system: string,
  user: string | ContentBlock[],
  schema: Record<string, unknown>,
  maxTokens = 32000,
  timeoutMs?: number,
): Promise<{ data: Record<string, unknown>; usage: unknown }> {
  const base = { model: MODEL, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] };
  // 이 모델은 답하기 전에 스스로 생각(thinking)하고, 그 분량도 max_tokens에 포함됨 → 생각 강도를 medium으로 두고 여유 있게 잡음
  const effort = process.env.TOMAIL_EFFORT || "medium";
  let res = await post({ ...base, output_config: { effort, format: { type: "json_schema", schema } } }, timeoutMs);
  if (res.status === 400) {
    const t = await res.clone().text();
    if (/output_config|json_schema|format|effort/i.test(t) && !/credit|balance/i.test(t)) {
      const oc = /effort/i.test(t) ? {} : { output_config: { effort } };
      res = await post({ ...base, ...oc, system: `${system}\n\n[중요] 답은 JSON 객체 하나만 출력합니다. 문자열 안의 큰따옴표는 \\" 로 씁니다. 설명이나 코드 블록 표시는 쓰지 않습니다.` }, timeoutMs);
    }
  }
  if (!res.ok) await fail(res);
  const j = (await res.json()) as { content?: { type: string; text?: string }[]; usage?: { output_tokens?: number }; stop_reason?: string };
  if (j.stop_reason === "max_tokens") {
    const kinds = (j.content ?? []).map((b) => b.type).join(",");
    console.error("[tomail] max_tokens", MODEL, j.usage, kinds);
    throw new Error(`AI 답이 너무 길어 중간에 끊겼어요(출력 ${j.usage?.output_tokens ?? "?"}토큰, ${kinds || "내용 없음"}). 다시 만들어 주세요.`);
  }
  if (j.stop_reason === "refusal") throw new Error("AI가 이번 요청에 답하지 않았어요. 요청 문구를 바꿔 다시 만들어 주세요.");
  const text = (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  return { data: parseJson(text), usage: j.usage };
}

function parseJson(text: string): Record<string, unknown> {
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("AI 응답에서 내용을 찾지 못했습니다. 다시 만들어 주세요.");
  const raw = text.slice(a, b + 1);
  try {
    return JSON.parse(raw);
  } catch {
    try {
      return JSON.parse(jsonrepair(raw)); // 따옴표·쉼표가 빠진 답 고쳐 읽기
    } catch {
      throw new Error("AI 응답을 읽지 못했습니다(형식 오류). 다시 만들어 주세요.");
    }
  }
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r/g, "").trim().slice(0, max) : "");
/** 줄표 제거·띄어쓰기 정리 (규칙을 어긴 출력 보정) */
export const tidy = (s: string) =>
  s
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/써보/g, "써 보")
    .replace(/써봐/g, "써 봐")
    .replace(/써본/g, "써 본")
    .replace(/써볼/g, "써 볼")
    .replace(/안내드립/g, "안내해 드립");

function toItem(raw: unknown, byRef: Map<string, Candidate>, used: Set<string>): DocItem | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const c = byRef.get(str(o.ref, 10).toUpperCase());
  if (!c || used.has(c.id)) return null;
  used.add(c.id);
  return {
    productId: c.id,
    brandId: c.brandId,
    brandName: c.brandName,
    productName: c.name,
    tag: tidy(str(o.tag, 60)),
    desc: tidy(str(o.desc, 400)),
    why: str(o.why, 300) || undefined,
  };
}

function contextBlock(sendDate: string, label: string, recent: Pick<ToMail, "send_date" | "subject" | "doc">[], insights: InsightLite[]) {
  const recentTxt = recent.length
    ? recent
        .map((m) => `- ${m.send_date} "${m.subject}" 주제: ${(m.doc?.sections ?? []).map((s) => s.title).join(" / ")}`)
        .join("\n")
    : "- (기록 없음)";
  const insightTxt = insights.length
    ? insights.map((p) => `- ${p.post_date} [${p.kind === "hot" ? "핫 콘텐츠" : "업계 동향"}] ${p.title}${p.intro ? `: ${p.intro.slice(0, 140)}` : ""}`).join("\n")
    : "- (없음)";
  return `발송일: ${koDate(sendDate)} / 회차 이름: ${label}
이 메일은 발송일 기준 1~2주 동안 읽힙니다. 그 시기의 계절, 날씨, 명절·기념일, 생활 장면을 고려하세요.

[최근 보낸 티오픽 (주제가 겹치지 않게)]
${recentTxt}

[최근 크리에이터 마케팅 이슈 (대범한사람들 인사이트, 참고용)]
${insightTxt}`;
}

export async function generateDraft(args: {
  sendDate: string;
  label: string;
  candidates: Candidate[];
  recent: Pick<ToMail, "send_date" | "subject" | "doc">[];
  instruction?: string;
  /** 지난 회차 성과와 반영할 점 (lib/tomail/review.ts) */
  learning?: string;
}): Promise<{ subject: string; doc: MailDocData; note: string; meta: Record<string, unknown> }> {
  const pool = args.candidates.filter((c) => !c.recentlyMailed);
  const byRef = new Map(pool.map((c, i) => [`P${i + 1}`, c]));
  const insights = await recentInsights();
  const user = `${contextBlock(args.sendDate, args.label, args.recent, insights)}
${args.learning ? `\n${args.learning}\n` : ""}${args.instruction ? `\n[담당자 요청 (꼭 반영)]\n${args.instruction.slice(0, 500)}\n` : ""}
[티오 제품 목록: 번호 | 분류/세부 | 브랜드 | 제품명 | 특징 | 신호(신청=최근 90일 상담 신청 횟수, 신규, 핫딜, 추천)]
${candidateLines(pool).join("\n")}

위 목록에서만 골라 이번 티오픽 초안을 만들어 주세요. 제품은 번호(ref)로만 지정합니다.`;
  const system = `당신은 (주)대범한사람들 티오팀의 뉴스레터 편집자입니다. 매월 둘째·넷째 화요일에 크리에이터에게 보내는 "티오픽" 제품 제안 메일의 초안을 씁니다.\n${STYLE}\n${OUTPUT}`;

  const started = Date.now();
  const { data: j, usage } = await callClaude(system, user, DRAFT_SCHEMA);
  const used = new Set<string>();
  const brandCount = new Map<string, number>();
  const sections = (Array.isArray(j.sections) ? j.sections : []).slice(0, 3).map((s) => {
    const x = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
    const items = (Array.isArray(x.items) ? x.items : [])
      .map((it) => toItem(it, byRef, used))
      .filter((it): it is DocItem => {
        if (!it) return false;
        const n = (brandCount.get(it.brandId) ?? 0) + 1;
        brandCount.set(it.brandId, n);
        return n <= 2;
      })
      .slice(0, 4);
    return { title: tidy(str(x.title, 60)), desc: tidy(str(x.desc, 300)), items };
  }).filter((s) => s.items.length > 0);
  if (sections.reduce((n, s) => n + s.items.length, 0) < 3) throw new Error("AI가 고른 제품이 너무 적습니다. 다시 만들어 주세요.");

  const doc: MailDocData = {
    label: str(j.label, 30) || args.label,
    preheader: tidy(str(j.preheader, 120)),
    heroTitle: tidy(str(j.heroTitle, 80)),
    heroSub: tidy(str(j.heroSub, 120)),
    hero: { mode: "auto" },
    greeting: GREETING,
    intro: (Array.isArray(j.intro) ? j.intro : []).map((t) => tidy(str(t, 400))).filter(Boolean).slice(0, 3),
    sections,
    closingTitle: tidy(str(j.closingTitle, 60)) || "관심 있는 제품이 있나요?",
    closingBody: tidy(str(j.closingBody, 400)),
    showImages: true,
  };
  return {
    subject: tidy(str(j.subject, 120)),
    doc,
    note: str(j.note, 800),
    meta: { model: MODEL, usage, candidates: pool.length, ms: Date.now() - started, at: new Date().toISOString() },
  };
}

/** 섹션 안의 제품 하나를 같은 주제에 맞는 다른 제품으로 바꿉니다. */
export async function replaceItem(args: {
  sendDate: string;
  doc: MailDocData;
  sectionIndex: number;
  itemIndex: number;
  candidates: Candidate[];
}): Promise<DocItem> {
  const sec = args.doc.sections[args.sectionIndex];
  const cur = sec?.items[args.itemIndex];
  if (!sec || !cur) throw new Error("바꿀 제품을 찾지 못했습니다.");
  const inMail = new Set(args.doc.sections.flatMap((s) => s.items.map((i) => i.productId)));
  const pool = args.candidates.filter((c) => !c.recentlyMailed && !inMail.has(c.id));
  const byRef = new Map(pool.map((c, i) => [`P${i + 1}`, c]));
  const system = `당신은 (주)대범한사람들 티오팀의 뉴스레터 편집자입니다.\n${STYLE}\n[제출] 고른 제품을 JSON으로 답합니다: ref(P번호), tag(장면 한 줄), desc(두 문장 소개), why(고른 이유 한 문장)`;
  const user = `발송일: ${koDate(args.sendDate)}
메일 주제: ${args.doc.heroTitle.replace(/\n/g, " ")}
바꿀 섹션: "${sec.title}" (${sec.desc})
이 섹션에 이미 있는 제품: ${sec.items.filter((_, i) => i !== args.itemIndex).map((i) => `${i.brandName} ${i.productName}`).join(", ") || "없음"}
빼려는 제품: ${cur.brandName} ${cur.productName}

이 섹션 주제에 어울리는 다른 제품 하나를 아래 목록에서 골라 주세요. 이미 메일에 있는 브랜드는 되도록 피합니다.
${candidateLines(pool).join("\n")}`;
  const { data } = await callClaude(system, user, ITEM_SCHEMA, 8000);
  const item = toItem(data, byRef, new Set());
  if (!item) throw new Error("AI가 고른 제품을 찾지 못했습니다. 다시 시도해 주세요.");
  return item;
}
