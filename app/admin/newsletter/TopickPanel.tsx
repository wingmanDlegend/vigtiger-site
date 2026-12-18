import { kst } from "@/lib/admin/format";
import { Kpi } from "@/components/admin/Charts";
import { COLLECTED_FROM, countTopick, pageTopick, recentSyncLogs, UNSYNCED_FILTER, TOPICK_SOURCE_LABEL, TOPICK_STATUS_LABEL, type SyncLog, type TopickSource, type TopickStatus, type TopickSub } from "@/lib/topick/db";
import { stibeeConfigured } from "@/lib/topick/stibee";
import { TopickAdd, TopickRowActions, TopickSync } from "./TopickTools";

const BASE = "/newsletter?list=topick";
const FILTERS: { key: "all" | TopickStatus | "unsynced"; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "active", label: "발송 대상" },
  { key: "unsubscribed", label: "수신거부" },
  { key: "unsynced", label: "스티비 반영 안 됨" },
];
const SOURCES: TopickSource[] = ["admin", "bulk", "stibee"];

/** 스티비 주소록과 어긋난 줄: 반영 실패, 또는 발송 대상인데 스티비 상태가 구독 중이 아님 */
const unsynced = (x: TopickSub) => !!x.stibee_error || (x.status === "active" && x.stibee_status !== "subscribed") || (x.status === "unsubscribed" && x.stibee_status === "subscribed");
const channelHref = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);

function stibeeCell(x: TopickSub, connected: boolean) {
  if (!connected) return <span className="a-sub">연결 전</span>;
  if (x.stibee_error) return <span className="a-error nl-err" title={x.stibee_error}>반영 실패</span>;
  if (x.stibee_status === "exists") return <span className="a-sub" title="스티비 주소록에 이미 있던 주소예요. 다음 맞추기 때 스티비 상태를 가져와요.">주소록에 있음 · 확인 대기</span>;
  if (unsynced(x)) return <span className="a-sub">반영 대기</span>;
  const st = x.stibee_status === "subscribed" ? "구독 중" : x.stibee_status === "unsubscribed" ? "수신거부" : x.stibee_status === "archived" ? "자동 삭제" : "없음";
  return (
    <span className="a-sub">
      {st}
      {x.stibee_synced_at ? ` · ${kst(x.stibee_synced_at)}` : ""}
    </span>
  );
}

function syncLine(logs: SyncLog[]) {
  const last = logs.find((l) => l.kind === "sync");
  if (!last) return "아직 맞춘 적이 없어요.";
  const s = (last.summary ?? {}) as Record<string, number>;
  return last.ok
    ? `마지막으로 맞춘 때 ${kst(last.created_at)} · 스티비 주소록 ${(s.stibee ?? 0).toLocaleString("ko-KR")}명${s.stibeeSubscribed !== undefined ? ` 중 구독 중 ${s.stibeeSubscribed.toLocaleString("ko-KR")}명` : ""}`
    : `마지막 맞추기 실패 ${kst(last.created_at)} · ${last.error ?? "이유를 알 수 없어요"}`;
}

// 뉴스레터 › 수신자 관리 › 티오픽
const PAGE_SIZE = 50;

