import { strToU8, unzipSync, zipSync } from "fflate";
import { MAX_PAGES, MAX_TOTAL_BYTES, PACK_EXT, fileExt, type Pack } from "./types";

// 큰 제안서를 담당자 브라우저에서 줄이기 — 원본(수백 MB)은 올리지 않고, 분석에 필요한 글과 그림만 올림
// - PDF: 쪽마다 그림(JPEG)과 글, 제품 사진으로 보이는 부분을 묶음 파일로
// - PPT·엑셀·워드: 글은 그대로, 안에 든 사진만 작게 (영상·글꼴은 뺌)
// - 사진: 긴 변 2000px

export type Sent = { name: string; size: number; body: Blob; packed: boolean };
export type Step = { file: string; now: number; all: number; unit: string };
/** 화면에 그대로 보여 줄 문제 */
export class ShrinkError extends Error {}

const PAGE_BUDGET = 13 * 1024 * 1024;
const PIC_BUDGET = 7 * 1024 * 1024;
const MAX_PICS = 90;
const LONG = 2200; // 사진을 잘라 낼 만큼 크게 그림

const canvasOf = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
const toJpeg = (c: HTMLCanvasElement, q: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("jpeg"))), "image/jpeg", q));
const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

/** 그림의 한 부분을 긴 변 max 이하 JPEG로. limit(바이트)를 넘으면 더 줄임 */
async function jpegOf(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, max: number, limit: number) {
  let long = max;
  let q = 0.82;
  for (let i = 0; ; i++) {
    const k = Math.min(1, long / Math.max(sw, sh));
    const c = canvasOf(sw * k, sh * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const b = await toJpeg(c, q);
    c.width = 0;
    if (b.size <= limit || i >= 4) return bytes(b);
    q = Math.max(0.5, q - 0.12);
    long = Math.round(long * 0.86);
  }
}

type PdfJs = typeof import("pdfjs-dist");
let lib: Promise<PdfJs> | null = null;
const pdfjs = () =>
  (lib ??= (async () => {
    const at = new URL("/pdfjs/pdf.min.mjs", location.origin).href;
    const m = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ at)) as PdfJs;
    m.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
    return m;
  })().catch((e) => { lib = null; throw e; }));

/** 파일 전체를 메모리에 올리지 않고 필요한 부분만 읽음 */
async function openPdf(file: File) {
  const m = await pdfjs();
  class Range extends m.PDFDataRangeTransport {
    requestDataRange(begin: number, end: number) {
      file.slice(begin, end).arrayBuffer().then((b) => this.onDataRange(begin, new Uint8Array(b)), () => this.abort());
    }
  }
  const task = m.getDocument({
    range: new Range(file.size, null),
    rangeChunkSize: 1024 * 1024,
    disableAutoFetch: true,
    disableStream: true,
    cMapUrl: "/pdfjs/cmaps/",
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
  });
  try {
    return { task, pdf: await task.promise };
  } catch (e) {
    await task.destroy().catch(() => null);
    if (e instanceof Error && e.name === "PasswordException") throw new ShrinkError(`'${file.name}'에 암호가 걸려 있어요. 암호를 풀고 올려 주세요.`);
    throw new ShrinkError(`'${file.name}'을(를) 열지 못했어요. PDF로 다시 저장해 올려 주세요.`);
  }
}

