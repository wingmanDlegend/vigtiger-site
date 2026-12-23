import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/partners/auth";
import { getProduct, listBrands, listProductUpdates, listProducts } from "@/lib/partners/db";
import { productToDraft } from "@/lib/partners/model";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead } from "@/app/admin/SubNav";
import ProductForm from "@/components/partners/ProductForm";
import { Thumb } from "@/components/partners/ui";
import { proposeUpdateAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "제품 정보 올리기" };

export default async function NewUpdate({ searchParams }: { searchParams: Promise<{ product?: string; q?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const p = sp.product ? await getProduct(sp.product) : null;
  if (p) {
    const open = (await listProductUpdates({ productId: p.id, status: "pending" }))[0];
    if (open) redirect(`/to/updates/${open.id}`);
  }
  const [brands, products] = await Promise.all([listBrands(), listProducts()]);
  const bname = new Map(brands.map((b) => [b.id, b.name_ko]));
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 60);
  const found = !p && q ? products.filter((x) => [x.name, x.serial ?? "", bname.get(x.brand_id) ?? ""].some((t) => t.toLowerCase().includes(q))) : [];

  return (
    <>
      <AdminTop current="to-review" />
      <main className="a-wrap">
        <PageHead crumb="티오(TO) · 승인 대기" title={p ? `정보 수정 · ${p.name}` : "제품 정보 올리기"} />
        {p ? (
          <ProductForm
            proposal
            initial={productToDraft(p)}
            submit={proposeUpdateAction.bind(null, p.id)}
            sections={[...new Set(products.filter((x) => x.brand_id === p.brand_id).map((x) => x.section).filter(Boolean) as string[])]}
            submitLabel="승인 요청"
            cancelHref="/to/review"
          />
        ) : (
          <>
            <form className="a-filter" method="get" action="/to/updates/new">
              <input className="a-input" type="search" name="q" defaultValue={sp.q ?? ""} placeholder="브랜드·제품명·일련번호" aria-label="제품 찾기" autoFocus />
              <button className="a-btn is-ghost" type="submit">찾기</button>
            </form>
            {q && (
              <section className="a-card" aria-label="찾은 제품">
                {found.length === 0 ? (
                  <p className="a-empty">찾는 제품이 없어요.</p>
                ) : (
                  <ul className="pu-list">
                    {found.slice(0, 50).map((x) => (
                      <li key={x.id}>
                        <a href={`/to/updates/new?product=${x.id}`}>
                          <Thumb src={x.image_url} />
                          <span className="pu-main"><span><b>{bname.get(x.brand_id)}</b> · {x.name}</span><span className="a-sub">{x.serial}</span></span>
                          <span className="pu-go">정보 수정 →</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
            <p><a className="a-btn is-ghost" href="/to/products/new?request=1">+ 목록에 없는 새 제품 등록</a></p>
          </>
        )}
      </main>
    </>
  );
}
