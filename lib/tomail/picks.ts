import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { cfg } from "@/lib/admin/db";
import { clearPromo, logEvent, patchProduct } from "@/lib/partners/db";
import { TO_SITE_TAG } from "@/lib/tosite/data";
import { patchMail, type ToMail } from "./db";

// TO 제안 메일을 보내면 그 회차 제품으로 to.vigtiger.com '이번 주 추천'을 교체합니다.
// - 지금 추천 중인 제품은 모두 내리고, 메일에 나온 순서대로 추천에 올림
// - 지금 티오에 보이지 않는(승인 전·숨김) 제품은 건너뜀
// - 핫딜은 그대로 둠

export async function currentPickCount(): Promise<number> {
  try {
    const { url, headers } = cfg();
    const res = await fetch(`${url}/rest/v1/to_products?pick_week=is.true&select=id`, {
      method: "HEAD",
      headers: { ...headers, Prefer: "count=exact", Range: "0-0", "Range-Unit": "items" },
      cache: "no-store",
    });
    return Number(res.headers.get("content-range")?.split("/")[1] ?? 0) || 0;
  } catch {
    return 0;
  }
}

export async function applyMailPicks(mail: Pick<ToMail, "id" | "send_date" | "doc">, actor: { actor_id: string | null; actor_label: string }) {
  const ids = [...new Set((mail.doc?.sections ?? []).flatMap((s) => (s.items ?? []).map((i) => i.productId)))];
  if (ids.length === 0) throw new Error("이 회차에 제품이 없어 추천을 바꿀 수 없어요.");
  const { url, headers } = cfg();
  const res = await fetch(`${url}/rest/v1/to_products?id=in.(${ids.join(",")})&status=eq.approved&to_visible=is.true&select=id,brand_id`, {
    headers,
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`제품 확인 실패 (${res.status})`);
  const live = new Set(((await res.json()) as { id: string }[]).map((r) => r.id));
  const order = ids.filter((id) => live.has(id));
  if (order.length === 0) throw new Error("이 회차 제품이 지금 티오에 하나도 보이지 않아 추천을 바꾸지 않았어요.");

  const removed = await clearPromo("pick");
  for (let i = 0; i < order.length; i++) await patchProduct(order[i], { pick_week: true, pick_sort: i + 1 });
  await patchMail(mail.id, { picks_applied_at: new Date().toISOString() });
  await logEvent({ ...actor, action: "promo_pick_from_mail", brand_id: null, product_id: null, detail: { send_date: mail.send_date, count: order.length, removed, skipped: ids.length - order.length } });

  revalidateTag(TO_SITE_TAG, { expire: 0 });
  revalidatePath("/admin/to/promo");
  revalidatePath("/ko"); // vigtiger.com 홈의 '이번 주 추천'
  return { applied: order.length, removed, skipped: ids.length - order.length };
}
