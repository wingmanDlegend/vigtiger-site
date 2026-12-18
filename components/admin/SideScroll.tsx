"use client";

import { useEffect } from "react";

/** 휴대폰에서 옆으로 미는 메뉴: 지금 보고 있는 메뉴가 화면 안에 들어오게 */
export default function SideScroll() {
  useEffect(() => {
    const el = document.querySelector<HTMLElement>('.a-side a[aria-current="page"]');
    if (window.innerWidth > 900) {
      // 넓은 화면: 메뉴가 길어 지금 메뉴가 가려져 있으면 메뉴 안에서만 보이게 내림
      const nav = el?.closest<HTMLElement>("nav");
      if (el && nav && el.offsetTop + el.offsetHeight > nav.clientHeight) nav.scrollTop = el.offsetTop - nav.clientHeight / 2;
      return;
    }
    const box = el?.closest<HTMLElement>(".a-side");
    if (!el || !box) return;
    box.scrollLeft = Math.max(0, el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2);
  }, []);
  return null;
}
