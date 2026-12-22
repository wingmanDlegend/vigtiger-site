"use client";

import { useEffect } from "react";
import { cleanContent, cleanSource, campaignDate, type MailSource } from "@/lib/tomail/source";

// 티오픽 메일 링크(utm_campaign=topick_날짜)로 들어오면 회차와 누른 자리를 이 브라우저에 기억해 두었다가
// 상담 신청 때 함께 보냅니다. 방문 수는 같은 브라우저·같은 링크면 한 번만 셉니다.
const KEY = "to-mail-source-v1";
const SEEN = "to-mail-seen-v1";

export function readMailSource(): MailSource | null {
  try {
    return cleanSource(JSON.parse(window.localStorage.getItem(KEY) ?? "null"));
  } catch {
    return null;
  }
}

export default function MailSourceCapture() {
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const campaign = q.get("utm_campaign") ?? "";
    if (!campaignDate(campaign)) return;
    const content = cleanContent(q.get("utm_content"));
    const mark = `${campaign}:${content ?? ""}`;
    let seen: string[] = [];
    try {
      const v = JSON.parse(window.localStorage.getItem(SEEN) ?? "[]");
      seen = Array.isArray(v) ? v : [];
      // 새로 고침으로 누른 시각이 늘어나지 않게, 같은 링크면 처음 누른 시각을 유지
      const prev = readMailSource();
      if (!prev || prev.campaign !== campaign || prev.content !== content)
        window.localStorage.setItem(KEY, JSON.stringify({ campaign, content, clicked_at: new Date().toISOString() }));
    } catch {
      /* 저장이 막힌 브라우저: 방문만 셈 */
    }
    if (seen.includes(mark)) return;
    fetch("/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaign, content }), keepalive: true })
      .then((r) => {
        if (r.ok) window.localStorage.setItem(SEEN, JSON.stringify([mark, ...seen].slice(0, 100)));
      })
      .catch(() => {});
  }, []);
  return null;
}
