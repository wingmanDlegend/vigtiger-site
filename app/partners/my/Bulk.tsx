"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BulkCtx, useBulk } from "@/components/partners/BulkSelect";
import { bulkDeleteAction, bulkRequestAction } from "./actions";

export type BulkItem = { id: string; name: string; draft: boolean; live: boolean; locked: boolean };

/** 제품 여러 개를 골라 한 번에 승인 요청·삭제 */
export default function Bulk({ items, children }: { items: BulkItem[]; children: ReactNode }) {
  const [asking, setAsking] = useState<"" | "delete" | "request">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { ctx, rows } = useBulk(items, () => { setAsking(""); setMsg(null); });
  const drafts = rows.filter((x) => x.draft);
  const live = rows.filter((x) => x.live).length;
  const now = rows.length - live;
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    start(async () => {
      let r: { ok: boolean; message: string };
      try { r = await fn(); } catch { r = { ok: false, message: "처리하지 못했어요. 화면을 새로 고친 뒤 다시 해 주세요." }; }
      setMsg({ ok: r.ok, text: r.message });
      setAsking("");
      if (r.ok) ctx.clear();
      router.refresh();
    });

  return (
    <BulkCtx.Provider value={ctx}>
      {children}
      {msg && rows.length === 0 && <p className="pi-bulk is-done" role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      {rows.length > 0 && (
        <div className="pi-bulk" role="group" aria-label="고른 제품 한 번에 처리">
          <span>
            {asking === "delete" ? (
              <>
                {now > 0 && <><b>{now}개</b>는 바로 삭제되고 되돌릴 수 없어요. </>}
                {live > 0 && <>승인된 <b>{live}개</b>는 담당자가 승인하면 삭제돼요.</>}
              </>
            ) : asking === "request" ? (
              <>저장된 제품 <b>{drafts.length}개</b>의 담당자 승인을 요청할까요?</>
            ) : (
              <><b>{rows.length}개</b> 골랐어요.</>
            )}
          </span>
          <span className="p-actions">
            {asking ? (
              <>
                <button
                  type="button"
                  className={`a-btn${asking === "delete" ? " is-danger" : ""}`}
                  disabled={pending}
                  onClick={() => run(() => (asking === "delete" ? bulkDeleteAction(rows.map((x) => x.id)) : bulkRequestAction(drafts.map((x) => x.id))))}
                >
                  {pending ? "처리 중…" : asking === "request" ? "네, 요청하기" : now === 0 ? "삭제 승인 요청" : live === 0 ? `${now}개 삭제` : "삭제 진행하기"}
                </button>
                <button type="button" className="a-btn is-ghost" disabled={pending} onClick={() => setAsking("")}>아니요</button>
              </>
            ) : (
              <>
                {drafts.length > 0 && <button type="button" className="a-btn" onClick={() => setAsking("request")}>{drafts.length === rows.length ? "담당자 승인 요청" : `저장된 ${drafts.length}개 승인 요청`}</button>}
                <button type="button" className="a-btn is-danger" onClick={() => setAsking("delete")}>선택 삭제</button>
                <button type="button" className="a-btn is-ghost" onClick={() => ctx.all(false)}>선택 해제</button>
              </>
            )}
          </span>
          {msg && !msg.ok && <span role="alert">{msg.text}</span>}
        </div>
      )}
    </BulkCtx.Provider>
  );
}
