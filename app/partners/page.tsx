import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireBrand } from "@/lib/partners/auth";
import { getBrand, listEvents, listProducts, listPromoRequests, type PartnerEvent } from "@/lib/partners/db";
import { CATEGORY_LABEL, PROMO_KIND_LABEL, STATUS_LABEL, type ProductStatus, type PromoKind, type ToProduct } from "@/lib/partners/model";
import { Kpi } from "@/components/admin/Charts";
import { TO_URL } from "@/lib/tosite/site";
import PTop, { PHead } from "./PTop";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "홈 · TO 파트너스" } };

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

  const [brand, everything, promos, events] = await Promise.all([
    getBrand(s.brandId),
    listProducts({ brandId: s.brandId, drafts: true }),
    listPromoRequests({ brandId: s.brandId, limit: 100 }),
    listEvents({ brandId: s.brandId, limit: 40 }).catch(() => [] as PartnerEvent[]),
  ]);
  if (!brand) redirect("/login");

  const products = everything.filter((p) => p.status !== "draft");
  const saved = everything.length - products.length;
  const now = Date.now();
  const nameOf = new Map(products.map((p) => [p.id, p.name]));
  const live = products.filter((p) => p.status === "approved");
  const visible = brand.active ? live.filter((p) => p.to_visible !== false) : [];
  const isWaiting = (p: ToProduct) => p.status === "pending" || !!p.pending_changes || p.delete_requested;
  const waitingProducts = products.filter(isWaiting).length;
  const promoPending = promos.filter((r) => r.status === "pending").length;
  const waitingAll = waitingProducts + promoPending + (brand.pending_changes ? 1 : 0) + (brand.visibility_request ? 1 : 0);
  const onNow = live.filter((p) => p.pick_week || p.hot_deal);

  // ---------- 확인할 일 ----------
  const rejected = products.filter((p) => p.status === "rejected");
  const lastRejected = products.filter((p) => p.status !== "rejected" && p.reject_reason && !p.pending_changes && !p.delete_requested);
  const active = products.filter((p) => p.status !== "rejected" && p.status !== "hidden");
  const noPrice = active.filter((p) => p.groupbuy_price === null && p.online_price === null);
  const noImage = active.filter((p) => !p.image_url);
  const promoRejected = promos.filter((r) => r.status === "rejected" && now - Date.parse(r.decided_at ?? r.created_at) < 14 * DAY);

  const todos: Todo[] = [];
  if (saved) todos.push({ href: "/my?status=draft", title: `승인을 요청하지 않은 제품 ${saved}개`, sub: "저장만 된 상태예요. 내용을 확인하고 담당자 승인을 요청해 주세요.", warn: true });
  if (everything.length === 0) todos.push({ href: "/my/new", title: "첫 제품을 등록해 주세요", sub: "상품 제안서가 있으면 AI가 내용을 채워 드려요. 직접 입력할 수도 있어요.", warn: true });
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
      ? { tone: "is-wait", label: "노출 중 · 중지 신청 확인 중", text: "담당자가 확인할 때까지는 크리에이터에게 계속 보여요." }
      : { tone: "is-on", label: "크리에이터에게 노출 중", text: `to.vigtiger.com 제품 리스트에 우리 제품 ${fmtNum(visible.length)}개가 보이고 있어요.` }
    : brand.visibility_request === "show"
      ? { tone: "is-wait", label: "노출 신청 확인 중", text: "담당자가 확인하고 있어요. 확인이 끝나면 노출을 시작해요." }
      : { tone: "is-off", label: "아직 노출되지 않는 브랜드", text: "제품이 승인돼도 아직 크리에이터에게 보이지 않아요. 브랜드 정보에서 노출을 신청해 주세요." };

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
          <Kpi label="크리에이터에게 보이는 제품" value={`${fmtNum(visible.length)}개`} sub={brand.active ? `승인된 제품 ${fmtNum(live.length)}개 중` : "브랜드 노출 전이에요"} href="/catalog" />
          <Kpi label="담당자 확인을 기다리는 요청" value={`${fmtNum(waitingAll)}건`} sub={waitingAll ? "보통 영업일 1~2일 안에 확인해요" : "기다리는 요청이 없어요"} href={waitingProducts ? "/my?status=waiting" : promoPending ? "/promo" : "/my"} />
          <Kpi label="추천·핫딜 진행 중" value={`${fmtNum(onNow.length)}개`} sub={promoPending ? `확인 중인 신청 ${promoPending}건` : "이번 주 추천·핫딜에 오른 제품"} href="/promo" />
        </div>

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
            <p className="a-sub">아직 진행된 일이 없어요. 승인을 요청하면 결과가 여기에 쌓여요.</p>
          )}
        </section>

        {/* 처음(등록한 제품이 없을 때)만 펼쳐 두고, 그다음부터는 접어 둠 */}
        <details className="a-card a-sec ph-how" open={products.length === 0}>
          <summary>
            <h2>TO 파트너스는 이렇게 진행돼요</h2>
          </summary>
          <ol className="ph-steps">
            <li>
              <b>저장됨</b>
              <span>제품 정보·사진·가격을 넣고 저장해요. 상품 제안서를 올리면 AI가 채워 드려요.</span>
            </li>
            <li>
              <b>담당자 승인 요청</b>
              <span>내용이 맞으면 승인을 요청해요. 요청해야 대범한사람들 담당자에게 보여요.</span>
            </li>
            <li>
              <b>담당자 승인</b>
              <span>대범한사람들 담당자가 확인하고 승인해요. 보통 영업일 1~2일 걸려요.</span>
            </li>
            <li>
              <b>TO 서비스 노출</b>
              <span>to.vigtiger.com에서 크리에이터에게 보여요. 크리에이터가 신청하면 조건을 협의해 공동구매로 이어 드려요.</span>
            </li>
          </ol>
          <p className="a-sub">승인된 제품을 고치거나 삭제할 때도 담당자 승인이 필요해요.</p>
          <p className="a-sub">
            궁금한 점은 <a href="mailto:cs@vigtiger.com">cs@vigtiger.com</a>으로 보내 주세요.
          </p>
        </details>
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
      return { text: `${name} 승인을 요청했어요` };
    case "product_resubmitted":
      return { text: `${name} 다시 승인을 요청했어요` };
    case "change_requested":
      return { text: `${name} 수정 승인을 요청했어요` };
    case "delete_requested":
      return { text: `${name} 삭제 승인을 요청했어요` };
    case "product_withdrawn":
      return { text: `${name} 승인 요청을 취소하고 삭제했어요` };
    case "request_canceled":
      return { text: `${name} 요청을 취소했어요` };
    case "product_approved":
      return { text: `${name} 승인됐어요`, sub: d.serial ? `일련번호 ${d.serial}` : undefined, tone: "good" };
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
