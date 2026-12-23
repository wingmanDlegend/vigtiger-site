import type { ProductDraft } from "../model";

// 상품 제안서 AI 분석 — 화면·서버 공용 타입과 한도
export const MAX_FILES = 5;
export const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
export const DAILY_LIMIT = 20;
/** 등록 요청 전인 분석 결과를 목록에 보여 주는 기간 */
export const KEEP_DAYS = 30;
export const FILE_EXTS = ["pdf", "xlsx", "pptx", "docx", "jpg", "jpeg", "png", "webp"];
export const ACCEPT = FILE_EXTS.map((e) => `.${e}`).join(",");
export const fileExt = (name: string) => name.toLowerCase().split(".").pop() ?? "";

export type ImportWarning = { text: string; field?: keyof ProductDraft };
export type ImportItem = {
  key: string;
  /** 제안서에서 뽑은 값 (새 제품으로 등록할 때) */
  fresh: ProductDraft;
  /** 이미 등록된 같은 제품 — merged는 지금 정보에 제안서 값을 얹은 것 */
  existing: { id: string; name: string; serial: string | null; before: ProductDraft; merged: ProductDraft } | null;
  warnings: ImportWarning[];
};
/** '저장하고 나중에 요청'으로 남겨 둔 화면 상태 */
export type ImportPick = { on: boolean; mode: "new" | "update"; values: { new: ProductDraft; update: ProductDraft } };
export type ImportSaved = { at: string; visible: boolean; picks: Record<string, ImportPick> };
export type ImportResult = { items: ImportItem[]; note: string; saved?: ImportSaved };
export type ProductImport = {
  id: string;
  brand_id: string;
  created_by: string | null;
  created_label: string | null;
  status: "uploading" | "analyzing" | "ready" | "submitted" | "failed" | "discarded";
  files: { name: string; path: string; size: number }[];
  result: ImportResult | null;
  error: string | null;
  created_count: number;
  created_at: string;
  updated_at: string;
};
