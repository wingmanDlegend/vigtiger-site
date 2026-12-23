import type { ProductDraft } from "../model";

// 상품 제안서 AI 분석 — 화면·서버 공용 타입과 한도
export const MAX_FILES = 5;
/** 그대로 올려 분석할 수 있는 크기. 넘으면 브라우저에서 줄여서(shrink.ts) 올림 */
export const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
/** 담당자가 고를 수 있는 원본 크기 (모두 합쳐) */
export const MAX_RAW_BYTES = 500 * 1024 * 1024;
/** 줄인 뒤 실제로 올리는 크기 */
export const MAX_SENT_BYTES = 60 * 1024 * 1024;
export const MAX_ONE_BYTES = 25 * 1024 * 1024;
/** 줄인 PDF: 쪽마다 그림과 글을 담은 묶음 파일 */
export const PACK_EXT = "pack";
export const MAX_PAGES = 120;
/** 긴 자료는 이만큼씩 나눠 동시에 분석 */
export const PART_PAGES = 40;
export type Pack = { pages: { n: number; text: string; img: string }[]; pictures: { page: number; top: number; file: string }[]; total: number };
export const ADMIN_DAILY_LIMIT = 100;
export const DAILY_LIMIT = 20;
/** 등록 요청 전인 분석 결과를 목록에 보여 주는 기간 */
export const KEEP_DAYS = 30;
export const FILE_EXTS = ["pdf", "xlsx", "pptx", "docx", "jpg", "jpeg", "png", "webp"];
export const ACCEPT = FILE_EXTS.map((e) => `.${e}`).join(",");
export const fileExt = (name: string) => name.toLowerCase().split(".").pop() ?? "";

export type UploadMeta = { name: string; /** 원본 크기 */ size: number; /** 실제로 올리는 크기 */ sent: number; packed: boolean };
export type Fail = { ok: false; message: string; errors?: string[] };
export type Prepared = { ok: true; id: string; urls: string[] } | Fail;
export type PickInput = { key: string; mode: "new" | "update"; values: Record<string, unknown> };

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
  files: { name: string; path: string; size: number; sent?: number }[];
  /** 직원이 관리 사이트에서 올린 것 (브랜드 화면에는 안 보임) */
  by_admin: boolean;
  result: ImportResult | null;
  error: string | null;
  created_count: number;
  created_at: string;
  updated_at: string;
};
