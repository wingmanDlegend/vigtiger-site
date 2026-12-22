import type { Metadata } from "next";
import { requireAdmin } from "@/lib/partners/auth";
import { ensureSeeded, listBrands, listProducts, listUsers } from "@/lib/partners/db";
import { CATEGORIES, CATEGORY_LABEL } from "@/lib/partners/model";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead as PHead } from "@/app/admin/SubNav";

export const dynamic = "force-dynamic";

const kstDate = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }).format(new Date(iso));
export const metadata: Metadata = { title: "브랜드·담당자" };

type SP = Promise<{ category?: string; account?: string; q?: string; deleted?: string }>;

export default async function AdminBrands({ searchParams }: { searchParams: SP }) {
  const s = await requireAdmin();
  const sp = await searchParams;
  await ensureSeeded().catch(() => false);
  const [brands, products, users] = await Promise.all([listBrands(), listProducts(), listUsers()]);
  const category = CATEGORIES.find((c) => c.key === sp.category)?.key;
  const q = (sp.q ?? "").trim().toLowerCase();
  const stats = new Map<string, { live: number; waiting: number }>();
  for (const p of products) {
    const st = stats.get(p.brand_id) ?? { live: 0, waiting: 0 };
    if (p.status === "approved") st.live++;
    if (p.status === "pending" || p.pending_changes || p.delete_requested) st.waiting++;
    stats.set(p.brand_id, st);
  }
  // 브랜드별 담당자 계정: 몇 개, 마지막 로그인
  const accounts = new Map<string, { n: number; lastLogin: string | null }>();
  for (const u of users) {
    if (!u.brand_id || !u.active) continue;
    const a = accounts.get(u.brand_id) ?? { n: 0, lastLogin: null };
    a.n++;
    if (u.last_login_at && (!a.lastLogin || u.last_login_at > a.lastLogin)) a.lastLogin = u.last_login_at;
    accounts.set(u.brand_id, a);
  }
  const issued = (id: string) => (accounts.get(id)?.n ?? 0) > 0;
  const account = sp.account === "issued" ? "issued" : sp.account === "none" ? "none" : undefined;
  const inCat = brands.filter((b) => !category || b.category === category);
  const nIssued = inCat.filter((b) => issued(b.id)).length;
  const nNone = inCat.length - nIssued;
  const rows = inCat
    .filter(
      (b) =>
        (!account || (account === "issued" ? issued(b.id) : !issued(b.id))) &&
        (!q || [b.name_ko, b.name_en ?? "", b.code].some((x) => x.toLowerCase().includes(q))),
    )
    // 미발급: 게시 중 제품이 많은(발급이 급한) 브랜드부터 / 발급: 최근 로그인 순
    .sort((a, b) =>
      account === "none"
        ? (stats.get(b.id)?.live ?? 0) - (stats.get(a.id)?.live ?? 0)
        : account === "issued"
          ? (accounts.get(b.id)?.lastLogin ?? "").localeCompare(accounts.get(a.id)?.lastLogin ?? "")
          : 0,
    );
  const pct = inCat.length ? Math.round((nIssued / inCat.length) * 100) : 0;
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ category, account, q: sp.q, ...patch })) if (v) p.set(k, v);
    const str = p.toString();
    return `/to/brands${str ? `?${str}` : ""}`;
  };

  return (
    <>
      <AdminTop current="to-brands" />
      <main className="a-wrap">
        <PHead
          crumb="티오(TO)"
          title="브랜드·담당자"
          desc="브랜드를 열어 담당자 계정을 발급하면, 담당자가 직접 제품을 등록·수정할 수 있어요."
          actions={<a className="a-btn" href="/to/brands/new">+ 브랜드 추가</a>}
        />
        {sp.deleted && <p className="a-saved" role="status">브랜드를 삭제했어요.</p>}
        <section className="a-card a-sec br-acc" aria-label="담당자 계정 발급 현황">
          <div className="br-acc-head">
            <div>
              <h2>담당자 계정 발급</h2>
              <p className="br-acc-num">
                <b>{nIssued.toLocaleString("ko-KR")}</b> / {inCat.length.toLocaleString("ko-KR")}개 브랜드 <span className="a-sub">({pct}%)</span>
              </p>
            </div>
            <div className="br-acc-bar" role="img" aria-label={`발급 ${pct}%`}>
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
          <nav className="br-seg" aria-label="계정 상태">
            <a href={qs({ account: undefined })} aria-current={!account ? "page" : undefined}>
              전체 <b>{inCat.length}</b>
            </a>
            <a href={qs({ account: "issued" })} aria-current={account === "issued" ? "page" : undefined}>
              <span className="br-dot is-on" aria-hidden="true" />
              계정 발급 <b>{nIssued}</b>
            </a>
            <a href={qs({ account: "none" })} aria-current={account === "none" ? "page" : undefined}>
              <span className="br-dot" aria-hidden="true" />
              계정 미발급 <b>{nNone}</b>
            </a>
          </nav>
        </section>
        <nav className="a-tabs" aria-label="분류">
          <a className="a-tab" href={qs({ category: undefined })} aria-current={!category ? "page" : undefined}>전체 분류</a>
          {CATEGORIES.map((c) => (
            <a key={c.key} className="a-tab" href={qs({ category: c.key })} aria-current={category === c.key ? "page" : undefined}>
              {c.label} <b>{brands.filter((b) => b.category === c.key && (!account || (account === "issued" ? issued(b.id) : !issued(b.id)))).length}</b>
            </a>
          ))}
        </nav>
        <form className="a-filter" method="get" action="/to/brands">
          {category && <input type="hidden" name="category" value={category} />}
          {account && <input type="hidden" name="account" value={account} />}
          <input className="a-input" type="search" name="q" defaultValue={sp.q ?? ""} placeholder="브랜드 이름·코드 검색" aria-label="검색" />
          <button className="a-btn is-ghost" type="submit">검색</button>
        </form>
        <section className="a-card" aria-label="브랜드 목록">
          <div className="a-table-box">
            <table className="a-table">
              <thead>
                <tr>
                  <th scope="col">브랜드</th>
                  <th scope="col">코드</th>
                  <th scope="col">분류</th>
                  <th scope="col" className="gb-r">게시 중 제품</th>
                  <th scope="col" className="gb-r">승인 대기</th>
                  <th scope="col">담당자 계정</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => {
                  const st = stats.get(b.id) ?? { live: 0, waiting: 0 };
                  const acc = accounts.get(b.id);
                  return (
                    <tr key={b.id}>
                      <td>
                        <a className="a-name" href={`/to/brands/${b.id}`}>{b.name_ko}</a>
                        {b.name_en && <span className="a-sub"> {b.name_en}</span>}
                        {!b.active && <div className="a-sub">리스트 비노출</div>}
                        {b.pending_changes && <div><span className="p-tag is-brand">정보 수정 요청</span></div>}
                      </td>
                      <td className="a-nowrap">{b.code}</td>
                      <td className="a-nowrap">{CATEGORY_LABEL[b.category]}</td>
                      <td className="gb-r"><a href={`/to/products?brand=${b.id}`}>{st.live}</a></td>
                      <td className="gb-r">{st.waiting ? <b>{st.waiting}</b> : "–"}</td>
                      <td className="a-nowrap br-acc-cell">
                        {acc ? (
                          <>
                            <span className="br-state is-on">발급 {acc.n}개</span>
                            <span className="a-sub">{acc.lastLogin ? `최근 로그인 ${kstDate(acc.lastLogin)}` : "아직 로그인 안 함"}</span>
                          </>
                        ) : (
                          <>
                            <span className="br-state">미발급</span>
                            <a className="a-btn is-ghost tm-act" href={`/to/brands/${b.id}#accounts`}>계정 발급</a>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={6} className="a-empty">{account === "none" && !q ? "모든 브랜드에 담당자 계정이 발급됐어요." : "조건에 맞는 브랜드가 없어요."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  );
}
