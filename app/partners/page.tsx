import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireBrand } from "@/lib/partners/auth";
import { getBrand, listEvents, listProducts, listPromoRequests, listToPicksForBrand, type PartnerEvent } from "@/lib/partners/db";
import { CATEGORY_LABEL, PROMO_KIND_LABEL, STATUS_LABEL, type ProductStatus, type PromoKind, type ToProduct } from "@/lib/partners/model";
import { Kpi } from "@/components/admin/Charts";
import { Thumb } from "@/components/partners/ui";
import { TO_URL } from "@/lib/tosite/site";
import PTop, { PHead } from "./PTop";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "홈" };

const DAY = 86_400_000;
const fmtNum = (n: number) => n.toLocaleString("ko-KR");
const shortWhen = (iso: string) => {
  const k = new Date(Date.parse(iso) + 9 * 3_600_000).toISOString();
  return `${Number(k.slice(5, 7))}/${Number(k.slice(8, 10))} ${k.slice(11, 16)}`;
};

type Todo = { href: string; title: string; sub: string; warn?: boolean };

// 브랜드 담당자가 들어오자마자 보는 첫 화면 — 할 일, 숫자, 최근 소식
export default async function PartnersHome({ searchParams }: { searchParams: Promise<{ pw?: string }> }) {
  const s = await requireBrand();
  const sp = await searchParams;

  const [brand, products, promos, events, picks] = await Promise.all([
    getBrand(s.brandId),
    listProducts({ brandId: s.brandId }),
    listPromoRequests({ brandId: s.brandId, limit: 100 }),
    listEvents({ brandId: s.brandId, limit: 40 }).catch(() => [] as PartnerEvent[]),
    listToPicksForBrand(s.brandId).catch(() => null),
  ]);
  if (!brand) redirect("/login");

  const now = Date.now();
  const nameOf = new Map(products.map((p) => [p.id, p.name]));
  const live = products.filter((p) => p.status === "approved");
  const visible = brand.active ? live.filter((p) => p.to_visible !== false) : [];
  const isWaiting = (p: ToProduct) => p.status === "pending" || !!p.pending_changes || p.delete_requested;
  const waitingProducts = products.filter(isWaiting).length;
  const promoPending = promos.filter((r) => r.status === "pending").length;
  const waitingAll = waitingProducts + promoPending + (brand.pending_changes ? 1 : 0) + (brand.visibility_request ? 1 : 0);
  const onNow = live.filter((p) => p.pick_week || p.hot_deal);

  // ---------- 크리에이터 관심 ----------
  const in30 = picks?.filter((r) => now - Date.parse(r.created_at) < 30 * DAY).length ?? 0;
  const prev30 = picks?.filter((r) => {
    const age = now - Date.parse(r.created_at);
    return age >= 30 * DAY && age < 60 * DAY;
  }).length ?? 0;
  const delta = prev30 ? Math.round(((in30 - prev30) / prev30) * 100) : in30 ? null : undefined;
  const topCount = new Map<string, number>();
  for (const r of picks ?? []) {
    if (now - Date.parse(r.created_at) > 90 * DAY) continue;
    for (const id of r.products) topCount.set(id, (topCount.get(id) ?? 0) + 1);
  }
  const top = [...topCount.entries()]
    .filter(([id]) => nameOf.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, n]) => ({ p: products.find((x) => x.id === id)!, n }));

  // ---------- 확인할 일 ----------
  const rejected = products.filter((p) => p.status === "rejected");
  const lastRejected = products.filter((p) => p.status !== "rejected" && p.reject_reason && !p.pending_changes && !p.delete_requested);
  const active = products.filter((p) => p.status !== "rejected" && p.status !== "hidden");
  const noPrice = active.filter((p) => p.groupbuy_price === null && p.online_price === null);
  const noImage = active.filter((p) => !p.image_url);
  const promoRejected = promos.filter((r) => r.status === "rejected" && now - Date.parse(r.decided_at ?? r.created_at) < 14 * DAY);

  const todos: Todo[] = [];
  if (products.length === 0) todos.push({ href: "/my/new", title: "첫 제품을 등록해 주세요", sub: "담당자가 확인하고 승인하면 크리에이터용 제품 리스트에 올라가요.", warn: true });
  if (!brand.active && !brand.visibility_request)
    todos.push({
      href: "/my/profile",
      title: "TO 노출 신청하기",
      sub: brand.visibility_reject_reason ? `지난 신청이 반려됐어요: ${brand.visibility_reject_reason}` : "지금은 크리에이터에게 우리 브랜드가 보이지 않아요.",
      warn: true,
    });
  if (rejected.length) todos.push({ href: "/my?status=rejected", title: `반려된 제품 ${rejected.length}개`, sub: "반려 사유를 확인하고 고쳐서 다시 요청해 주세요.", warn: true });
  if (lastRejected.length) todos.push({ href: "/my", title: `지난 요청이 반려된 제품 ${lastRejected.length}개`, sub: lastRejected.map((p) => p.name).join(", "), warn: true });
  if (brand.reject_reason && !brand.pending_changes) todos.push({ href: "/my/profile", title: "브랜드 정보 수정이 반려됐어요", sub: brand.reject_reason, warn: true });
  if (promoRejected.length) todos.push({ href: "/promo", title: `추천·핫딜 신청 반려 ${promoRejected.length}건`, sub: "사유를 확인해 주세요. 다른 제품이나 기간으로 다시 신청할 수 있어요.", warn: true });
  if (noPrice.length) todos.push({ href: "/my", title: `가격 정보가 없는 제품 ${noPrice.length}개`, sub: "정가·공구가·판매 수수료를 넣어 두면 크리에이터와 상담이 빨라져요." });
  if (noImage.length) todos.push({ href: "/my", title: `사진이 없는 제품 ${noImage.length}개`, sub: "제품 사진이 있어야 크리에이터 눈에 잘 띄어요." });

  // ---------- 최근 소식 ----------
  const feed = events.map((e) => ({ e, t: eventText(e, nameOf) })).filter((x): x is { e: PartnerEvent; t: Feed } => !!x.t).slice(0, 8);

  const status = brand.active
    ? brand.visibility_request === "hide"
      ? { tone: "is-wait", label: "노출 중 · 중지 신청 확인 중", text: "담당자가 확인 후 진행하겠습니다. 그 전까지는 크리에이터에게 계속 보여요." }
      : { tone: "is-on", label: "크리에이터에게 노출 중", text: `to.vigtiger.com 제품 리스트에 우리 제품 ${fmtNum(visible.length)}개가 보이고 있어요.` }
    : brand.visibility_request === "show"
      ? { tone: "is-wait", label: "노출 신청 확인 중", text: "신청하면 담당자가 확인 후 진행하겠습니다." }
      : { tone: "is-off", label: "노출되지 않는 브랜드", text: "제품 등록·수정 요청은 그대로 할 수 있어요. 노출을 원하시면 브랜드 정보에서 노출 신청을 해 주세요." };

  return (
    <>
      <PTop s={s} current="home" brandName={brand.name_ko} />
      <main className="a-wrap">
        <PHead
          crumb={`${CATEGORY_LABEL[brand.category]} · 브랜드 코드 ${brand.code}`}
          title={`${s.name}님, 안녕하세요`}
          desc={`${brand.name_ko}의 TO 파트너스 현황이에요. 확인할 일부터 살펴보세요.`}
          actions={
            <>
              <a className="a-btn" href="/my/new">+ 제품 등록</a>
              <a className="a-btn is-ghost" href="/promo">추천·핫딜 신청</a>
            </>
          }
        />
        {sp.pw && <p className="a-saved" role="status">비밀번호를 바꿨어요.</p>}

        <section className={`a-card ph-status ${status.tone}`} aria-label="TO 노출 상태">
          <span className="ph-dot" aria-hidden="true" />
          <div className="ph-status-body">
            <b>{status.label}</b>
            <span>{status.text}</span>
          </div>
          {brand.active ? (
            <a className="ph-status-link" href={`${TO_URL}/products?q=${encodeURIComponent(brand.name_ko)}`} target="_blank" rel="noopener">
              크리에이터 화면에서 보기 ↗
            </a>
          ) : !brand.visibility_request ? (
            <a className="ph-status-link" href="/my/profile">노출 신청하기 →</a>
          ) : null}
        </section>

        <section className="a-card a-sec db-todo" aria-labelledby="ph-todo">
          <h2 id="ph-todo">확인할 일</h2>
          {todos.length ? (
            <ul>
              {todos.map((t) => (
                <li key={t.title} className={t.warn ? "is-warn" : ""}>
                  <a href={t.href}>
                    <b>{t.title}</b>
                    <span>{t.sub}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="a-sub">지금 처리할 일이 없어요. 새로 소개할 제품이 있다면 <a href="/my/new">제품 등록</a>으로 올려 주세요.</p>
          )}
        </section>

        <div className="db-kpis ph-kpis">
          <Kpi label="크리에이터에게 보이는 제품" value={`${fmtNum(visible.length)}개`} sub={brand.active ? `게시 중 ${fmtNum(live.length)}개 중 TO 노출 켠 제품` : "브랜드 노출 전이에요"} href="/catalog" />
          <Kpi label="승인 기다리는 요청" value={`${fmtNum(waitingAll)}건`} sub={waitingAll ? "보통 영업일 1~2일 안에 확인해요" : "기다리는 요청이 없어요"} href={waitingProducts ? "/my?status=waiting" : promoPending ? "/promo" : "/my"} />
          <Kpi label="추천·핫딜 진행 중" value={`${fmtNum(onNow.length)}개`} sub={promoPending ? `확인 중인 신청 ${promoPending}건` : "이번 주 추천·핫딜에 오른 제품"} href="/promo" />
          {picks && <Kpi label="크리에이터 상담 신청 (최근 30일)" value={`${fmtNum(in30)}건`} delta={delta} sub={`우리 브랜드를 고른 신청 · 누적 ${fmtNum(picks.length)}건`} />}
        </div>

        <div className="db-grid">
          <section className="a-card a-sec" aria-labelledby="ph-feed">
            <h2 id="ph-feed">최근 진행 상황</h2>
            {feed.length ? (
              <ul className="db-recent ph-feed">
                {feed.map(({ e, t }) => (
                  <li key={e.id}>
                    <div>
                      <b className={t.tone ? `ph-${t.tone}` : undefined}>{t.text}</b>
                      {t.sub && <span className="a-sub">{t.sub}</span>}
                    </div>
                    <span className="a-sub a-nowrap">{shortWhen(e.created_at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="a-sub">아직 진행된 일이 없어요. 제품을 등록하면 승인 소식이 여기에 쌓여요.</p>
            )}
          </section>

          <section className="a-card a-sec" aria-labelledby="ph-top">
            <h2 id="ph-top">크리에이터가 고른 우리 제품</h2>
            <p className="a-sub ph-note">최근 90일 동안 TO 상담 신청에서 선택된 횟수예요. 신청자 정보는 담당자가 확인 후 연락드려요.</p>
            {top.length ? (
              <ol className="db-recent ph-top">
                {top.map(({ p, n }, i) => (
                  <li key={p.id}>
                    <div className="p-prod ph-prod">
                      <span className="ph-rank">{i + 1}</span>
                      <Thumb src={p.image_url} size={36} />
                      <a href={`/my/${p.id}`}>
                        <b>{p.name}</b>
                        <span className="a-sub">{p.serial ?? STATUS_LABEL[p.status as ProductStatus]}</span>
                      </a>
                    </div>
                    <span className="db-recent-val">{fmtNum(n)}회</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="a-sub">
                아직 상담 신청에서 선택된 제품이 없어요. <a href="/promo">이번 주 추천·핫딜</a>에 신청하면 제품 리스트 맨 위에 올라가 눈에 잘 띄어요.
              </p>
            )}
          </section>
        </div>

        <section className="a-card a-sec" aria-labelledby="ph-how">
          <h2 id="ph-how">TO 파트너스는 이렇게 진행돼요</h2>
          <ol className="ph-steps">
            <li>
              <b>제품 등록</b>
              <span>제품 정보·사진·가격을 올려요. 수정·삭제도 요청으로 해요.</span>
            </li>
            <li>
              <b>담당자 확인</b>
              <span>대범한사람들 담당자가 확인하고 승인해요. 보통 영업일 1~2일.</span>
            </li>
            <li>
              <b>크리에이터에게 노출</b>
              <span>to.vigtiger.com 제품 리스트에 올라가요. 추천·핫딜로 더 눈에 띄게.</span>
            </li>
            <li>
              <b>상담·진행</b>
              <span>크리에이터가 신청하면 담당자가 확인해 협찬·대여를 연결해요.</span>
            </li>
          </ol>
          <p className="a-sub">
            궁금한 점은 <a href="mailto:cs@vigtiger.com">cs@vigtiger.com</a>으로 보내 주세요.
          </p>
        </section>
      </main>
    </>
  );
}

type Feed = { text: string; sub?: string; tone?: "good" | "bad" };

function eventText(e: PartnerEvent, nameOf: Map<string, string>): Feed | null {
  const d = (e.detail ?? {}) as Record<string, unknown>;
  const name = `'${String(d.name ?? (e.product_id ? nameOf.get(e.product_id) : "") ?? "") || "제품"}'`;
  const reason = typeof d.reason === "string" && d.reason ? `사유: ${d.reason}` : undefined;
  const kind = PROMO_KIND_LABEL[d.kind as PromoKind] ?? "추천·핫딜";
  switch (e.action) {
    case "product_submitted":
      return { text: `${name} 등록을 요청했어요` };
    case "product_resubmitted":
      return { text: `${name} 다시 요청했어요` };
    case "change_requested":
      return { text: `${name} 수정을 요청했어요` };
    case "delete_requested":
      return { text: `${name} 삭제를 요청했어요` };
    case "product_withdrawn":
    case "request_canceled":
      return { text: `${name} 요청을 취소했어요` };
    case "product_approved":
      return { text: `${name} 등록이 승인됐어요`, sub: d.serial ? `일련번호 ${d.serial}` : undefined, tone: "good" };
    case "change_approved":
      return { text: `${name} 수정이 반영됐어요`, tone: "good" };
    case "delete_approved":
      return { text: `${name} 삭제가 처리됐어요` };
    case "rejected":
      return { text: `${name} ${d.kind === "new" ? "등록" : d.kind === "delete" ? "삭제" : "수정"} 요청이 반려됐어요`, sub: reason, tone: "bad" };
    case "status_changed":
      return { text: `${name} 상태가 '${STATUS_LABEL[d.to as ProductStatus] ?? d.to}'(으)로 바뀌었어요` };
    case "to_visible_on":
      return { text: `${name} TO 노출을 켰어요` };
    case "to_visible_off":
      return { text: `${name} TO 노출을 껐어요` };
    case "brand_change_requested":
      return { text: "브랜드 정보 수정을 요청했어요" };
    case "brand_change_approved":
      return { text: "브랜드 정보 수정이 반영됐어요", tone: "good" };
    case "brand_change_rejected":
      return { text: "브랜드 정보 수정이 반려됐어요", sub: reason, tone: "bad" };
    case "visibility_requested_show":
      return { text: "TO 노출을 신청했어요" };
    case "visibility_requested_hide":
      return { text: "TO 노출 중지를 신청했어요" };
    case "visibility_request_canceled":
      return { text: "TO 노출 신청을 취소했어요" };
    case "visibility_approved":
      return d.to === "hide" ? { text: "TO 노출이 중지됐어요" } : { text: "TO 노출이 시작됐어요", tone: "good" };
    case "visibility_rejected":
      return { text: "TO 노출 신청이 반려됐어요", sub: reason, tone: "bad" };
    case "promo_requested":
      return { text: `${name} ${kind} 신청했어요` };
    case "promo_request_canceled":
      return { text: `${name} ${kind} 신청을 취소했어요` };
    case "promo_request_approved":
      return { text: `${name} ${kind} 진행이 확정됐어요`, tone: "good" };
    case "promo_request_rejected":
      return { text: `${name} ${kind} 신청이 반려됐어요`, sub: reason, tone: "bad" };
    default:
      return null;
  }
}
