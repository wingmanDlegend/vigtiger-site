import "server-only";
import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import sharp from "sharp";
import { extractImages, getDocumentProxy } from "unpdf";
import type { ContentBlock } from "@/lib/tomail/ai";
import { MAX_PAGES, PACK_EXT, PART_PAGES, fileExt, type Pack } from "./types";

// 제안서 파일 → AI에게 줄 글·사진
// - PDF: 그대로 전달하고(AI가 글과 그림을 함께 읽음), 안에 든 사진은 따로 꺼내 쪽·높이와 함께 번호를 붙임
// - 엑셀·PPT·워드: 압축을 풀어 글을 꺼내고, 안에 든 사진은 위치(시트·행, 슬라이드)와 함께 번호를 붙임
// - 사진 파일: 제품 사진 후보로 번호를 붙임
// - 묶음(.pack): 큰 PDF를 브라우저에서 쪽 그림·글·사진으로 줄인 것 (shrink.ts)

/** 담당자가 고칠 수 있는 문제 — 화면에 그대로 보여 줌 */
export class FileError extends Error {}

export type Picture = { ref: string; where: string; bytes: Uint8Array };
export type ReadResult = { /** 모든 부분에 함께 주는 자료 */ common: ContentBlock[]; /** 긴 PDF를 나눈 부분 */ parts: { label: string; blocks: ContentBlock[] }[]; note: string; pictures: Picture[]; text: string; /** 글자로 다 읽은 자료인지 (값 대조 가능) */ textOnly: boolean };

const MAX_PICTURES = 40;
const PART_PICTURES = 30;
const MAX_PDF_PAGES = 40;
const MAX_TEXT = 150_000;
const dec = new TextDecoder();
const unxml = (s: string) =>
  s.replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ""; })
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const attr = (tag: string, name: string) => unxml(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? "");
const texts = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => unxml(m[1])).join("");

type Zip = Record<string, Uint8Array>;
function unzip(bytes: Uint8Array): Zip {
  let total = 0;
  let n = 0;
  try {
    return unzipSync(bytes, {
      filter: (f) => {
        if (!/\.(xml|rels|png|jpe?g|webp|gif)$/i.test(f.name)) return false;
        total += f.originalSize;
        if (++n > 4000 || total > 200 * 1024 * 1024) throw new FileError("파일 안의 내용이 너무 커요. 필요한 부분만 PDF로 저장해 올려 주세요.");
        return true;
      },
    });
  } catch (e) {
    if (e instanceof FileError) throw e;
    throw new FileError("파일을 열지 못했어요. 암호가 걸려 있지 않은지 확인하거나 PDF로 저장해 올려 주세요.");
  }
}
const xml = (z: Zip, p: string) => (z[p] ? dec.decode(z[p]) : "");
/** a/b/c.xml 의 관계 파일 → {rId: 실제 경로} */
function rels(z: Zip, part: string) {
  const i = part.lastIndexOf("/");
  const dir = part.slice(0, i);
  const out = new Map<string, string>();
  for (const m of xml(z, `${dir}/_rels/${part.slice(i + 1)}.rels`).matchAll(/<Relationship\s[^>]*>/g)) {
    if (attr(m[0], "TargetMode") === "External") continue;
    const t = attr(m[0], "Target");
    const seg = t.startsWith("/") ? [] : dir.split("/");
    for (const s of t.split("/")) if (s === "..") seg.pop(); else if (s && s !== ".") seg.push(s);
    out.set(attr(m[0], "Id"), seg.join("/"));
  }
  return out;
}
type Found = { path: string; where: string; order: number; /** 글이 거의 없는 슬라이드 — 그림 속 글자를 읽어야 함 */ big?: boolean };
type Cand = { bytes: Uint8Array; where: string; order: number; big?: boolean; part?: number };

