import type { Metadata } from "next";
import { requireAdmin } from "@/lib/partners/auth";
import { ensureSeeded, listBrands, listProducts } from "@/lib/partners/db";
import { applyFilter, filterQuery, readFilter } from "@/lib/partners/catalog";
import { SUPPORTS, SUPPORT_LABEL, CATEGORIES } from "@/lib/partners/model";
import ProductBoard from "@/components/partners/ProductBoard";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead } from "@/app/admin/SubNav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "게시 리스트·PDF" };

type SP = Promise<Record<string, string | undefined>>;

export default async function AdminCatalog({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const f = readFilter(await searchParams);
  await ensureSeeded().catch(() => false);
  const [brandsAll, productsAll] = await Promise.all([listBrands(), listProducts({ status: "approved" })]);
  const { brands, products } = applyFilter(brandsAll, productsAll, f);
  const activeBrands = brandsAll.filter((b) => b.active && (!f.category || b.category === f.category));
  const catCount = (key?: string) => applyFilter(brandsAll, productsAll, { ...f, category: key as typeof f.category, brand: undefined }).products.length;
  const filtered = Boolean(f.category || f.brand || f.support || f.q);

  return (
    <>
      <AdminTop current="to-catalog" />
      <main className="a-wrap">
        <PageHead
          crumb="티오(TO)"
          title="게시 리스트·PDF"
          desc="지금 승인된 티오 공동구매 제품이에요. 크리에이터에게 보낼 리스트는 '인쇄/PDF로 보기'에서 만들어요."
          actions={<a className="a-btn" href={`/to/catalog/print${filterQuery(f)}`}>인쇄/PDF로 보기</a>}
        />
        <nav className="a-tabs" aria-label="분류">
          <a className="a-tab" href={`/to/catalog${filterQuery(f, { category: undefined, brand: undefined })}`} aria-current={!f.category ? "page" : undefined}>
            전체 <b>{catCount(undefined)}</b>
          </a>
          {CATEGORIES.map((c) => (
            <a key={c.key} className="a-tab" href={`/to/catalog${filterQuery(f, { category: c.key, brand: undefined })}`} aria-current={f.category === c.key ? "page" : undefined}>
              {c.label} <b>{catCount(c.key)}</b>
            </a>
          ))}
        </nav>
        <form className="a-filter" method="get" action="/to/catalog">
          {f.category && <input type="hidden" name="category" value={f.category} />}
          <select className="a-select" name="brand" defaultValue={f.brand ?? ""} aria-label="브랜드">
            <option value="">{f.category ? "이 분류 전체 브랜드" : "전체 브랜드"}</option>
            {activeBrands.map((b) => (
              <option key={b.id} value={b.id}>{b.name_ko}</option>
            ))}
          </select>
          <select className="a-select" name="support" defaultValue={f.support ?? ""} aria-label="제품 지원">
            <option value="">제품 지원 전체</option>
            {SUPPORTS.map((o) => <option key={o} value={o}>{SUPPORT_LABEL[o]}</option>)}
            <option value="none">미정</option>
          </select>
          <input className="a-input" type="search" name="q" defaultValue={f.q ?? ""} placeholder="제품명·브랜드·일련번호·특징" aria-label="검색" />
          <button className="a-btn is-ghost" type="submit">적용</button>
          {filtered && <a className="a-sub" href="/to/catalog">조건 지우기</a>}
        </form>
        <p className="a-sub">브랜드 {brands.filter((b) => products.some((p) => p.brand_id === b.id)).length}곳 · 제품 {products.length}개</p>
        <ProductBoard brands={brands} products={products} productHref={(p) => `/to/products/${p.id}`} />
      </main>
    </>
  );
}
