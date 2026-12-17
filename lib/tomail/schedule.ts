// TO 제안 메일 일정: 매월 둘째·넷째 화요일 발송, 초안은 발송 5일 전 목요일.
// 날짜는 모두 한국 시간 기준 "YYYY-MM-DD" 문자열로 다룹니다.

export const DRAFT_LEAD_DAYS = 5;

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

export function todayKst(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

/** "YYYY-MM-DD" + n일 */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** 그 달의 n번째 화요일 */
function nthTuesday(y: number, m: number, n: number): string {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=일
  const firstTue = 1 + ((2 - first + 7) % 7);
  return ymd(y, m, firstTue + 7 * (n - 1));
}

export function sendDatesOfMonth(y: number, m: number): string[] {
  return [nthTuesday(y, m, 2), nthTuesday(y, m, 4)];
}

/** 발송일이면 몇 번째 화요일인지(2 또는 4), 아니면 0 */
export function sendOrdinal(date: string): 0 | 2 | 4 {
  const [y, m] = date.split("-").map(Number);
  const [a, b] = sendDatesOfMonth(y, m);
  return date === a ? 2 : date === b ? 4 : 0;
}

/** date 당일 또는 이후 첫 발송일 */
export function nextSendDate(from: string): string {
  let [y, m] = from.split("-").map(Number);
  for (let i = 0; i < 3; i++) {
    const hit = sendDatesOfMonth(y, m).find((d) => d >= from);
    if (hit) return hit;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  throw new Error("발송일 계산 실패");
}

/** 머리말 기본 문구: "1월 2주차" */
export function defaultLabel(sendDate: string): string {
  const [, m] = sendDate.split("-").map(Number);
  const n = sendOrdinal(sendDate);
  return `${m}월 ${n || ""}${n ? "주차" : ""}`.trim();
}

export function campaignOf(sendDate: string) {
  return `topick_${sendDate.replace(/-/g, "")}`;
}

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
export function koDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${y}년 ${m}월 ${d}일 (${WEEK[w]})`;
}
