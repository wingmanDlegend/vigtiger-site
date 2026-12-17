import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { kst } from "@/lib/admin/format";
import { aiConfigured } from "@/lib/tomail/ai";
import { listMails, MAIL_STATUS_LABEL, type ToMail } from "@/lib/tomail/db";
import { addDays, DRAFT_LEAD_DAYS, koDate, nextSendDate, todayKst } from "@/lib/tomail/schedule";
import { PageHead } from "../SubNav";
import AdminTop from "../AdminTop";
import CreateDraftButton from "./CreateDraftButton";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function AdminMails({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const sp = await searchParams;
  let rows: ToMail[] = [];
  let error = "";
  try {
    rows = await listMails();
  } catch (e) {
    error = e instanceof Error ? e.message : "불러오지 못했습니다.";
  }
  const today = todayKst();
  const next1 = nextSendDate(today);
  const next2 = nextSendDate(addDays(next1, 1));
  const upcoming = [next1, next2].map((d) => ({ date: d, draftDay: addDays(d, -DRAFT_LEAD_DAYS), mail: rows.find((r) => r.send_date === d) }));
  const drafts = rows.filter((r) => r.status === "draft").length;
  const ai = aiConfigured();

  return (
    <>
      <AdminTop current="tomail" />
      <main className="a-wrap">
        <PageHead
          crumb="콘텐츠"
          title="TO 제안 메일"
          desc={
            <>
              크리에이터에게 매월 <b>둘째·넷째 화요일</b>에 보내는 티오픽 메일입니다. 발송 5일 전 목요일 오전에 AI가 티오 제품 중에서
              그 시기에 맞는 제품을 골라 초안을 만듭니다. 확인·수정 후 <b>스티비용 HTML 복사</b>를 눌러 스티비 “HTML 에디터로 만들기”에 붙여 넣으세요.
            </>
          }
        />
        {sp.deleted === "1" && <p className="a-saved" role="status">회차 1건을 삭제했습니다.</p>}
        {!ai && (
          <p className="a-note" role="status">
            클로드 API 키(ANTHROPIC_API_KEY)가 아직 없어 AI 초안을 만들 수 없어요. 키를 넣기 전에는 빈 초안을 만들어 직접 채울 수 있습니다.
          </p>
        )}
        {drafts > 0 && <p className="a-note" role="status">검토 대기 중인 메일 초안이 {drafts}건 있어요.</p>}
        {error && <p className="a-error" role="alert">{error}</p>}

        <section className="a-card a-sec" aria-label="다가오는 발송">
          <h2>다가오는 발송</h2>
          <div className="tm-next">
            {upcoming.map((u) => {
              const b = u.mail ? MAIL_STATUS_LABEL[u.mail.status] : null;
              return (
                <div className="tm-next-item" key={u.date}>
                  <p className="tm-next-date">{koDate(u.date)} 발송</p>
                  <p className="a-sub">
                    {u.draftDay > today
                      ? `초안 ${koDate(u.draftDay)} 오전 자동 생성`
                      : u.draftDay === today
                        ? "오늘 오전이 초안 만드는 날이에요"
                        : `초안 만드는 날(${koDate(u.draftDay)})이 지났어요`}
                  </p>
                  {u.mail ? (
                    <p className="tm-next-row">
                      <span className="a-badge" style={{ background: b!.bg, color: b!.fg }}>{b!.label}</span>
                      <a className="a-btn is-ghost" href={`/mails/${u.mail.id}`}>열기</a>
                    </p>
                  ) : (
                    <CreateDraftButton sendDate={u.date} ai={ai} />
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="a-card" aria-label="회차 목록">
          <div className="a-table-box">
            <table className="a-table">
              <thead>
                <tr>
                  <th scope="col">발송일</th>
                  <th scope="col">메일 제목</th>
                  <th scope="col">제품</th>
                  <th scope="col">상태</th>
                  <th scope="col">마지막 수정</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const b = MAIL_STATUS_LABEL[r.status];
                  const n = (r.doc?.sections ?? []).reduce((k, s) => k + (s.items?.length ?? 0), 0);
                  return (
                    <tr key={r.id}>
                      <td className="a-nowrap">{koDate(r.send_date)}</td>
                      <td>
                        <a className="a-name" href={`/mails/${r.id}`}>{r.subject || "(제목 없음)"}</a>
                      </td>
                      <td className="a-nowrap">{n}개</td>
                      <td>
                        <span className="a-badge" style={{ background: b.bg, color: b.fg }}>{b.label}</span>
                      </td>
                      <td className="a-nowrap a-sub">{kst(r.updated_at)}</td>
                    </tr>
                  );
                })}
                {rows.length === 0 && !error && (
                  <tr>
                    <td colSpan={5} className="a-empty">아직 회차가 없어요. 위에서 다가오는 발송의 초안을 만들 수 있어요.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  );
}
