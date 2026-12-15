import { OG_IMAGES } from "@/lib/meta";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../fonts.css";
import "../globals.css";
import { LANGS, getDict, isLang } from "@/lib/dictionary";
import { SITE_URL } from "@/lib/site";
import Analytics from "@/components/Analytics";

// 지원하지 않는 언어 주소는 아래 레이아웃에서 notFound() 처리합니다.
// (dynamicParams=false 를 두면 하위의 인사이트 글 주소까지 막혀서 두지 않습니다)
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}


export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const t = getDict(lang);
  return {
    metadataBase: new URL(SITE_URL),
    title: t.meta.title,
    description: t.meta.description,
    alternates: {
      canonical: lang === "ko" ? "/" : "/en",
      languages: { ko: "/", en: "/en" },
    },
    openGraph: {
      title: t.meta.title,
      description: t.meta.description,
      siteName: lang === "ko" ? "대범한사람들" : "VIGTIGER",
      locale: lang === "ko" ? "ko_KR" : "en_US",
      type: "website",
      images: OG_IMAGES,
    },
    twitter: { card: "summary_large_image", images: OG_IMAGES },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#111111",
};

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <html lang={lang}>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
