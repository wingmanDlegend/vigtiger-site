import { redirect } from "next/navigation";

// 예전 주소 → 콘텐츠 › 뉴스레터 수신자 › 인사이트
export default function Old() {
  redirect("/newsletter?list=insight");
}
