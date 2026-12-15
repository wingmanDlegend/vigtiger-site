import type { Metadata, Viewport } from "next";
import "../fonts.css";
import "./admin.css";
import "@/components/partners/partners.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://admin.vigtiger.com"),
  title: { default: "업무 관리 — 대범한사람들", template: "%s · 업무 관리" },
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="a-body">{children}</body>
    </html>
  );
}
