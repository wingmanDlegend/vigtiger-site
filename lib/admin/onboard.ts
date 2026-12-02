import type { Application } from "./db";
import { FORMS } from "@/lib/forms";
import { brandKey, type CategoryKey, type PartnerBrand } from "@/lib/partners/model";

// 상품 파트너 신청 → 티오 브랜드·담당자 계정 초안 (관리자가 확인 후 저장)

/** 신청서의 '제품 카테고리' → 티오 분류 (가장 가까운 것, 관리자가 바꿀 수 있음) */
const CAT_MAP: Record<string, CategoryKey> = {
  food: "food",
  beauty: "health",
  fashion: "lifestyle",
  living: "kitchen",
  kids: "lifestyle",
  tech: "digital",
};

const STOP = /(korea|official|store|shop|mall|kr|co|inc|corp|www|smartstore|naver|coupang)/g;

/** 스토어 주소·영문 이름에서 브랜드 코드 후보 (영문 대문자·숫자 2~6자, 겹치면 숫자 붙임) */
export function suggestCode(app: Application, taken: Set<string>) {
  const d = app.details ?? {};
  const words: string[] = [];
  const url = String(d.storeUrl ?? "");
  try {
    if (url) {
      const u = new URL(url);
      const path = u.pathname.split("/").filter(Boolean)[0] ?? "";
      const host = u.hostname.replace(/^www\./, "").split(".")[0];
      for (const w of [path, host]) if (w) words.push(w);
    }
  } catch {
    /* 주소 형식이 아니면 건너뜀 */
  }
  words.push(String(d.brand ?? ""), String(app.company ?? ""));
  let base = "";
  for (const w of words) {
    const clean = w.toLowerCase().replace(/[^a-z0-9]/g, "").replace(STOP, "");
    if (clean.length >= 2) {
      base = clean.slice(0, 6).toUpperCase();
      break;
    }
  }
  if (!base) return "";
  if (!taken.has(base)) return base;
  for (let i = 2; i < 100; i++) {
    const c = `${base.slice(0, 7 - String(i).length)}${i}`;
    if (!taken.has(c)) return c;
  }
  return "";
}

/** 신청 내용으로 채운 초안 */
export function draftFromApplication(app: Application, brands: PartnerBrand[]) {
  const d = app.details ?? {};
  const def = FORMS.partner.fields;
  const optLabel = (key: string, v: string) => def.find((f) => f.key === key)?.options?.find((o) => o.value === v)?.label.ko ?? v;
  const channels = (Array.isArray(d.channels) ? d.channels : d.channels ? [d.channels] : []).filter((c) => c !== "none").map((c) => optLabel("channels", String(c)));
  const lines = [
    d.mainProduct ? `대표 상품: ${d.mainProduct}` : "",
    channels.length ? `판매 채널: ${channels.join(", ")}` : "",
    d.storeUrl ? `스토어: ${d.storeUrl}` : "",
  ].filter(Boolean);
  const name = String(d.brand ?? "").trim() || String(app.company ?? "").replace(/\(주\)|주식회사|㈜/g, "").trim();
  const taken = new Set(brands.map((b) => b.code.toUpperCase()));
  // 이름이 겹치는 기존 브랜드 (이미 만들어 둔 경우 연결만)
  const same = brands.find((b) => brandKey(b.name_ko) === brandKey(name) || (b.name_en && brandKey(b.name_en) === brandKey(name)));
  return {
    brand: {
      name_ko: name.slice(0, 60),
      name_en: "",
      code: suggestCode(app, taken),
      category: CAT_MAP[String(d.category ?? "")] ?? "",
      description: lines.join("\n"),
      // 티오 참여를 원하면 노출을 켜 두고, 상담 후 결정·입점만이면 꺼 둠 (제품이 승인돼야 실제로 보임)
      active: d.toJoin === "yes",
    },
    account: { name: app.name, email: app.email, phone: app.phone ?? "" },
    same: same ? { id: same.id, name: same.name_ko, code: same.code } : null,
    toJoin: d.toJoin ? optLabel("toJoin", String(d.toJoin)) : "",
    categoryLabel: d.category ? optLabel("category", String(d.category)) : "",
  };
}
