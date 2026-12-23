import { redirect } from "next/navigation";

// 수정안 목록은 승인 대기 화면에 함께 있음
export default function UpdatesPage() {
  redirect("/to/review?tab=edit");
}
