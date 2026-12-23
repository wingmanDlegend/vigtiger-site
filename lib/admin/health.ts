import "server-only";
import { cfg } from "@/lib/admin/db";
import { mailConfigured } from "@/lib/mail";
import { countTopick, recentSyncLogs, UNSYNCED_FILTER, type SyncLog } from "@/lib/topick/db";
import { stibeeConfigured, stibeeEnvState } from "@/lib/topick/stibee";

// 시스템 설정 › 확인이 필요한 것 — 연결 빠짐, 스티비 맞추기 실패, 반영 안 된 주소, 가져오지 못한 주소, 메일 발송 실패
// 메뉴 화면에는 설명·오류를 띄우지 않고 여기 한곳에 모음. 개수는 사이드 메뉴 '시스템 설정' 배지로 보임

export type Issue = { key: string; title: string; detail?: string; items?: string[]; fix?: string };

const has = (...names: string[]) => names.every((n) => !!process.env[n]);

async function rows<T>(path: string): Promise<T[]> {
  const { url, headers } = cfg();
  const r = await fetch(`${url}/rest/v1/${path}`, { headers, cache: "no-store" });
  return r.ok ? r.json() : [];
}

export async function systemIssues(opts: { detail?: boolean } = {}): Promise<Issue[]> {
  const out: Issue[] = [];
  // 1) 연결
  const need: string[] = [];
  if (!has("SUPABASE_URL", "SUPABASE_SECRET_KEY")) need.push("데이터베이스");
  if (!mailConfigured()) need.push("메일 발송");
  const se = stibeeEnvState();
  if (se.key !== "ok" || se.list !== "ok") need.push("스티비 주소록");
  else if ((process.env.STIBEE_WEBHOOK_SECRET ?? "").length < 16) need.push("스티비 웹훅");
  if (!has("ANTHROPIC_API_KEY")) need.push("클로드 API");
  if (need.length) out.push({ key: "conn", title: `연결이 필요한 항목 ${need.length}개`, detail: need.join(", "), fix: "아래 연결 상태 표에서 빠진 환경변수를 확인해 주세요." });

  if (!has("SUPABASE_URL", "SUPABASE_SECRET_KEY")) return out;

  // 2) 스티비 맞추기
  if (stibeeConfigured()) {
    const [logs, counts] = await Promise.all([
      recentSyncLogs(20).catch((): SyncLog[] => []),
      Promise.all([countTopick(UNSYNCED_FILTER).catch(() => 0), countTopick("").catch(() => 0)]),
    ]);
    const last = logs.find((l) => l.kind === "sync");
    if (last && !last.ok) out.push({ key: "sync", title: "마지막 스티비 맞추기가 실패했어요", detail: last.error ?? undefined, fix: "아래 ‘스티비와 지금 맞추기’를 다시 눌러 보세요." });
    const sum = (last?.ok ? last.summary : null) as { stibee?: number; skipped?: string[]; skippedCount?: number } | null;
    const [unsynced, total] = counts;
    if (unsynced) {
      const items = opts.detail
        ? (await rows<{ email: string; status: string; stibee_status: string | null; stibee_error: string | null }>(`topick_subscribers?select=email,status,stibee_status,stibee_error&${UNSYNCED_FILTER}&limit=20`)).map(
            (r) => `${r.email} — ${r.stibee_error ?? (r.status === "active" ? "스티비 주소록에 아직 없음" : "스티비에는 아직 구독 중")}`,
          )
        : undefined;
      out.push({ key: "unsynced", title: `스티비에 반영되지 않은 티오픽 수신자 ${unsynced.toLocaleString("ko-KR")}명`, items, fix: "‘스티비와 지금 맞추기’를 누르면 다시 반영해요." });
    }
    if (sum?.skippedCount) {
      out.push({
        key: "skipped",
        title: `스티비 주소록에서 가져오지 못한 주소 ${sum.skippedCount.toLocaleString("ko-KR")}개`,
        items: opts.detail ? sum.skipped : undefined,
        fix: "스티비 주소록에서 해당 주소를 고치거나 겹치는 주소를 하나로 정리한 뒤 다시 맞춰 주세요.",
      });
    } else if (sum?.stibee && total < sum.stibee) {
      out.push({ key: "gap", title: `스티비 주소록에만 있는 주소 ${(sum.stibee - total).toLocaleString("ko-KR")}개`, fix: "‘스티비와 지금 맞추기’를 누르면 가져와요." });
    }
  }

  // 3) 인사이트 메일 발송 실패 (최근 7일)
  const since = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
  const fails = await rows<{ send_date: string; error: string | null }>(`insight_mail_log?ok=is.false&send_date=gte.${since}&select=send_date,error&order=send_date.desc&limit=50`);
  if (fails.length) {
    out.push({
      key: "mailfail",
      title: `최근 7일 인사이트 메일 발송 실패 ${fails.length}통`,
      items: opts.detail ? [...new Set(fails.map((f) => `${f.send_date} — ${f.error ?? "이유 없음"}`))].slice(0, 10) : undefined,
      fix: "메일 발송 연결 상태를 확인하고, 수신자 관리 › 인사이트에서 ‘지금 보내기’로 다시 보낼 수 있어요.",
    });
  }

  // 4) 파트너스 상품 제안서 분석 실패 (최근 7일)
  const imp = await rows<{ created_at: string; created_label: string | null; error: string | null }>(`to_product_imports?status=eq.failed&created_at=gte.${since}T00:00:00Z&select=created_at,created_label,error&order=created_at.desc&limit=20`);
  if (imp.length) {
    out.push({
      key: "proposal",
      title: `최근 7일 파트너스 상품 제안서 분석 실패 ${imp.length}건`,
      items: opts.detail ? imp.map((r) => `${r.created_at.slice(0, 10)} ${r.created_label ?? ""} — ${(r.error ?? "이유 없음").slice(0, 300)}`) : undefined,
      fix: "클로드 API 연결과 사용 크레딧을 확인해 주세요. 파일 문제라면 브랜드에 PDF로 다시 올려 달라고 안내해 주세요.",
    });
  }
  return out;
}
