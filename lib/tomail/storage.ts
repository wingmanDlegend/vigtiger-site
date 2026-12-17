import "server-only";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { cfg } from "@/lib/admin/db";

// TO 제안 메일 대표 이미지 직접 올리기 → Supabase 'partners' 버킷 tomail/ (공개 읽기)
// 메일에서 잘 보이도록 가로 1120px 이하 JPG로 바꿔서 저장합니다.
export const MAX_MAIL_IMAGE_BYTES = 3 * 1024 * 1024;

export async function uploadMailImage(file: File): Promise<string> {
  if (!(file instanceof File) || file.size === 0) throw new Error("이미지 파일을 골라 주세요.");
  if (file.size > MAX_MAIL_IMAGE_BYTES) throw new Error("이미지는 3MB 이하로 올려 주세요.");
  const input = Buffer.from(await file.arrayBuffer());
  let out: Buffer;
  try {
    const meta = await sharp(input).metadata();
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) throw new Error();
    out = await sharp(input).rotate().resize({ width: 1120, withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  } catch {
    throw new Error("JPG, PNG, WEBP 이미지만 올릴 수 있어요.");
  }
  const { url, headers } = cfg();
  const path = `tomail/${new Date().toISOString().slice(0, 7)}/${randomBytes(12).toString("hex")}.jpg`;
  const res = await fetch(`${url}/storage/v1/object/partners/${path}`, {
    method: "POST",
    headers: { apikey: headers.apikey, Authorization: headers.Authorization, "Content-Type": "image/jpeg", "Cache-Control": "31536000", "x-upsert": "false" },
    body: new Uint8Array(out),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`이미지 업로드 실패 (${res.status})`);
  return `${url}/storage/v1/object/public/partners/${path}`;
}