function readXlsx(z: Zip) {
  const wb = xml(z, "xl/workbook.xml");
  if (!wb) throw new FileError("엑셀 파일을 읽지 못했어요. .xlsx로 다시 저장해 올려 주세요.");
  const wbRels = rels(z, "xl/workbook.xml");
  const shared = [...xml(z, "xl/sharedStrings.xml").matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, ""), "t"));
  const out: string[] = [];
  const found: Found[] = [];
  for (const m of wb.matchAll(/<sheet\s[^>]*>/g)) {
    if (/hidden/i.test(attr(m[0], "state"))) continue; // 숨긴 시트는 읽지 않음
    const name = attr(m[0], "name");
    const part = wbRels.get(attr(m[0], "r:id"));
    if (!part) continue;
    const sx = xml(z, part);
    const lines: string[] = [];
    for (const r of sx.matchAll(/<row\s([^>]*)>([\s\S]*?)<\/row>/g)) {
      const cells: string[] = [];
      for (const c of r[2].matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const a = ` ${c[1]}`;
        const t = attr(a, "t");
        const raw = /<v[^>]*>([\s\S]*?)<\/v>/.exec(c[2] ?? "")?.[1] ?? "";
        const v = (t === "s" ? shared[Number(raw)] ?? "" : t === "inlineStr" ? texts(c[2] ?? "", "t") : t === "e" ? "" : unxml(raw)).trim();
        if (v) cells.push(`${attr(a, "r")}=${v.replace(/\s*\n\s*/g, " / ")}`);
      }
      if (cells.length) lines.push(cells.join(" | "));
    }
    if (lines.length) out.push(`[시트 "${name}"]\n${lines.join("\n")}`);
    for (const d of rels(z, part).values()) {
      if (!/drawings\/drawing\d+\.xml$/.test(d)) continue;
      const dr = rels(z, d);
      for (const a of xml(z, d).matchAll(/<xdr:(?:twoCellAnchor|oneCellAnchor)[\s\S]*?<\/xdr:(?:twoCellAnchor|oneCellAnchor)>/g)) {
        const row = Number(/<xdr:row>(\d+)<\/xdr:row>/.exec(a[0])?.[1] ?? 0) + 1;
        for (const b of a[0].matchAll(/r:embed="([^"]+)"/g)) {
          const path = dr.get(b[1]);
          if (path) found.push({ path, where: `시트 "${name}" ${row}행 근처`, order: row });
        }
      }
    }
  }
  return { text: out.join("\n\n"), found, media: "xl/media/", unknown: "엑셀 셀 안 (위치 모름)" };
}

function readPptx(z: Zip) {
  const slides = Object.keys(z).map((k) => /^ppt\/slides\/slide(\d+)\.xml$/.exec(k)).filter((m) => m !== null).sort((a, b) => Number(a[1]) - Number(b[1]));
  if (!slides.length) throw new FileError("PPT 파일을 읽지 못했어요. PDF로 저장해 올려 주세요.");
  const out: string[] = [];
  const found: Found[] = [];
  for (const [part, no] of slides) {
    const sx = xml(z, part);
    const lines = [...sx.matchAll(/<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g)].map((p) => texts(p[1], "a:t").trim()).filter(Boolean);
    out.push(`[슬라이드 ${no}]\n${lines.join("\n")}`);
    const r = rels(z, part);
    for (const b of sx.matchAll(/r:embed="([^"]+)"/g)) {
      const path = r.get(b[1]);
      if (path) found.push({ path, where: `슬라이드 ${no}`, order: Number(no), big: lines.join("").length < 60 });
    }
  }
  return { text: out.join("\n\n"), found, media: null, unknown: "" };
}

function readDocx(z: Zip) {
  const dx = xml(z, "word/document.xml");
  if (!dx) throw new FileError("워드 파일을 읽지 못했어요. PDF로 저장해 올려 주세요.");
  const r = rels(z, "word/document.xml");
  const found: Found[] = [];
  const marked = dx.replace(/r:embed="([^"]+)"/g, (m, id) => {
    const path = r.get(id);
    if (path) found.push({ path, where: `문서 속 ${found.length + 1}번째 그림`, order: found.length });
    return m;
  });
  const text = marked
    .replace(/<w:(?:tab|br)\s*\/>/g, " ")
    .replace(/<\/w:tc>/g, " | ").replace(/<\/w:tr>|<\/w:p>/g, "\n")
    .replace(/<(?!\/?w:t[ >])[^>]+>/g, "").replace(/<[^>]+>/g, "");
  return { text: unxml(text).replace(/\n(?=\s*\|)/g, "").replace(/\n{3,}/g, "\n\n").trim(), found, media: null, unknown: "" };
}

/** 후보가 많으면 쪽·행마다 고르게, 큰 그림부터 */
function spread(list: Cand[], max: number) {
  if (list.length <= max) return list;
  const by = new Map<string, Cand[]>();
  for (const c of list) by.set(c.where, [...(by.get(c.where) ?? []), c]);
  const groups = [...by.values()].map((g) => g.sort((a, b) => b.bytes.length - a.bytes.length));
  const out: Cand[] = [];
  for (let i = 0; out.length < max && groups.some((g) => g[i]); i++) for (const g of groups) if (g[i] && out.length < max) out.push(g[i]);
  return out.sort((a, b) => a.order - b.order);
}

