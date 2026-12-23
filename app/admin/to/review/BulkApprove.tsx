"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BulkAll, BulkCtx, useBulk } from "@/components/partners/BulkSelect";
import { bulkApproveAction } from "../updates/actions";
import type { BulkRow } from "../updates/bulk";

/** 승인 대기에서 여러 개 골라 한 번에 승인 */
export default function BulkApprove({ items, children }: { items: BulkRow[]; children: ReactNode }) {
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { ctx, rows } = useBulk(items, () => { setAsking(false); setMsg(null); });
  const n = (s: BulkRow["sort"]) => rows.filter((r) => r.sort === s).length;
  const kinds = [n("new") && `새 제품 ${n("new")}개`, n("edit") && `정보 수정 ${n("edit")}개`, n("brand") && `브랜드 요청 ${n("brand")}건`].filter(Boolean).join(", ");
  const newOpen = rows.filter((r) => r.sort === "new" && r.open).length;
  const editOpen = rows.filter((r) => r.sort === "edit" && r.open).length;
  const can = rows.filter((r) => !r.stuck).length;

  const run = () =>
    start(async () => {
      let r: { ok: boolean; message: string };
      try { r = await bulkApproveAction(rows.map((x) => x.target)); } catch { r = { ok: false, message: "처리 결과를 확인하지 못했어요. 화면을 새로 고쳐 남은 요청을 확인해 주세요." }; }
      setMsg(r);
      setAsking(false);
      ctx.clear();
      router.refresh();
    });

  return (
    <BulkCtx.Provider value={ctx}>
      {msg && <p className={msg.ok ? "a-saved" : "a-error"} role="status">{msg.message}</p>}
      {items.length > 0 && <div className="pi-all"><BulkAll label="보이는 요청" /> <span>모두 선택</span></div>}
      {children}
      {rows.length > 0 && (
        <div className="pi-bulk" role="group" aria-label="고른 요청 한 번에 처리">
          <span>
            {asking ? (
              <>
                {kinds && <>{kinds}를 승인할까요? </>}
                {n("del") > 0 && <><b>제품 {n("del")}개는 삭제되고 되돌릴 수 없어요.</b> </>}
                {newOpen > 0 && <>새 제품 {newOpen}개는 확인할 점이 남은 채로 승인돼요. </>}
                {editOpen > 0 && <>정보 수정 {editOpen}개는 확인할 점이 걸린 항목을 빼고 승인해요.</>}
              </>
            ) : (
              <><b>{rows.length}개</b> 골랐어요.{can === 0 && " 확인할 점을 먼저 봐야 승인할 수 있어요."}</>
            )}
          </span>
          <span className="p-actions">
            {asking ? (
              <>
                <button type="button" className={`a-btn${n("del") ? " is-danger" : ""}`} disabled={pending} onClick={run}>{pending ? "승인 중…" : "네, 승인하기"}</button>
                <button type="button" className="a-btn is-ghost" disabled={pending} onClick={() => setAsking(false)}>아니요</button>
              </>
            ) : (
              <>
                <button type="button" className="a-btn" disabled={!can} onClick={() => setAsking(true)}>선택 승인</button>
                <button type="button" className="a-btn is-ghost" onClick={() => ctx.all(false)}>선택 해제</button>
              </>
            )}
          </span>
        </div>
      )}
    </BulkCtx.Provider>
  );
}
