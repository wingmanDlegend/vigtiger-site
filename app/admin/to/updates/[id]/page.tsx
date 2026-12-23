import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/partners/auth";
import { getBrand, getProduct, getProductUpdate } from "@/lib/partners/db";
import { UPDATE_STATUS_LABEL, fieldLabel, fieldText, fmtDate, productToDraft } from "@/lib/partners/model";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead } from "@/app/admin/SubNav";
import UpdateReview from "./UpdateReview";
import Reopen from "./Reopen";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "정보 수정 승인" };

export default async function UpdateDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const u = await getProductUpdate((await params).id);
  if (!u) notFound();
  const [p, b] = await Promise.all([getProduct(u.product_id), getBrand(u.brand_id)]);
  if (!p) notFound();

  return (
    <>
      <AdminTop current="to-review" />
      <main className="a-wrap">
        <PageHead
          crumb="티오(TO) · 승인 대기 · 정보 수정"
          title={`${b?.name_ko ?? ""} · ${p.name}`}
          desc={[p.serial, u.source, u.created_label, fmtDate(u.created_at)].filter(Boolean).join(" · ")}
          actions={<a className="a-btn is-ghost" href={`/to/products/${p.id}`}>제품 보기</a>}
        />
        {p.pending_changes && <p className="a-note" role="note">브랜드 담당자가 올린 수정 요청도 있어요. <a href="/to/review">승인 대기 보기</a></p>}
        {u.status === "pending" ? (
          <UpdateReview key={u.updated_at + p.updated_at} update={u} before={productToDraft(p)} productUpdatedAt={p.updated_at} serial={p.serial} live={p.status === "approved" && p.to_visible !== false && b?.active !== false} />
        ) : (
          <section className="a-card a-sec">
            <h2>{UPDATE_STATUS_LABEL[u.status]}</h2>
            <p>{[u.decided_label, fmtDate(u.decided_at)].join(" · ")}{u.dismiss_reason ? ` — ${u.dismiss_reason}` : ""}</p>
            {u.checks.length > 0 && (
              <ul className="pu-checks">{u.checks.map((c, i) => <li key={i}>{c.done ? "✓ " : "– "}{c.field ? `${fieldLabel(c.field)}: ` : ""}{c.text}</li>)}</ul>
            )}
            {u.status === "dismissed" && Object.keys(u.changes).length > 0 && <Reopen id={u.id} />}
          </section>
        )}
        {u.applied.length > 0 && (
          <section className="a-card a-sec p-req">
            <h2>승인한 내용</h2>
            {u.applied.map((a, i) => (
              <div key={i}>
                <p className="a-sub">{a.by} · {fmtDate(a.at)}</p>
                <div className="a-table-box">
                  <table className="a-table p-diff">
                    <thead><tr><th scope="col">항목</th><th scope="col">이전</th><th scope="col">승인</th></tr></thead>
                    <tbody>
                      {Object.entries(a.fields).map(([k, v]) => (
                        <tr key={k}>
                          <th scope="row">{fieldLabel(k)}</th>
                          {[v.from, v.to].map((x, j) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <td key={j}>{k === "image_url" && x ? <img className="p-diff-img" src={String(x)} alt="" /> : <span className="p-pre p-break">{fieldText(k, x)}</span>}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </section>
        )}
      </main>
    </>
  );
}
