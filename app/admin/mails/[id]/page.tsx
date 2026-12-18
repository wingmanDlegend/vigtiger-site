import { notFound, redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { kst } from "@/lib/admin/format";
import { aiConfigured } from "@/lib/tomail/ai";
import { loadCandidates, type Candidate } from "@/lib/tomail/candidates";
import { getMail } from "@/lib/tomail/db";
import { koDate } from "@/lib/tomail/schedule";
import { currentPickCount } from "@/lib/tomail/picks";
import AdminTop from "../../AdminTop";
import MailEditor, { type PickCandidate } from "./MailEditor";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function AdminMailEdit({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { id } = await params;
  const m = await getMail(id);
  if (!m) notFound();
  let cands: Candidate[] = [];
  try {
    cands = await loadCandidates(m.send_date);
  } catch {
    cands = [];
  }
  const picks: PickCandidate[] = cands.map((c) => ({
    id: c.id,
    brandId: c.brandId,
    brandName: c.brandName,
    name: c.name,
    category: c.category,
    image: c.image,
    score: c.score,
    reasons: c.reasons,
    feature: (c.feature ?? "").trim(),
    tagHint: c.hot ? "핫딜" : c.isNew ? "신상" : c.pick ? "추천" : c.requests > 0 ? "문의 많음" : "",
  }));
  return (
    <>
      <AdminTop current="tomail" />
      <main className="a-wrap">
        <a className="a-back" href="/mails">← 티오픽 메일 목록</a>
        <h1 className="a-h1">{koDate(m.send_date)} 발송</h1>
        <p className="a-sub">
          만든 시각 {kst(m.created_at)} · 마지막 수정 {kst(m.updated_at)}
          {m.sent_at && <> · 발송 표시 {kst(m.sent_at)}</>}
        </p>
        <MailEditor mail={m} candidates={picks} ai={aiConfigured()} pickCount={await currentPickCount()} />
      </main>
    </>
  );
}
