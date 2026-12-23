// 홈페이지(www) 안에서 티오(to.vigtiger.com)·파트너스(partners.vigtiger.com)로 트래픽을 보내는 조각들
import Link from "next/link";
import type { Lang } from "@/lib/forms";
import { applyPath, pagePath } from "@/lib/dictionary";
import { getToCatalog, type PubProduct } from "@/lib/tosite/data";
import { ArrowRight, ArrowUpRight } from "./Icons";
import SiteLink from "./SiteLink";
import FamilyRandomPreview, { type PoolItem } from "./FamilyRandomPreview";

const T = {
  ko: {
    bar: "대범한사람들 패밀리 사이트",
    newWin: "새 창",
    toShort: "티오 TO · 크리에이터 공동구매 제품",
    toMobile: "티오 · 공동구매 제품",
    partnersMobile: "TO 파트너스",
    partnersShort: "TO 파트너스 · 브랜드 전용",
    eyebrow: "TRY · LOVE · SELL",
    title: ["소개하는 사람과 만드는 사람,", "티오에서 만납니다"],
    lead: "크리에이터는 공동구매로 소개할 제품을 찾고, 브랜드는 제품을 알려 줄 크리에이터를 만납니다.",
    creator: "크리에이터라면",
    toTitle: "마음에 드는 제품으로 공동구매를 시작하세요",
    toBody: (b: number, p: number) => `브랜드 ${b}곳의 제품 ${p}개를 공동구매로 소개할 수 있습니다. 마음에 드는 제품은 ♡로 찜해 두었다가 한 번에 신청하세요.`,
    toBodyFallback: "티오에 참여한 브랜드의 제품을 공동구매로 소개할 수 있습니다. 마음에 드는 제품은 ♡로 찜해 두었다가 한 번에 신청하세요.",
    picks: "이번 주 추천",
    hots: "지금 핫딜",
    preview: "지금 티오에서는",
    toCta: "티오 구경하러 가기",
    toApply: "공동구매 상담 신청",
    brand: "브랜드라면",
    pTitle: "크리에이터가 먼저 찾는 브랜드, 여기서 시작됩니다",
    pLead: "TO 파트너스에서 브랜드 담당자가 직접 제품을 올리고, 크리에이터에게 보일 제품을 정합니다.",
    pPoints: [
      { k: "제품 등록과 수정", v: "직접 올리거나, 상품 제안서로 한 번에 채웁니다" },
      { k: "노출 관리", v: "제품마다 크리에이터에게 보일지 정합니다" },
      { k: "추천·핫딜 신청", v: "선정되면 제품 리스트 맨 위에 올라갑니다" },
    ],
    pCta: "TO 파트너스 로그인",
    pNew: "아직 티오 브랜드가 아니라면 입점 신청",
    note: "",
  },
  en: {
    bar: "VIGTIGER family sites",
    newWin: "opens in a new tab",
    toShort: "Group-buy products (Korean)",
    toMobile: "Group-buy products",
    partnersMobile: "TO Partners",
    partnersShort: "TO Partners for brands (Korean)",
    eyebrow: "TRY · LOVE · SELL",
    title: ["Where the people who recommend", "meet the people who make"],
    lead: "Creators find products for their group-buys, and brands meet creators who will introduce them. (Both sites are in Korean.)",
    creator: "For creators",
    toTitle: "Start a group-buy with a product you love",
    toBody: (b: number, p: number) => `Choose from ${p} products by ${b} brands for your group-buy. Heart the ones you like and apply for them together.`,
    toBodyFallback: "Choose products from TO brands for your group-buy. Heart the ones you like and apply for them together.",
    picks: "This week's picks",
    hots: "Hot deals now",
    preview: "Now on TO",
    toCta: "Explore TO",
    toApply: "Talk to us about a group-buy",
    brand: "For brands",
    pTitle: "Become the brand creators look for first",
    pLead: "On TO Partners, brand managers upload their own products and choose which ones creators see.",
    pPoints: [
      { k: "Add and edit products", v: "Upload them yourself or fill them in from a product proposal" },
      { k: "Control visibility", v: "Choose which products creators can see" },
      { k: "Apply for picks and hot deals", v: "Selected products go to the top of the list" },
    ],
    pCta: "Log in to TO Partners",
    pNew: "Not a TO brand yet? Apply to join",
    note: "",
  },
};

/** 헤더 위 얇은 띠 — 패밀리 사이트 바로가기 (모든 홈페이지 화면) */
export function FamilyBar({ lang }: { lang: Lang }) {
  const t = T[lang];
  return (
    <div className="family-bar">
      <div className="container family-bar-inner">
        <span className="family-bar-label">{t.bar}</span>
        <nav aria-label={t.bar}>
          <SiteLink site="to" path="/products" placement="family_bar" newTab ariaLabel={`${t.toShort} (${t.newWin})`}>
            <b>TO</b> <span className="fb-long">{t.toShort}</span>
            <span className="fb-short">{t.toMobile}</span> <ArrowUpRight size={14} />
          </SiteLink>
          <SiteLink site="partners" path="/" placement="family_bar" newTab ariaLabel={`${t.partnersShort} (${t.newWin})`}>
            <span className="fb-long">{t.partnersShort}</span>
            <span className="fb-short">{t.partnersMobile}</span> <ArrowUpRight size={14} />
          </SiteLink>
        </nav>
      </div>
    </div>
  );
}

