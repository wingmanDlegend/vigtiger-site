import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { kst } from "@/lib/admin/format";
import { aiConfigured } from "@/lib/tomail/ai";
import { currentPickCount } from "@/lib/tomail/picks";
import { listMails, type ToMail } from "@/lib/tomail/db";
import { itemCount, lastError, MAIL_STATE, mailState } from "@/lib/tomail/state";
import MailActions from "./MailActions";
import { addDays, DRAFT_LEAD_DAYS, koDate, nextSendDate, todayKst } from "@/lib/tomail/schedule";
import { MailTabs, PageHead } from "../SubNav";
import AdminTop from "../AdminTop";
import CreateDraftButton, { OtherDateCreate } from "./CreateDraftButton";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const shortDate = (d: string) => {
  const [, m, day] = d.split("-").map(Number);
  return `${m}월 ${day}일 발송`;
};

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
  // 다가오는 두 회차 다음의 발송일 6개 (아직 회차가 없는 날만) — 특집 등을 미리 직접 만들 때
  const later: { value: string; label: string }[] = [];
  for (let d = nextSendDate(addDays(next2, 1)); later.length < 6; d = nextSendDate(addDays(d, 1))) {
    if (!rows.some((r) => r.send_date === d)) later.push({ value: d, label: `${koDate(d)} 발송` });
  }
  const drafts = rows.filter((r) => mailState(r) === "draft").length;
  const blanks = rows.filter((r) => ["empty", "failed"].includes(mailState(r))).length;
  const ai = aiConfigured();
  const pickCount = await currentPickCount();

  return (
    <>
      <AdminTop current="tomail" />
      <main className="a-wrap">
        <PageHead
          crumb="뉴스레터"
          title="티오픽 메일"
          tabs={<MailTabs current="list" />}
          desc={
            <>
              매월 <b>둘째·넷째 화요일</b>에 보내는 티오픽 메일이에요. <b>직접 만들기</b>로 제품을 골라 채우거나, AI 초안(발송 5일 전 목요일 자동)을 고쳐 쓰세요.
            </>
          }
        />
        {sp.deleted === "1" && <p className="a-saved" role="status">회차 1건을 삭제했습니다.</p>}
        {drafts + blanks > 0 && (
          <p className="a-note" role="status">
            확인이 필요한 회차가 {drafts + blanks}건 있어요.
            {drafts > 0 && ` 검토 대기 ${drafts}건`}
            {drafts > 0 && blanks > 0 && " ·"}
            {blanks > 0 && ` 내용 없음(비어 있음·만들기 실패) ${blanks}건`}
          </p>
        )}
        {error && <p className="a-error" role="alert">{error}</p>}

        <section className="a-card a-sec" aria-label="다가오는 발송">
          <h2>다가오는 발송</h2>
          <div className="tm-next">
            {upcoming.map((u) => {
              const b = u.mail ? MAIL_STATE[mailState(u.mail)] : null;
              return (
                <div className="tm-next-item" key={u.date}>
                  <p className="tm-next-date">{koDate(u.date)} 발송</p>
                  <p className="a-sub">
                    {u.mail?.ai_meta?.manual
                      ? "직접 만드는 회차예요. 자동 초안은 만들지 않아요."
                      : u.draftDay > today
                      ? `초안 ${koDate(u.draftDay)} 오전 자동 생성`
                      : u.draftDay === today
                        ? "오늘 오전이 초안 만드는 날이에요"
                        : `초안 만드는 날(${koDate(u.draftDay)})이 지났어요`}
                  </p>
                  {u.mail ? (
                    <>
                      <p className="tm-next-row">
                        <span className="a-badge" style={{ background: b!.bg, color: b!.fg }}>{b!.label}</span>
                        {u.mail.subject && <span className="tm-next-subject">{u.mail.subject}</span>}
                      </p>
                      {lastError(u.mail) && mailState(u.mail) === "failed" && <p className="tm-fail">실패 이유: {lastError(u.mail)}</p>}
                      <MailActions mail={u.mail} ai={ai} dateLabel={shortDate(u.date)} pickCount={pickCount} />
                    </>
                  ) : (
                    <CreateDraftButton sendDate={u.date} ai={ai} />
                  )}
                </div>
              );
            })}
          </div>
          <OtherDateCreate dates={later} />
        </section>

        <section className="a-card" aria-label="회차 목록">
          <div className="a-table-box">
            <table className="a-table tm-table">
              <thead>
                <tr>
                  <th scope="col">발송일</th>
                  <th scope="col">메일</th>
                  <th scope="col">상태</th>
                  <th scope="col">관리</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const st = mailState(r);
                  const b = MAIL_STATE[st];
                  const n = itemCount(r);
                  const err = st === "failed" ? lastError(r) : null;
                  return (
                    <tr key={r.id}>
                      <td className="a-nowrap tm-td-date">{koDate(r.send_date)}</td>
                      <td className="tm-td-mail">
                        {r.subject ? (
                          <a className="a-name" href={`/mails/${r.id}`}>{r.subject}</a>
                        ) : (
                          <span className="tm-noname">{st === "failed" ? "AI 초안을 만들지 못했어요" : "아직 내용이 없어요"}</span>
                        )}
                        <p className="a-sub">
                          {n ? `제품 ${n}개 · ` : ""}마지막 수정 {kst(r.updated_at)}
                        </p>
                        {err && <p className="tm-fail">실패 이유: {err}</p>}
                        {st === "sent" && <p className="a-sub"><a href={`/mails/performance?d=${r.send_date}`}>성과 보기</a></p>}
                        {r.picks_applied_at && <p className="tm-picked">TO 이번 주 추천에 올림 · {kst(r.picks_applied_at)}</p>}
                      </td>
                      <td className="tm-td-state">
                        <span className="a-badge" style={{ background: b.bg, color: b.fg }}>{b.label}</span>
                      </td>
                      <td className="tm-act-cell">
                        <MailActions mail={r} ai={ai} dateLabel={shortDate(r.send_date)} pickCount={pickCount} />
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && !error && (
                  <tr>
                    <td colSpan={4} className="a-empty">
                      아직 만든 회차가 없어요. 위 ‘다가오는 발송’에서 초안을 만들거나, 발송 5일 전 목요일 오전에 자동으로 만들어질 때까지 기다려 주세요.
                    </td>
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
