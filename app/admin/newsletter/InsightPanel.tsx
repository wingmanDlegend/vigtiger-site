import { adminSession } from "@/lib/admin/auth";
import { cfg } from "@/lib/admin/db";
import { kst } from "@/lib/admin/format";
import { Kpi } from "@/components/admin/Charts";
import { listSubscribers, recentLogs, SUB_STATUS_LABEL, type Subscriber, type SubStatus } from "@/lib/insightmail/db";
import { buildDaily, postsOf } from "@/lib/insightmail/service";
import { mailConfigured } from "@/lib/mail";
import { addDays, koDate, todayKst } from "@/lib/tomail/schedule";
import { SubRowActions, SubTools } from "./InsightTools";

const BASE = "/newsletter?list=insight";

const FILTERS: { key: "all" | SubStatus; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "active", label: "구독 중" },
  { key: "unsubscribed", label: "해지" },
];

async function latestPostDate(): Promise<string | null> {
  try {
    const { url, headers } = cfg();
    const r = await fetch(`${url}/rest/v1/insight_posts?status=eq.published&select=post_date&order=post_date.desc&limit=1`, { headers, cache: "no-store" });
    const rows: { post_date: string }[] = r.ok ? await r.json() : [];
    return rows[0]?.post_date ?? null;
  } catch {
    return null;
  }
}

