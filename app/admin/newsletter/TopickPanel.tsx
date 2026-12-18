import { kst } from "@/lib/admin/format";
import { Kpi } from "@/components/admin/Charts";
import { listTopick, recentSyncLogs, TOPICK_SOURCE_LABEL, TOPICK_STATUS_LABEL, type SyncLog, type TopickSource, type TopickStatus, type TopickSub } from "@/lib/topick/db";
import { stibeeConfigured } from "@/lib/topick/stibee";
import { TopickRowActions, TopickSync } from "./TopickTools";

const BASE = "/newsletter?list=topick";
const FILTERS: { key: "all" | TopickStatus | "unsynced"; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "active", label: "받는 중" },
  { key: "pending", label: "확인 대기" },
  { key: "unsubscribed", label: "수신거부" },
  { key: "unsynced", label: "스티비 반영 안 됨" },
];
const SOURCES = Object.keys(TOPICK_SOURCE_LABEL) as TopickSource[];

/** 스티비 주소록과 어긋난 줄: 반영 실패, 또는 받는 중인데 스티비 상태가 구독 중이 아님 */
const unsynced = (x: TopickSub) => !!x.stibee_error || (x.status === "active" && x.stibee_status !== "subscribed") || (x.status === "unsubscribed" && x.stibee_status === "subscribed");

function stibeeCell(x: TopickSub, connected: boolean) {
  if (x.status === "pending") return <span className="a-sub">확인 뒤 반영</span>;
  if (!connected) return <span className="a-sub">연결 전</span>;
  if (x.stibee_error) return <span className="a-error nl-err" title={x.stibee_error}>반영 실패</span>;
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
    ? `마지막으로 맞춘 때 ${kst(last.created_at)} · 스티비 ${s.stibee ?? 0}명 확인`
    : `마지막 맞추기 실패 ${kst(last.created_at)} · ${last.error ?? "이유를 알 수 없어요"}`;
}

