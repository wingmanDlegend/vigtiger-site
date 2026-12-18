import InsightSubscribe from "@/components/InsightSubscribe";
import { subscribeTopickAction } from "@/app/tosite/topick/actions";
import { WWW_URL } from "@/lib/tosite/site";

// to.vigtiger.com 티오픽 메일 받기 칸 (홈·제품 리스트 아래)
export default function TopickSubscribe({ source }: { source: string }) {
  return (
    <InsightSubscribe
      source={source}
      onSubmit={subscribeTopickAction}
      copy={{
        title: "티오픽 메일로 추천 제품 받아 보기",
        body: "매월 2주차·4주차 화요일, 지금 써 보기 좋은 티오(TO) 제품을 골라 메일로 보내 드려요. 언제든 메일 아래 링크로 수신거부할 수 있어요.",
        consent: "[필수] 이메일 주소를 티오픽 메일(제품 추천·광고성 정보) 발송에만 쓰는 데 동의해요. 수신거부하면 30일 안에 지워요.",
        privacyHref: `${WWW_URL}/privacy`,
      }}
    />
  );
}
