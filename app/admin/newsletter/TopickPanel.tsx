import { kst } from "@/lib/admin/format";
import { Kpi } from "@/components/admin/Charts";
import { COLLECTED_FROM, countTopick, pageTopick, UNSYNCED_FILTER, TOPICK_SOURCE_LABEL, TOPICK_STATUS_LABEL, type TopickSource, type TopickStatus, type TopickSub } from "@/lib/topick/db";
import { TopickAdd, TopickRowActions, TopickSync } from "./TopickTools";
import { after } from "next/server";
import { stibeeConfigured } from "@/lib/topick/stibee";
import { recentSyncLogs } from "@/lib/topick/db";
import { syncWithStibee } from "@/lib/topick/service";

const BASE = "/newsletter?list=topick";
const FILTERS: { key: "all" | TopickStatus | "unsynced"; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "active", label: "발송 대상" },
  { key: "unsubscribed", label: "수신거부" },
  { key: "unsynced", label: "스티비 반영 전" },
];
const SOURCES: TopickSource[] = ["admin", "bulk", "stibee"];

/** 스티비 주소록에서 가져온 칸 중 채널명·주소 말고 나머지 (최대 4개) */
const extraFields = (x: TopickSub) =>
  Object.entries(x.stibee_fields ?? {})
    .filter(([, v]) => v !== x.channel && v !== x.channel_url && !/^(https?:|www\.)/i.test(v))
    .slice(0, 4)
    .map(([k, v]) => `${k}: ${v}`)
    .join(" · ");
const channelHref = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);

// 뉴스레터 › 수신자 관리 › 티오픽
const PAGE_SIZE = 50;

