// 저장된 회차 → 메일 HTML (관리자 화면 미리 보기·복사에서 함께 씀. 서버·브라우저 어디서나 실행 가능)
import { WWW_URL } from "@/lib/tosite/site";
import { renderMail } from "./render";
import { campaignOf } from "./schedule";
import type { MailDocData } from "./db";

export const mailImageUrl = (productId: string) => `${WWW_URL}/mail-img/${productId}.jpg`;

/** 대표 이미지 자동: 주제마다 첫 제품부터, 모자라면 나머지로 최대 3개 */
export function heroProducts(doc: MailDocData): string[] {
  const secs = doc.sections.filter((s) => s.items.length);
  const out: string[] = [];
  for (let round = 0; out.length < 3 && round < 4; round++)
    for (const s of secs) {
      const it = s.items[round];
      if (it && out.length < 3 && !out.includes(it.productId)) out.push(it.productId);
    }
  return out;
}

export function heroOf(doc: MailDocData): { src: string; alt: string } | null {
  const h = doc.hero ?? { mode: "auto" };
  const alt = h.alt?.trim() || `${doc.heroTitle.replace(/\n/g, " ")} 대표 이미지`;
  if (h.mode === "none") return null;
  if (h.mode === "custom" && h.url) return { src: h.url, alt };
  const ids = heroProducts(doc);
  return ids.length ? { src: `${WWW_URL}/mail-img/hero/${ids.join("_")}.jpg`, alt } : null;
}

export function buildMailHtml(sendDate: string, doc: MailDocData): string {
  return renderMail({
    hero: heroOf(doc),
    label: doc.label,
    preheader: doc.preheader,
    heroTitle: doc.heroTitle,
    heroSub: doc.heroSub,
    greeting: doc.greeting,
    intro: doc.intro.filter((t) => t.trim()),
    sections: doc.sections
      .filter((s) => s.items.length > 0)
      .map((s) => ({
        title: s.title,
        desc: s.desc,
        items: s.items.map((it) => ({ ...it, image: mailImageUrl(it.productId) })),
      })),
    closingTitle: doc.closingTitle,
    closingBody: doc.closingBody,
    showImages: doc.showImages,
    campaign: campaignOf(sendDate),
  });
}