/** 티오 제품 미리보기 4개 — 이번 주 추천 → 핫딜 → 사진 있는 제품 순 */
async function preview() {
  try {
    const d = await getToCatalog();
    const withImg = (list: PubProduct[]) => list.filter((p) => p.image_url);
    const source = withImg(d.picks).length ? "picks" : withImg(d.hots).length ? "hots" : "all";
    // 1·2) 이번 주 추천 → 핫딜: 관리자가 정한 순서대로 앞의 4개
    const list = source === "picks" ? withImg(d.picks).slice(0, 4) : source === "hots" ? withImg(d.hots).slice(0, 4) : [];
    // 3) 둘 다 없으면: 방문할 때마다 무작위 (브라우저에서 고름). 후보는 브랜드마다 최대 3개
    const perBrand = new Map<string, number>();
    const pool: PoolItem[] = [];
    if (source === "all") {
      for (const p of withImg(d.products)) {
        const n = perBrand.get(p.brand_id) ?? 0;
        if (n >= 3) continue;
        perBrand.set(p.brand_id, n + 1);
        const b = d.brandById.get(p.brand_id);
        pool.push({ id: p.id, name: p.name, image: p.image_url!, brand: b?.name_ko ?? "", brandId: p.brand_id, cat: b?.category ?? "" });
      }
    }
    const brands = new Set(d.products.map((p) => p.brand_id)).size;
    return { list, pool, source, brands, products: d.products.length, brandById: d.brandById };
  } catch {
    return null;
  }
}