export default async function TopickPanel({ sp }: { sp: { s?: string; src?: string; q?: string; p?: string } }) {
  // 목록은 찾거나 고를 때만 엶 (1만 명 넘는 목록을 매번 그리지 않음)
  const open = !!(sp.s || sp.src || (sp.q ?? "").trim() || sp.p);
  const filter = (FILTERS.find((f) => f.key === sp.s)?.key ?? "all") as (typeof FILTERS)[number]["key"];
  const src = SOURCES.includes(sp.src as TopickSource) ? (sp.src as TopickSource) : null;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 80);

  const page = Math.max(1, Math.min(10_000, Number(sp.p) || 1));
  let rows: TopickSub[] = [];
  let total = 0;
  let counts = { active: 0, unsubscribed: 0, recent: 0, unsynced: 0 };
  let error = "";
  try {
    const d30 = encodeURIComponent(new Date(Date.now() - 30 * 86400_000).toISOString());
    const [list, active, unsubscribed, recent, unsynced] = await Promise.all([
      open ? pageTopick({ status: filter === "all" ? undefined : filter, source: src, q, page, size: PAGE_SIZE }) : Promise.resolve({ rows: [] as TopickSub[], total: 0 }),
      countTopick("status=eq.active"),
      countTopick("status=eq.unsubscribed"),
      countTopick(`created_at=gte.${d30}&source=neq.stibee`),
      countTopick(UNSYNCED_FILTER),
    ]);
    rows = list.rows;
    total = list.total;
    counts = { active, unsubscribed, recent, unsynced };
  } catch (e) {
    error = e instanceof Error ? e.message : "불러오지 못했어요.";
  }
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // 채널 정보 가져오기가 생긴 뒤 아직 한 번도 맞추지 않았으면, 화면을 연 김에 뒤에서 한 번 맞춤 (화면은 기다리지 않음)
  if (stibeeConfigured() && !error) {
    const last = (await recentSyncLogs(5).catch(() => [])).find((l) => l.kind === "sync" && l.ok);
    const fresh = last && Date.now() - Date.parse(last.created_at) < 3 * 60_000;
    if (!fresh && !(last?.summary && "filled" in last.summary)) after(() => syncWithStibee({ budgetMs: 240_000 }).catch(() => undefined));
  }
  const href = (o: { s?: string; src?: string | null; p?: number }) => {
    const s = o.s ?? (open ? filter : "");
    const so = o.src === undefined ? src : o.src;
    return `${BASE}${s ? `&s=${s}` : ""}${so ? `&src=${so}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}${o.p && o.p > 1 ? `&p=${o.p}` : ""}`;
  };
  const fmt = (n: number) => n.toLocaleString("ko-KR");

  return (
    <>
      {error && <p className="a-error" role="alert">{error}</p>}

      <div className="db-kpis is-4">
        <Kpi label="전체" value={`${fmt(counts.active + counts.unsubscribed)}명`} href={href({ s: "all" })} />
        <Kpi label="발송 대상" value={`${fmt(counts.active)}명`} href={href({ s: "active" })} />
        <Kpi label="수신거부" value={`${fmt(counts.unsubscribed)}명`} href={href({ s: "unsubscribed" })} />
        <Kpi label="스티비 반영 전" value={`${fmt(counts.unsynced)}명`} tone={counts.unsynced ? "warn" : undefined} href={href({ s: "unsynced" })} />
      </div>

      <section className="a-card a-sec" aria-label="수신자 추가">
        <h2>수신자 추가</h2>
        <TopickAdd fromOptions={COLLECTED_FROM} />
      </section>

      <section className="a-card" aria-label="티오픽 수신자 목록">
        <div className="isa-filter">
          <nav className="a-row" aria-label="목록 열기">
            {FILTERS.map((f) => (
              <a key={f.key} className={`a-btn ${open && filter === f.key ? "" : "is-ghost"} tm-act`} href={href({ s: f.key, p: 1 })} aria-current={open && filter === f.key ? "page" : undefined}>
                {f.label}
              </a>
            ))}
          </nav>
          <form className="tm-inline" role="search" action="/newsletter">
            <input type="hidden" name="list" value="topick" />
            {open && <input type="hidden" name="s" value={filter} />}
            <select className="a-input nl-src" name="src" defaultValue={src ?? ""} aria-label="넣은 방법">
              <option value="">넣은 방법 전체</option>
              {SOURCES.map((k) => (
                <option key={k} value={k}>
                  {TOPICK_SOURCE_LABEL[k]}
                </option>
              ))}
            </select>
            <input className="a-input" name="q" defaultValue={q} placeholder="이메일·채널·메모 검색" aria-label="이메일·채널·메모 검색" />
            <button className="a-btn is-ghost tm-act" type="submit">검색</button>
          </form>
        </div>
        {!open ? (
          <p className="a-empty nl-closed">
            찾거나 목록을 고르면 여기에 보여요.
          </p>
        ) : (
        <>
        <div className="nl-listbar">
          <span className="a-sub">{q ? `‘${q}’ 검색 결과 ` : ""}{fmt(total)}명</span>
          <div className="a-row">
            {filter === "unsynced" && stibeeConfigured() && <TopickSync label="지금 스티비에 반영" />}
            <a className="a-sub" href={BASE}>목록 닫기</a>
          </div>
        </div>
        <div className="a-table-box">
          <table className="a-table tm-table">
            <thead>
              <tr>
                <th scope="col">이메일</th>
                <th scope="col">채널</th>
                <th scope="col">상태</th>
                <th scope="col">수집 · 날짜</th>
                <th scope="col">관리</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => {
                const b = TOPICK_STATUS_LABEL[x.status];
                return (
                  <tr key={x.id}>
                    <td className="tm-td-mail">
                      <b className="isa-email">{x.email}</b>
                    </td>
                    <td className="nl-td-channel">
                      {x.channel || x.name ? <b className="nl-ch-name">{x.channel || x.name}</b> : <span className="a-sub">채널 정보 없음</span>}
                      {channelHref(x.channel_url) && (
                        <p className="a-sub nl-url">
                          <a href={channelHref(x.channel_url)!} target="_blank" rel="noopener noreferrer">{x.channel_url!.replace(/^https?:\/\/(www\.)?/, "")}</a>
                        </p>
                      )}
                      {extraFields(x) && <p className="a-sub nl-memo">{extraFields(x)}</p>}
                      {x.memo && <p className="a-sub nl-memo">메모: {x.memo}</p>}
                    </td>
                    <td className="tm-td-state">
                      <span className="a-badge" style={{ background: b.bg, color: b.fg }}>{b.label}</span>
                    </td>
                    <td className="tm-td-date">
                      <span className="a-sub">
                        {TOPICK_SOURCE_LABEL[x.source]}
                        {x.collected_from ? ` · ${x.collected_from}` : ""}
                      </span>
                      <p className="a-sub">
                        추가 {kst(x.created_at)}
                        {x.added_by ? ` · ${x.added_by.replace(/ \(.*\)$/, "")}` : ""}
                        {x.unsubscribed_at ? ` · 수신거부 ${kst(x.unsubscribed_at)}${x.unsub_by === "admin" ? "(관리자)" : x.unsub_by ? "(스티비)" : ""}` : ""}
                      </p>
                    </td>
                    <td className="tm-act-cell">
                      <TopickRowActions
                        row={{ id: x.id, email: x.email, status: x.status, channel: x.channel ?? "", channelUrl: x.channel_url ?? "", collectedFrom: x.collected_from ?? "", memo: x.memo ?? "" }}
                        needsPush={false}
                        canPush={false}
                        fromOptions={COLLECTED_FROM}
                      />
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && !error && (
                <tr>
                  <td colSpan={5} className="a-empty">
                    {total === 0 && filter === "all" && !q && !src
                      ? "아직 수신자가 없어요."
                        : "조건에 맞는 수신자가 없어요."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {total > 0 && (
          <nav className="nl-pager" aria-label="목록 쪽">
            <span className="a-sub">
              {fmt(total)}명 중 {fmt((page - 1) * PAGE_SIZE + 1)}–{fmt(Math.min(page * PAGE_SIZE, total))}
            </span>
            <div className="a-row">
              {page > 1 ? <a className="a-btn is-ghost tm-act" href={href({ p: page - 1 })}>이전</a> : <span className="a-btn is-ghost tm-act" aria-disabled="true">이전</span>}
              <span className="a-sub">{fmt(page)} / {fmt(pages)}</span>
              {page < pages ? <a className="a-btn is-ghost tm-act" href={href({ p: page + 1 })}>다음</a> : <span className="a-btn is-ghost tm-act" aria-disabled="true">다음</span>}
            </div>
          </nav>
        )}
        </>
        )}
      </section>
    </>
  );
}
