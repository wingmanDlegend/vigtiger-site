import "server-only";
import sharp, { type OverlayOptions } from "sharp";

// 회차 대표 이미지(자동): 그 회차 제품 사진 3~4장을 흰 카드에 담아 한 장으로 만듭니다. 1120×560 JPG (메일에선 560px 폭)
const W = 1120;
const H = 560;
const BG = "#EEF2FB";

async function load(src: string): Promise<Buffer | null> {
  try {
    const r = await fetch(src, { next: { revalidate: 86400 } });
    if (!r.ok) return null;
    return Buffer.from(await r.arrayBuffer());
  } catch {
    return null;
  }
}

export async function composeHero(images: string[]): Promise<Buffer> {
  const srcs = images.slice(0, 4);
  const n = Math.max(srcs.length, 1);
  const card = n >= 4 ? 236 : n === 3 ? 304 : 330;
  const gap = n >= 4 ? 28 : 44;
  const total = n * card + (n - 1) * gap;
  const x0 = Math.round((W - total) / 2);
  const pos = srcs.map((_, i) => ({ x: x0 + i * (card + gap), y: Math.round((H - card) / 2) + (i % 2 === 0 ? -18 : 18) }));

  // 배경: 옅은 파랑 + 큰 원 두 개(장식) + 카드 그림자·흰 카드
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#1b2a55" flood-opacity="0.14"/></filter></defs>
    <rect width="${W}" height="${H}" fill="${BG}"/>
    <circle cx="${W - 90}" cy="70" r="150" fill="#DCE5FA"/>
    <circle cx="80" cy="${H - 40}" r="120" fill="#E3EAFB"/>
    ${pos.map((p) => `<rect x="${p.x}" y="${p.y}" width="${card}" height="${card}" rx="28" fill="#FFFFFF" filter="url(#s)"/>`).join("")}
  </svg>`;

  const inner = card - 36;
  const layers: OverlayOptions[] = [];
  const bufs = await Promise.all(srcs.map(load));
  for (let i = 0; i < srcs.length; i++) {
    const b = bufs[i];
    if (!b) continue;
    try {
      const img = await sharp(b).resize(inner, inner, { fit: "contain", background: "#ffffff" }).flatten({ background: "#ffffff" }).png().toBuffer();
      const mask = Buffer.from(`<svg width="${inner}" height="${inner}"><rect width="${inner}" height="${inner}" rx="18" fill="#fff"/></svg>`);
      const rounded = await sharp(img).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
      layers.push({ input: rounded, left: pos[i].x + 18, top: pos[i].y + 18 });
    } catch {
      /* 깨진 사진은 빈 카드로 둠 */
    }
  }
  return sharp(Buffer.from(svg)).composite(layers).flatten({ background: BG }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
}
