import { redirect } from "next/navigation";

// 예전 주소 → 뉴스레터 › 수신자 관리 › 인사이트
export default function Old() {
  redirect("/newsletter?list=insight");
}
