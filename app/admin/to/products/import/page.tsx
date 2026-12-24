import type { Metadata } from "next";
import ImportHome from "@/app/admin/to/updates/import/Home";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
export const metadata: Metadata = { title: "상품 제안서 AI 분석" };

export default function Page({ searchParams }: { searchParams: Promise<{ saved?: string; brand?: string }> }) {
  return <ImportHome from="products" searchParams={searchParams} />;
}
