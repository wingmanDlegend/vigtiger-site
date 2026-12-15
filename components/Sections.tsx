// 여러 페이지에서 함께 쓰는 섹션들
import Link from "next/link";
import type { Lang } from "@/lib/forms";
import { CONTACT, applyPath, getDict, pagePath } from "@/lib/dictionary";
import { ArrowRight, ArrowUpRight, Bag, Chat, Mail, Phone } from "./Icons";
import SiteLink from "./SiteLink";
import { BRAND_CATEGORIES, BRAND_TEXT, BRAND_TOTAL, FEATURED_BRANDS } from "@/lib/brands";
import { getToCounts } from "@/lib/tosite/data";
import { brandKey } from "@/lib/partners/model";

export const Lines = ({ lines }: { lines: string[] }) => (
  <>
    {lines.map((l, i) => (
      <span key={l}>
        {l}
        {i < lines.length - 1 && <br />}
      </span>
    ))}
  </>
);

/** 서브 페이지 상단 */
export function SubHero({
  eyebrow,
  title,
  lead,
  children,
  aside,
}: {
  eyebrow: string;
  title: string[];
  lead: string;
  children?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <section className="subhero">
      <div className="container subhero-inner">
        <div className="subhero-copy">
          <p className="hero-eyebrow">{eyebrow}</p>
          <h1>
            <Lines lines={title} />
          </h1>
          <p className="hero-body">{lead}</p>
          {children}
        </div>
        {aside}
      </div>
    </section>
  );
}

/** 애드버추얼 개념 예시 화면 */
export function MockFrame({ lang }: { lang: Lang }) {
  const m = getDict(lang).hero.mock;
  // 실제 크리에이터 영상은 저작권 때문에 쓰지 않고, 도형으로 그린 '촬영 공간' 예시 그림을 씁니다.
  // 벽의 빈 액자 자리가 '미리 협의한 자리'이고, 그 자리에 광고가 한 번 얹히는 모습만 보여 줍니다.
  return (
    <figure className="mock">
      <div className="mock-frame" role="img" aria-label={m.alt}>
        <svg className="mock-scene" viewBox="0 0 1600 900" aria-hidden="true" focusable="false">
          <rect width="1600" height="900" fill="#2b2927" />
          <rect y="640" width="1600" height="260" fill="#24221f" />
          {/* 왼쪽 선반 */}
          <rect x="120" y="150" width="330" height="560" rx="6" fill="#36322d" />
          <rect x="138" y="168" width="294" height="524" fill="#2f2c28" />
          {[330, 480, 620].map((y) => (
            <rect key={y} x="138" y={y} width="294" height="12" fill="#3f3a34" />
          ))}
          <rect x="168" y="236" width="34" height="94" rx="3" fill="#6b5f52" />
          <rect x="206" y="254" width="28" height="76" rx="3" fill="#4d5a63" />
          <rect x="238" y="246" width="40" height="84" rx="3" fill="#7a6a58" />
          <path d="M318 330 h76 v-44 a38 38 0 0 0 -76 0 z" fill="#8a6a52" />
          <ellipse cx="338" cy="262" rx="22" ry="40" fill="#5c7a5f" transform="rotate(-24 338 262)" />
          <ellipse cx="372" cy="256" rx="22" ry="42" fill="#6b8a6c" transform="rotate(20 372 256)" />
          <rect x="172" y="420" width="120" height="60" rx="6" fill="#4a453f" />
          <rect x="304" y="398" width="34" height="82" rx="3" fill="#5a524a" />
          <rect x="342" y="410" width="30" height="70" rx="3" fill="#6b5f52" />
          <circle cx="210" cy="586" r="34" fill="#4a453f" />
          <rect x="268" y="548" width="132" height="72" rx="8" fill="#3f3a34" />
          {/* 스탠드 조명 */}
          <rect x="700" y="250" width="10" height="390" fill="#45403a" />
          <path d="M640 250 h130 l-28 -76 h-74 z" fill="#d9c29a" />
          <ellipse cx="705" cy="262" rx="120" ry="26" fill="#f3d9a4" opacity="0.12" />
          {/* 미리 협의한 자리 (벽 액자) */}
          <rect x="972" y="162" width="476" height="366" rx="10" fill="#211f1d" />
          <rect x="986" y="176" width="448" height="338" rx="6" fill="#33302c" />
          {/* 책상과 소품 */}
          <rect x="0" y="690" width="1600" height="28" fill="#4a4139" />
          <rect x="0" y="718" width="1600" height="182" fill="#3a332c" />
          <rect x="860" y="548" width="340" height="146" rx="10" fill="#4a4641" />
          <circle cx="1030" cy="620" r="14" fill="#5a5650" />
          <rect x="520" y="604" width="68" height="88" rx="10" fill="#d8d2c8" />
          <path d="M588 626 q34 0 34 26 q0 26 -34 26" fill="none" stroke="#d8d2c8" strokeWidth="12" />
          <path d="M1340 692 h120 l-14 -74 h-92 z" fill="#8a6a52" />
          <ellipse cx="1378" cy="590" rx="24" ry="50" fill="#5c7a5f" transform="rotate(-18 1378 590)" />
          <ellipse cx="1420" cy="584" rx="24" ry="54" fill="#6b8a6c" transform="rotate(16 1420 584)" />
        </svg>
        <span className="mock-label">{m.video}</span>
        <div className="mock-slot">
          <span className="mock-slot-tag">{m.slot}</span>
          <div className="mock-ad">
            <span>{m.adTag}</span>
            <span>{m.adTitle}</span>
          </div>
        </div>
        <div className="mock-shop">
          <span className="mock-shop-icon">
            <Bag />
          </span>
          <span className="mock-shop-text">
            <b>{m.shopTitle}</b>
            <small>{m.shopSub}</small>
          </span>
        </div>
        <div className="mock-progress" />
      </div>
      <figcaption>{m.caption}</figcaption>
    </figure>
  );
}

