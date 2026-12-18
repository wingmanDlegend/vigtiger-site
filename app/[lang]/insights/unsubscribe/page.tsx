import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import InsightTokenAction from "@/components/InsightTokenAction";
import { getSubscriberByToken, isToken } from "@/lib/insightmail/db";

// 인사이트 메일 수신거부 (메일 속 링크로 들어오는 화면)
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "인사이트 메일 수신거부 — 대범한사람들", robots: { index: false, follow: false } };

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ t?: string }> };

export default async function Page({ params, searchParams }: Props) {
  const { lang } = await params;
  if (lang !== "ko") notFound();
  const { t = "" } = await searchParams;
  const sub = isToken(t) ? await getSubscriberByToken(t).catch(() => null) : null;
  return (
    <>
      <Header lang="ko" />
      <main className="isub-page">
        <div className="container">
          {sub ? (
            <InsightTokenAction kind="unsubscribe" token={t} email={sub.email} />
          ) : (
            <div className="isub-result">
              <h1>링크를 확인할 수 없습니다</h1>
              <p>링크가 잘렸거나 만료되었을 수 있습니다. 메일의 링크를 다시 눌러 보시거나 인사이트 페이지에서 다시 신청해 주십시오. 도움이 필요하시면 cs@vigtiger.com으로 문의해 주십시오.</p>
              <Link className="btn btn-outline" href="/insights">인사이트 페이지로</Link>
            </div>
          )}
        </div>
      </main>
      <Footer lang="ko" />
    </>
  );
}
