"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { MailReview, MailStats } from "@/lib/tomail/db";
import { refreshStatsAction, reviewAction, saveNextAction, saveStatsAction } from "./actions";

type Msg = { ok: boolean; message: string } | null;

function useRun() {
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<NonNullable<Msg>>, after?: (r: NonNullable<Msg>) => void) =>
    start(async () => {
      setMsg(null);
      try {
        const r = await fn();
        setMsg(r);
        after?.(r);
        router.refresh();
      } catch {
        setMsg({ ok: false, message: "서버 응답이 끊겼어요. 잠시 뒤 다시 눌러 주세요." });
      }
    });
  const note = msg && <p className={msg.ok ? "a-saved" : "a-error"} role={msg.ok ? "status" : "alert"}>{msg.message}</p>;
  return { run, pending, note };
}

export function StatsTools({ id, stats }: { id: string; stats: MailStats | null }) {
  const { run, pending, note } = useRun();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ success: String(stats?.success ?? ""), opens: String(stats?.opens ?? ""), clicks: String(stats?.clicks ?? "") });
  const field = (k: keyof typeof v, label: string) => (
    <label className="gb-field">
      <span className="a-label">{label}</span>
      <input className="a-input" inputMode="numeric" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    </label>
  );
  return (
    <div className="pf-tools">
      <div className="a-row">
        <button type="button" className="a-btn is-ghost tm-act" disabled={pending} onClick={() => run(() => refreshStatsAction(id), (r) => !r.ok && setOpen(true))}>
          {pending ? "처리하는 중…" : "스티비 숫자 가져오기"}
        </button>
        <button type="button" className="a-btn is-ghost tm-act" aria-expanded={open} onClick={() => setOpen(!open)}>
          직접 입력
        </button>
      </div>
      {open && (
        <form
          className="pf-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveStatsAction(id, v), (r) => r.ok && setOpen(false));
          }}
        >
          {field("success", "발송 성공")}
          {field("opens", "오픈한 사람")}
          {field("clicks", "클릭한 사람")}
          <button className="a-btn" disabled={pending}>저장</button>
        </form>
      )}
      {note}
    </div>
  );
}

export function ReviewBox({ id, review, canAnalyze }: { id: string; review: MailReview | null; canAnalyze: boolean }) {
  const { run, pending, note } = useRun();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [ask, setAsk] = useState(false);
  const analyze = () => {
    setAsk(false);
    run(() => reviewAction(id));
  };
  return (
    <section className="a-card a-sec pf-review" aria-label="분석과 다음 회차 반영">
      <div className="pf-head">
        <h2>다음 회차에 반영할 점</h2>
        <div className="a-row">
          {!editing && (
            <button type="button" className="a-btn is-ghost tm-act" disabled={pending} onClick={() => { setText((review?.next ?? []).join("\n")); setEditing(true); }}>
              {review?.next.length ? "고치기" : "직접 쓰기"}
            </button>
          )}
          {canAnalyze && !editing && (
            <button type="button" className="a-btn tm-act" disabled={pending} onClick={() => (review?.edited_at ? setAsk(true) : analyze())}>
              {pending ? "처리하는 중…" : review?.summary ? "다시 분석" : "AI로 분석"}
            </button>
          )}
        </div>
      </div>
      {ask && (
        <div className="tm-confirm" role="alertdialog" aria-label="다시 분석 확인">
          <p>직접 고친 ‘반영할 점’이 새 분석으로 바뀌어요. 다시 분석할까요?</p>
          <div className="a-row">
            <button type="button" className="a-btn tm-act" onClick={analyze}>다시 분석</button>
            <button type="button" className="a-btn is-ghost tm-act" onClick={() => setAsk(false)}>취소</button>
          </div>
        </div>
      )}
      {editing ? (
        <form
          className="pf-edit"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveNextAction(id, text), (r) => r.ok && setEditing(false));
          }}
        >
          <textarea className="a-textarea" aria-label="다음 회차에 반영할 점 (한 줄에 하나)" placeholder="한 줄에 하나씩" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="a-row">
            <button className="a-btn tm-act" disabled={pending}>저장</button>
            <button type="button" className="a-btn is-ghost tm-act" onClick={() => setEditing(false)}>취소</button>
          </div>
        </form>
      ) : review?.next.length ? (
        <ol className="pf-next">{review.next.map((t) => <li key={t}>{t}</li>)}</ol>
      ) : (
        <p className="a-sub">아직 분석 전이에요.</p>
      )}
      {review?.summary && !editing && (
        <div className="pf-find">
          <p>{review.summary}</p>
          {review.good.length > 0 && <div><b>반응이 있었던 점</b><ul>{review.good.map((t) => <li key={t}>{t}</li>)}</ul></div>}
          {review.weak.length > 0 && <div><b>반응이 약했던 점</b><ul>{review.weak.map((t) => <li key={t}>{t}</li>)}</ul></div>}
        </div>
      )}
      {note}
    </section>
  );
}
