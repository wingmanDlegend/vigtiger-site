import "server-only";
import { cfg, isUuid } from "@/lib/admin/db";

// TO 제안 메일 회차 저장소 (to_mails, 비밀 키 · 서버 전용)

export type DocItem = {
  productId: string;
  brandId: string;
  brandName: string;
  productName: string;
  tag: string;
  desc: string;
  why?: string; // AI가 고른 이유 (관리자 화면에만 보임)
};
export type DocSection = { title: string; desc: string; items: DocItem[] };
export type HeroMode = "auto" | "custom" | "none";
export type MailHero = { mode: HeroMode; url?: string; alt?: string };
export type MailDocData = {
  label: string;
  hero?: MailHero;
  preheader: string;
  heroTitle: string;
  heroSub: string;
  greeting: string;
  intro: string[];
  sections: DocSection[];
  closingTitle: string;
  closingBody: string;
  showImages: boolean;
};

/** 스티비 숫자. error만 있으면 자동 조회가 안 된 것 */
export type MailStats = {
  source?: "stibee" | "manual";
  email_id?: number;
  success?: number;
  opens?: number;
  clicks?: number;
  sent_time?: string | null;
  at?: string;
  error?: string | null;
};
/** AI 성과 분석. next는 다음 초안에 반영할 점 (담당자가 고칠 수 있음) */
export type MailReview = {
  summary: string;
  good: string[];
  weak: string[];
  next: string[];
  at: string;
  basis: { visits: number; inquiries: number };
  edited_at?: string | null;
};

export type MailStatus = "draft" | "ready" | "sent";
export type ToMail = {
  id: string;
  send_date: string;
  status: MailStatus;
  subject: string;
  doc: MailDocData;
  ai_note: string | null;
  ai_meta: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  sent_at: string | null;
  picks_applied_at?: string | null; // 이 회차 제품으로 TO 이번 주 추천을 교체한 시각
  stats?: MailStats | null;
  review?: MailReview | null;
};

export const MAIL_STATUS_LABEL: Record<MailStatus, { label: string; bg: string; fg: string }> = {
  draft: { label: "검토 대기", bg: "#fff1e6", fg: "#a12a00" },
  ready: { label: "검토 끝", bg: "#e8efff", fg: "#1c3fb8" },
  sent: { label: "발송함", bg: "#e9f7ee", fg: "#11552a" },
};

export const GREETING = "안녕하세요, 채널 담당자님! 대범한사람들 티오팀입니다.";

export function emptyDoc(label: string): MailDocData {
  return {
    label,
    preheader: "",
    heroTitle: "",
    heroSub: "",
    hero: { mode: "auto" },
    greeting: GREETING,
    intro: [""],
    sections: [{ title: "", desc: "", items: [] }],
    closingTitle: "관심 있는 제품이 있나요?",
    closingBody: "공동구매로 소개하고 싶은 제품을 골라 티오팀에 문의해 주세요. 브랜드 조건을 확인한 뒤 가능한 진행 방식과 일정을 안내해 드립니다.",
    showImages: true,
  };
}

async function rest<T>(path: string, init?: RequestInit): Promise<T> {
  const { url, headers } = cfg();
  const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init?.headers ?? {}) }, cache: "no-store" });
  if (!res.ok) throw new Error(`TO 제안 메일 처리 실패 (${res.status}): ${(await res.text()).slice(0, 300)}`);
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const listMails = (limit = 60) => rest<ToMail[]>(`to_mails?select=*&order=send_date.desc&limit=${limit}`);

export async function getMail(id: string): Promise<ToMail | null> {
  if (!isUuid(id)) return null;
  const rows = await rest<ToMail[]>(`to_mails?id=eq.${id}&select=*&limit=1`);
  return rows[0] ?? null;
}

export async function getMailByDate(sendDate: string): Promise<ToMail | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sendDate)) return null;
  const rows = await rest<ToMail[]>(`to_mails?send_date=eq.${sendDate}&select=*&limit=1`);
  return rows[0] ?? null;
}

/** 이 발송일보다 앞선 최근 회차들 (중복 제품을 피하려고 봄) */
export const recentMailsBefore = (sendDate: string, n = 3) =>
  rest<ToMail[]>(`to_mails?send_date=lt.${sendDate}&select=id,send_date,subject,doc,status&order=send_date.desc&limit=${n}`);

export async function createMail(row: Partial<ToMail> & { send_date: string }): Promise<ToMail> {
  const rows = await rest<ToMail[]>("to_mails", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(row),
  });
  return rows[0];
}

export async function patchMail(id: string, patch: Partial<ToMail>): Promise<ToMail> {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  const rows = await rest<ToMail[]>(`to_mails?id=eq.${id}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
  });
  if (!rows[0]) throw new Error("회차를 찾을 수 없습니다.");
  return rows[0];
}

export async function deleteMail(id: string) {
  if (!isUuid(id)) throw new Error("잘못된 ID");
  await rest(`to_mails?id=eq.${id}`, { method: "DELETE" });
}

/** 직접 올린 대표 이미지: 우리 저장소(Supabase partners 버킷 tomail 폴더)만 허용 */
export function isOurMailImage(u: string) {
  const base = `${process.env.SUPABASE_URL ?? "https://owaqmihlyoviompuplmi.supabase.co"}/storage/v1/object/public/partners/tomail/`;
  return u.startsWith(base) && !u.includes("..") && /^[\w/.:-]+$/.test(u);
}

/** 관리자 입력을 저장 가능한 모양으로 정리 (길이 제한·빈 항목 제거) */
export function cleanDoc(raw: unknown, fallbackLabel: string): MailDocData {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r/g, "").trim().slice(0, max) : "");
  const sections = (Array.isArray(o.sections) ? o.sections : []).slice(0, 4).map((sec) => {
    const x = (sec && typeof sec === "object" ? sec : {}) as Record<string, unknown>;
    const items = (Array.isArray(x.items) ? x.items : [])
      .slice(0, 8)
      .map((it) => {
        const y = (it && typeof it === "object" ? it : {}) as Record<string, unknown>;
        return {
          productId: s(y.productId, 40),
          brandId: s(y.brandId, 40),
          brandName: s(y.brandName, 80),
          productName: s(y.productName, 160),
          tag: s(y.tag, 60),
          desc: s(y.desc, 400),
          why: s(y.why, 300) || undefined,
        };
      })
      .filter((it) => isUuid(it.productId) && isUuid(it.brandId));
    return { title: s(x.title, 60), desc: s(x.desc, 300), items };
  });
  const h = (o.hero && typeof o.hero === "object" ? o.hero : {}) as Record<string, unknown>;
  const mode: HeroMode = h.mode === "custom" || h.mode === "none" ? h.mode : "auto";
  const heroUrl = s(h.url, 400);
  const hero: MailHero =
    mode === "custom" && isOurMailImage(heroUrl) ? { mode, url: heroUrl, alt: s(h.alt, 120) } : mode === "custom" ? { mode: "auto" } : { mode, alt: s(h.alt, 120) || undefined };
  return {
    label: s(o.label, 30) || fallbackLabel,
    hero,
    preheader: s(o.preheader, 120),
    heroTitle: s(o.heroTitle, 80),
    heroSub: s(o.heroSub, 120),
    greeting: s(o.greeting, 80) || GREETING,
    intro: (Array.isArray(o.intro) ? o.intro : []).map((t) => s(t, 400)).filter(Boolean).slice(0, 3),
    sections,
    closingTitle: s(o.closingTitle, 60),
    closingBody: s(o.closingBody, 400),
    showImages: o.showImages !== false,
  };
}
