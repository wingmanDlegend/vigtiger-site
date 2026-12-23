"use client";

import { createContext, useContext, useState } from "react";

// 목록에서 여러 개 고르기 — 파트너스 제품 관리와 관리 사이트 승인 대기가 함께 씀
type Item = { id: string; locked?: boolean };
type Ctx = { items: Item[]; picked: Set<string>; toggle: (id: string, on: boolean) => void; all: (on: boolean) => void; clear: () => void };
export const BulkCtx = createContext<Ctx | null>(null);

/** onChange: 고른 것이 바뀔 때 (확인 창 닫기 등) */
export function useBulk<T extends Item>(items: T[], onChange: () => void) {
  const [sel, setSel] = useState<string[]>([]);
  const ctx: Ctx = {
    items,
    picked: new Set(sel),
    toggle: (id, on) => { setSel((s) => (on ? [...s.filter((x) => x !== id), id] : s.filter((x) => x !== id))); onChange(); },
    all: (on) => { setSel(on ? items.filter((x) => !x.locked).map((x) => x.id) : []); onChange(); },
    clear: () => setSel([]),
  };
  // 목록에서 사라진 것은 고른 것에서도 빠짐
  return { ctx, rows: items.filter((x) => !x.locked && sel.includes(x.id)) };
}

export function BulkCheck({ id, name }: { id: string; name: string }) {
  const c = useContext(BulkCtx);
  const locked = c?.items.find((x) => x.id === id)?.locked;
  return (
    <label className="pi-check" title={locked ? "이미 삭제 승인을 요청한 제품이에요" : undefined}>
      <input type="checkbox" aria-label={`${name} 선택`} disabled={locked} checked={!!c?.picked.has(id) && !locked} onChange={(e) => c?.toggle(id, e.target.checked)} />
    </label>
  );
}

export function BulkAll({ label = "보이는 제품", text }: { label?: string; /** 옆에 보이는 글 */ text?: string }) {
  const c = useContext(BulkCtx);
  const can = c?.items.filter((x) => !x.locked) ?? [];
  const n = can.filter((x) => c?.picked.has(x.id)).length;
  const on = can.length > 0 && n === can.length;
  // 일부만 고른 상태에서 누르면 모두 해제
  return (
    <label className={`pi-check${text ? " is-text" : ""}`}>
      <input type="checkbox" aria-label={`${label} 모두 선택`} disabled={!can.length} checked={on} ref={(el) => { if (el) el.indeterminate = n > 0 && !on; }} onChange={() => c?.all(n === 0)} />
      {text && <span>{text}</span>}
    </label>
  );
}
