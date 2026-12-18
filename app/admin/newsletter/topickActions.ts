"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { adminDelete, adminRepush, adminUnsubscribe, syncWithStibee } from "@/lib/topick/service";

type Result = { ok: boolean; message: string };

async function guard() {
  if (!(await isAuthed())) redirect("/login");
}
const err = (e: unknown, f: string) => {
  console.error("[topick-admin]", e);
  return e instanceof Error ? e.message : f;
};
const done = (r: Result) => {
  revalidatePath("/admin/newsletter");
  return r;
};

export async function topickUnsubscribeAction(id: string): Promise<Result> {
  await guard();
  try {
    const s = await adminUnsubscribe(id);
    return done(
      s.stibee_error
        ? { ok: false, message: `여기서는 수신거부로 바꿨지만 스티비에 반영하지 못했어요. 스티비에서 직접 수신거부해 주세요. (${s.stibee_error})` }
        : { ok: true, message: "수신거부로 바꿨어요. 다음 티오픽부터 메일이 가지 않아요." },
    );
  } catch (e) {
    return { ok: false, message: err(e, "바꾸지 못했어요.") };
  }
}

export async function topickRepushAction(id: string): Promise<Result> {
  await guard();
  try {
    const s = await adminRepush(id);
    return done(s.stibee_error ? { ok: false, message: `스티비에 반영하지 못했어요. ${s.stibee_error}` } : { ok: true, message: "스티비에 반영했어요." });
  } catch (e) {
    return { ok: false, message: err(e, "반영하지 못했어요.") };
  }
}

export async function topickDeleteAction(id: string): Promise<Result> {
  await guard();
  try {
    await adminDelete(id);
    return done({ ok: true, message: "수신자 정보를 지웠어요." });
  } catch (e) {
    return { ok: false, message: err(e, "지우지 못했어요.") };
  }
}

export async function topickSyncAction(): Promise<Result> {
  await guard();
  try {
    const r = await syncWithStibee({ budgetMs: 200_000 });
    if (!r.ok) return done({ ok: false, message: `맞추지 못했어요. ${r.error}` });
    const parts = [`스티비 주소록 ${r.stibee}명을 확인했어요.`];
    if (r.imported) parts.push(`스티비에만 있던 ${r.imported}명을 가져왔어요.`);
    if (r.toLocalUnsub) parts.push(`스티비에서 수신거부한 ${r.toLocalUnsub}명을 수신거부로 바꿨어요.`);
    if (r.toLocalActive) parts.push(`스티비에서 다시 구독한 ${r.toLocalActive}명을 받는 중으로 바꿨어요.`);
    if (r.pushed) parts.push(`${r.pushed}명을 스티비에 반영했어요.`);
    if (r.pushFailed) parts.push(`${r.pushFailed}명은 스티비에 반영하지 못했어요.`);
    if (r.left) parts.push(`시간이 모자라 ${r.left}명이 남았어요. 한 번 더 눌러 주세요.`);
    if (parts.length === 1) parts.push("바뀐 것은 없어요.");
    return done({ ok: !r.pushFailed, message: parts.join(" ") });
  } catch (e) {
    return { ok: false, message: err(e, "맞추지 못했어요.") };
  }
}