type Rect = { x: number; y: number; w: number; h: number };
/** 쪽에 놓인 그림 자리 중 제품 사진으로 볼 만한 것 (쪽 전체 배경, 아이콘, 겹친 것 제외) */
function pictureRects(co: ArrayLike<number> | null | undefined, W: number, H: number) {
  const out: Rect[] = [];
  for (let i = 0; co && i + 5 < co.length; i += 6) {
    const xs = [co[i], co[i + 2], co[i + 4], co[i + 2] + co[i + 4] - co[i]].map((v) => Math.min(1, Math.max(0, v)));
    const ys = [co[i + 1], co[i + 3], co[i + 5], co[i + 3] + co[i + 5] - co[i + 1]].map((v) => Math.min(1, Math.max(0, v)));
    const r = { x: Math.min(...xs) * W, y: Math.min(...ys) * H, w: 0, h: 0 };
    r.w = Math.max(...xs) * W - r.x;
    r.h = Math.max(...ys) * H - r.y;
    if (!(Math.min(r.w, r.h) >= 120) || (r.w > W * 0.8 && r.h > H * 0.6) || Math.max(r.w / r.h, r.h / r.w) > 6) continue;
    const same = out.some((o) => {
      const iw = Math.min(o.x + o.w, r.x + r.w) - Math.max(o.x, r.x);
      const ih = Math.min(o.y + o.h, r.y + r.h) - Math.max(o.y, r.y);
      return iw > 0 && ih > 0 && (iw * ih) / (o.w * o.h + r.w * r.h - iw * ih) > 0.7;
    });
    if (!same) out.push(r);
  }
  return out.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 8);
}
/** 아주 작게 줄인 모양 — 한 색이면 null, 쪽마다 되풀이되는 로고 거르기에도 씀 */
function looks(c: HTMLCanvasElement, r: Rect) {
  const t = canvasOf(8, 8);
  const g = t.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  g.drawImage(c, r.x, r.y, r.w, r.h, 0, 0, 8, 8);
  const d = g.getImageData(0, 0, 8, 8).data;
  let min = 255;
  let max = 0;
  let key = "";
  for (let i = 0; i < d.length; i += 4) {
    const v = (d[i] + d[i + 1] + d[i + 2]) / 3;
    min = Math.min(min, v);
    max = Math.max(max, v);
    key += Math.round(v / 24).toString(36);
  }
  return max - min < 10 ? null : key;
}

async function packPdf(file: File, open: Awaited<ReturnType<typeof openPdf>>, share: number, step: (s: Step) => void): Promise<Sent> {
  const { task, pdf } = open;
  const files: Record<string, Uint8Array> = {};
  const pack: Pack = { pages: [], pictures: [], total: pdf.numPages };
  const all = Math.min(pdf.numPages, MAX_PAGES);
  const seen = new Set<string>();
  const perPage = Math.min(400_000, Math.floor((PAGE_BUDGET * share) / all));
  const maxPics = Math.max(10, Math.floor(MAX_PICS * share));
  const picsPerPage = Math.max(2, Math.min(8, Math.floor((maxPics * 2) / all)));
  try {
    for (let n = 1; n <= all; n++) {
      step({ file: file.name, now: n, all, unit: "쪽" });
      try {
        const page = await pdf.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: LONG / Math.max(base.width, base.height) });
        const c = canvasOf(viewport.width, viewport.height);
        const tc = await page.getTextContent().catch(() => null);
        // intent print: 다른 탭을 보고 있어도 멈추지 않음
        await page.render({ canvas: c, viewport, intent: "print", background: "#fff", recordImages: true } as Parameters<typeof page.render>[0]).promise;
        files[`p${n}.jpg`] = await jpegOf(c, 0, 0, c.width, c.height, 1500, perPage);
        const text = (tc?.items ?? []).map((t) => ("str" in t ? t.str + (t.hasEOL ? "\n" : " ") : "")).join("").replace(/[ \t]+/g, " ").trim();
        pack.pages.push({ n, text: text.slice(0, 4000), img: `p${n}.jpg` });
        let here = 0;
        for (const r of pictureRects((page as unknown as { imageCoordinates?: ArrayLike<number> }).imageCoordinates, c.width, c.height)) {
          if (pack.pictures.length >= maxPics || here >= picsPerPage) break;
          const k = looks(c, r);
          if (!k || seen.has(k)) continue;
          seen.add(k);
          const f = `m${pack.pictures.length + 1}.jpg`;
          files[f] = await jpegOf(c, r.x, r.y, r.w, r.h, 1200, Math.floor(PIC_BUDGET / MAX_PICS) * 2);
          pack.pictures.push({ page: n, top: Math.round((r.y / c.height) * 100), file: f });
          here++;
        }
        c.width = 0;
        page.cleanup();
      } catch (e) {
        console.error("[proposal] 쪽 건너뜀", n, e); // 한 쪽이 깨져도 나머지는 계속
      }
    }
  } finally {
    await task.destroy().catch(() => null);
  }
  if (!pack.pages.length) throw new ShrinkError(`'${file.name}'의 내용을 읽지 못했어요. PDF로 다시 저장해 올려 주세요.`);
  files["manifest.json"] = strToU8(JSON.stringify(pack));
  return { name: file.name, size: file.size, body: new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>]), packed: true };
}

