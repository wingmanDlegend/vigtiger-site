import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { STATUS_LABEL, STATUS_STYLE, kst } from "@/lib/admin/format";
import type { Status } from "@/lib/admin/db";
import { aiConfigured } from "@/lib/tomail/ai";
import { byCategory, PARTIAL_VISITS_DATE, type MailPerf } from "@/lib/tomail/attribution";
import { loadPerformance, loadProductCategories } from "@/lib/tomail/performance";
import { koDate } from "@/lib/tomail/schedule";
import { C, ChartCard, Columns, Empty, HBars, Kpi, fmtNum } from "@/components/admin/Charts";
import AdminTop from "../../AdminTop";
import { MailTabs, PageHead } from "../../SubNav";
import { ReviewBox, StatsTools } from "./PerfTools";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const pct = (n: number | null) => (n === null ? "–" : `${n.toFixed(1)}%`);
const short = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const per = (n: number | null) => (n === null ? "–" : n.toFixed(2));

export default async function MailPerformance({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { d } = await searchParams;
  let perfs: MailPerf[] = [];
  let cat = new Map<string, string>();
  let failed = false;
  try {
    [perfs, cat] = await Promise.all([loadPerformance(24), loadProductCategories()]);
  } catch (e) {
    console.error("[topick-perf]", e);
    failed = true;
  }
  const cur = perfs.find((p) => p.mail.send_date === d) ?? perfs[0];
  const trend = [...perfs].slice(0, 12).reverse();
  const groups = byCategory(perfs, (id) => cat.get(id)).filter((g) => g.visits + g.inquiries > 0);

  return (
    <>
      <AdminTop current="tomail" />
      <main className="a-wrap">
        <PageHead crumb="뉴스레터" title="티오픽 메일" tabs={<MailTabs current="performance" />} />
        {!cur ? (
          <section className="a-card"><p className="a-empty">{failed ? "성과를 불러오지 못했어요. 잠시 뒤 새로 고쳐 주세요." : "아직 보낸 회차가 없어요."}</p></section>
        ) : (
          <>
            {perfs.length > 1 && (
              <nav className="a-tabs" aria-label="회차">
                {perfs.slice(0, 8).map((p) => (
                  <a key={p.mail.id} className="a-tab" href={`/mails/performance?d=${p.mail.send_date}`} aria-current={p === cur ? "page" : undefined}>{short(p.mail.send_date)}</a>
                ))}
              </nav>
            )}
            <section className="pf-title" aria-label="선택한 회차">
              <div>
                <p className="a-sub">{koDate(cur.mail.send_date)} 발송</p>
                <h2><a href={`/mails/${cur.mail.id}`}>{cur.mail.subject}</a></h2>
              </div>
              <StatsTools key={`${cur.mail.id}-${cur.mail.stats?.at ?? ""}`} id={cur.mail.id} stats={cur.mail.stats ?? null} />
            </section>

            <section className="db-kpis" aria-label="핵심 숫자">
              <Kpi label="발송 성공" value={cur.mail.stats?.success ? `${fmtNum(cur.mail.stats.success)}통` : "–"} sub={cur.mail.stats?.source === "manual" ? "직접 입력" : undefined} />
              <Kpi label="오픈율" value={pct(cur.openRate)} sub={cur.mail.stats?.opens !== undefined ? `${fmtNum(cur.mail.stats.opens)}명` : undefined} />
              <Kpi label="클릭률" value={pct(cur.clickRate)} sub={cur.mail.stats?.clicks !== undefined ? `${fmtNum(cur.mail.stats.clicks)}명` : undefined} />
              <Kpi label="티오 방문" value={`${fmtNum(cur.visits)}회`} sub={cur.mail.send_date === PARTIAL_VISITS_DATE ? "발송 당일 오후부터 집계" : undefined} />
              <Kpi label="제휴 문의" value={`${fmtNum(cur.inquiries.length)}건`} sub={`확인 ${cur.linked} · 추정 ${cur.guessed}${cur.per1000 === null ? "" : ` · 1,000통당 ${per(cur.per1000)}`}`} />
              <Kpi label="진행 확정" value={`${fmtNum(cur.confirmed)}건`} />
            </section>

            <ReviewBox key={cur.mail.id} id={cur.mail.id} review={cur.mail.review ?? null} canAnalyze={aiConfigured()} />

            <section className="a-card" aria-label="제품별 반응">
              <div className="a-sec"><h2>제품별 반응</h2></div>
              <div className="a-table-box">
                <table className="a-table pf-table pf-items">
                  <thead>
                    <tr><th scope="col">순서</th><th scope="col">제품</th><th scope="col" className="pf-sec">주제</th><th scope="col" className="gb-r">방문</th><th scope="col" className="gb-r">문의</th></tr>
                  </thead>
                  <tbody>
                    {cur.items.map((i) => (
                      <tr key={i.productId}>
                        <td>{i.position}</td>
                        <td><b>{i.productName}</b><p className="a-sub">{i.brandName}{cat.get(i.productId) ? ` · ${cat.get(i.productId)}` : ""}</p></td>
                        <td className="pf-sec">{i.section}</td>
                        <td className="gb-r">{fmtNum(i.visits)}</td>
                        <td className="gb-r"><b>{fmtNum(i.inquiries)}</b></td>
                      </tr>
                    ))}
                    {cur.outside.map((o) => (
                      <tr key={o.productId}>
                        <td>–</td>
                        <td><b>{o.label}</b><p className="a-sub">메일에 없던 제품</p></td>
                        <td className="pf-sec">–</td>
                        <td className="gb-r">–</td>
                        <td className="gb-r"><b>{fmtNum(o.inquiries)}</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="a-card" aria-label="들어온 문의">
              <div className="a-sec"><h2>들어온 문의</h2></div>
              <div className="a-table-box">
                <table className="a-table pf-table">
                  <thead>
                    <tr><th scope="col">접수</th><th scope="col">채널</th><th scope="col">희망 제품</th><th scope="col">유입</th><th scope="col">상태</th></tr>
                  </thead>
                  <tbody>
                    {cur.inquiries.map(({ app: a, how }) => {
                      const st = STATUS_STYLE[a.status as Status] ?? STATUS_STYLE.new;
                      const want = [1, 2].map((n) => String(a.details?.[`product${n}`] || a.details?.[`brand${n}`] || "").replace(/^[A-Z0-9]+-\d+ · /, "")).filter(Boolean).join(", ");
                      return (
                        <tr key={a.id}>
                          <td className="a-nowrap">{kst(a.created_at)}</td>
                          <td><a className="a-name" href={`/applications/${a.id}`}>{a.company || a.name}</a></td>
                          <td>{want || "–"}</td>
                          <td className="a-nowrap">{how === "link" ? "확인" : "추정"}</td>
                          <td><span className="a-badge" style={{ background: st.bg, color: st.fg }}>{STATUS_LABEL[a.status as Status] ?? a.status}</span></td>
                        </tr>
                      );
                    })}
                    {cur.inquiries.length === 0 && <tr><td colSpan={5} className="a-empty">아직 들어온 문의가 없어요.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="db-grid">
              <ChartCard title="회차별 문의">
                <Columns data={trend.map((p) => ({ label: short(p.mail.send_date), values: { link: p.linked, guess: p.guessed } }))} series={[{ key: "link", label: "확인", color: C.blue }, { key: "guess", label: "추정", color: C.gray }]} />
              </ChartCard>
              <ChartCard title="분류별 반응 (전체 회차)" table={{ head: ["분류", "실은 횟수", "방문", "문의"], rows: groups.map((g) => [g.label, g.shown, g.visits, g.inquiries]) }}>
                {groups.length ? <HBars rows={groups.map((g) => ({ label: g.label, value: g.visits, sub: `문의 ${g.inquiries}` }))} format={(n) => `방문 ${fmtNum(n)}`} showShare={false} /> : <Empty />}
              </ChartCard>
            </div>

            {perfs.length > 1 && (
              <section className="a-card" aria-label="회차 비교">
                <div className="a-sec"><h2>회차 비교</h2></div>
                <div className="a-table-box">
                  <table className="a-table">
                    <thead>
                      <tr><th scope="col">발송일</th><th scope="col">제목</th><th scope="col" className="gb-r">발송 성공</th><th scope="col" className="gb-r">오픈율</th><th scope="col" className="gb-r">클릭률</th><th scope="col" className="gb-r">방문</th><th scope="col" className="gb-r">문의</th><th scope="col" className="gb-r">1,000통당</th><th scope="col" className="gb-r">진행 확정</th></tr>
                    </thead>
                    <tbody>
                      {perfs.map((p) => (
                        <tr key={p.mail.id}>
                          <td className="a-nowrap">{p.mail.send_date}</td>
                          <td><a className="a-name" href={`/mails/performance?d=${p.mail.send_date}`}>{p.mail.subject}</a></td>
                          <td className="gb-r">{p.mail.stats?.success ? fmtNum(p.mail.stats.success) : "–"}</td>
                          <td className="gb-r">{pct(p.openRate)}</td>
                          <td className="gb-r">{pct(p.clickRate)}</td>
                          <td className="gb-r">{fmtNum(p.visits)}</td>
                          <td className="gb-r">{fmtNum(p.inquiries.length)}</td>
                          <td className="gb-r">{per(p.per1000)}</td>
                          <td className="gb-r">{fmtNum(p.confirmed)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