function readPack(name: string, b: Uint8Array) {
  let z: Zip;
  let m: Pack;
  try {
    let total = 0;
    z = unzipSync(b, { filter: (f) => { total += f.originalSize; if (total > 80 * 1024 * 1024) throw new Error("size"); return /^[a-z0-9]+\.(jpg|json)$/.test(f.name); } });
    m = JSON.parse(dec.decode(z["manifest.json"])) as Pack;
    if (!Array.isArray(m.pages) || !m.pages.length || !Array.isArray(m.pictures)) throw new Error("manifest");
  } catch {
    throw new FileError(`'${name}'을(를) 읽지 못했어요. 다시 올려 주세요.`);
  }
  return { z, pages: m.pages.slice(0, MAX_PAGES).filter((p) => z[String(p.img)]), pictures: m.pictures.filter((p) => z[String(p.file)]), total: Number(m.total) || m.pages.length };
}
const z = (k: ReturnType<typeof readPack>, f: string) => k.z[String(f)];
const jpeg = (b: Uint8Array): ContentBlock => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(b).toString("base64") } });

/** PDF 안의 사진 (글자를 그림으로 넣은 것·쪽 전체 그림은 뺌). 꺼내지 못해도 분석은 계속함 */
async function pdfPictures(name: string, bytes: Uint8Array) {
  const out: { bytes: Uint8Array; where: string; order: number }[] = [];
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    pdf = await getDocumentProxy(bytes.slice()); // 원본 배열은 AI에게도 보내므로 복사본 사용
    const until = Date.now() + 25_000;
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PDF_PAGES) && out.length < MAX_PICTURES && Date.now() < until; n++) {
      const view = (await pdf.getPage(n)).getViewport({ scale: 1 });
      for (const im of await extractImages(pdf, n)) {
        const { width: w, height: h, data: d } = im;
        if (Math.min(w, h) < 80 || w * h > 40_000_000 || d.length !== w * h * 4) continue;
        const b = im.bounds;
        if (b && b.width > view.width * 0.8 && b.height > view.height * 0.6) continue;
        // 보이는 점이 모두 한 색이면 사진이 아니라 글자·도형
        let first = -1;
        let flat = true;
        for (let i = 0; i < d.length && flat; i += 4) {
          if (d[i + 3] < 128) continue;
          const c = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
          if (first < 0) first = c;
          else if (c !== first) flat = false;
        }
        if (flat) continue;
        const top = b ? Math.max(0, Math.round((1 - (b.y + b.height) / view.height) * 100)) : null;
        out.push({ bytes: await sharp(d, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer(), where: `${name} · ${n}쪽${top === null ? "" : `, 위에서 ${top}% 높이`}`, order: n });
      }
    }
  } catch (e) {
    console.error("[proposal] PDF 사진", e);
  } finally {
    await pdf?.cleanup().catch(() => null);
  }
  return out;
}

const starts = (b: Uint8Array, ...sig: number[]) => sig.every((x, i) => b[i] === x);

