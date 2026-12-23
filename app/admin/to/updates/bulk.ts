/** 한 번에 처리할 요청 하나 — seen은 화면에서 본 때의 값 (그사이 바뀌었는지 확인) */
export type BulkTarget = { kind: "product" | "update" | "brand" | "visibility"; id: string; name: string; seen: string | null };
export type BulkRow = { id: string; target: BulkTarget; sort: "new" | "edit" | "del" | "brand"; /** 남은 확인할 점 */ open: number; /** 승인해도 바로 바뀌는 항목이 없음 */ stuck: boolean; /** 직원이 올린 것이라 바로 삭제 (브랜드가 보낸 요청은 사유와 함께 반려로 처리) */ removable: boolean };
