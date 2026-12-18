"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ToMail } from "@/lib/tomail/db";
import { buildMailHtml } from "@/lib/tomail/build";
import { mailState } from "@/lib/tomail/state";
import { applyPicksAction, createManualAction, deleteMailAction, markSentAction, regenerateAction } from "./actions";

type Mail = Pick<ToMail, "id" | "send_date" | "status" | "subject" | "doc" | "ai_meta" | "picks_applied_at">;
type Ask = null | "regen" | "delete" | "sent" | "picks";

const CUT = "서버 응답이 끊겼어요. 시간이 오래 걸렸을 수 있어요. 잠시 뒤 목록을 새로 고쳐 확인해 주세요.";

/**
 * 목록·다가오는 발송 칸에서 쓰는 회차 관리 버튼.
 * 상태마다 지금 할 만한 일만 보여 주고, 되돌릴 수 없는 일(다시 만들기·삭제·발송함 표시)은 한 번 더 묻습니다.
 */
export default function MailActions({ mail, ai, dateLabel, pickCount }: { mail: Mail; ai: boolean; dateLabel: string; pickCount: number }) {
  const state = mailState(mail);
  const [ask, setAsk] = useState<Ask>(null);
  const [instruction, setInstruction] = useState("");
  const [replacePicks, setReplacePicks] = useState(true);
  const n = new Set((mail.doc?.sections ?? []).flatMap((x) => (x.items ?? []).map((i) => i.productId))).size;
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [running, setRunning] = useState<Ask | "copy">(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const busy = pending || running !== null;

  function run(kind: Exclude<Ask, null>) {
    setMsg(null);
    setRunning(kind);
    start(async () => {
      try {
        const r =
          kind === "regen"
            ? await regenerateAction(mail.id, instruction)
            : kind === "delete"
              ? await deleteMailAction(mail.id, true)
              : kind === "picks"
                ? await applyPicksAction(mail.id)
                : await markSentAction(mail.id, replacePicks);
        setMsg(r);
        if (r.ok) {
          setAsk(null);
          setInstruction("");
          if (kind === "regen") {
            router.push(`/mails/${mail.id}`);
            return;
          }
        }
        router.refresh();
      } catch {
        setMsg({ ok: false, message: CUT });
        router.refresh();
      } finally {
        setRunning(null);
      }
    });
  }

  async function copyHtml() {
    try {
      await navigator.clipboard.writeText(buildMailHtml(mail.send_date, mail.doc));
      setMsg({ ok: true, message: "스티비용 HTML을 복사했어요. 스티비 HTML 에디터에 붙여 넣으세요." });
    } catch {
      setMsg({ ok: false, message: "복사하지 못했어요. ‘수정’에서 HTML 파일을 받아 주세요." });
    }
  }

  const edit = (
    <a className={`a-btn tm-act ${state === "writing" ? "" : "is-ghost"}`} href={`/mails/${mail.id}`}>
      {state === "sent" ? "보기" : state === "writing" ? "이어서 작성" : "수정"}
    </a>
  );
  // 비어 있는 회차(만들기 실패 포함)를 담당자가 직접 채우기
  const manualBtn = (state === "empty" || state === "failed") && (
    <button
      type="button"
      className="a-btn tm-act"
      disabled={busy}
      onClick={() =>
        start(async () => {
          setMsg(null);
          try {
            const r = await createManualAction(mail.send_date);
            if (r.ok && r.id) router.push(`/mails/${r.id}`);
            else setMsg(r);
          } catch {
            setMsg({ ok: false, message: CUT });
          }
        })
      }
    >
      직접 만들기
    </button>
  );
  const hasContent = state === "draft" || (state === "writing" && n > 0);
  const regenBtn = ai && (state === "empty" || state === "failed" || state === "draft" || state === "writing") && (
    <button
      type="button"
      className={`a-btn tm-act ${state === "empty" || state === "failed" ? "is-ghost" : "is-ghost"}`}
      disabled={busy}
      onClick={() => (hasContent ? setAsk("regen") : run("regen"))}
    >
      {hasContent ? "AI로 다시 만들기" : "AI로 초안 만들기"}
    </button>
  );
  const copyBtn = (state === "ready" || state === "sent") && (
    <button type="button" className="a-btn is-ghost tm-act" onClick={copyHtml} disabled={busy}>
      HTML 복사
    </button>
  );
  const sentBtn = state === "ready" && (
    <button type="button" className="a-btn is-ghost tm-act" onClick={() => setAsk("sent")} disabled={busy}>
      발송함으로 표시
    </button>
  );
  const picksBtn = state === "sent" && n > 0 && (
    <button type="button" className="a-btn is-ghost tm-act" onClick={() => setAsk("picks")} disabled={busy}>
      {mail.picks_applied_at ? "TO 추천으로 다시 올리기" : "TO 추천으로 올리기"}
    </button>
  );
  const delBtn = state !== "sent" && state !== "ready" && (
    <button type="button" className="a-btn is-danger-ghost tm-act" onClick={() => setAsk("delete")} disabled={busy}>
      삭제
    </button>
  );

  return (
    <div className="tm-acts">
      {running === "regen" ? (
        <p className="tm-running" role="status" aria-live="polite">
          <span className="tm-spin" aria-hidden="true" /> AI가 초안을 만드는 중이에요. 1분 안팎 걸려요. 이 화면을 닫지 마세요.
        </p>
      ) : (
        <div className="tm-act-row">
          {state === "empty" || state === "failed" ? (
            <>
              {manualBtn}
              {regenBtn}
              {delBtn}
            </>
          ) : (
            <>
              {edit}
              {regenBtn}
              {copyBtn}
              {sentBtn}
              {picksBtn}
              {delBtn}
            </>
          )}
        </div>
      )}

      {ask === "regen" && running === null && (
        <div className="tm-confirm" role="group" aria-label="AI로 다시 만들기 확인">
          <p>
            <b>{dateLabel} 초안을 AI로 다시 만들까요?</b> 지금 초안의 제목·제품·문구가 모두 새 초안으로 바뀌고, 되돌릴 수 없어요.
          </p>
          <label className="a-sub" htmlFor={`ins-${mail.id}`}>원하는 방향 (선택)</label>
          <input
            id={`ins-${mail.id}`}
            className="a-input"
            value={instruction}
            maxLength={500}
            placeholder="예: 설 연휴 귀성길 위주로, 주방용품은 빼고"
            onChange={(e) => setInstruction(e.target.value)}
          />
          <div className="a-row">
            <button type="button" className="a-btn" onClick={() => run("regen")}>다시 만들기</button>
            <button type="button" className="a-btn is-ghost" onClick={() => setAsk(null)}>지금 초안 유지</button>
          </div>
        </div>
      )}
      {ask === "delete" && (
        <div className="tm-confirm is-danger" role="group" aria-label="회차 삭제 확인">
          <p>
            <b>{dateLabel} 회차를 삭제할까요?</b> 삭제하면 되돌릴 수 없어요.
            {state === "draft" ? " 다시 쓰고 싶다면 삭제 대신 ‘AI로 다시 만들기’를 쓰세요." : " 삭제한 뒤에도 ‘AI로 초안 만들기’로 새로 만들 수 있어요."}
          </p>
          <div className="a-row">
            <button type="button" className="a-btn is-danger" onClick={() => run("delete")} disabled={busy}>
              {running === "delete" ? "삭제하는 중…" : "회차 삭제"}
            </button>
            <button type="button" className="a-btn is-ghost" onClick={() => setAsk(null)}>그대로 두기</button>
          </div>
        </div>
      )}
      {ask === "sent" && (
        <div className="tm-confirm" role="group" aria-label="발송함 표시 확인">
          <p>
            <b>스티비로 보낸 뒤에 표시해 주세요.</b> 발송함으로 표시하면 이 회차의 제품은 다음 3회 동안 AI 추천에서 빠져요.
          </p>
          <label className="tm-check tm-check-top">
            <input type="checkbox" checked={replacePicks} onChange={(e) => setReplacePicks(e.target.checked)} />
            <span>
              TO 사이트 ‘이번 주 추천’을 이 메일 제품 {n}개로 바꾸기
              <small>{pickCount ? `지금 추천 중인 제품 ${pickCount}개는 내려가요. ` : ""}핫딜은 그대로예요.</small>
            </span>
          </label>
          <div className="a-row">
            <button type="button" className="a-btn" onClick={() => run("sent")} disabled={busy}>
              {running === "sent" ? "표시하는 중…" : replacePicks ? "발송함 표시하고 추천 바꾸기" : "발송함으로 표시"}
            </button>
            <button type="button" className="a-btn is-ghost" onClick={() => setAsk(null)}>아직 안 보냈어요</button>
          </div>
        </div>
      )}
      {ask === "picks" && (
        <div className="tm-confirm" role="group" aria-label="TO 추천 교체 확인">
          <p>
            <b>TO 사이트 ‘이번 주 추천’을 이 메일 제품 {n}개로 바꿀까요?</b> {pickCount ? `지금 추천 중인 제품 ${pickCount}개는 내려가요. ` : ""}핫딜은 그대로예요.
          </p>
          <div className="a-row">
            <button type="button" className="a-btn" onClick={() => run("picks")} disabled={busy}>
              {running === "picks" ? "바꾸는 중…" : "추천 바꾸기"}
            </button>
            <button type="button" className="a-btn is-ghost" onClick={() => setAsk(null)}>그대로 두기</button>
          </div>
        </div>
      )}
      {msg && <p className={msg.ok ? "a-saved" : "a-error"} role={msg.ok ? "status" : "alert"}>{msg.message}</p>}
    </div>
  );
}
