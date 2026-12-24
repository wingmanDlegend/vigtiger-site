import type { Metadata } from "next";
import { requireAdmin } from "@/lib/partners/auth";
import { kst } from "@/lib/admin/format";
import { mailConfigured } from "@/lib/mail";
import { recentSyncLogs, type SyncLog } from "@/lib/topick/db";
import { systemIssues, type Issue } from "@/lib/admin/health";
import { stibeeConfigured, stibeeEnvState } from "@/lib/topick/stibee";
import AdminTop from "@/app/admin/AdminTop";
import { PageHead } from "@/app/admin/SubNav";
import { TopickSync } from "@/app/admin/newsletter/TopickTools";
import StibeeCheck from "./StibeeCheck";
import { listMails } from "@/lib/tomail/db";
import { INFER_DAYS } from "@/lib/tomail/attribution";
import { SOURCE_DAYS } from "@/lib/tomail/source";

// 설정 › 시스템 설정 — 외부 연결 상태, 연결 방법, 자동 실행 일정, 개인정보 자동 정리를 한곳에서
// 값(키·비밀번호)은 절대 보여 주지 않고, 들어 있는지만 보여 줌
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "시스템 설정" };

const has = (...names: string[]) => names.every((n) => !!process.env[n]);
type State = "ok" | "need" | "optional";
const BADGE: Record<State, { label: string; bg: string; fg: string }> = {
  ok: { label: "연결됨", bg: "#e9f7ee", fg: "#11552a" },
  need: { label: "설정 필요", bg: "#fff1e6", fg: "#a12a00" },
  optional: { label: "선택 · 꺼짐", bg: "#f1efeb", fg: "#555" },
};