/** 홈 — 크리에이터는 티오로, 브랜드는 파트너스로 */
export async function FamilyCrossroads({ lang, placement = "home" }: { lang: Lang; placement?: string }) {
  const t = T[lang];
  const pv = await preview();
  return (
    <section className="container section family" aria-labelledby={`family-title-${placement}`}>
      <div className="section-head">
        <h2 className="h2" id={`family-title-${placement}`}>
          {t.title[0]}
          <br />
          {t.title[1]}
        </h2>
        <p className="lead">{t.lead}</p>
      </div>
      <div className="family-grid">
        <article className="family-card is-to">
          <p className="family-who">{t.creator}</p>
          <h3>{t.toTitle}</h3>
          <p className="family-body">{pv && pv.products > 0 ? t.toBody(pv.brands, pv.products) : t.toBodyFallback}</p>
          {pv && pv.source === "all" && pv.pool.length > 0 && (
            <div className="family-preview">
              <p className="family-preview-label">{t.preview}</p>
              <FamilyRandomPreview pool={pv.pool} placement={placement} />
            </div>
          )}
          {pv && pv.list.length > 0 && (
            <div className="family-preview">
              <p className="family-preview-label">{pv.source === "picks" ? t.picks : t.hots}</p>
              <ul>
                {pv.list.map((p) => (
                  <li key={p.id}>
                    <SiteLink site="to" path="/products" placement={`${placement}_preview`} ariaLabel={p.name}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.image_url!} alt="" loading="lazy" />
                      <span>
                        <small>{pv.brandById.get(p.brand_id)?.name_ko}</small>
                        {p.name}
                      </span>
                    </SiteLink>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="hero-ctas">
            <SiteLink site="to" path="/products" placement={`${placement}_card`} className="btn btn-accent">
              {t.toCta}
              <ArrowUpRight />
            </SiteLink>
            <SiteLink site="to" path="/apply" placement={`${placement}_card`} className="btn family-btn-ghost">
              {t.toApply}
            </SiteLink>
          </div>
        </article>

        <article className="family-card is-partners">
          <p className="family-who">{t.brand}</p>
          <h3>{t.pTitle}</h3>
          <p className="family-plead">{t.pLead}</p>
          <ul className="family-perks">
            {t.pPoints.map((x) => (
              <li key={x.k}>
                <span className="family-perk-no" aria-hidden="true" />
                <span>
                  <b>{x.k}</b>
                  <small>{x.v}</small>
                </span>
              </li>
            ))}
          </ul>
          <div className="family-actions">
            <SiteLink site="partners" path="/login" placement={`${placement}_card`} className="btn btn-dark">
              {t.pCta}
              <ArrowUpRight />
            </SiteLink>
            <Link className="link-arrow" href={applyPath(lang, "partner")}>
              {t.pNew}
              <ArrowRight />
            </Link>
          </div>
        </article>
      </div>
    </section>
  );
}

/** 신청서 위 안내 — 더 빠른 길이 있으면 알려 줌 */
export function ApplyShortcut({ lang, type }: { lang: Lang; type: "creator" | "partner" | "advertiser" }) {
  if (type === "advertiser") return null;
  const ko = lang === "ko";
  if (type === "creator") {
    return (
      <aside className="family-shortcut">
        <p>
          <b>{ko ? "공동구매로 소개할 제품을 찾고 계신가요?" : "Looking for products to sell in a group-buy?"}</b>{" "}
          {ko
            ? "티오 사이트에서 제품을 보고 ♡로 찜한 뒤 바로 신청하는 게 더 빨라요."
            : "On the TO site you can browse products, save favorites and request them right away (Korean)."}
        </p>
        <SiteLink site="to" path="/products" placement="apply_creator" className="link-arrow">
          {ko ? "TO 제품 리스트 보기" : "Browse TO products"}
          <ArrowUpRight />
        </SiteLink>
      </aside>
    );
  }
  return (
    <aside className="family-shortcut">
      <p>
        <b>{ko ? "이미 티오에 참여 중인 브랜드인가요?" : "Already a TO brand?"}</b>{" "}
        {ko
          ? "담당자 계정으로 파트너스에 로그인하면 제품 등록·수정과 추천·핫딜 신청을 직접 할 수 있어요."
          : "Log in to Partners with your manager account to add products and apply for picks and hot deals (Korean)."}
      </p>
      <SiteLink site="partners" path="/login" placement="apply_partner" className="link-arrow">
        {ko ? "파트너스 로그인" : "Partners login"}
        <ArrowUpRight />
      </SiteLink>
    </aside>
  );
}

const TO_INTRO = {
  ko: {
    eyebrow: "티오(TO)가 처음이신가요?",
    title: "크리에이터가 공동구매로 소개할 제품을 찾는 서비스예요",
    body: "브랜드가 제품을 올리면 크리에이터가 보고 공동구매 상담을 신청해요. 제품을 어떤 방식으로 지원할지는 브랜드가 제품마다 정해요.",
    count: (b: number, p: number) => `지금 브랜드 ${b}곳의 제품 ${p}개가 올라와 있어요.`,
    steps: [
      { k: "제품 올리기", v: "TO 파트너스에서 제품을 올리고 승인을 요청해요. 승인된 제품을 티오에 노출해요" },
      { k: "크리에이터가 신청", v: "제품 리스트를 본 크리에이터가 소개하고 싶은 제품을 골라 신청해요" },
      { k: "공동구매 진행", v: "대범한사람들이 조건 협의와 일정 조율을 도와요" },
    ],
    intro: "TO 서비스 소개",
    list: "TO 제품 리스트 보기",
    newWin: "새 창",
  },
  en: {
    eyebrow: "New to TO?",
    title: "Creators find products here for their group-buys",
    body: "Brands list their products, and creators apply to run a group-buy. You decide how creators receive each product.",
    count: (b: number, p: number) => `${p} products from ${b} brands are listed now.`,
    steps: [
      { k: "List your products", v: "Add products on TO Partners and request approval. Approved products appear on TO" },
      { k: "Creators apply", v: "Creators browse the list and apply for the products they want to sell" },
      { k: "Run the group-buy", v: "VIGTIGER helps arrange the terms and schedule" },
    ],
    intro: "About TO",
    list: "See the product list (Korean)",
    newWin: "opens in a new tab",
  },
};

/** 상품 파트너 신청서 위 — 티오를 모르는 브랜드에게 짧은 소개와 링크 (쓰던 신청서가 사라지지 않게 새 창으로) */
export async function ToBrandIntro({ lang }: { lang: Lang }) {
  const t = TO_INTRO[lang];
  const pv = await preview();
  return (
    <section className="to-intro" aria-labelledby="to-intro-title">
      <div className="to-intro-head">
        <p className="to-intro-eyebrow">{t.eyebrow}</p>
        <h2 id="to-intro-title">{t.title}</h2>
        <p>
          {t.body}
          {pv && pv.products > 0 ? ` ${t.count(pv.brands, pv.products)}` : ""}
        </p>
      </div>
      <ol>
        {t.steps.map((x) => (
          <li key={x.k}>
            <b>{x.k}</b>
            <span>{x.v}</span>
          </li>
        ))}
      </ol>
      <div className="to-intro-links">
        {lang === "ko" ? (
          <SiteLink site="to" path="/" placement="apply_partner_intro" newTab className="btn btn-dark" ariaLabel={`${t.intro} (${t.newWin})`}>
            {t.intro}
            <ArrowUpRight />
          </SiteLink>
        ) : (
          <a className="btn btn-dark" href={pagePath(lang, "services/to")} target="_blank" rel="noopener noreferrer" aria-label={`${t.intro} (${t.newWin})`}>
            {t.intro}
            <ArrowUpRight />
          </a>
        )}
        <SiteLink site="to" path="/products" placement="apply_partner_intro" newTab className="link-arrow" ariaLabel={`${t.list} (${t.newWin})`}>
          {t.list}
          <ArrowUpRight />
        </SiteLink>
      </div>
    </section>
  );
}
