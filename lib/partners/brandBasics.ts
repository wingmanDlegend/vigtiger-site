import { CATEGORIES } from "./model";

// 브랜드 기본 정보(이름·코드·분류·순서·노출) 검사 — 관리자 브랜드 저장·제휴 신청에서 브랜드 만들기에서 함께 씀
export function cleanBrandBasics(raw: Record<string, unknown>) {
  const errors: string[] = [];
  const name_ko = String(raw.name_ko ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  const code = String(raw.code ?? "").trim().toUpperCase();
  const category = String(raw.category ?? "");
  const sort = Number(raw.sort) || 0;
  const active = raw.active === true || raw.active === "true";
  if (!name_ko) errors.push("브랜드 이름을 입력해 주세요.");
  if (!/^[A-Z0-9]{1,8}$/.test(code)) errors.push("브랜드 코드는 영문 대문자·숫자 1~8자예요. (일련번호 앞부분, 예: OA)");
  if (!CATEGORIES.some((c) => c.key === category)) errors.push("분류를 골라 주세요.");
  return { value: { name_ko, code, category, sort, active }, errors };
}