/** 주요 성과 띠 */
export async function StatsBand({ lang }: { lang: Lang }) {
  const t = getDict(lang).stats;
  // 티오 참여 브랜드 수는 지금 실제로 노출 중인 브랜드 기준 (못 읽으면 기본값)
  const live = await getToCounts();
  return (
    <section className="stats" aria-label={t.label}>
      <div className="container stats-inner">
        <dl className="stats-list">
          {t.items.map((it) => (
            <div className="stat" key={it.label}>
              <dt>{it.label}</dt>
              <dd>
                {"live" in it && it.live === "toBrands" && live ? live.brands : it.value}
                <small>{it.unit}</small>
              </dd>
            </div>
          ))}
        </dl>
        <p className="stats-note">{t.note}</p>
      </div>
    </section>
  );
}

/** 애드버추얼 vs 기존 PPL 비교 */
export function AdvirtualChart({ lang }: { lang: Lang }) {
  const c = getDict(lang).services.advirtual.chart;
  return (
    <div className="service-side chart">
      <p className="chart-title">{c.title}</p>
      <div className="bar-row">
        <div className="bar-label">
          <span>{c.ppl}</span>
          <span>{c.pplValue}</span>
        </div>
        <div className="bar" aria-hidden="true" />
      </div>
      <div className="bar-row">
        <div className="bar-label is-strong">
          <span>{c.av}</span>
          <span>{c.avValue}</span>
        </div>
        <div className="bar is-accent" aria-hidden="true" />
      </div>
      <dl className="cost">
        <div>
          <dt>{c.costPpl}</dt>
          <dd>{c.costPplValue}</dd>
        </div>
        <div>
          <dt>{c.costAv}</dt>
          <dd>
            <b>{c.costAvValue}</b>
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** 서비스 3종 카드 (회사소개 등에서 사용) */
export function ServiceCards({ lang }: { lang: Lang }) {
  const t = getDict(lang);
  const s = t.services;
  const items = [
    { num: "01", name: s.advirtual.name, tagline: s.advirtual.tagline, href: pagePath(lang, "services/advirtual") },
    { num: "02", name: s.shopping.name, tagline: s.shopping.tagline, href: pagePath(lang, "services/shopping") },
    { num: "03", name: s.to.name, tagline: s.to.tagline, href: pagePath(lang, "services/to") },
  ];
  return (
    <div className="cards">
      {items.map((it) => (
        <Link className="service-card" href={it.href} key={it.num}>
          <span className="service-card-num">{it.num}</span>
          <b>{it.name}</b>
          <span>{it.tagline}</span>
          <span className="link-arrow">
            {t.nav.more}
            <ArrowRight />
          </span>
        </Link>
      ))}
    </div>
  );
}

/** 팀 이력 */
export function TeamSection({ lang, more = false }: { lang: Lang; more?: boolean }) {
  const t = getDict(lang);
  return (
    <section id="team" className="container section team">
      <div className="team-head">
        <h2 className="h2">
          <Lines lines={t.team.title} />
        </h2>
        <p className="lead">{t.team.body}</p>
        {more && (
          <Link className="link-arrow" href={pagePath(lang, "about")}>
            {lang === "ko" ? "회사소개 자세히 보기" : "More about us"}
            <ArrowRight />
          </Link>
        )}
      </div>
      <ol className="timeline">
        {t.team.timeline.map((row) => (
          <li key={row.when}>
            <span className="timeline-when">{row.when}</span>
            <span className="timeline-what">
              <span style={row.sub || row.strong ? { fontWeight: 700 } : undefined}>{row.what}</span>
              {row.sub && <small>{row.sub}</small>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 언론 보도 */
export function PressCard({ lang }: { lang: Lang }) {
  const t = getDict(lang).press;
  return (
    <a className="press" href={CONTACT.press} target="_blank" rel="noopener noreferrer">
      <span className="press-text">
        <small>{t.label}</small>
        <b>{t.title}</b>
      </span>
      <span className="link-arrow">
        {t.cta}
        <ArrowUpRight />
      </span>
    </a>
  );
}

/** 하단 협업 문의 — 신청서 3종 + 연락처 */
export function ContactSection({ lang }: { lang: Lang }) {
  const t = getDict(lang).contact;
  return (
    <section id="contact" className="contact">
      <div className="container contact-inner">
        <div className="section-head" style={{ gap: 14 }}>
          <h2>
            <Lines lines={t.title} />
          </h2>
        </div>
        <div className="cards" style={{ gap: 16 }}>
          {t.cards.map((c) => (
            <Link className="apply-card" key={c.type} href={applyPath(lang, c.type)}>
              <small>{c.who}</small>
              <b>
                {c.label}
                <ArrowRight size={20} />
              </b>
            </Link>
          ))}
        </div>
        <div className="contact-family">
          <SiteLink site="to" path="/products" placement="contact" className="contact-family-link">
            <small>{lang === "ko" ? "크리에이터 · 무료 제품 대여" : "Creators · free try-outs"}</small>
            <b>
              {lang === "ko" ? "티오 TO 제품 보고 바로 신청" : "Browse TO products (Korean)"}
              <ArrowUpRight />
            </b>
          </SiteLink>
          <SiteLink site="partners" path="/login" placement="contact" className="contact-family-link">
            <small>{lang === "ko" ? "티오 참여 브랜드 담당자" : "TO brand managers"}</small>
            <b>
              {lang === "ko" ? "브랜드 파트너스 로그인" : "Brand Partners login (Korean)"}
              <ArrowUpRight />
            </b>
          </SiteLink>
        </div>
        <div className="contact-links">
          <a href={CONTACT.kakao} target="_blank" rel="noopener noreferrer">
            <Chat />
            {t.kakao}
          </a>
          <a href={`mailto:${CONTACT.email}`}>
            <Mail />
            {CONTACT.email}
          </a>
          <a href={`tel:${CONTACT.phoneTel}`}>
            <Phone />
            {CONTACT.phone}
          </a>
        </div>
      </div>
    </section>
  );
}

/** 번호가 붙은 단계 목록 */
export function Steps({ steps, className = "" }: { steps: { title: string; desc: string }[]; className?: string }) {
  return (
    <ol className={`steps ${className}`}>
      {steps.map((step, i) => (
        <li key={step.title}>
          <span className="steps-num" aria-hidden="true">
            {String(i + 1).padStart(2, "0")}
          </span>
          <span className="steps-text">
            <b>{step.title}</b>
            <span>{step.desc}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** 홈 — 함께하는 브랜드 (움직이지 않는 칸) */
export async function BrandsBand({ lang }: { lang: Lang }) {
  const t = BRAND_TEXT[lang];
  const live = await getToCounts();
  const total = live?.brands ?? BRAND_TOTAL;
  // 분류별로 묶어서: 잘 알려진 브랜드를 앞에 진하게, 나머지는 '외 N곳'
  const groups = live
    ? live.groups.map((g) => ({ key: g.key, label: lang === "ko" ? g.ko : g.en, brands: g.brands }))
    : BRAND_CATEGORIES.map((c) => ({ key: c.key, label: lang === "ko" ? c.ko : c.en, brands: c.brands }));
  const featuredKeys = new Set(FEATURED_BRANDS.map(brandKey));
  const SHOW = 6;
  const rows = groups
    .map((g) => {
      const top = g.brands.filter((b) => featuredKeys.has(brandKey(b)));
      const ordered = [...top, ...g.brands.filter((b) => !featuredKeys.has(brandKey(b)))];
      return { ...g, shown: ordered.slice(0, SHOW), top: new Set(top.map(brandKey)), rest: Math.max(0, ordered.length - SHOW) };
    })
    .sort((a, b) => b.brands.length - a.brands.length);
  return (
    <section className="brands-band" aria-labelledby="brands-title">
      <div className="container section-tight">
        <div className="brands-head">
          <div>
            <h2 className="h2" id="brands-title">
              <Lines lines={t.homeTitle(total)} />
            </h2>
          </div>
          <p className="lead">{t.homeLead}</p>
        </div>
        <dl className="brand-index">
          {rows.map((g) => (
            <div key={g.key}>
              <dt>
                {g.label}
                <span>{lang === "ko" ? `${g.brands.length}곳` : g.brands.length}</span>
              </dt>
              <dd>
                <ul>
                  {g.shown.map((b) => (
                    <li key={b} className={g.top.has(brandKey(b)) ? "is-top" : undefined}>
                      {b}
                    </li>
                  ))}
                  {g.rest > 0 && <li className="is-rest">{lang === "ko" ? `외 ${g.rest}곳` : `+${g.rest} more`}</li>}
                </ul>
              </dd>
            </div>
          ))}
        </dl>
        <Link className="link-arrow" href={`${pagePath(lang, "services/to")}#brands`}>
          {t.seeAll} ({total})
          <ArrowRight size={16} />
        </Link>
      </div>
    </section>
  );
}
