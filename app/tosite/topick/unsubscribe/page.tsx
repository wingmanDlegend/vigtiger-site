import type { Metadata } from "next";
import { ToFooter, ToHeader } from "@/components/tosite/Chrome";
import { TopickUnsubscribe } from "@/components/tosite/TopickConfirm";
import { getTopickByToken } from "@/lib/topick/db";

// 티오픽 수신거부 (첫 메일 속 링크로 들어오는 화면. 평소 회차는 스티비 수신거부 화면을 씀)
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "티오픽 수신거부", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "" } = await searchParams;
  const sub = /^[0-9a-f]{48}$/.test(t) ? await getTopickByToken(t).catch(() => null) : null;
  return (
    <>
      <ToHeader />
      <main className="isub-page">
        <div className="container">
          {sub ? (
            <TopickUnsubscribe token={t} email={sub.email} />
          ) : (
            <div className="isub-result">
              <h1>링크를 확인할 수 없어요</h1>
              <p>링크가 잘렸거나 오래된 것 같아요. 수신거부가 필요하면 cs@vigtiger.com으로 알려 주세요. 바로 처리해 드릴게요.</p>
              <a className="btn btn-outline" href="/">티오 홈으로</a>
            </div>
          )}
        </div>
      </main>
      <ToFooter />
    </>
  );
}
