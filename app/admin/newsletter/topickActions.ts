"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminSession, isAuthed } from "@/lib/admin/auth";
import { addRecipients, adminDelete, adminRepush, adminUnsubscribe, parseRecipientLines, syncWithStibee, updateRecipient, type AddResult } from "@/lib/topick/service";

type Result = { ok: boolean; message: string };

async function guard() {
  if (!(await isAuthed())) redirect("/login");
  const s = await adminSession();
  return s ? `${s.name}${s.email ? ` (${s.email})` : ""}` : "관리자";
}
const err = (e: unknown, f: string) => {
  console.error("[topick-admin]", e);
  return e instanceof Error ? e.message : f;
};
const done = (r: Result) => {
  revalidatePath("/admin/newsletter");
  return r;
};

/** 스티비 주소록에 이미 있던 주소가 있으면 바로 맞춰서 스티비에서 수신거부한 주소를 걸러 냄 */
async function settle(r: AddResult) {
  if (!r.existed) return 0;
  const s = await syncWithStibee({ budgetMs: 60_000 }).catch(() => null);
  return s && s.ok ? s.toLocalUnsub : 0;
}

function addMessage(r: AddResult, invalidLines: string[] = [], unsubFound = 0): Result {
  const invalid = [...r.invalid, ...invalidLines];
  const parts: string[] = [];
  if (r.added) parts.push(`${r.added}명을 추가했어요.`);
  if (r.updated) parts.push(`이미 있던 ${r.updated}명은 비어 있던 정보만 채웠어요.`);
  if (r.skippedUnsub.length) parts.push(`수신거부한 ${r.skippedUnsub.length}명은 넣지 않았어요 (${r.skippedUnsub.slice(0, 3).join(", ")}${r.skippedUnsub.length > 3 ? " 외" : ""}).`);
  if (unsubFound) parts.push(`스티비에서 이미 수신거부한 ${unsubFound}명은 수신거부로 표시했어요 (메일이 가지 않아요).`);
  if (r.duplicated) parts.push(`목록 안에서 겹친 ${r.duplicated}줄은 한 번만 넣었어요.`);
  if (invalid.length) parts.push(`이메일 주소를 찾지 못한 ${invalid.length}줄은 건너뛰었어요 (${invalid.slice(0, 2).join(" / ")}${invalid.length > 2 ? " 외" : ""}).`);
  if (r.pushFailed) parts.push(`${r.pushFailed}명은 스티비에 반영하지 못했어요. 시스템 설정에서 확인할 수 있어요.`);
  if (r.left) parts.push(`스티비 반영이 ${r.left}명 남았어요. 새벽 자동 맞추기 때 이어서 반영돼요.`);
  if (!parts.length) parts.push("추가할 주소가 없어요.");
  return { ok: r.added + r.updated > 0 && !r.pushFailed, message: parts.join(" ") };
}

export async function topickAddOneAction(f: { email: string; channel: string; channelUrl: string; collectedFrom: string; memo: string }): Promise<Result> {
  const actor = await guard();
  try {
    const r = await addRecipients([{ email: f.email, channel: f.channel, channelUrl: f.channelUrl }], { collectedFrom: f.collectedFrom, memo: f.memo, actor, source: "admin" });
    if (r.invalid.length) return { ok: false, message: "이메일 주소를 확인해 주세요." };
    return done(addMessage(r, [], await settle(r)));
  } catch (e) {
    return { ok: false, message: err(e, "추가하지 못했어요.") };
  }
}

export async function topickAddBulkAction(f: { text: string; collectedFrom: string; memo: string }): Promise<Result> {
  const actor = await guard();
  try {
    const { rows, invalid } = parseRecipientLines(String(f.text ?? ""));
    if (!rows.length) return { ok: false, message: invalid.length ? "이메일 주소가 있는 줄을 찾지 못했어요. 한 줄에 한 명씩 넣어 주세요." : "붙여 넣은 내용이 없어요." };
    const r = await addRecipients(rows, { collectedFrom: f.collectedFrom, memo: f.memo, actor, source: "bulk" });
    return done(addMessage(r, invalid, await settle(r)));
  } catch (e) {
    return { ok: false, message: err(e, "추가하지 못했어요.") };
  }
}

export async function topickUpdateAction(id: string, f: { channel: string; channelUrl: string; collectedFrom: string; memo: string }): Promise<Result> {
  await guard();
  try {
    await updateRecipient(id, f);
    return done({ ok: true, message: "저장했어요." });
  } catch (e) {
    return { ok: false, message: err(e, "저장하지 못했어요.") };
  }
}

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
    return done({ ok: true, message: "지웠어요." });
  } catch (e) {
    return { ok: false, message: err(e, "지우지 못했어요.") };
  }
}

export async function topickSyncAction(): Promise<Result> {
  await guard();
  try {
    const r = await syncWithStibee({ budgetMs: 200_000 });
    if (!r.ok) return done({ ok: false, message: `맞추지 못했어요. ${r.error}` });
    const parts = [`스티비 주소록 ${r.stibee.toLocaleString("ko-KR")}명을 확인했어요.`];
    if (r.imported) parts.push(`스티비에만 있던 ${r.imported.toLocaleString("ko-KR")}명을 가져왔어요.`);
    if (r.importedUnsub) parts.push(`스티비에서 이미 수신거부한 ${r.importedUnsub.toLocaleString("ko-KR")}명은 수신거부 기록으로 가져왔어요.`);
    if (r.filled) parts.push(`${r.filled.toLocaleString("ko-KR")}명의 채널 정보를 스티비 주소록 값으로 채웠어요.`);
    if (r.toLocalUnsub) parts.push(`스티비에서 수신거부한 ${r.toLocalUnsub}명을 수신거부로 바꿨어요.`);
    if (r.toLocalActive) parts.push(`스티비 상태에 맞춰 ${r.toLocalActive}명을 발송 대상으로 바꿨어요.`);
    if (r.pushed) parts.push(`${r.pushed}명을 스티비에 반영했어요.`);
    if (r.pushFailed) parts.push(`${r.pushFailed}명은 스티비에 반영하지 못했어요.`);
    if (r.left) parts.push(`시간이 모자라 ${r.left}명이 남았어요. 한 번 더 눌러 주세요.`);
    if (parts.length === 1) parts.push("바뀐 것은 없어요.");
    return done({ ok: !r.pushFailed, message: parts.join(" ") });
  } catch (e) {
    return { ok: false, message: err(e, "맞추지 못했어요.") };
  }
}