export default async function TopickPanel({ sp }: { sp: { s?: string; src?: string; q?: string; p?: string } }) {
  // 목록은 찾거나 고를 때만 엶 (1만 명 넘는 목록을 매번 그리지 않음)
  const open = !!(sp.s || sp.src || (sp.q ?? "").trim() || sp.p);
  const filter = (FILTERS.find((f) => f.key === sp.s)?.key ?? "all") as (typeof FILTERS)[number]["key"];
  const src = SOURCES.includes(sp.src as TopickSource) ? (sp.src as TopickSource) : null;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 80);
  const connected = stibeeConfigured();

  const page = Math.max(1, Math.min(10_000, Number(sp.p) || 1));
  let rows: TopickSub[] = [];
  let total = 0;
  let counts = { active: 0, unsubscribed: 0, unsynced: 0, recent: 0 };
  let error = "";
  try {
    const d30 = encodeURIComponent(new Date(Date.now() - 30 * 86400_000).toISOString());
    const [list, active, unsubscribed, unsyncedN, recent] = await Promise.all([
      open ? pageTopick({ status: filter === "all" ? undefined : filter, source: src, q, page, size: PAGE_SIZE }) : Promise.resolve({ rows: [] as TopickSub[], total: 0 }),
      countTopick("status=eq.active"),
      countTopick("status=eq.unsubscribed"),
      countTopick(UNSYNCED_FILTER),
      countTopick(`created_at=gte.${d30}&source=neq.stibee`),
    ]);
    rows = list.rows;
    total = list.total;
    counts = { active, unsubscribed, unsynced: unsyncedN, recent };
  } catch (e) {
    error = e instanceof Error ? e.message : "불러오지 못했어요.";
  }
  const logs = await recentSyncLogs().catch(() => [] as SyncLog[]);
  // 스티비에는 있는데 여기에 아직 없는 주소 수 (예: 수신거부 기록을 가져오기 전에 맞춘 경우) → 맞추기 안내
  const lastSum = (logs.find((l) => l.kind === "sync" && l.ok)?.summary ?? {}) as Record<string, number>;
  const missing = connected && !error ? Math.max(0, (lastSum.stibee ?? 0) - (counts.active + counts.unsubscribed)) : 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (o: { s?: string; src?: string | null; p?: number }) => {
    const s = o.s ?? (open ? filter : "");
    const so = o.src === undefined ? src : o.src;
    return `${BASE}${s ? `&s=${s}` : ""}${so ? `&src=${so}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}${o.p && o.p > 1 ? `&p=${o.p}` : ""}`;
  };
  const fmt = (n: number) => n.toLocaleString("ko-KR");

  return (
    <>
      <p className="a-sub nl-desc">
        채널이 <b>협업 제안 수신용으로 공개한 이메일</b>을 우리가 직접 모아 넣는 목록이에요. 여기서 추가하면 스티비 주소록에 바로 들어가고, 티오픽은 스티비에서 매월
        2주차·4주차 화요일에 보내요. 메일 아래 수신거부를 누른 주소는 자동으로 <b>수신거부</b>가 되고, 나중에 다시 모아도 넣지 않아요.
      </p>
      {error && <p className="a-error" role="alert">{error}</p>}

      <section className="a-card a-sec" aria-label="수신자 추가">
        <h2>수신자 추가</h2>
        <TopickAdd fromOptions={COLLECTED_FROM} />
      </section>

      {!connected ? (
        <p className="a-note" role="status">
          스티비가 아직 연결되지 않아 추가한 주소가 스티비 주소록에 반영되지 않아요. 연결 방법은 <a href="/settings/system">시스템 설정</a>에 있어요.
        </p>
      ) : (
        <section className="a-card a-sec nl-status" aria-label="스티비 주소록">
          <div>
            <h2>스티비 주소록</h2>
            <p className="a-sub">{syncLine(logs)}. 추가·수신거부·삭제는 바로 반영되고, 스티비에서 생긴 수신거부는 자동으로 가져와요.</p>
            {missing > 0 && (
              <p className="a-note nl-missing" role="status">
                스티비 주소록에 있는 <b>{fmt(missing)}명</b>(수신거부·자동 삭제 등)이 아직 여기에 없어요. <b>스티비와 지금 맞추기</b>를 누르면 수신거부 기록으로 가져와요.
              </p>
            )}
          </div>
          <TopickSync />
        </section>
      )}

      <div className="db-kpis is-4">
        <Kpi label="발송 대상" value={`${fmt(counts.active)}명`} sub="다음 티오픽이 가는 주소" href={href({ s: "active" })} />
        <Kpi label="최근 30일 추가" value={`${fmt(counts.recent)}명`} sub="직접 입력·붙여넣기" />
        <Kpi label="수신거부" value={`${fmt(counts.unsubscribed)}명`} sub="다시 모아도 넣지 않아요" href={href({ s: "unsubscribed" })} />
        <Kpi
          label="스티비 반영 안 됨"
          value={connected ? `${fmt(counts.unsynced)}명` : "-"}
          sub={connected ? (counts.unsynced ? "맞추기를 눌러 다시 반영해요" : "모두 맞아요") : "연결 전"}
          tone={connected && counts.unsynced ? "warn" : undefined}
          href={href({ s: "unsynced" })}
        />
      </div>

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
            이메일·채널·메모로 찾거나, 위에서 보고 싶은 목록을 고르면 열려요. 전체 {fmt(counts.active + counts.unsubscribed)}명
          </p>
        ) : (
        <>
        <div className="nl-listbar">
          <span className="a-sub">{q ? `‘${q}’ 검색 결과 ` : ""}{fmt(total)}명</span>
          <a className="a-sub" href={BASE}>목록 닫기</a>
        </div>
        <div className="a-table-box">
          <table className="a-table tm-table">
            <thead>
              <tr>
                <th scope="col">이메일 · 채널</th>
                <th scope="col">상태</th>
                <th scope="col">수집 · 날짜</th>
                <th scope="col">스티비</th>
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
                      {(x.channel || x.name || x.channel_url) && (
                        <p className="a-sub">
                          {channelHref(x.channel_url) ? (
                            <a href={channelHref(x.channel_url)!} target="_blank" rel="noopener noreferrer">{x.channel || x.name || "채널 보기"}</a>
                          ) : (
                            x.channel || x.name
                          )}
                        </p>
                      )}
                      {x.memo && <p className="a-sub nl-memo">{x.memo}</p>}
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
                    <td className="tm-td-date nl-td-stibee">{stibeeCell(x, connected)}</td>
                    <td className="tm-act-cell">
                      <TopickRowActions
                        row={{ id: x.id, email: x.email, status: x.status, channel: x.channel ?? "", channelUrl: x.channel_url ?? "", collectedFrom: x.collected_from ?? "", memo: x.memo ?? "" }}
                        needsPush={!!x.stibee_error || (unsynced(x) && x.stibee_status !== "exists")}
                        canPush={connected}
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
                      ? "아직 수신자가 없어요. 위 ‘수신자 추가’에서 모은 주소를 넣거나, 스티비를 연결해 기존 주소록을 가져오세요."
                      : filter === "unsubscribed" && missing > 0
                        ? `스티비에서 수신거부한 주소를 아직 가져오지 않았어요. 위 ‘스티비와 지금 맞추기’를 누르면 ${fmt(missing)}명이 여기에 들어와요.`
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
