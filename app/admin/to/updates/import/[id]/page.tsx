import type { Metadata } from "next";
import ImportResult from "../Result";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
export const metadata: Metadata = { title: "제안서 분석 결과" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ImportResult from="review" params={params} />;
}
