"use server";

import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { stibeeEnvState, stibeePing } from "@/lib/topick/stibee";

/** 스티비 연결 확인 — 주소록을 한 명만 읽어 보고, 안 되면 무엇을 고치면 되는지 알려 줌 */
export async function stibeeTestAction(): Promise<{ ok: boolean; message: string }> {
  if (!(await isAuthed())) redirect("/login");
  const env = stibeeEnvState();
  if (env.key === "missing" || env.list !== "ok") {
    const why = [
      env.key === "missing" ? "STIBEE_API_KEY가 없어요" : "",
      env.list === "missing" ? "STIBEE_LIST_ID가 없어요" : env.list === "invalid" ? "STIBEE_LIST_ID가 숫자가 아니에요 (주소록 화면 주소의 lists/ 뒤 숫자)" : "",
    ].filter(Boolean);
    return { ok: false, message: `${why.join(", ")}. 버셀에서 이름이 정확한지, Production 환경에 체크했는지 확인하고 다시 배포해 주세요.` };
  }
  const r = await stibeePing();
  if (r.ok) return { ok: true, message: "스티비 주소록에 연결됐어요." };
  const code = r.code;
  if (code === "Errors.Authorization.NoToken" || code === "HTTP401" || code === "HTTP403")
    return { ok: false, message: "스티비가 API 키를 받지 않았어요. 2025년 1월 21일 이후 새로 만든 키인지, 앞뒤 빈칸 없이 넣었는지 확인해 주세요." };
  if (code === "Errors.Authorization.PermissionDenied")
    return { ok: false, message: "이 API 키로는 그 주소록을 쓸 수 없어요. STIBEE_LIST_ID가 같은 워크스페이스의 티오픽 주소록 번호인지 확인해 주세요." };
  if (code === "HTTP404") return { ok: false, message: "주소록을 찾지 못했어요. STIBEE_LIST_ID(주소록 번호)를 확인해 주세요." };
  if (code === "Errors.Authorization.TooManyRequest") return { ok: false, message: "스티비 요청 한도에 걸렸어요. 1분 뒤 다시 눌러 주세요." };
  if (code === "Network") return { ok: false, message: "스티비 서버에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요." };
  return { ok: false, message: r.message };
}