const IMG = /\/media\/[^/]+\.(png|jpe?g|webp|gif)$/i;
async function slimOffice(file: File, share: number, step: (s: Step) => void): Promise<Sent> {
  let src: Uint8Array;
  let out: Record<string, Uint8Array>;
  const media: string[] = [];
  let total = 0;
  try {
    src = new Uint8Array(await file.arrayBuffer());
    out = unzipSync(src, {
      filter: (f) => {
        if (IMG.test(f.name) && f.originalSize < 200 * 1024 * 1024) media.push(f.name);
        if (!/\.(xml|rels)$/i.test(f.name) || f.originalSize > 60 * 1024 * 1024) return false;
        total += f.originalSize;
        if (total > 150 * 1024 * 1024) throw new ShrinkError(`'${file.name}' 안의 글이 너무 많아요. 필요한 부분만 저장해 올려 주세요.`);
        return true;
      },
    });
  } catch (e) {
    if (e instanceof ShrinkError) throw e;
    throw new ShrinkError(`'${file.name}'을(를) 열지 못했어요. 암호가 걸려 있지 않은지 확인하거나 PDF로 저장해 올려 주세요.`);
  }
  const limit = Math.min(500_000, Math.floor(((PAGE_BUDGET + PIC_BUDGET) * share) / Math.max(1, media.length)));
  for (const [i, name] of media.entries()) {
    step({ file: file.name, now: i + 1, all: media.length, unit: "번째 사진" });
    try {
      const raw = unzipSync(src, { filter: (f) => f.name === name })[name];
      if (raw.length <= Math.min(limit, 150_000)) { out[name] = raw; continue; }
      const bmp = await createImageBitmap(new Blob([raw as Uint8Array<ArrayBuffer>]));
      out[name] = await jpegOf(bmp, 0, 0, bmp.width, bmp.height, 1600, limit); // 이름은 그대로 두고 내용만 JPEG (형식은 내용으로 판단함)
      bmp.close();
    } catch (e) {
      console.error("[proposal] 사진 건너뜀", name, e);
    }
  }
  return { name: file.name, size: file.size, body: new Blob([zipSync(out, { level: 6 }) as Uint8Array<ArrayBuffer>]), packed: false };
}

async function slimPhoto(file: File): Promise<Sent> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const b = await jpegOf(bmp, 0, 0, bmp.width, bmp.height, 2000, 1_500_000);
    bmp.close();
    return { name: file.name, size: file.size, body: new Blob([b as Uint8Array<ArrayBuffer>]), packed: false };
  } catch {
    throw new ShrinkError(`'${file.name}' 사진을 열지 못했어요. JPG나 PNG로 저장해 올려 주세요.`);
  }
}

/** 합쳐서 20MB가 넘거나 쪽이 많은 PDF는 줄이고, 아니면 그대로 */
export async function shrinkFiles(files: File[], step: (s: Step) => void): Promise<Sent[]> {
  const big = files.reduce((n, f) => n + f.size, 0) > MAX_TOTAL_BYTES;
  const share = 1 / Math.max(1, files.filter((f) => !/^(jpe?g|png|webp)$/.test(fileExt(f.name))).length);
  const out: Sent[] = [];
  for (const f of files) {
    const ext = fileExt(f.name);
    const same: Sent = { name: f.name, size: f.size, body: f, packed: false };
    if (ext === "pdf") {
      let open: Awaited<ReturnType<typeof openPdf>>;
      try {
        open = await openPdf(f);
      } catch (e) {
        if (big || (e instanceof ShrinkError && /암호/.test(e.message))) throw e instanceof ShrinkError ? e : new ShrinkError("큰 파일을 줄이지 못했어요. 크롬이나 엣지 최신 버전에서 다시 해 주세요.");
        out.push(same); // 작은 파일은 원본 그대로 분석
        continue;
      }
      if (big || open.pdf.numPages > 50) out.push(await packPdf(f, open, share, step));
      else {
        await open.task.destroy().catch(() => null);
        out.push(same);
      }
    } else if (!big) out.push(same);
    else if (["xlsx", "pptx", "docx"].includes(ext)) out.push(await slimOffice(f, share, step));
    else out.push(await slimPhoto(f));
  }
  return out;
}
export const sentExt = (s: Pick<Sent, "name" | "packed">) => (s.packed ? PACK_EXT : fileExt(s.name));
