/** 어느 메뉴에서 들어왔는지 — review: 승인 대기에 올림, products: 승인 없이 바로 반영 */
export type ImportFrom = "review" | "products";
export const IMPORT_FROM = {
  review: { nav: "to-review", menu: "승인 대기", base: "/to/updates/import", done: "/to/review" },
  products: { nav: "to-products", menu: "제품 관리", base: "/to/products/import", done: "/to/products" },
} as const;
