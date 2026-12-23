import "server-only";
import { cfg } from "./db";
import { systemIssues } from "./health";

// 관리자 메뉴 정보구조(IA)와 처리할 일 배지
export type NavKey =
  | "home" | "applications" | "groupbuys" | "trends" | "hot" | "tomail" | "newsletter"
  | "to-home" | "to-review" | "to-products" | "to-brands" | "to-catalog" | "to-promo"
  | "accounts" | "log" | "system" | "password";

// 메뉴는 '무슨 일을 하러 들어오나' 기준으로 묶음. 같은 것은 어디서나 같은 이름 (사이트·메일에 보이는 이름과 맞춤)
export const ADMIN_NAV: { group?: string; items: { key: NavKey; label: string; href: string; hint?: string }[] }[] = [
  { items: [{ key: "home", label: "홈", href: "/" }] },
  {
    group: "비즈니스",
    items: [
      { key: "applications", label: "제휴 신청", href: "/dashboard/applications", hint: "홈페이지·티오 신청서로 들어온 상담 신청" },
      { key: "groupbuys", label: "공동구매", href: "/dashboard/groupbuys", hint: "공동구매 진행·정산" },
    ],
  },
  {
    group: "티오(TO)",
    items: [
      { key: "to-home", label: "현황", href: "/to", hint: "티오 제품·브랜드 숫자와 최근 요청" },
      { key: "to-review", label: "승인 대기", href: "/to/review", hint: "새 제품 등록, 기존 제품 정보 수정, 삭제 요청 승인·반려" },
      { key: "to-products", label: "제품 관리", href: "/to/products", hint: "모든 제품 보기, 관리자가 바로 고치기" },
      { key: "to-brands", label: "브랜드·담당자", href: "/to/brands", hint: "브랜드 정보와 파트너스 담당자 계정" },
      { key: "to-promo", label: "추천·핫딜", href: "/to/promo", hint: "to.vigtiger.com 맨 위 이번 주 추천·핫딜" },
      { key: "to-catalog", label: "게시 리스트·PDF", href: "/to/catalog", hint: "크리에이터에게 보이는 리스트, 인쇄·PDF 만들기" },
    ],
  },
  {
    group: "인사이트",
    items: [
      { key: "trends", label: "업계 동향", href: "/insights?kind=trends", hint: "홈페이지 업계 동향 글 검토·게시" },
      { key: "hot", label: "Hot Contents", href: "/insights?kind=hot", hint: "홈페이지 Hot Contents 글 검토·게시" },
    ],
  },
  {
    group: "뉴스레터",
    items: [
      { key: "tomail", label: "티오픽 메일", href: "/mails", hint: "월 2회 크리에이터에게 보내는 메일 초안·발송 처리·성과" },
      { key: "newsletter", label: "수신자 관리", href: "/newsletter", hint: "티오픽·인사이트 메일 받는 사람, 스티비 연동" },
    ],
  },
  {
    group: "설정",
    items: [
      { key: "accounts", label: "직원 계정", href: "/settings/accounts", hint: "업무 시스템을 쓰는 직원 계정" },
      { key: "log", label: "작업 기록", href: "/settings/log", hint: "누가 언제 무엇을 했는지" },
      { key: "system", label: "시스템 설정", href: "/settings/system", hint: "외부 서비스 연결 상태·연결 방법·자동 실행 일정" },
    ],
  },
];

export const ADMIN_KIND_LABEL = { trends: "업계 동향", hot: "Hot Contents" } as const;

/** 메뉴 옆 숫자 배지 — 신규 신청 · 정산 대기 · 검토 대기 초안. 실패해도 메뉴는 그대로 보임 */
export async function navBadges(): Promise<Partial<Record<NavKey, number>>> {
  try {
    const { url, headers } = cfg();
    const count = async (path: string) => {
      const res = await fetch(`${url}/rest/v1/${path}`, {
        method: "HEAD",
        headers: { ...headers, Prefer: "count=exact", Range: "0-0", "Range-Unit": "items" },
        cache: "no-store",
      });
      return Number(res.headers.get("content-range")?.split("/")[1] ?? 0) || 0;
    };
    // 시스템 점검은 다른 숫자와 동시에 (메뉴가 늦게 뜨지 않게)
    const systemP = systemIssues().catch(() => []);
    const [applications, groupbuys, trends, hot, toProducts, toBrands, toVis, toPromo, tomail, toUpdates] = await Promise.all([
      count("applications?select=id&status=eq.new"),
      count("groupbuys?select=id&status=eq.done&settled=is.false"),
      count("insight_posts?select=id&status=eq.draft&kind=eq.trends"),
      count("insight_posts?select=id&status=eq.draft&kind=eq.hot"),
      count("to_products?select=id&or=(status.eq.pending,pending_changes.not.is.null,delete_requested.is.true)"),
      count("partner_brands?select=id&pending_changes=not.is.null"),
      count("partner_brands?select=id&visibility_request=not.is.null"),
      count("to_promo_requests?select=id&status=eq.pending"),
      count("to_mails?select=id&status=eq.draft"),
      count("to_product_updates?select=id,to_products!inner(status)&status=eq.pending&to_products.status=neq.pending"),
    ]);
    const system = (await systemP).length;
    return { applications, groupbuys, trends, hot, "to-review": toProducts + toBrands + toVis + toUpdates, "to-promo": toPromo, tomail, system };
  } catch {
    return {};
  }
}