export async function readFiles(files: { name: string; bytes: Uint8Array }[]): Promise<ReadResult> {
  const blocks: ContentBlock[] = [];
  const cands: Cand[] = [];
  const parts: ReadResult["parts"] = [];
  const notes: string[] = [];
  const all: string[] = [];
  let pdf = false;
  let photo = false;
  for (const f of files) {
    const ext = fileExt(f.name);
    const b = f.bytes;
    if (ext === PACK_EXT) {
      const label = f.name.replace(/\.pack$/, "");
      const k = readPack(label, b);
      pdf = true;
      if (k.total > k.pages.length) notes.push(`'${label}'은(는) ${k.total}쪽 중 앞 ${k.pages.length}쪽만 읽었어요. 나머지는 나눠서 올려 주세요.`);
      for (let i = 0; i < k.pages.length; i += PART_PAGES) {
        const some = k.pages.slice(i, i + PART_PAGES);
        const part = parts.length;
        const [from, to] = [some[0].n, some[some.length - 1].n];
        parts.push({ label: `${label} ${from}~${to}쪽`, blocks: some.flatMap((p) => [{ type: "text" as const, text: `[첨부 파일: ${label} · ${p.n}쪽]\n${String(p.text ?? "").slice(0, 4000)}` }, jpeg(z(k, p.img))]) });
        for (const x of k.pictures) if (x.page >= from && x.page <= to) cands.push({ bytes: z(k, x.file), where: `${label} · ${x.page}쪽, 위에서 ${Number(x.top) || 0}% 높이`, order: x.page, part });
      }
    } else if (ext === "pdf") {
      if (!dec.decode(b.slice(0, 1024)).includes("%PDF")) throw new FileError(`'${f.name}'은(는) PDF 파일이 아니에요.`);
      pdf = true;
      blocks.push({ type: "text", text: `[첨부 파일: ${f.name}]` }, { type: "document", source: { type: "base64", media_type: "application/pdf", data: Buffer.from(b).toString("base64") } });
      cands.push(...(await pdfPictures(f.name, b)));
    } else if (["xlsx", "pptx", "docx"].includes(ext)) {
      if (starts(b, 0xd0, 0xcf, 0x11, 0xe0)) throw new FileError(`'${f.name}'에 암호가 걸려 있거나 예전 형식이에요. 암호를 풀고 다시 저장하거나 PDF로 올려 주세요.`);
      if (!starts(b, 0x50, 0x4b)) throw new FileError(`'${f.name}'을(를) 열지 못했어요. PDF로 저장해 올려 주세요.`);
      const zip = unzip(b);
      const r = ext === "xlsx" ? readXlsx(zip) : ext === "pptx" ? readPptx(zip) : readDocx(zip);
      all.push(r.text);
      blocks.push({ type: "text", text: `[첨부 파일: ${f.name}]\n${r.text.slice(0, MAX_TEXT)}` });
      const seen = new Set(r.found.map((x) => x.path));
      if (r.media) for (const p of Object.keys(zip)) if (p.startsWith(r.media) && !seen.has(p)) r.found.push({ path: p, where: r.unknown, order: 9999 });
      for (const x of r.found) if (zip[x.path]) cands.push({ bytes: zip[x.path], where: `${f.name} · ${x.where}`, order: x.order, big: x.big });
    } else if (["jpg", "jpeg", "png", "webp"].includes(ext)) {
      photo = true;
      cands.push({ bytes: b, where: `첨부 사진 ${f.name}`, order: -1 });
    } else throw new FileError(`'${f.name}'은(는) 읽을 수 없는 형식이에요. PDF로 저장해 올려 주세요.`);
  }

  // 사진: 같은 그림·너무 작은 그림(아이콘)은 빼고, 위쪽 행·앞쪽 슬라이드부터
  const pictures: Picture[] = [];
  const hashes = new Set<string>();
  const uniq = cands.sort((a, b) => a.order - b.order).filter((c) => {
    const h = createHash("sha1").update(c.bytes).digest("hex");
    return hashes.has(h) ? false : (hashes.add(h), true);
  });
  const groups = [spread(uniq.filter((c) => c.part === undefined), parts.length ? 25 : MAX_PICTURES), ...parts.map((_, i) => spread(uniq.filter((c) => c.part === i), PART_PICTURES))];
  for (const [g, list] of groups.entries()) {
    const to = g === 0 ? blocks : parts[g - 1].blocks;
    for (const c of list) {
      try {
        const meta = await sharp(c.bytes, { limitInputPixels: 60_000_000 }).metadata();
        if (Math.min(meta.width ?? 0, meta.height ?? 0) < 80) continue;
        // 첨부 사진이나 글이 거의 없는 슬라이드는 그림 속 글자가 읽히게 크게
        const px = c.order < 0 || c.big ? 1568 : 512;
        const small = await sharp(c.bytes, { limitInputPixels: 60_000_000 }).rotate().flatten({ background: "#fff" }).resize(px, px, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
        const ref = `M${pictures.length + 1}`;
        pictures.push({ ref, where: c.where, bytes: c.bytes });
        to.push({ type: "text", text: `[사진 ${ref}: ${c.where}]` }, jpeg(small));
      } catch {
        // 읽을 수 없는 그림은 건너뜀
      }
    }
  }
  if (!pdf && !photo && !all.join("").trim() && !pictures.length) throw new FileError("파일에서 내용을 찾지 못했어요. 내용이 보이는 PDF로 저장해 올려 주세요.");
  return { common: blocks, parts, note: notes.join(" "), pictures, text: all.join("\n"), textOnly: !pdf && !photo };
}

/** 고른 사진을 제품 이미지로 다듬기 (흰 바탕, 긴 변 1200px 이하) */
export async function toProductImage(bytes: Uint8Array) {
  const b = await sharp(bytes, { limitInputPixels: 60_000_000 }).rotate().flatten({ background: "#fff" }).resize(1200, 1200, { fit: "inside", withoutEnlargement: true }).webp({ quality: 86 }).toBuffer();
  return new Uint8Array(b);
}
