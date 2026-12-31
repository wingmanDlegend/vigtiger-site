import type { Metadata, Viewport } from "next";
import "../fonts.css";
import "../globals.css";
import "./to.css";
import Analytics from "@/components/Analytics";
import MailSourceCapture from "@/components/tosite/MailSource";
import { TO_URL } from "@/lib/tosite/site";

// to.vigtiger.com — 크리에이터용 티오(TO) 사이트 (proxy.ts 에서 /tosite 로 연결)

export const metadata: Metadata = {
  metadataBase: new URL(TO_URL),
  title: { default: "티오(TO) · 크리에이터 공동구매 제품 · 대범한사람들", template: "%s · 티오(TO)" },
  description: "크리에이터가 공동구매로 소개할 제품을 찾는 서비스, 티오(TO)입니다. 이번 주 추천 제품과 핫딜, 전체 공동구매 제품을 보고 바로 신청할 수 있습니다.",
  openGraph: {
    siteName: "티오(TO) · 대범한사람들",
    locale: "ko_KR",
    type: "website",
    url: TO_URL,
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#111111" };

export default function ToSiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="to-body">
        {children}
        <MailSourceCapture />
        <Analytics />
      </body>
    </html>
  );
}