export default async function SystemSettings() {
  await requireAdmin();
  const stibee = stibeeConfigured();
  const senv = stibeeEnvState();
  const stibeeWhy = [senv.key === "missing" ? "STIBEE_API_KEY 없음" : "", senv.list === "missing" ? "STIBEE_LIST_ID 없음" : senv.list === "invalid" ? "STIBEE_LIST_ID가 숫자가 아님" : ""].filter(Boolean).join(" · ");
  const webhook = (process.env.STIBEE_WEBHOOK_SECRET ?? "").length >= 16;
  const logs = await recentSyncLogs(10).catch(() => [] as SyncLog[]);
  // 가장 최근에 보낸 회차의 스티비 성과 조회 결과
  const lastStats = (await listMails(12).catch(() => [])).find((m) => m.status === "sent")?.stats ?? null;
  const statsOk = lastStats?.source === "stibee" && !lastStats.error;
  const lastSync = logs.find((l) => l.kind === "sync");
  const lastSum = (lastSync?.summary ?? {}) as Record<string, number>;
  const issues: Issue[] = await systemIssues({ detail: true }).catch((e): Issue[] => [{ key: "err", title: "점검하지 못했어요", detail: e instanceof Error ? e.message : String(e) }]);

  const rows: { name: string; use: string; state: State; how: React.ReactNode }[] = [
    { name: "데이터베이스", use: "모든 신청·제품·글·수신자 저장", state: has("SUPABASE_URL", "SUPABASE_SECRET_KEY") ? "ok" : "need", how: <><code>SUPABASE_URL</code> <code>SUPABASE_SECRET_KEY</code> <code>SUPABASE_PUBLISHABLE_KEY</code></> },
    { name: "메일 발송 (구글 계정)", use: "신청 접수 확인 메일, 인사이트 메일", state: mailConfigured() ? "ok" : "need", how: <><code>GMAIL_USER</code> <code>GMAIL_APP_PASSWORD</code> (구글 계정의 앱 비밀번호). 하루 약 2,000통까지</> },
    { name: "스티비 주소록", use: "티오픽 수신자 추가·수신거부 반영", state: stibee ? "ok" : "need", how: <>{stibeeWhy ? <b className="a-error">{stibeeWhy}</b> : null}{stibeeWhy ? " · " : ""}아래 ‘스티비 연결’ 참고</> },
    { name: "스티비 웹훅", use: "스티비에서 생긴 수신거부를 바로 가져오기", state: webhook ? "ok" : stibee ? "need" : "optional", how: <>아래 ‘스티비 연결’ 3번</> },
    { name: "스티비 성과 조회", use: "티오픽 발송 성공·오픈·클릭 수 자동으로 가져오기", state: statsOk ? "ok" : "optional", how: <>스티비 <b>프로 요금제</b>부터 돼요. 안 되면 티오픽 메일 › 성과에서 숫자를 직접 넣어요.{lastStats?.error ? <> 마지막 조회: {lastStats.error}</> : null}</> },
    { name: "클로드 API", use: "티오픽 메일 AI 초안·성과 분석, 파트너스 상품 제안서 분석", state: has("ANTHROPIC_API_KEY") ? "ok" : "need", how: <><code>ANTHROPIC_API_KEY</code></> },
    { name: "슬랙 알림", use: "새 신청·티오픽 초안·파트너스 승인 요청 알림", state: has("SLACK_WEBHOOK_URL") ? "ok" : "optional", how: <><code>SLACK_WEBHOOK_URL</code></> },
    { name: "자동 실행 보호", use: "자동 실행 주소를 외부에서 부르지 못하게", state: has("CRON_SECRET") ? "ok" : "optional", how: <><code>CRON_SECRET</code> (없으면 버셀 예약 실행인지 확인하는 방식으로 막음)</> },
  ];

  return (
    <>
      <AdminTop current="system" />
      <main className="a-wrap">
        <PageHead crumb="설정" title="시스템 설정" desc="외부 서비스 연결 상태와 연결 방법, 자동으로 돌아가는 일정을 모아 둔 곳이에요. 키·비밀번호 값은 보여 주지 않고 들어 있는지만 확인해요." />

        <section className={`a-card a-sec sys-issues ${issues.length ? "is-warn" : ""}`} aria-label="확인이 필요한 것">
          <h2>확인이 필요한 것 {issues.length ? <b className="sys-count">{issues.length}</b> : null}</h2>
          {issues.length === 0 ? (
            <p className="a-sub">지금은 확인할 것이 없어요.</p>
          ) : (
            <ul className="sys-issue-list">
              {issues.map((i) => (
                <li key={i.key}>
                  <b>{i.title}</b>
                  {i.detail && <p className="a-sub">{i.detail}</p>}
                  {i.items && i.items.length > 0 && (
                    <ul className="sys-items">
                      {i.items.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  )}
                  {i.fix && <p className="a-sub">→ {i.fix}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="a-card a-sec" aria-label="연결 상태">
          <h2>연결 상태</h2>
          <div className="a-table-box">
            <table className="a-table sys-table">
              <thead>
                <tr>
                  <th scope="col">항목</th>
                  <th scope="col">상태</th>
                  <th scope="col">쓰는 곳</th>
                  <th scope="col">버셀 환경변수</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name}>
                    <td><b>{r.name}</b></td>
                    <td><span className="a-badge" style={{ background: BADGE[r.state].bg, color: BADGE[r.state].fg }}>{BADGE[r.state].label}</span></td>
                    <td className="a-sub">{r.use}</td>
                    <td className="a-sub sys-how">{r.how}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="a-sub sys-note">
            환경변수는 버셀 프로젝트 <b>Settings › Environment Variables</b>에서 넣고, 키·비밀번호는 <b>Sensitive</b>로 저장해요. 바꾼 뒤에는 다시 배포해야 반영돼요.
          </p>
        </section>

        <section className="a-card a-sec" aria-label="스티비 연결">
          <div className="sys-head">
            <div>
              <h2>스티비 연결</h2>
              <p className="a-sub">
                {stibee
                  ? lastSync
                    ? `마지막으로 맞춘 때 ${kst(lastSync.created_at)} · ${lastSync.ok ? `성공 · 스티비 주소록 ${(lastSum.stibee ?? 0).toLocaleString("ko-KR")}명${lastSum.stibeeSubscribed !== undefined ? `(구독 중 ${lastSum.stibeeSubscribed.toLocaleString("ko-KR")}명)` : ""}` : `실패: ${lastSync.error ?? ""}`}`
                    : "아직 맞춘 적이 없어요. 오른쪽 버튼을 누르면 기존 스티비 주소록을 가져와요."
                  : "아직 연결되지 않았어요. 연결 전에도 업무 시스템에 수신자를 넣어 둘 수 있고, 연결하면 한 번에 반영돼요."}
              </p>
            </div>
            <div className="sys-acts">
              <StibeeCheck />
              {stibee && <TopickSync />}
            </div>
          </div>
          <ol className="sys-steps">
            <li>스티비 <b>워크스페이스 설정 › API 키</b>에서 키를 새로 만들어요. (스탠다드 요금제부터, 2025년 1월 21일 이후 만든 키만 돼요)</li>
            <li>
              버셀 환경변수에 <code>STIBEE_API_KEY</code>(Sensitive)와 <code>STIBEE_LIST_ID</code>(티오픽 주소록 화면 주소에서 <code>lists/</code> 뒤 숫자)를 넣어요.
            </li>
            <li>
              <code>STIBEE_WEBHOOK_SECRET</code>에 16자 이상의 아무 문자열을 넣고, 스티비 <b>주소록 › 웹훅 › 새로 만들기</b>에서 주소를{" "}
              <code>https://www.vigtiger.com/api/stibee/webhook?key=그 문자열</code>로, 이벤트는 모두 골라 등록해요.
            </li>
            <li>버셀에서 변수를 넣을 때 <b>Production</b> 환경에 체크돼 있어야 해요. 넣은 뒤에는 <b>다시 배포</b>해야 반영돼요.</li>
            <li>다시 배포한 뒤 <b>연결 확인</b>을 눌러 ‘연결됐어요’가 나오면 끝이에요. 이후 업무 시스템에서 추가·수신거부·삭제하면 스티비 주소록에 바로 반영돼요.</li>
          </ol>
          <p className="a-sub sys-note">스티비와 업무 시스템의 상태가 다르면 <b>수신거부가 항상 우선</b>이에요. 수신거부한 주소는 다시 넣어도 발송 대상이 되지 않아요.</p>
        </section>

        <section className="a-card a-sec" aria-label="자동 실행 일정">
          <h2>자동 실행 일정</h2>
          <div className="a-table-box">
            <table className="a-table sys-table">
              <thead>
                <tr>
                  <th scope="col">언제</th>
                  <th scope="col">하는 일</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>매일 04:23</td><td>티오픽 수신자 ↔ 스티비 주소록 맞추기, 오래된 개인정보 정리, 최근 3주 티오픽의 스티비 숫자 갱신</td></tr>
                <tr><td>평일 07:47</td><td>업계 동향 초안 만들기</td></tr>
                <tr><td>평일 08:13</td><td>Hot Contents 초안 만들기</td></tr>
                <tr><td>평일 09:30</td><td>그때까지 게시하지 않은 그날 인사이트 초안 자동 게시</td></tr>
                <tr><td>평일 09:47 · 10:17</td><td>인사이트 메일 발송 (09:47에 두 글이 모두 게시됐으면 보내고, 남은 사람은 10:17에)</td></tr>
                <tr><td>목요일 09:07</td><td>5일 뒤가 티오픽 발송일(둘째·넷째 화요일)이면 직전 회차 성과를 분석하고, 그 결과를 반영해 AI 초안 만들기</td></tr>
              </tbody>
            </table>
          </div>
          <p className="a-sub sys-note">모두 한국 시간 기준이에요. 티오픽 메일은 업무 시스템에서 만든 HTML을 스티비에서 직접 발송해요.</p>
        </section>

        <section className="a-card a-sec" aria-label="상품 제안서 분석 방식">
          <h2>상품 제안서 분석 방식</h2>
          <ul className="sys-steps">
            <li><b>직원이 올릴 때</b>: 승인 대기나 제품 관리의 ‘상품 제안서 AI 분석으로 올리기’에서 브랜드를 고르고 올려요. <b>승인 대기</b>에서 올리면 확인한 제품이 승인 대기에 올라가고, <b>제품 관리</b>에서 올리면 승인 없이 바로 반영돼요. 이미 있는 제품은 정보 수정으로 들어가고, 저장만 한 제안서는 두 메뉴 어디서든 이어서 할 수 있어요. 직원이 올린 제안서는 브랜드 화면에 보이지 않아요.</li>
            <li><b>큰 파일</b>: 모두 합쳐 500MB까지 돼요. 20MB가 넘으면 원본을 올리지 않고 그 컴퓨터의 브라우저에서 글과 작은 그림으로 줄여서 올려요. 줄이는 동안 화면을 닫으면 안 돼요. PDF는 앞 120쪽까지 읽어요.</li>
            <li><b>브랜드가 올릴 때</b>: 브랜드 담당자가 파트너스 › 제품 관리에서 제안서(PDF·엑셀·PPT·워드·사진)를 올리면 클로드 API가 제품별 등록란을 채워요. 담당자가 저장한 뒤 승인을 요청하면 <b>승인 대기</b>에 올라와요. 저장만 한 제품은 여기에 보이지 않아요.</li>
            <li><b>공급가·마진율</b>: 등록란에 넣지 않고 ‘확인할 점’으로만 알려요. 판매 수수료는 자료에 분명히 적힌 값만 넣어요.</li>
            <li><b>파일 보관</b>: 원본은 비공개 저장소에 잠깐 두고 분석이 끝나면 지워요. 브랜드마다 하루 20번, 직원은 모두 합쳐 하루 100번까지 쓸 수 있어요.</li>
            <li><b>실패했을 때</b>: 브랜드에는 다시 시도하라는 안내만 보이고, 자세한 이유는 위 ‘확인이 필요한 것’에 나와요.</li>
          </ul>
        </section>

        <section className="a-card a-sec" aria-label="티오 제품 승인 방식">
          <h2>티오 제품 승인 방식</h2>
          <ul className="sys-steps">
            <li><b>브랜드 화면의 단계</b>: 저장됨 → 담당자 승인 요청 → 담당자 승인 → TO 서비스 노출. 브랜드가 승인을 요청한 것부터 <b>승인 대기</b>에 보여요. 노출은 승인된 제품 중 브랜드가 ‘TO 노출’을 켜고, 브랜드도 노출 중일 때예요.</li>
            <li><b>새 제품</b>: 승인 요청 → 승인하면 노출 시작, 반려하면 노출하지 않아요.</li>
            <li><b>기존 제품</b>: 정보 수정 → 승인하면 새 정보로 노출, 반려하면 기존 정보가 계속 노출돼요. 승인 전까지도 기존 정보가 그대로 보여요.</li>
            <li><b>올리는 사람</b>: 계정이 있는 브랜드는 담당자가 파트너스에서 직접, 계정이 없는 브랜드는 우리 직원이 <b>승인 대기 › 제품 정보 올리기</b>에서 올려요. 처리는 모두 <b>승인 대기</b>에서 해요.</li>
            <li><b>한 번에 승인</b>: 승인 대기 목록에서 여러 개를 골라 승인할 수 있어요. 정보 수정은 ‘확인할 점’이 걸린 항목을 빼고 반영하고, 새 제품은 확인할 점이 남아 있어도 승인돼요(남은 확인할 점은 정보 수정에 남아요). 화면을 연 뒤 내용이 바뀐 요청은 건너뛰어요.</li>
            <li><b>한 번에 삭제</b>: 직원이 올린 새 제품은 완전히 지워지고, 정보 수정은 요청만 닫혀 ‘처리한 수정안’에서 다시 올릴 수 있어요. 브랜드가 보낸 요청은 적은 사유와 함께 반려로 처리되고, 브랜드 화면에 사유가 보여요.</li>
            <li><b>항목별 승인</b>: 직원이 올린 수정안은 고른 항목만 먼저 승인할 수 있고, 나머지는 승인 대기에 남아요. ‘확인할 점’이 걸린 항목은 확인 표시를 해야 승인할 수 있어요.</li>
            <li><b>권한</b>: 직원 계정이면 누구나 올리고 승인할 수 있고, 작업 기록에 남아요. <b>제품 관리</b>에서 직접 고치면 승인 없이 바로 바뀌어요.</li>
          </ul>
        </section>

        <section className="a-card a-sec" aria-label="티오픽 성과 측정 방식">
          <h2>티오픽 성과 측정 방식</h2>
          <ul className="sys-steps">
            <li><b>티오 방문</b>: 메일 버튼을 눌러 to.vigtiger.com에 들어온 수예요. 같은 브라우저에서 같은 버튼은 한 번만 세고, 2026년 12월 22일 이 기능을 넣은 뒤부터 기록돼요.</li>
            <li><b>문의 · 확인</b>: 메일 버튼으로 들어온 브라우저에서 {SOURCE_DAYS}일 안에 상담 신청한 건이에요.</li>
            <li><b>문의 · 추정</b>: 유입 기록은 없지만, 메일을 받은 주소로 발송 후 {INFER_DAYS}일 안에 신청한 건이에요.</li>
            <li><b>진행 확정</b>: 그 문의를 제휴 신청에서 ‘진행 확정’으로 바꾼 건이에요. 처리 상태를 바꾸면 바로 반영돼요.</li>
            <li><b>다음 메일 반영</b>: 초안을 만들 때 직전 회차 숫자를 다시 분석해 ‘다음 회차에 반영할 점’을 AI에 전달해요. 직접 고친 내용은 자동 분석이 덮어쓰지 않아요. AI에는 신청자 이름·연락처·채널명을 보내지 않아요.</li>
            <li><b>후보 순서</b>: 두 회차 이상 반응이 쌓이면, 반응이 좋았던 분류의 제품이 추천 후보 위로 올라와요.</li>
          </ul>
        </section>

        <section className="a-card a-sec" aria-label="개인정보 자동 정리">
          <h2>개인정보 자동 정리</h2>
          <ul className="sys-steps">
            <li><b>인사이트 메일 구독자</b>: 수신거부 후 30일이 지나면 지워요.</li>
            <li><b>티오픽 수신자</b>: 수신거부 후 30일이 지나면 채널명·주소·메모를 지우고, 다시 보내지 않도록 이메일 주소만 수신거부 기록으로 남겨요.</li>
          </ul>
        </section>

        <section className="a-card a-sec" aria-label="대표 관리자 비밀번호">
          <h2>대표 관리자 비밀번호</h2>
          <p className="a-sub">버셀 환경변수 <code>ADMIN_PASSWORD</code>를 바꾸고 다시 배포하면 바뀌어요. 직원 계정 비밀번호는 각자 [비밀번호 변경]에서 바꿔요.</p>
        </section>
      </main>
    </>
  );
}
