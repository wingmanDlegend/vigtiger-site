import "server-only";
import { cfg } from "@/lib/admin/db";

// 제안서 원본 — 비공개 저장소 'proposals'에 잠깐 두고, 분석이 끝나면 지움
// 버셀 요청 크기 제한(4.5MB) 때문에 브라우저가 서명된 주소로 저장소에 바로 올림
const auth = () => {
  const { url, headers } = cfg();
  return { url, h: { apikey: headers.apikey, Authorization: headers.Authorization } };
};

export async function signUpload(path: string) {
  const { url, h } = auth();
  const r = await fetch(`${url}/storage/v1/object/upload/sign/proposals/${path}`, { method: "POST", headers: { ...h, "Content-Type": "application/json" }, body: "{}", cache: "no-store" });
  if (!r.ok) throw new Error(`제안서 저장소 연결 실패 (${r.status})`);
  const j = (await r.json()) as { url: string };
  return `${url}/storage/v1${j.url}`;
}
export async function download(path: string) {
  const { url, h } = auth();
  const r = await fetch(`${url}/storage/v1/object/proposals/${path}`, { headers: h, cache: "no-store" });
  if (!r.ok) return null;
  return new Uint8Array(await r.arrayBuffer());
}
export async function removeFiles(paths: string[]) {
  if (!paths.length) return;
  const { url, h } = auth();
  const r = await fetch(`${url}/storage/v1/object/proposals`, { method: "DELETE", headers: { ...h, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: paths }), cache: "no-store" }).catch(() => null);
  if (!r?.ok) console.error("[proposal] 원본 지우기 실패", r?.status, paths.length);
}
