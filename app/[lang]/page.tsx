import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { ArrowRight, ArrowUpRight, Download } from "@/components/Icons";
import { ADVIRTUAL_BROCHURE } from "@/lib/brochure";
import {
  AdvirtualChart,
  BrandsBand,
  ContactSection,
  Lines,
  MockFrame,
  PressCard,
  StatsBand,
  Steps,
  TeamSection,
} from "@/components/Sections";
import { CONTACT, applyPath, getDict, isLang, pagePath } from "@/lib/dictionary";
import { TodayIssue } from "@/components/Insights";
import { FamilyCrossroads } from "@/components/Family";
import SiteLink from "@/components/SiteLink";

// 한국어 홈의 Today's Issue(인사이트 최신 글) 때문에 5분마다 새로 만듭니다.
export const revalidate = 300;

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = getDict(lang);
  const s = t.services;
  const More = ({ href }: { href: string }) => (
    <Link className="link-arrow" href={href}>
      {t.nav.more}
      <ArrowRight />
    </Link>
  );

  return (
    <>
      <Header lang={lang} onHome />
      <main id="top">
        <section className="container hero">
          <div className="hero-copy">
            <p className="hero-eyebrow">{t.hero.eyebrow}</p>
            <h1>
              <Lines lines={t.hero.title} />
            </h1>
            <p className="hero-body">{t.hero.body}</p>
            <div className="hero-ctas">
              <Link className="btn btn-accent" href={applyPath(lang, "creator")}>
                {t.hero.primary}
                <ArrowRight size={18} />
              </Link>
              <a className="btn btn-outline" href="#contact">
                {t.hero.secondary}
              </a>
            </div>
          </div>
          <MockFrame lang={lang} />
        </section>

        <StatsBand lang={lang} />

        {lang === "ko" && <TodayIssue />}

        <BrandsBand lang={lang} />

        <FamilyCrossroads lang={lang} />

        <section id="services" className="services">
          <div className="container section services-inner">
            <div className="section-head" style={{ paddingBottom: 16 }}>
              <h2 className="h2">{s.title}</h2>
            </div>

            <article className="service">
              <div className="service-copy">
                <h3>{s.advirtual.name}</h3>
                <p className="service-tagline">{s.advirtual.tagline}</p>
                <p className="service-body">{s.advirtual.body}</p>
                <ul className="bullets">
                  {s.advirtual.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
                <div className="service-links">
                  <More href={pagePath(lang, "services/advirtual")} />
                  <a className="link-arrow link-download" href={ADVIRTUAL_BROCHURE[lang].href} download={ADVIRTUAL_BROCHURE[lang].file}>
                    <Download />
                    {ADVIRTUAL_BROCHURE[lang].label}
                    <small>{ADVIRTUAL_BROCHURE[lang].size}</small>
                  </a>
                </div>
              </div>
              <AdvirtualChart lang={lang} />
            </article>

            <article className="service">
              <div className="service-copy">
                <h3>{s.shopping.name}</h3>
                <p className="service-tagline">{s.shopping.tagline}</p>
                <p className="service-body">{s.shopping.body}</p>
                <More href={pagePath(lang, "services/shopping")} />
              </div>
              <div className="service-side ops">
                <p className="ops-title">{s.shopping.stepsTitle}</p>
                <ol>
                  {s.shopping.steps.map((step, i) => (
                    <li key={step}>
                      <span className="ops-num" aria-hidden="true">
                        {i + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            </article>

            <article className="service">
              <div className="service-copy">
                <h3>{s.to.name}</h3>
                <p className="service-tagline">{s.to.tagline}</p>
                <p className="service-body">{s.to.body}</p>
                <div className="links-row">
                  <More href={pagePath(lang, "services/to")} />
                  <SiteLink site="to" path="/products" placement="home_service" className="link-arrow muted-link">
                    {s.to.listLink}
                    <ArrowUpRight />
                  </SiteLink>
                </div>
              </div>
              <Steps steps={s.to.steps} className="service-side" />
            </article>
          </div>
        </section>

        <TeamSection lang={lang} more />

        <section className="container" aria-label={t.press.label} style={{ paddingBottom: 112 }}>
          <PressCard lang={lang} />
        </section>

        <ContactSection lang={lang} />
      </main>
      <Footer lang={lang} />
    </>
  );
}
