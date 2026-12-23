import type { Metadata } from "next";
import { requireAdmin } from "@/lib/partners/auth";
import { listBrandChangeRequests, listBrands, listProductUpdates, listProducts, listReviewQueue, listUsers } from "@/lib/partners/db";
import { BRAND_FIELDS, UPDATE_STATUS_LABEL, fieldLabel, fieldText, fmtDate } from "@/lib/partners/model";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead as PHead } from "@/app/admin/SubNav";
import { Thumb } from "@/components/partners/ui";
import { BulkCheck } from "@/components/partners/BulkSelect";
import type { BulkRow } from "../updates/bulk";
import BulkReview from "./BulkReview";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
export const metadata: Metadata = { title: "승인 대기" };

// 모든 요청을 같은 줄 모양으로 보여 주고, 자세히 보고 고치는 일은 '확인하기'로 들어간 상세 화면에서, 여러 개 승인·삭제는 목록에서 골라서 함
type Row = {
  key: string;
  tab: "new" | "edit" | "etc" | "done";
  tag: string;
  cls: string;
  href: string;
  img?: string | null;
  brand?: string;
  name?: string;
  serial?: string | null;
  what: string;
  meta: string;
  at: string;
  marks: { cls: string; label: string }[];
  bulk?: Omit<BulkRow, "id">;
};

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ done?: string; tab?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const done = sp.done?.slice(0, 200);
  const tab = (["new", "edit", "etc", "done"] as const).find((t) => t === sp.tab) ?? "all";
  const [queue, brandReq, brands, updates, closed, products, users] = await Promise.all([
    listReviewQueue(),
    listBrandChangeRequests(),
    listBrands(),
    listProductUpdates({ status: "pending" }),
    tab === "done" ? listProductUpdates({ status: "done,dismissed", limit: 100 }) : Promise.resolve([]),
    listProducts(),
    listUsers(),
  ]);
  const brandUsers = new Set(users.filter((u) => u.role === "brand").map((u) => u.id));
  const bmap = new Map(brands.map((b) => [b.id, b.name_ko]));
  const pmap = new Map(products.map((p) => [p.id, p]));
  const isNew = (id: string) => pmap.get(id)?.status === "pending";
  // 새 제품에 딸린 확인할 점은 그 제품 줄에 함께 보여 줌
  const memo = new Map(updates.filter((u) => isNew(u.product_id)).map((u) => [u.product_id, u]));
  const openMark = (n: number) => (n ? [{ cls: "is-new", label: `확인할 점 ${n}` }] : []);
  const join = (...x: (string | null | undefined)[]) => x.filter(Boolean).join(" · ");

  const rows: Row[] = [
    ...queue.map((p): Row => {
      const kind = p.delete_requested ? "del" : p.status === "pending" ? "new" : "edit";
      const m = memo.get(p.id);
      const at = p.change_requested_at ?? p.created_at;
      return {
        key: p.id,
        tab: kind === "del" ? "etc" : kind,
        tag: { del: "삭제 요청", new: "새 제품", edit: "정보 수정" }[kind],
        cls: { del: "is-del", new: "is-new", edit: "is-edit" }[kind],
        href: `/to/review/${p.id}`,
        img: p.image_url,
        brand: bmap.get(p.brand_id),
        name: p.name,
        serial: p.serial,
        what:
          kind === "edit"
            ? Object.keys(p.pending_changes ?? {}).map(fieldLabel).join(", ")
            : kind === "del"
              ? "제품 삭제"
              : join(p.online_price !== null ? `온라인 판매가 ${fieldText("online_price", p.online_price)}` : "", p.groupbuy_price !== null ? `공구가 ${fieldText("groupbuy_price", p.groupbuy_price)}` : "") || "가격 입력 안 함",
        meta: join(m?.source, m?.created_label, fmtDate(at)),
        at,
        marks: openMark(m?.checks.filter((c) => !c.done).length ?? 0),
        bulk: { target: { kind: "product", id: p.id, name: p.name, seen: p.updated_at }, sort: kind, open: kind === "new" ? (m?.checks.filter((c) => !c.done).length ?? 0) : 0, stuck: false, removable: kind === "new" && !(p.created_by && brandUsers.has(p.created_by)) },
      };
    }),
    ...[...updates.filter((u) => !isNew(u.product_id)), ...closed].map((u): Row => {
      const p = pmap.get(u.product_id);
      const over = u.status !== "pending";
      const names = Object.keys(over ? Object.assign({}, ...u.applied.map((a) => a.fields)) : u.changes).map(fieldLabel).join(", ");
      return {
        key: u.id,
        tab: over ? "done" : "edit",
        tag: "정보 수정",
        cls: "is-edit",
        href: `/to/updates/${u.id}`,
        img: p?.image_url,
        brand: bmap.get(u.brand_id),
        name: p?.name,
        serial: p?.serial,
        what: names || (over ? "바뀐 항목 없음" : "확인할 점만 남음"),
        meta: join(u.source, u.created_label, fmtDate(u.created_at)),
        at: u.created_at,
        bulk: over ? undefined : (() => {
          const open = u.checks.filter((c) => !c.done);
          return { target: { kind: "update" as const, id: u.id, name: p?.name ?? "", seen: u.updated_at }, sort: "edit" as const, open: open.length, stuck: open.length > 0 && Object.keys(u.changes).every((k) => open.some((c) => c.field === k)), removable: true };
        })(),
        marks: over
          ? [{ cls: u.status === "done" ? "is-ok" : "is-off", label: UPDATE_STATUS_LABEL[u.status] }]
          : [...openMark(u.checks.filter((c) => !c.done).length), ...(u.applied.length ? [{ cls: "is-ok", label: "일부 승인" }] : [])],
      };
    }),
    ...brandReq.flatMap((b): Row[] => {
      const base = { tab: "etc" as const, href: `/to/review/brand/${b.id}`, img: b.hero_url, brand: b.name_ko, marks: [] };
      return [
        ...(b.visibility_request
          ? [{ ...base, key: `v-${b.id}`, tag: b.visibility_request === "show" ? "노출 신청" : "노출 중지 신청", cls: b.visibility_request === "show" ? "is-new" : "is-del", what: "티오 서비스 노출", meta: fmtDate(b.visibility_requested_at), at: b.visibility_requested_at ?? "", bulk: { target: { kind: "visibility" as const, id: b.id, name: b.name_ko, seen: b.visibility_requested_at }, sort: "brand" as const, open: 0, stuck: false, removable: false } }]
          : []),
        ...(b.pending_changes
          ? [{ ...base, key: `b-${b.id}`, tag: "브랜드 정보", cls: "is-brand", what: BRAND_FIELDS.filter((f) => f.key in b.pending_changes!).map((f) => f.label).join(", "), meta: fmtDate(b.change_requested_at), at: b.change_requested_at ?? "", bulk: { target: { kind: "brand" as const, id: b.id, name: b.name_ko, seen: b.change_requested_at }, sort: "brand" as const, open: 0, stuck: false, removable: false } }]
          : []),
      ];
    }),
  ];
  const waiting = rows.filter((r) => r.tab !== "done").sort((a, b) => Date.parse(a.at || "0") - Date.parse(b.at || "0"));
  const n = (t: Row["tab"]) => waiting.filter((r) => r.tab === t).length;
  const shown = tab === "done" ? rows.filter((r) => r.tab === "done") : tab === "all" ? waiting : waiting.filter((r) => r.tab === tab);
  const TABS = [["all", "전체", waiting.length], ["new", "새 제품", n("new")], ["edit", "정보 수정", n("edit")], ["etc", "삭제·브랜드", n("etc")], ["done", "처리한 수정안", null]] as const;

  return (
    <>
      <AdminTop current="to-review" />
      <main className="a-wrap">
        <PHead
          crumb="티오(TO)"
          title="승인 대기"
          actions={
            <>
              <a className="a-btn is-ghost" href="/to/updates/import">상품 제안서 AI 분석으로 올리기</a>
              <a className="a-btn" href="/to/updates/new">+ 제품 정보 올리기</a>
            </>
          }
          tabs={
            <nav className="a-tabs" aria-label="종류">
              {TABS.map(([k, label, c]) => (
                <a key={k} className="a-tab" href={k === "all" ? "/to/review" : `/to/review?tab=${k}`} aria-current={tab === k ? "page" : undefined}>{label}{c === null ? "" : <> <b>{c}</b></>}</a>
              ))}
            </nav>
          }
        />
        {done && <p className="a-saved" role="status">{done}</p>}
        <BulkReview key={tab} items={shown.flatMap((r) => (r.bulk ? [{ id: r.key, ...r.bulk }] : []))}>
        <section className="a-card" aria-label="요청 목록">
          {shown.length === 0 ? (
            <p className="a-empty">{tab === "done" ? "처리한 수정안이 없어요." : "처리할 요청이 없어요. 👍"}</p>
          ) : (
            <ul className="pu-list">
              {shown.map((r) => (
                <li key={r.key} className={r.bulk ? "pi-pick" : undefined}>
                  {r.bulk && <BulkCheck id={r.key} name={`${r.tag} ${r.name ?? r.brand ?? ""}`} />}
                  <a href={r.href}>
                    <Thumb src={r.img} />
                    <span className="pu-main">
                      <span><span className={`p-tag ${r.cls}`}>{r.tag}</span> <b>{r.brand}</b>{r.name ? ` · ${r.name}` : ""} {r.serial && <span className="a-sub">{r.serial}</span>}</span>
                      <span>{r.what}</span>
                      <span className="a-sub">{r.meta}</span>
                    </span>
                    <span className="pu-tags">
                      {r.marks.map((m) => <span key={m.label} className={`p-tag ${m.cls}`}>{m.label}</span>)}
                      <span className="pu-go">{r.tab === "done" ? "보기 →" : "확인하기 →"}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
        </BulkReview>
      </main>
    </>
  );
}
