import type { Metadata } from "next";
import type { Lang } from "./forms";
import { pagePath, type PageSlug } from "./dictionary";

/** 카카오톡·SNS 공유 미리보기 이미지 (1200×630) */
export const OG_IMAGES = [{ url: "/og/vigtiger.png", width: 1200, height: 630, alt: "대범한사람들 — 크리에이터의 영향력을, 팔리는 비즈니스로." }];

export function pageMetadata(lang: Lang, slug: PageSlug, meta: { title: string; description: string }): Metadata {
  return {
    title: meta.title,
    description: meta.description,
    alternates: {
      canonical: pagePath(lang, slug),
      languages: { ko: pagePath("ko", slug), en: pagePath("en", slug) },
    },
    openGraph: { title: meta.title, description: meta.description, type: "website", images: OG_IMAGES },
  };
}
