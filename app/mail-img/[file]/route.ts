import sharp from "sharp";
import { cfg, isUuid } from "@/lib/admin/db";

// 메일용 제품 사진: /mail-img/<제품 id>.jpg
// 티오 제품 사진은 webp라 일부 메일(Outlook 등)에서 안 보일 수 있어, 메일에서는 흰 바탕 정사각 JPG로 바꿔서 씁니다.
export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const id = file.replace(/\.jpe?g$/i, "");
  if (!isUuid(id)) return new Response("not found", { status: 404 });
  try {
    const { url, headers } = cfg();
    const r = await fetch(`${url}/rest/v1/to_products?id=eq.${id}&select=image_url&limit=1`, { headers, next: { revalidate: 3600 } });
    const rows: { image_url: string | null }[] = r.ok ? await r.json() : [];
    const src = rows[0]?.image_url;
    if (!src) return new Response("not found", { status: 404 });
    const abs = /^https:\/\//.test(src) ? src : src.startsWith("/") ? new URL(src, req.url).toString() : null;
    if (!abs) return new Response("not found", { status: 404 });
    const img = await fetch(abs, { next: { revalidate: 86400 } });
    if (!img.ok) return new Response("not found", { status: 404 });
    const out = await sharp(Buffer.from(await img.arrayBuffer()))
      .resize(240, 240, { fit: "contain", background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();
    return new Response(new Uint8Array(out), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      },
    });
  } catch {
    return new Response("error", { status: 500 });
  }
}
