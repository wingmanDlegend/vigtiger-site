import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { PageHead } from "../SubNav";
import AdminTop from "../AdminTop";
import InsightPanel from "./InsightPanel";
import TopickPanel from "./TopickPanel";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const LISTS = [
  { key: "topick", label: "티오픽 (월 2회 · 스티비)" },
  { key: "insight", label: "인사이트 (평일 아침)" },
] as const;

// 콘텐츠 › 뉴스레터 수신자 — 티오픽·인사이트 두 뉴스레터의 받는 사람을 한 화면에서
export default async function Newsletter({ searchParams }: { searchParams: Promise<{ list?: string; s?: string; src?: string; q?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const sp = await searchParams;
  const list = sp.list === "insight" ? "insight" : "topick";
  return (
    <>
      <AdminTop current="newsletter" />
      <main className="a-wrap">
        <PageHead
          crumb="콘텐츠"
          title="뉴스레터 수신자"
          tabs={
            <nav className="db-subnav" aria-label="뉴스레터">
              {LISTS.map((l) => (
                <a key={l.key} href={`/newsletter?list=${l.key}`} aria-current={l.key === list ? "page" : undefined}>
                  {l.label}
                </a>
              ))}
            </nav>
          }
        />
        {list === "insight" ? <InsightPanel sp={sp} /> : <TopickPanel sp={sp} />}
      </main>
    </>
  );
}
