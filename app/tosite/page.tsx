import type { Metadata } from "next";
import { ToCta, ToFooter, ToHeader } from "@/components/tosite/Chrome";
import WishBar from "@/components/tosite/WishBar";
import ProductCard from "@/components/tosite/ProductCard";
import { ArrowRight } from "@/components/Icons";
import { Steps, SubHero } from "@/components/Sections";
import { getDict } from "@/lib/dictionary";
import { getPages } from "@/lib/pages";
import { CATEGORIES } from "@/lib/partners/model";
import { getToCatalog } from "@/lib/tosite/data";

// to.vigtiger.com 첫 화면 — TO 서비스 소개
// 제품 수·추천 제품은 캐시된 데이터(5분, 관리자 변경 시 즉시 갱신)로 매 요청 그려요.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function ToIntro() {
  const p = getPages("ko").to;
  const steps = getDict("ko").services.to.steps;
  let data: Awaited<ReturnType<typeof getToCatalog>> | null = null;
  try {
    data = await getToCatalog();
  } catch {
    data = null; // 제품 수를 못 읽어도 소개 화면은 보여 줍니다.
  }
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
          eyebrow="TO (TRY-OUT) · 크리에이터 무료 제품 대여"
          title={p.title}
          lead={p.lead}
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
                  브랜드 <b>{brandCount}곳</b>의 제품 <b>{data!.products.length}개</b>를 무료로 써볼 수 있어요
                </p>
              </div>
            ) : (
              <div className="subhero-aside to-badge">
                <span className="to-word" aria-hidden="true">
                  <b>T</b>ry-<b>O</b>ut
                </span>
                <p>{p.nameNote}</p>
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
              상담신청
            </a>
          </div>
          {shelf.length > 0 && <p className="to-name-note">{p.nameNote}</p>}
        </SubHero>

        {[
          { key: "picks", list: picks, title: "이번 주 추천 제품", href: "/products#picks", variant: "pick" as const },
          { key: "hot", list: hots, title: "지금 핫딜 제품", href: "/products#hot", variant: "hot" as const },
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
                <h2 className="h2">{p.why.title}</h2>
                {p.why.body.map((para) => (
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

        <section className="container section stack-48">
          <div className="section-head">
            <h2 className="h2">{p.pillars.title}</h2>
          </div>
          <ol className="pillars">
            {p.pillars.items.map((it, i) => (
              <li key={it}>
                <span className="flow-num">{i + 1}</span>
                <b>{it}</b>
              </li>
            ))}
          </ol>
          <p className="lead" style={{ fontWeight: 700, color: "#111111" }}>
            {p.pillars.note}
          </p>
        </section>

        <section className="services">
          <div className="container section stack-48">
            <div className="section-head">
              <h2 className="h2">{p.diff.title}</h2>
            </div>
            <div className="cards">
              {p.diff.items.map((it) => (
                <article className="card is-white" key={it.title}>
                  <h3>{it.title}</h3>
                  <p className="service-body">{it.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="container section">
          <div className="split">
            <div className="split-main section-head">
              <h2 className="h2">이런 제품을 써볼 수 있어요</h2>
              <p className="lead">시장조사로 고른 브랜드의 제품을 분류별로 모아 두었어요. 관심 있는 분류를 눌러 바로 확인해 보세요.</p>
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
              <Steps steps={steps} />
              <a className="btn btn-dark" href="/apply" style={{ marginTop: 20 }}>
                상담신청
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
