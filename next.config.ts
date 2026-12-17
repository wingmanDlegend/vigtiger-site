import type { NextConfig } from "next";

// 한국어는 접두사 없이(/, /about, /services/to …), 영어는 /en 아래에서 서비스합니다.
// 실제 페이지는 app/[lang] 아래에 있고, 한국어 주소는 /ko/… 로 내부 rewrite 됩니다.
const KO_ROUTES = ["/about", "/privacy", "/services/:slug", "/apply/:type", "/insights", "/insights/:path*"];

// 기존 vigtiger.com(Notion/oopy) 페이지 주소 → 새 페이지
// 도메인을 이 사이트로 옮긴 뒤에도 예전 링크·검색 결과가 끊기지 않도록 합니다.
const LEGACY: Record<string, string> = {
  "afe9bb7a-6725-4461-a124-e7beb3de7033": "/about",
  "5b4430df-ea8a-4479-a9e8-dedbe2a8899e": "/services/advirtual",
  "87379865-ae1b-4756-97b4-f3ebf239a137": "/services/shopping",
  "f23e03c3-b22e-4945-ab78-65a75f728a66": "/services/to",
  "3bd13995-2a0c-4a4a-8727-794bd5619d45": "/apply/creator",
  "8cac3eff-3ad1-49b4-a294-101e4f2b3dd5": "/apply/advertiser",
  "23c5aca8-f3f3-4df9-b097-2cc41a912673": "/apply/partner",
  "1b392241-06fa-808e-8bbc-d53b4a64b96d": "/en",
};

// partners·admin 도메인 연결은 proxy.ts 에서 합니다. (여기서는 검색엔진 차단 헤더만)
const PRIVATE_HOST = [{ type: "host" as const, value: "(partners|admin)\\.(vigtiger\\.com|localhost)" }];

const nextConfig: NextConfig = {
  experimental: {
    // 제품 이미지 업로드(최대 3MB) 여유분
    serverActions: { bodySizeLimit: "4mb" },
  },
  async rewrites() {
    return [
      { source: "/", destination: "/ko" },
      ...KO_ROUTES.map((source) => ({ source, destination: `/ko${source}` })),
    ];
  },
  async headers() {
    return [
      { source: "/:path*", has: PRIVATE_HOST, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // 상품소개서 PDF: 받을 때 파일 이름을 한글/영문으로 정해 줍니다.
      {
        source: "/files/advirtual-brochure-ko.pdf",
        headers: [{ key: "Content-Disposition", value: "attachment; filename=\"Advirtual_Brochure_KO.pdf\"; filename*=UTF-8''%EC%95%A0%EB%93%9C%EB%B2%84%EC%B6%94%EC%96%BC_%EC%83%81%ED%92%88%EC%86%8C%EA%B0%9C%EC%84%9C.pdf" }],
      },
      {
        source: "/files/advirtual-brochure-en.pdf",
        headers: [{ key: "Content-Disposition", value: "attachment; filename=\"Advirtual_Product_Introduction.pdf\"" }],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/ko", destination: "/", permanent: true },
      { source: "/ko/:path*", destination: "/:path*", permanent: true },
      // 인사이트 개편 전 주소(/insights/날짜) → 업계 동향
      { source: "/insights/:date(\\d{4}-\\d{2}-\\d{2})", destination: "/insights/trends/:date", permanent: true },
      ...Object.entries(LEGACY).map(([id, destination]) => ({
        source: `/${id}`,
        destination,
        permanent: true,
      })),
    ];
  },
};

export default nextConfig;