// 뉴스레터 › 수신자 관리 › 인사이트 매일 메일
export default async function InsightPanel({ sp }: { sp: { s?: string; q?: string } }) {
  const filter = (FILTERS.find((f) => f.key === sp.s)?.key ?? "all") as (typeof FILTERS)[number]["key"];
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 80);
  const today = todayKst();

  let subs: Subscriber[] = [];
  let error = "";
  try {
    subs = await listSubscribers();
  } catch (e) {
    error = e instanceof Error ? e.message : "불러오지 못했어요.";
  }
  const logs = await recentLogs(addDays(today, -13)).catch(() => []);
  const latest = await latestPostDate();
  const previewPosts = latest ? await postsOf(latest).catch(() => []) : [];
  const preview = previewPosts.length ? buildDaily(latest!, previewPosts, "0".repeat(48)) : null;
  const todayHasPosts = latest === today;
  const me = await adminSession();

  const count = (st: SubStatus) => subs.filter((x) => x.status === st).length;
  const rows = subs.filter((x) => (filter === "all" || x.status === filter) && (!q || x.email.includes(q)));
  const byDay = new Map<string, { ok: number; fail: number }>();
  for (const l of logs) {
    const d = byDay.get(l.send_date) ?? { ok: 0, fail: 0 };
    if (l.ok) d.ok++;
    else d.fail++;
    byDay.set(l.send_date, d);
  }
  const days = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10);

  return (
    <>
        <p className="a-sub nl-desc">
          vigtiger.com 인사이트 페이지에서 “매일 아침 메일로 받기”를 신청한 사람들이에요. 신청하면 바로 <b>구독 중</b>이 되고 가장 최근 메일을 그 자리에서 한 통 받아요. 이후 평일 오전마다 그날의 업계 동향·Hot Contents를 한 통으로 보내요.
        </p>
        {!mailConfigured() && <p className="a-error" role="alert">메일 발송이 연결되지 않아 구독 신청과 발송이 멈춰 있어요. <a href="/settings/system">시스템 설정</a>에서 연결 상태를 확인해 주세요.</p>}
        {error && <p className="a-error" role="alert">{error}</p>}

        <div className="db-kpis is-4">
          <Kpi label="구독 중" value={`${count("active")}명`} href={`${BASE}&s=active`} />
          <Kpi label="최근 7일 새 구독" value={`${subs.filter((x) => x.status === "active" && Date.now() - Date.parse(x.confirmed_at ?? x.created_at) < 7 * 86400_000).length}명`} sub="신청하면 바로 구독 중" href={`${BASE}&s=active`} />
          <Kpi label="해지" value={`${count("unsubscribed")}명`} sub="수신거부 30일 뒤 지워져요" href={`${BASE}&s=unsubscribed`} />
          <Kpi
            label="오늘 보낸 메일"
            value={`${byDay.get(today)?.ok ?? 0}통`}
            sub={byDay.get(today)?.fail ? `실패 ${byDay.get(today)!.fail}통` : todayHasPosts ? "오늘 글 게시됨" : "오늘 게시된 글 없음"}
            tone={byDay.get(today)?.fail ? "warn" : undefined}
          />
        </div>

        <section className="a-card a-sec" aria-label="발송 도구">
          <h2>발송</h2>
          <SubTools latestDate={latest} todayHasPosts={todayHasPosts} defaultEmail={me?.email ?? ""} />
          {days.length > 0 && (
            <table className="a-table isa-days">
              <thead>
                <tr>
                  <th scope="col">발송일</th>
                  <th scope="col">보냄</th>
                  <th scope="col">실패</th>
                </tr>
              </thead>
              <tbody>
                {days.map(([d, v]) => (
                  <tr key={d}>
                    <td>{koDate(d)}</td>
                    <td>{v.ok}통</td>
                    <td className={v.fail ? "a-error" : ""}>{v.fail}통</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="a-card" aria-label="구독자 목록">
          <div className="isa-filter">
            <nav className="a-row" aria-label="상태">
              {FILTERS.map((f) => (
                <a key={f.key} className={`a-btn ${filter === f.key ? "" : "is-ghost"} tm-act`} href={`${BASE}${f.key === "all" ? "" : `&s=${f.key}`}`} aria-current={filter === f.key ? "page" : undefined}>
                  {f.label}
                </a>
              ))}
            </nav>
            <form className="tm-inline" role="search" action="/newsletter">
              <input type="hidden" name="list" value="insight" />
              {filter !== "all" && <input type="hidden" name="s" value={filter} />}
              <input className="a-input" name="q" defaultValue={q} placeholder="이메일 검색" aria-label="이메일 검색" />
              <button className="a-btn is-ghost tm-act" type="submit">검색</button>
            </form>
          </div>
          <div className="a-table-box">
            <table className="a-table tm-table">
              <thead>
                <tr>
                  <th scope="col">이메일</th>
                  <th scope="col">상태</th>
                  <th scope="col">신청한 곳 · 날짜</th>
                  <th scope="col">관리</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => {
                  const b = SUB_STATUS_LABEL[x.status];
                  return (
                    <tr key={x.id}>
                      <td className="tm-td-mail">
                        <b className="isa-email">{x.email}</b>
                        <p className="a-sub">
                          {x.last_sent_date ? `마지막 발송 ${koDate(x.last_sent_date)}` : x.status === "active" ? "아직 보낸 메일 없음" : ""}
                        </p>
                      </td>
                      <td className="tm-td-state">
                        <span className="a-badge" style={{ background: b.bg, color: b.fg }}>{b.label}</span>
                      </td>
                      <td className="tm-td-date">
                        <span className="a-sub">{x.source || "-"}</span>
                        <p className="a-sub">
                          신청 {kst(x.created_at)}
                          {x.confirmed_at ? ` · 확인 ${kst(x.confirmed_at)}` : ""}
                          {x.unsubscribed_at ? ` · 해지 ${kst(x.unsubscribed_at)}` : ""}
                        </p>
                      </td>
                      <td className="tm-act-cell">
                        <SubRowActions id={x.id} email={x.email} status={x.status} />
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && !error && (
                  <tr>
                    <td colSpan={4} className="a-empty">
                      {subs.length === 0 ? "아직 구독자가 없어요. 인사이트 페이지의 “매일 아침 메일로 받기” 칸에서 신청을 받아요." : "조건에 맞는 구독자가 없어요."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {preview && (
          <section className="a-card a-sec" aria-label="메일 미리 보기">
            <h2>메일 미리 보기 · {koDate(latest!)}</h2>
            <p className="a-sub">제목: {preview.subject}</p>
            <div className="tm-preview">
              <iframe title="인사이트 메일 미리 보기" srcDoc={preview.html} style={{ width: 600 }} />
            </div>
          </section>
        )}
    </>
  );
}
