import "server-only";
import { cfg } from "@/lib/admin/db";
import { CATEGORIES } from "@/lib/partners/model";
import { addDays, todayKst } from "./schedule";
import { recentMailsBefore } from "./db";
import { byCategory, categoryBonus } from "./attribution";
import { loadPerformance } from "./performance";

// TO 제안 메일 후보 점수 — 숫자로 판단할 수 있는 신호만 씁니다. 계절·이슈 판단은 AI가 합니다.
// - 상담 신청에 담긴 횟수(최근 90일, 실제 수요)
// - 새로 올라온 제품(최근 21일, 한꺼번에 들여온 초기 등록분은 제외)
// - 추천·핫딜 지정
// - 지난 티오픽에서 반응(방문·문의)이 있었던 제품, 반응이 좋았던 분류 (회차가 쌓인 뒤부터)
// - 직전 3회 메일에 들어간 제품은 후보에서 제외

export type Candidate = {
  id: string;
  brandId: string;
  brandName: string;
  category: string; // 분류 이름
  section: string;
  name: string;
  feature: string;
  image: string | null;
  requests: number;
  isNew: boolean;
  pick: boolean;
  hot: boolean;
  score: number;
  reasons: string[];
  recentlyMailed: boolean;
  /** 지난 티오픽에 실렸을 때의 반응 합계 */
  reacted?: { visits: number; inquiries: number };
};

type RawProduct = {
  id: string;
  brand_id: string;
  name: string;
  feature: string | null;
  section: string | null;
  image_url: string | null;
  created_at: string;
  pick_week: boolean;
  hot_deal: boolean;
  hot_until: string | null;
};
type RawBrand = { id: string; name_ko: string; category: string };

async function get<T>(path: string): Promise<T> {
  const { url, headers } = cfg();
  const res = await fetch(`${url}/rest/v1/${path}`, { headers, cache: "no-store" });
  if (!res.ok) throw new Error(`후보 데이터 조회 실패 (${res.status})`);
  return res.json() as Promise<T>;
}

export async function loadCandidates(sendDate: string): Promise<Candidate[]> {
  const today = todayKst();
  const since90 = addDays(today, -90);
  const [brands, products, apps, recent, perfs] = await Promise.all([
    get<RawBrand[]>("partner_brands?select=id,name_ko,category&active=is.true&limit=1000"),
    get<RawProduct[]>(
      "to_products?select=id,brand_id,name,feature,section,image_url,created_at,pick_week,hot_deal,hot_until&status=eq.approved&to_visible=is.true&limit=5000",
    ),
    get<{ details: Record<string, unknown> }[]>(
      `applications?select=details&type=eq.to&created_at=gte.${since90}T00:00:00%2B09:00&limit=5000`,
    ),
    recentMailsBefore(sendDate, 3).catch(() => []),
    loadPerformance(12, sendDate).catch(() => []),
  ]);

  const catLabel = new Map(CATEGORIES.map((c) => [c.key as string, c.label]));
  const brandById = new Map(brands.filter((b) => catLabel.has(b.category)).map((b) => [b.id, b]));

  const req = new Map<string, number>();
  for (const a of apps) {
    for (const k of ["product1_id", "product2_id"]) {
      const v = a.details?.[k];
      if (typeof v === "string") req.set(v, (req.get(v) ?? 0) + 1);
    }
  }

  const reacted = new Map<string, { visits: number; inquiries: number }>();
  for (const p of perfs)
    for (const it of p.items) {
      if (!it.visits && !it.inquiries) continue;
      const r = reacted.get(it.productId) ?? { visits: 0, inquiries: 0 };
      reacted.set(it.productId, { visits: r.visits + it.visits, inquiries: r.inquiries + it.inquiries });
    }
  const catOf = new Map(products.map((p) => [p.id, catLabel.get(brandById.get(p.brand_id)?.category ?? "")]));
  const bonus = categoryBonus(perfs, byCategory(perfs, (id) => catOf.get(id)));

  const mailed = new Set<string>();
  for (const m of recent) for (const s of m.doc?.sections ?? []) for (const it of s.items ?? []) mailed.add(it.productId);

  // 같은 날 50개 넘게 들어온 날은 초기 일괄 등록으로 보고 "새 제품"에서 뺌
  const perDay = new Map<string, number>();
  for (const p of products) perDay.set(p.created_at.slice(0, 10), (perDay.get(p.created_at.slice(0, 10)) ?? 0) + 1);
  const since21 = addDays(today, -21);

  const out: Candidate[] = [];
  for (const p of products) {
    const b = brandById.get(p.brand_id);
    if (!b) continue;
    const day = p.created_at.slice(0, 10);
    const isNew = day >= since21 && (perDay.get(day) ?? 0) <= 50;
    const hot = p.hot_deal && (!p.hot_until || p.hot_until >= today);
    const requests = req.get(p.id) ?? 0;
    const reasons: string[] = [];
    let score = 0;
    if (requests) {
      score += 3 * Math.min(requests, 5);
      reasons.push(`최근 90일 상담 신청 ${requests}회`);
    }
    if (isNew) {
      score += 4;
      reasons.push("새로 올라온 제품");
    }
    if (hot) {
      score += 3;
      reasons.push("핫딜 진행 중");
    }
    if (p.pick_week) {
      score += 2;
      reasons.push("이번 주 추천");
    }
    const re = reacted.get(p.id);
    if (re) {
      score += Math.min(3, re.inquiries * 2 + (re.visits >= 10 ? 1 : 0));
      reasons.push(`지난 티오픽 방문 ${re.visits}회·문의 ${re.inquiries}건`);
    }
    const cb = bonus.get(catLabel.get(b.category) ?? "") ?? 0;
    if (cb) {
      score = Math.max(0, score + cb);
      if (cb > 0) reasons.push("지난 티오픽에서 반응이 좋은 분류");
    }
    const recentlyMailed = mailed.has(p.id);
    if (recentlyMailed) reasons.push("최근 3회 메일에 들어감");
    out.push({
      id: p.id,
      brandId: p.brand_id,
      brandName: b.name_ko,
      category: catLabel.get(b.category) ?? b.category,
      section: p.section ?? "",
      name: p.name,
      feature: (p.feature ?? "").replace(/\s+/g, " ").slice(0, 120),
      image: p.image_url,
      requests,
      isNew,
      pick: p.pick_week,
      hot,
      score: recentlyMailed ? -1 : score,
      reasons,
      recentlyMailed,
      reacted: re,
    });
  }
  return out.sort((a, b) => b.score - a.score || a.category.localeCompare(b.category, "ko"));
}
