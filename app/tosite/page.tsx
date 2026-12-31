import CreatorNotes from "@/components/tosite/CreatorNotes";
import { listCreatorNotes } from "@/lib/insights";
import type { Metadata } from "next";
import { ToCta, ToFooter, ToHeader } from "@/components/tosite/Chrome";
import WishBar from "@/components/tosite/WishBar";
import ProductCard from "@/components/tosite/ProductCard";
import { ArrowRight } from "@/components/Icons";
import { Steps, SubHero } from "@/components/Sections";
import { getPages } from "@/lib/pages";
import { CATEGORIES } from "@/lib/partners/model";
import { getToCatalog } from "@/lib/tosite/data";

// to.vigtiger.com 첫 화면 — TO 서비스 소개
// 제품 수·추천 제품은 캐시된 데이터(5분, 관리자 변경 시 즉시 갱신)로 매 요청 그려요.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function ToIntro() {
  const p = getPages("ko").to;
  const c = COPY;
  let data: Awaited<ReturnType<typeof getToCatalog>> | null = null;
  try {
    data = await getToCatalog();
  } catch {
    data = null; // 제품 수를 못 읽어도 소개 화면은 보여 줍니다.
  }
  const notes = await listCreatorNotes(3);
  const picks = data ? data.picks.slice(0, 4) : [];
  const hots = data ? data.hots.slice(0, 4) : [];
  const brandCount = data ? data.brands.filter((b) => data!.products.some((x) => x.brand_id === b.id)).length : 0;
  // 첫 화면 사진 4장: 아래 추천·핫딜과 겹치지 않게, 분류가 서로 다른 제품을 방문할 때마다 무작위로
  const shelf = (() => {
    if (!data) return [];
    const shown = new Set([...picks, ...hots].map((x) => x.id));
    const pool = data.products.filter((x) => x.image_url && !shown.has(x.id));
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const out: typeof pool = [];
    const cats = new Set<string>();
    for (const x of shuffled) {
      const c = data.brandById.get(x.brand_id)?.category ?? "";
      if (cats.has(c)) continue;
      cats.add(c);
      out.push(x);
      if (out.length === 4) return out;
    }
    for (const x of shuffled) if (out.length < 4 && !out.includes(x)) out.push(x);
    return out.length === 4 ? out : [];
  })();

  return (
    <>
      <ToHeader current="intro" />
      <main>
        <SubHero
          eyebrow="TO (TRY-OUT) · 크리에이터 공동구매 제품"
          title={p.title}
          lead={c.lead}
          aside={
            shelf.length ? (
              <div className="subhero-aside to-shelf">
                <ul>
                  {shelf.map((x) => {
                    const b = data!.brandById.get(x.brand_id);
                    return (
                      <li key={x.id}>
                        <a href={`/products?q=${encodeURIComponent(x.name)}#all`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={x.image_url!} alt="" />
                          <span>
                            <small>{b?.name_ko}</small>
                            {x.name}
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
                <p className="to-shelf-foot">
                  브랜드 <b>{brandCount}곳</b>, 제품 <b>{data!.products.length}개</b>를 공동구매로 소개할 수 있습니다
                </p>
              </div>
            ) : (
              <div className="subhero-aside to-badge">
                <span className="to-word" aria-hidden="true">
                  <b>T</b>ry-<b>O</b>ut
                </span>
                <p>{c.nameNote}</p>
              </div>
            )
          }
        >
          <div className="hero-ctas">
            <a className="btn btn-accent" href="/products">
              TO 제품 리스트 보기
              <ArrowRight size={18} />
            </a>
            <a className="btn btn-outline" href="/apply">
              상담 신청
            </a>
          </div>
          {shelf.length > 0 && <p className="to-name-note">{c.nameNote}</p>}
        </SubHero>

        {notes.length > 0 && <CreatorNotes notes={notes} />}

        {[
          { key: "picks", list: picks, title: "이번 주 추천 제품", href: "/products#picks", variant: "pick" as const },
          { key: "hot", list: hots, title: "핫딜 제품", href: "/products#hot", variant: "hot" as const },
        ]
          .filter((g) => g.list.length > 0)
          .map((g) => (
            <section key={g.key} className="container section stack-48 to-home-group" aria-labelledby={`teaser-${g.key}`}>
              <div className="to-section-head">
                <div className="section-head">
                  <h2 className="h2" id={`teaser-${g.key}`}>
                    {g.title}
                  </h2>
                </div>
                <a className="link-arrow" href={g.href}>
                  전체 보기
                  <ArrowRight />
                </a>
              </div>
              <ul className="tp-grid">
                {g.list.map((x) => (
                  <ProductCard key={x.id} p={x} brand={data!.brandById.get(x.brand_id)} variant={g.variant} />
                ))}
              </ul>
            </section>
          ))}

        <section className="services">
          <div className="container section">
            <div className="split">
              <div className="split-main section-head">
                <h2 className="h2">{c.whyTitle}</h2>
                {c.whyBody.map((para) => (
                  <p className="lead" key={para}>
                    {para}
                  </p>
                ))}
              </div>
              <dl className="big-stats is-stacked">
                <div>
                  {/* 세로 순서가 거꾸로 쌓이므로 출처를 맨 앞에 둡니다 (화면에서는 맨 아래) */}
                  <dd className="big-stat-src">{p.why.stat.source}</dd>
                  <dt>{p.why.stat.label}</dt>
                  <dd>{p.why.stat.value}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* 브랜드 선별 → 제품 받는 방식 안내 → 공동구매 준비: 티오가 맡는 일 */}
        <section className="container section stack-48">
          <div className="section-head">
            <h2 className="h2">{c.howTitle}</h2>
          </div>
          <ol className="pillars to-how">
            {c.how.map((it, i) => (
              <li key={it.title}>
                <span className="flow-num">{i + 1}</span>
                <b>{it.title}</b>
                <span>{it.body}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="container section">
          <div className="split">
            <div className="split-main section-head">
              <h2 className="h2">분류별 제품</h2>
              <ul className="to-cats">
                {CATEGORIES.map((c) => {
                  const n = data ? data.products.filter((x) => data!.brandById.get(x.brand_id)?.category === c.key).length : null;
                  return (
                    <li key={c.key}>
                      <a href={`/products?category=${c.key}#all`}>
                        {c.label}
                        {n !== null && <small>{n}</small>}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="split-side">
              <h2 className="h3" style={{ marginBottom: 8 }}>
                {p.stepsTitle}
              </h2>
              <Steps steps={c.steps} />
              <a className="btn btn-dark" href="/apply" style={{ marginTop: 20 }}>
                상담 신청
                <ArrowRight size={18} />
              </a>
            </div>
          </div>
        </section>

        <ToCta />
      </main>
      <WishBar />
      <ToFooter />
    </>
  );
}

// TO 홈 문구 (비즈니스 사이트라 설명은 합니다체, 요청은 "~해 주세요"). 홈페이지(vigtiger.com)의 티오 소개는 lib/pages.ts에서 따로 관리합니다.
const COPY = {
  lead: "티오(TO)는 크리에이터가 공동구매로 소개할 제품을 찾는 서비스입니다. 제품을 고르시면 직접 써 보는 단계부터 공동구매를 여는 날까지 대범한사람들이 함께 준비합니다.",
  nameNote: "티오(TO)라는 이름은 ‘시험 삼아 써 보다’라는 뜻의 Try-Out에서 왔습니다.",
  whyTitle: "직접 써 본 제품이어야 자신 있게 추천할 수 있습니다",
  whyBody: [
    "좋아하는 크리에이터가 쓰는 제품을 따라 사는 소비자가 늘고 있습니다. 구독자는 광고 문구보다 크리에이터가 직접 써 보고 한 말을 더 믿습니다.",
    "커머스는 한 번 받고 끝나는 광고비와 달리 꾸준히 수익을 냅니다. 하지만 상품을 찾아 써 보고 판매 조건을 협의하는 데 시간과 비용이 들어, 채널이 작을수록 시작하기 어렵습니다.",
  ],
  howTitle: "티오가 맡는 일",
  how: [
    { title: "브랜드 선별", body: "대범한사람들이 시장조사로 고른 브랜드의 제품만 올립니다." },
    { title: "제품 받는 방식 안내", body: "제품을 받는 방식은 제품마다 다르며 제품 카드에 표시합니다. 표시가 없는 제품은 상담 때 안내해 드립니다." },
    { title: "공동구매 준비", body: "브랜드와 판매 조건을 협의하고 콘텐츠 기획을 도와, 구독자에게 좋은 조건으로 공동구매를 열 수 있게 합니다." },
  ],
  steps: [
    { title: "상담 신청", desc: "공동구매로 소개할 제품을 골라 신청서를 보냅니다." },
    { title: "조건·일정 협의", desc: "판매 조건과 일정, 제품 받는 방식을 정합니다." },
    { title: "제품 확인·콘텐츠 준비", desc: "제품을 직접 써 보고 소개할 내용을 정합니다." },
    { title: "공동구매 오픈", desc: "공동구매를 열고, 진행 기간 동안 운영을 지원합니다." },
  ],
};
