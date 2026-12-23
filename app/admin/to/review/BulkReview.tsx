"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BulkAll, BulkCtx, useBulk } from "@/components/partners/BulkSelect";
import { bulkApproveAction, bulkDeleteAction } from "../updates/actions";
import type { BulkRow } from "../updates/bulk";

/** 승인 대기에서 여러 개 골라 한 번에 승인·삭제. 고르기와 처리 버튼을 목록 바로 위 한 줄에 모음 */
export default function BulkReview({ items, children }: { items: BulkRow[]; children: ReactNode }) {
  const [asking, setAsking] = useState<"" | "approve" | "delete">("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { ctx, rows } = useBulk(items, () => { setAsking(""); setMsg(null); });
  const count = (list: BulkRow[], s: BulkRow["sort"]) => list.filter((r) => r.sort === s).length;
  const n = (s: BulkRow["sort"]) => count(rows, s);
  const kinds = [n("new") && `새 제품 ${n("new")}개`, n("edit") && `정보 수정 ${n("edit")}개`, n("brand") && `브랜드 요청 ${n("brand")}건`].filter(Boolean).join(", ");
  const newOpen = rows.filter((r) => r.sort === "new" && r.open).length;
  const editOpen = rows.filter((r) => r.sort === "edit" && r.open).length;
  const can = rows.filter((r) => !r.stuck).length;
  const mine = rows.filter((r) => r.removable);
  const sent = rows.length - mine.length;

  const run = () =>
    start(async () => {
      let r: { ok: boolean; message: string };
      try {
        r = await (asking === "delete" ? bulkDeleteAction(rows.map((x) => x.target), reason) : bulkApproveAction(rows.map((x) => x.target)));
      } catch {
        r = { ok: false, message: "처리 결과를 확인하지 못했어요. 화면을 새로 고쳐 남은 요청을 확인해 주세요." };
      }
      setMsg(r);
      setAsking("");
      ctx.clear();
      router.refresh();
    });

  return (
    <BulkCtx.Provider value={ctx}>
      {msg && <p className={msg.ok ? "a-saved" : "a-error"} role="status">{msg.message}</p>}
      {items.length > 0 && (
        <div className={`pi-tools${rows.length ? " is-on" : ""}`} role="group" aria-label="고른 요청 한 번에 처리">
          <BulkAll label="보이는 요청" text={rows.length ? `${rows.length}개 선택` : "모두 선택"} />
          {asking ? (
            <span className="pi-ask" role="status">
              {asking === "approve" ? (
                <>
                  {kinds && <>{kinds}를 승인할까요? </>}
                  {n("del") > 0 && <><b>삭제 요청 {n("del")}개를 승인하면 제품이 삭제되고 되돌릴 수 없어요.</b> </>}
                  {newOpen > 0 && <>새 제품 {newOpen}개는 확인할 점이 남은 채로 승인돼요. </>}
                  {editOpen > 0 && <>정보 수정 {editOpen}개는 확인할 점이 걸린 항목을 빼고 승인해요.</>}
                </>
              ) : (
                <>
                  {count(mine, "new") > 0 && <><b>새 제품 {count(mine, "new")}개를 삭제할까요? 되돌릴 수 없어요.</b> </>}
                  {count(mine, "edit") > 0 && <>정보 수정 {count(mine, "edit")}개는 요청만 삭제되고 제품은 지금 정보 그대로 남아요. </>}
                  {sent > 0 && <><b>브랜드가 보낸 요청 {sent}건</b>은 반려로 처리돼 목록에서 빠지고, 브랜드 화면에 아래 사유가 보여요.</>}
                  {sent > 0 && <input className="a-input pi-reason" aria-label="브랜드에 보일 사유" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="브랜드에 보일 사유 (예: 소모품은 따로 등록하지 않아요)" />}
                </>
              )}
            </span>
          ) : (
            rows.length > 0 && can === 0 && (
              <span className="pi-ask a-sub">
                확인할 점을 먼저 봐야 승인할 수 있어요.
              </span>
            )
          )}
          <span className="p-actions">
            {asking ? (
              <>
                <button type="button" className={`a-btn${asking === "delete" || n("del") ? " is-danger" : ""}`} disabled={pending || (asking === "delete" && sent > 0 && !reason.trim())} onClick={run}>
                  {pending ? "처리 중…" : asking === "delete" ? `${rows.length}개 삭제하기` : `${can}개 승인하기`}
                </button>
                <button type="button" className="a-btn is-ghost" disabled={pending} onClick={() => setAsking("")}>취소</button>
              </>
            ) : (
              <>
                <button type="button" className="a-btn" disabled={!can} onClick={() => { setMsg(null); setAsking("approve"); }}>선택 승인</button>
                <button type="button" className="a-btn is-ghost" disabled={!rows.length} onClick={() => { setMsg(null); setAsking("delete"); }}>선택 삭제</button>
              </>
            )}
          </span>
        </div>
      )}
      {children}
    </BulkCtx.Provider>
  );
}
