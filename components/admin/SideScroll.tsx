"use client";

import { useEffect } from "react";

/** 휴대폰에서 옆으로 미는 메뉴: 지금 보고 있는 메뉴가 화면 안에 들어오게 */
export default function SideScroll() {
  useEffect(() => {
    if (window.innerWidth > 900) return;
    const el = document.querySelector<HTMLElement>('.a-side a[aria-current="page"]');
    const box = el?.closest<HTMLElement>(".a-side");
    if (!el || !box) return;
    box.scrollLeft = Math.max(0, el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2);
  }, []);
  return null;
}