// 콘텐츠 › 뉴스레터 수신자 › 티오픽
export default async function TopickPanel({ sp }: { sp: { s?: string; src?: string; q?: string } }) {
  const filter = (FILTERS.find((f) => f.key === sp.s)?.key ?? "all") as (typeof FILTERS)[number]["key"];
  const src = SOURCES.includes(sp.src as TopickSource) ? (sp.src as TopickSource) : null;
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 80);
  const connected = stibeeConfigured();
  const webhookReady = (process.env.STIBEE_WEBHOOK_SECRET ?? "").length >= 16;

  let subs: TopickSub[] = [];
  let error = "";
  try {
    subs = await listTopick();
  } catch (e) {
    error = e instanceof Error ? e.message : "불러오지 못했어요.";
  }
  const logs = await recentSyncLogs().catch(() => [] as SyncLog[]);
  const count = (st: TopickStatus) => subs.filter((x) => x.status === st).length;
  const unsyncedCount = subs.filter((x) => x.status !== "pending" && unsynced(x)).length;
  const rows = subs.filter(
    (x) =>
      (filter === "all" || (filter === "unsynced" ? x.status !== "pending" && unsynced(x) : x.status === filter)) &&
      (!src || x.source === src) &&
      (!q || x.email.includes(q) || (x.name ?? "").toLowerCase().includes(q) || (x.channel ?? "").toLowerCase().includes(q)),
  );
  const href = (o: { s?: string; src?: string | null }) => {
    const s = o.s ?? (filter === "all" ? "" : filter);
    const so = o.src === undefined ? src : o.src;
    return `${BASE}${s && s !== "all" ? `&s=${s}` : ""}${so ? `&src=${so}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  };

  return (
    <>
      <p className="a-sub nl-desc">
        티오픽(TO 제안 메일)을 받겠다고 신청한 크리에이터예요. <b>TO 상담 신청서</b>에서 “티오픽 메일 받기”에 체크하거나 <b>티오 사이트 아래 칸</b>에서 신청하면 바로 <b>받는 중</b>이 되고, 스티비 주소록에 추가되며, 가장 최근 티오픽을 그 자리에서 한 통 받아요. 스티비에서 수신거부하면 여기에도 반영돼요.
      </p>
      {error && <p className="a-error" role="alert">{error}</p>}

      {!connected ? (
        <section className="a-card a-sec nl-setup" aria-label="스티비 연결하기">
          <h2>스티비 연결하기</h2>
          <p className="a-sub">연결 전에도 신청은 여기에 모여요. 연결하면 받는 중인 사람이 스티비 주소록에 한 번에 들어가요.</p>
          <ol>
            <li>스티비 <b>워크스페이스 설정 › API 키</b>에서 키를 새로 만들어요. (스탠다드 요금제부터, 2025년 1월 21일 이후 만든 키만 돼요)</li>
            <li>
              버셀 프로젝트 환경변수에 <code>STIBEE_API_KEY</code>(민감 정보로 저장)와 <code>STIBEE_LIST_ID</code>(티오픽 주소록 화면 주소에서 <code>lists/</code> 뒤 숫자)를 넣어요.
            </li>
            <li>
              <code>STIBEE_WEBHOOK_SECRET</code>에 아무도 모르는 긴 문자열(16자 이상)을 넣고, 스티비 <b>주소록 › 웹훅 › 새로 만들기</b>에서 주소를{" "}
              <code>https://www.vigtiger.com/api/stibee/webhook?key=그 문자열</code>로, 이벤트는 모두 골라 등록해요.
            </li>
            <li>다시 배포한 뒤 이 화면에서 <b>스티비와 지금 맞추기</b>를 누르면 기존 주소록 명단도 가져와요.</li>
          </ol>
        </section>
      ) : (
        <section className="a-card a-sec nl-status" aria-label="스티비 연결 상태">
          <div>
            <h2>스티비 주소록 연결됨</h2>
            <p className="a-sub">
              {syncLine(logs)}. 매일 새벽 4시 23분에 자동으로 맞추고, 웹훅은 {webhookReady ? "켜져 있어요" : <b>아직 설정 전이에요 (STIBEE_WEBHOOK_SECRET)</b>}.
            </p>
          </div>
          <TopickSync disabled={false} />
        </section>
      )}

      <div className="db-kpis is-4">
        <Kpi label="받는 중" value={`${count("active")}명`} href={href({ s: "active" })} />
        <Kpi label="확인 대기" value={`${count("pending")}명`} sub="7일 안에 확인하지 않으면 지워져요" href={href({ s: "pending" })} />
        <Kpi label="수신거부" value={`${count("unsubscribed")}명`} sub="30일 뒤 스티비에서도 지워져요" href={href({ s: "unsubscribed" })} />
        <Kpi
          label="스티비 반영 안 됨"
          value={`${connected ? unsyncedCount : "-"}${connected ? "명" : ""}`}
          sub={connected ? (unsyncedCount ? "맞추기를 눌러 다시 반영해요" : "모두 맞아요") : "연결 전"}
          tone={connected && unsyncedCount ? "warn" : undefined}
          href={href({ s: "unsynced" })}
        />
      </div>

      <section className="a-card" aria-label="티오픽 수신자 목록">
        <div className="isa-filter">
          <nav className="a-row" aria-label="상태">
            {FILTERS.map((f) => (
              <a key={f.key} className={`a-btn ${filter === f.key ? "" : "is-ghost"} tm-act`} href={href({ s: f.key })} aria-current={filter === f.key ? "page" : undefined}>
                {f.label}
              </a>
            ))}
          </nav>
          <form className="tm-inline" role="search" action="/newsletter">
            <input type="hidden" name="list" value="topick" />
            {filter !== "all" && <input type="hidden" name="s" value={filter} />}
            <select className="a-input nl-src" name="src" defaultValue={src ?? ""} aria-label="신청한 곳">
              <option value="">신청한 곳 전체</option>
              {SOURCES.map((k) => (
                <option key={k} value={k}>
                  {TOPICK_SOURCE_LABEL[k]}
                </option>
              ))}
            </select>
            <input className="a-input" name="q" defaultValue={q} placeholder="이메일·이름·채널 검색" aria-label="이메일·이름·채널 검색" />
            <button className="a-btn is-ghost tm-act" type="submit">검색</button>
          </form>
        </div>
        <div className="a-table-box">
          <table className="a-table tm-table">
            <thead>
              <tr>
                <th scope="col">이메일 · 이름</th>
                <th scope="col">상태</th>
                <th scope="col">신청한 곳 · 날짜</th>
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
                      {(x.name || x.channel) && <p className="a-sub">{[x.name, x.channel].filter(Boolean).join(" · ")}</p>}
                    </td>
                    <td className="tm-td-state">
                      <span className="a-badge" style={{ background: b.bg, color: b.fg }}>{b.label}</span>
                    </td>
                    <td className="tm-td-date">
                      <span className="a-sub">
                        {TOPICK_SOURCE_LABEL[x.source]}
                        {x.application_id && (
                          <>
                            {" · "}
                            <a href={`/applications/${x.application_id}`}>신청서 보기</a>
                          </>
                        )}
                      </span>
                      <p className="a-sub">
                        {x.consent_at ? `동의 ${kst(x.consent_at)}` : `등록 ${kst(x.created_at)}`}
                        {x.unsubscribed_at ? ` · 수신거부 ${kst(x.unsubscribed_at)}${x.unsub_by === "admin" ? "(관리자)" : x.unsub_by === "stibee" || x.unsub_by === "subscriber" ? "(스티비)" : ""}` : ""}
                      </p>
                    </td>
                    <td className="tm-td-date nl-td-stibee">{stibeeCell(x, connected)}</td>
                    <td className="tm-act-cell">
                      <TopickRowActions id={x.id} email={x.email} status={x.status} stibeeError={!!x.stibee_error || unsynced(x)} canPush={connected} />
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && !error && (
                <tr>
                  <td colSpan={5} className="a-empty">
                    {subs.length === 0
                      ? "아직 수신자가 없어요. TO 상담 신청서의 “티오픽 메일 받기”와 티오 사이트 아래 신청 칸에서 신청을 받아요."
                      : "조건에 맞는 수신자가 없어요."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
