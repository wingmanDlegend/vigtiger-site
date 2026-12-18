import type { Metadata } from "next";
import { ToFooter, ToHeader } from "@/components/tosite/Chrome";
import TopickConfirm from "@/components/tosite/TopickConfirm";
import { getTopickByToken } from "@/lib/topick/db";

// 티오픽 메일 받기 확인 (확인 메일 속 링크로 들어오는 화면)
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "티오픽 메일 받기 확인", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "" } = await searchParams;
  const sub = /^[0-9a-f]{48}$/.test(t) ? await getTopickByToken(t).catch(() => null) : null;
  return (
    <>
      <ToHeader />
      <main className="isub-page">
        <div className="container">
          {sub ? (
            <TopickConfirm token={t} email={sub.email} />
          ) : (
            <div className="isub-result">
              <h1>링크를 확인할 수 없어요</h1>
              <p>링크가 잘렸거나 오래된 것 같아요. 메일의 링크를 다시 눌러 보거나, 티오 사이트 아래 칸에서 다시 신청해 주세요. 도움이 필요하면 cs@vigtiger.com으로 알려 주세요.</p>
              <a className="btn btn-outline" href="/">티오 홈으로</a>
            </div>
          )}
        </div>
      </main>
      <ToFooter />
    </>
  );
}
