import { cfg, isUuid } from "@/lib/admin/db";
import { composeHero } from "@/lib/tomail/hero";

// 회차 대표 이미지(자동): /mail-img/hero/<제품id>_<제품id>_….jpg (최대 4개)
// 제품 목록이 주소에 들어 있어 제품이 바뀌면 주소도 바뀝니다(옛 메일의 이미지는 그대로 유지).
export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const ids = file.replace(/\.jpe?g$/i, "").split("_").filter(Boolean).slice(0, 4);
  if (ids.length === 0 || !ids.every(isUuid)) return new Response("not found", { status: 404 });
  try {
    const { url, headers } = cfg();
    const r = await fetch(`${url}/rest/v1/to_products?id=in.(${ids.join(",")})&select=id,image_url`, { headers, next: { revalidate: 3600 } });
    const rows: { id: string; image_url: string | null }[] = r.ok ? await r.json() : [];
    const byId = new Map(rows.map((x) => [x.id, x.image_url]));
    const srcs = ids
      .map((id) => byId.get(id))
      .filter((s): s is string => !!s)
      .map((s) => (/^https:\/\//.test(s) ? s : new URL(s, req.url).toString()));
    if (srcs.length === 0) return new Response("not found", { status: 404 });
    const out = await composeHero(srcs);
    return new Response(new Uint8Array(out), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400" },
    });
  } catch {
    return new Response("error", { status: 500 });
  }
}
