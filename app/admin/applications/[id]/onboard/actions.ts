"use server";

import { revalidatePath } from "next/cache";
import { getApplication, updateApplication, STATUSES, type Status } from "@/lib/admin/db";
import { actorOf, requireAdmin } from "@/lib/partners/auth";
import { cleanBrandBasics } from "@/lib/partners/brandBasics";
import { getBrand, insertBrand, listBrands, logEvent } from "@/lib/partners/db";
import { brandDuplicates, cleanBrandProfile, profileToRow } from "@/lib/partners/model";
import { createAccountAction } from "@/app/admin/to/actions";

// 상품 파트너 제휴 신청 1건 → 티오 브랜드 만들기(또는 기존 브랜드에 연결) + 담당자 계정 발급 + 신청 상태 정리를 한 번에
export type OnboardResult = {
  ok: boolean;
  message: string;
  errors?: string[];
  brandId?: string;
  brandName?: string;
  account?: { name: string; email: string; password: string } | null;
  accountError?: string;
};

export async function onboardAction(appId: string, raw: Record<string, unknown>): Promise<OnboardResult> {
  const s = await requireAdmin();
  const app = await getApplication(appId);
  if (!app || app.type !== "partner") return { ok: false, message: "상품 파트너 신청을 찾을 수 없어요." };
  if (app.partner_brand_id) return { ok: false, message: "이미 브랜드와 연결된 신청이에요. 연결된 브랜드 화면에서 이어서 관리해 주세요." };

  const mode = raw.mode === "existing" ? "existing" : "new";
  let brandId = "";
  let brandName = "";

  if (mode === "existing") {
    const b = await getBrand(String(raw.existing_id ?? ""));
    if (!b) return { ok: false, message: "연결할 브랜드를 찾을 수 없어요." };
    brandId = b.id;
    brandName = b.name_ko;
  } else {
    const a = cleanBrandBasics({ ...raw, sort: 9990 });
    const p = cleanBrandProfile({ ...raw, highlights: [], notice: "", hero_url: "" });
    const errors = [...a.errors, ...p.errors];
    if (errors.length) return { ok: false, message: "입력 내용을 확인해 주세요.", errors };
    const dup = brandDuplicates(await listBrands(), { name_ko: a.value.name_ko, name_en: p.value.name_en, code: a.value.code });
    if (dup.length) return { ok: false, message: "다른 브랜드와 겹치는 내용이 있어요. 확인 후 다시 입력해 주세요.", errors: dup };
    try {
      const nb = await insertBrand({ ...a.value, ...profileToRow(p.value), sort: 9990 });
      brandId = nb.id;
      brandName = nb.name_ko;
      await logEvent({ ...actorOf(s), action: "brand_created", brand_id: nb.id, product_id: null, detail: { name: nb.name_ko, code: nb.code, from: "partner_application" } });
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : "브랜드를 저장하지 못했어요." };
    }
  }

  // 담당자 계정 (선택) — 실패해도 브랜드는 만들어진 상태로 안내
  let account: OnboardResult["account"] = null;
  let accountError: string | undefined;
  if (raw.with_account === true || raw.with_account === "true") {
    const r = await createAccountAction({ role: "brand", brand_id: brandId, email: String(raw.acc_email ?? ""), name: String(raw.acc_name ?? ""), phone: String(raw.acc_phone ?? "") });
    if (r.ok && r.password) account = { name: String(raw.acc_name ?? "").trim(), email: String(raw.acc_email ?? "").trim().toLowerCase(), password: r.password };
    else accountError = r.message;
  }

  // 신청 정리: 브랜드 연결 + 상태 + 메모 한 줄
  const status = String(raw.status ?? "");
  const stamp = new Date().toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
  const line = `[${stamp}] 티오 브랜드 '${brandName}' ${mode === "existing" ? "연결" : "등록"}${account ? ` · 담당자 계정 발급(${account.email})` : ""}`;
  try {
    await updateApplication(app.id, {
      partner_brand_id: brandId,
      ...((STATUSES as readonly string[]).includes(status) ? { status: status as Status } : {}),
      admin_note: app.admin_note ? `${app.admin_note}\n${line}` : line,
    });
  } catch (e) {
    console.error("application link failed", e);
  }
  for (const p of [`/admin/applications/${app.id}`, "/admin/applications", "/admin/dashboard", "/admin/to/brands", `/admin/to/brands/${brandId}`]) revalidatePath(p);

  return {
    ok: true,
    message: mode === "existing" ? `'${brandName}' 브랜드에 연결했어요.` : `'${brandName}' 브랜드를 만들었어요.`,
    brandId,
    brandName,
    account,
    accountError,
  };
}
