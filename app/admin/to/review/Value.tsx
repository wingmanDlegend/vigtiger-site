import { PRICE_KEYS, fieldText, type BrandProfile } from "@/lib/partners/model";

/** 지금 값 / 바꿀 값 보여 주기 (승인 상세 화면) */
export default function Value({ k, v }: { k: string; v: unknown }) {
  // eslint-disable-next-line @next/next/no-img-element
  if ((k === "image_url" || k === "hero_url") && typeof v === "string" && v) return <img className="p-diff-img" src={v} alt="" />;
  if (k === "product_url" && typeof v === "string" && v) return <a href={v} target="_blank" rel="noopener noreferrer" className="p-break">{v}</a>;
  if (k === "highlights" && Array.isArray(v))
    return (
      <ul className="p-hl-list">
        {(v as BrandProfile["highlights"]).map((h, i) => <li key={i}><b>{h.title}</b> — {h.sub}</li>)}
      </ul>
    );
  if (PRICE_KEYS.includes(k)) return <span>{fieldText(k, v)}</span>;
  if (typeof v === "boolean") return <span>{v ? "가능" : "-"}</span>;
  if (v === null || v === undefined || v === "") return <span className="a-sub">(비어 있음)</span>;
  return <span className="p-pre">{String(v)}</span>;
}

export function DiffTable({ rows }: { rows: { key: string; label: string; before: unknown; after: unknown }[] }) {
  return (
    <section className="a-card a-sec p-req">
      <h2>바꿀 내용</h2>
      <div className="a-table-box">
        <table className="a-table p-diff">
          <thead><tr><th scope="col">항목</th><th scope="col">지금</th><th scope="col">바꿀 내용</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.label}</th>
                <td><Value k={r.key} v={r.before} /></td>
                <td className="is-after"><Value k={r.key} v={r.after} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
