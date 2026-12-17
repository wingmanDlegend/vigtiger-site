import type { Lang } from "@/lib/forms";

// 애드버추얼 상품소개서 PDF (public/files). 슬라이드 원본이 바뀌면 PDF를 다시 만들어 같은 이름으로 덮어씁니다.
export const ADVIRTUAL_BROCHURE: Record<Lang, { href: string; file: string; label: string; size: string }> = {
  ko: {
    href: "/files/advirtual-brochure-ko.pdf",
    file: "애드버추얼_상품소개서.pdf",
    label: "상품소개서 받기",
    size: "PDF · 1.5MB",
  },
  en: {
    href: "/files/advirtual-brochure-en.pdf",
    file: "Advirtual_Product_Introduction.pdf",
    label: "Download brochure",
    size: "PDF · 1.2MB",
  },
};
