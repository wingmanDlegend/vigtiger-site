// 티오픽 메일 링크로 들어온 표시 (화면·서버 공용). 개인을 알아볼 값은 담지 않고 회차와 누른 자리만 남깁니다.
// campaign: topick_YYYYMMDD(회차) / content: 제품 ID 앞 8자리 또는 hero·all·contact (lib/tomail/render.ts 의 링크와 같은 값)

export type MailSource = { campaign: string; content: string | null; clicked_at: string | null };

export const CAMPAIGN_RE = /^topick_(\d{4})(\d{2})(\d{2})$/;
const CONTENT_RE = /^([0-9a-f]{8}|hero|all|contact)$/;
/** 메일을 누른 뒤 이 기간 안에 신청하면 그 회차 문의로 봄 */
export const SOURCE_DAYS = 30;

export function campaignDate(campaign: string): string | null {
  const m = campaign.match(CAMPAIGN_RE);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

export const cleanContent = (v: unknown): string | null => (typeof v === "string" && CONTENT_RE.test(v) ? v : null);

/** 브라우저가 보낸 값을 저장해도 되는 모양으로만 정리. 회차 표시가 없거나 오래됐으면 null */
export function cleanSource(raw: unknown, now = Date.now()): MailSource | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof o.campaign !== "string" || !campaignDate(o.campaign)) return null;
  const t = typeof o.clicked_at === "string" ? Date.parse(o.clicked_at) : NaN;
  if (Number.isFinite(t) && now - t > SOURCE_DAYS * 86400e3) return null;
  return { campaign: o.campaign, content: cleanContent(o.content), clicked_at: Number.isFinite(t) ? new Date(t).toISOString() : null };
}
