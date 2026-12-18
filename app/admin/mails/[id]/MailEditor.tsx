"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { DocItem, HeroMode, MailDocData, MailStatus, ToMail } from "@/lib/tomail/db";
import { buildMailHtml, heroOf } from "@/lib/tomail/build";
import { MAIL_STATE, mailState } from "@/lib/tomail/state";
import { kst } from "@/lib/admin/format";
import { applyPicksAction, deleteMailAction, regenerateAction, replaceItemAction, saveMailAction, uploadHeroAction } from "../actions";

export type PickCandidate = {
  id: string;
  brandId: string;
  brandName: string;
  name: string;
  category: string;
  image: string | null;
  score: number;
  reasons: string[];
  /** 제품 등록 때 적은 특징 한 줄 — 직접 고를 때 설명 칸에 미리 채움 */
  feature: string;
  /** 직접 고를 때 태그 칸에 미리 채울 말 (신상·핫딜·추천·문의 많음) */
  tagHint: string;
};

type Msg = { ok: boolean; message: string } | null;

const CUT = { ok: false, message: "서버 응답이 끊겼어요. 시간이 오래 걸렸을 수 있어요. 새로 고침 후 다시 확인해 주세요." };
/** 서버 작업이 예외로 끝나도(시간 초과·연결 끊김) 화면이 깨지지 않게 */
async function safe<T extends { ok: boolean; message: string }>(p: Promise<T>): Promise<T | typeof CUT> {
  try {
    return await p;
  } catch {
    return CUT;
  }
}


export default function MailEditor({ mail, candidates, ai, pickCount }: { mail: ToMail; candidates: PickCandidate[]; ai: boolean; pickCount: number }) {
  const [subject, setSubject] = useState(mail.subject);
  const [doc, setDoc] = useState<MailDocData>(mail.doc);
  const [note, setNote] = useState(mail.ai_note);
  const [status, setStatus] = useState<MailStatus>(mail.status);
  const [msg, setMsg] = useState<Msg>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string>("");
  const [instruction, setInstruction] = useState("");
  const [picker, setPicker] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [width, setWidth] = useState<375 | 600>(375);
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [askRegen, setAskRegen] = useState(false);
  const [askSent, setAskSent] = useState(false);
  const [askPicks, setAskPicks] = useState(false);
  const [replacePicks, setReplacePicks] = useState(true);
  const [picksAt, setPicksAt] = useState<string | null>(mail.picks_applied_at ?? null);
  const frame = useRef<HTMLIFrameElement>(null);

  const html = useMemo(() => buildMailHtml(mail.send_date, doc), [mail.send_date, doc]);
  const candById = useMemo(() => new Map(candidates.map((c) => [c.id, c])), [candidates]);
  const inMail = useMemo(() => new Set(doc.sections.flatMap((s) => s.items.map((i) => i.productId))), [doc]);
  const total = inMail.size;
  const hero = doc.hero ?? { mode: "auto" as HeroMode };
  const heroNow = useMemo(() => heroOf(doc), [doc]);

  function uploadHero(file: File | undefined) {
    if (!file) return;
    setMsg(null);
    setBusy("hero");
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      const r = await safe(uploadHeroAction(fd));
      setBusy("");
      setMsg(r);
      if (r.ok && "url" in r && r.url) edit({ hero: { ...hero, mode: "custom", url: r.url } });
    });
  }

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const edit = (patch: Partial<MailDocData>) => {
    setDoc((d) => ({ ...d, ...patch }));
    setDirty(true);
  };
  const editSection = (si: number, patch: Partial<MailDocData["sections"][number]>) =>
    edit({ sections: doc.sections.map((s, k) => (k === si ? { ...s, ...patch } : s)) });
  const editItem = (si: number, ii: number, patch: Partial<DocItem>) =>
    editSection(si, { items: doc.sections[si].items.map((it, k) => (k === ii ? { ...it, ...patch } : it)) });
  const moveItem = (si: number, ii: number, d: -1 | 1) => {
    const items = [...doc.sections[si].items];
    const j = ii + d;
    if (j < 0 || j >= items.length) return;
    [items[ii], items[j]] = [items[j], items[ii]];
    editSection(si, { items });
  };
  const removeItem = (si: number, ii: number) => editSection(si, { items: doc.sections[si].items.filter((_, k) => k !== ii) });
  const addItem = (si: number, c: PickCandidate) => {
    editSection(si, {
      items: [
        ...doc.sections[si].items,
        { productId: c.id, brandId: c.brandId, brandName: c.brandName, productName: c.name, tag: c.tagHint, desc: c.feature.slice(0, 120) },
      ],
    });
    setPicker(null);
    setQ("");
  };

  function save(next?: MailStatus, opts: { replacePicks?: boolean } = {}) {
    setMsg(null);
    setAskSent(false);
    start(async () => {
      const r = await safe(saveMailAction(mail.id, subject, doc, next, opts));
      setMsg(r);
      if ("status" in r && r.status) setStatus(r.status);
      if ("picksAppliedAt" in r && r.picksAppliedAt) setPicksAt(r.picksAppliedAt);
      if (r.ok && "status" in r) {
        setDirty(false);
      }
    });
  }

  function regenerate() {
    setAskRegen(false);
    setMsg(null);
    setBusy("all");
    start(async () => {
      const r = await safe(regenerateAction(mail.id, instruction));
      setBusy("");
      setMsg(r);
      if (r.ok && "doc" in r && r.doc) {
        setDoc(r.doc);
        setSubject(r.subject ?? "");
        setNote(r.note ?? null);
        setDirty(false);
      }
    });
  }

  function aiReplace(si: number, ii: number) {
    setMsg(null);
    setBusy(`${si}-${ii}`);
    start(async () => {
      const r = await safe(replaceItemAction(mail.id, doc, si, ii));
      setBusy("");
      setMsg(r);
      if (r.ok && "item" in r && r.item) editItem(si, ii, r.item);
    });
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMsg({ ok: true, message: `${label}을(를) 복사했어요.` });
    } catch {
      setMsg({ ok: false, message: "복사하지 못했어요. 아래 ‘HTML 파일 받기’를 써 주세요." });
    }
  }

  function download() {
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `티오픽_${mail.send_date}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const filtered = useMemo(() => {
    const k = q.trim().toLowerCase();
    return candidates
      .filter((c) => !inMail.has(c.id))
      .filter((c) => !k || `${c.brandName} ${c.name} ${c.category}`.toLowerCase().includes(k))
      .slice(0, 40);
  }, [candidates, inMail, q]);

  const empty = !subject && total === 0;
  const failedReason = typeof mail.ai_meta?.error === "string" ? mail.ai_meta.error : null;
  const sb = MAIL_STATE[mailState({ status, subject, doc, ai_meta: empty ? mail.ai_meta : mail.ai_meta?.manual ? { manual: true } : null })];
  const locked = pending;

  return (
    <div className="a-detail tm-editor">
      <div className="a-detail-main">
        {empty && failedReason && (
          <p className="a-error" role="alert">
            AI 초안을 만들지 못했어요. 실패 이유: {failedReason} {ai ? "오른쪽 ‘AI로 초안 만들기’로 다시 시도하거나, 아래에서 직접 채울 수 있어요." : ""}
          </p>
        )}
        {note && (
          <section className="a-card a-sec tm-ai-note">
            <h2>AI가 이렇게 구성했어요</h2>
            <p>{note}</p>
          </section>
        )}

        <section className="a-card a-sec">
          <h2>메일 정보</h2>
          <label className="a-label" htmlFor="m-subject">메일 제목 (스티비 발송 정보에 넣어요)</label>
          <div className="tm-inline">
            <input id="m-subject" className="a-input" value={subject} maxLength={120} onChange={(e) => { setSubject(e.target.value); setDirty(true); }} />
            <button type="button" className="a-btn is-ghost" onClick={() => copy(subject, "메일 제목")}>복사</button>
          </div>
          <label className="a-label" htmlFor="m-pre">미리 보기 문구 (받은 편지함에서 제목 옆에 보여요)</label>
          <input id="m-pre" className="a-input" value={doc.preheader} maxLength={120} onChange={(e) => edit({ preheader: e.target.value })} />
          <div className="tm-grid2">
            <div>
              <label className="a-label" htmlFor="m-label">머리말 오른쪽</label>
              <input id="m-label" className="a-input" value={doc.label} maxLength={30} onChange={(e) => edit({ label: e.target.value })} />
            </div>
            <label className="tm-check">
              <input type="checkbox" checked={doc.showImages} onChange={(e) => edit({ showImages: e.target.checked })} /> 제품 사진 넣기
            </label>
          </div>
          <label className="a-label" htmlFor="m-hero">큰 제목 (두 줄, 엔터로 줄바꿈)</label>
          <textarea id="m-hero" className="a-textarea tm-short" value={doc.heroTitle} maxLength={80} onChange={(e) => edit({ heroTitle: e.target.value })} />
          <label className="a-label" htmlFor="m-sub">부제</label>
          <input id="m-sub" className="a-input" value={doc.heroSub} maxLength={120} onChange={(e) => edit({ heroSub: e.target.value })} />
          <fieldset className="tm-hero">
            <legend className="a-label">대표 이미지 (부제와 “티오 서비스 알아보기” 버튼 사이)</legend>
            <div className="a-row" role="radiogroup">
              {([
                ["auto", "이번 회차 제품 사진으로 자동"],
                ["custom", "직접 올린 이미지"],
                ["none", "넣지 않기"],
              ] as [HeroMode, string][]).map(([v, l]) => (
                <label key={v} className="tm-check">
                  <input type="radio" name="hero-mode" checked={hero.mode === v} disabled={v === "custom" && !hero.url} onChange={() => edit({ hero: { ...hero, mode: v } })} /> {l}
                </label>
              ))}
            </div>
            <div className="tm-inline">
              <label className="a-btn is-ghost tm-file">
                {busy === "hero" ? "올리는 중…" : hero.url ? "다른 이미지 올리기" : "이미지 올리기"}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => uploadHero(e.target.files?.[0])} disabled={locked} />
              </label>
              <span className="a-sub">가로 1120px 이상, 2:1 비율 권장 · 3MB 이하</span>
            </div>
            <label className="a-sub" htmlFor="m-hero-alt">이미지 설명 (사진이 안 보일 때 대신 나오는 글)</label>
            <input id="m-hero-alt" className="a-input" value={hero.alt ?? ""} maxLength={120} placeholder={`${doc.heroTitle.replace(/\n/g, " ")} 대표 이미지`} onChange={(e) => edit({ hero: { ...hero, alt: e.target.value } })} />
            {heroNow && <img className="tm-hero-thumb" src={heroNow.src} alt={heroNow.alt} />}
            {hero.mode === "auto" && <p className="a-sub">주제마다 앞쪽 제품부터 최대 3개 사진을 모아 만들어요. 제품 순서를 바꾸면 이미지도 바뀝니다.</p>}
          </fieldset>
          <label className="a-label" htmlFor="m-greet">인사말</label>
          <input id="m-greet" className="a-input" value={doc.greeting} maxLength={80} onChange={(e) => edit({ greeting: e.target.value })} />
          {doc.intro.map((t, i) => (
            <div key={i}>
              <label className="a-label" htmlFor={`m-intro-${i}`}>소개 {i + 1}문단</label>
              <textarea id={`m-intro-${i}`} className="a-textarea tm-short" value={t} maxLength={400} onChange={(e) => edit({ intro: doc.intro.map((x, k) => (k === i ? e.target.value : x)) })} />
            </div>
          ))}
          <div className="a-row">
            {doc.intro.length < 3 && <button type="button" className="a-btn is-ghost" onClick={() => edit({ intro: [...doc.intro, ""] })}>소개 문단 추가</button>}
            {doc.intro.length > 1 && <button type="button" className="a-btn is-ghost" onClick={() => edit({ intro: doc.intro.slice(0, -1) })}>마지막 문단 빼기</button>}
          </div>
        </section>

        {doc.sections.map((s, si) => (
          <section className="a-card a-sec" key={si} aria-label={`주제 ${si + 1}`}>
            <h2>주제 {si + 1} · 제품 {s.items.length}개</h2>
            <label className="a-label" htmlFor={`s-t-${si}`}>주제 제목</label>
            <input id={`s-t-${si}`} className="a-input" value={s.title} maxLength={60} onChange={(e) => editSection(si, { title: e.target.value })} />
            <label className="a-label" htmlFor={`s-d-${si}`}>주제 설명</label>
            <textarea id={`s-d-${si}`} className="a-textarea tm-short" value={s.desc} maxLength={300} onChange={(e) => editSection(si, { desc: e.target.value })} />
            {s.items.map((it, ii) => {
              const c = candById.get(it.productId);
              return (
                <fieldset key={`${it.productId}-${ii}`} className="a-item tm-item">
                  <legend>{ii + 1}. {it.brandName} · {it.productName}</legend>
                  <div className="tm-item-head">
                    {c?.image ? <img src={c.image} alt="" width={64} height={64} /> : <span className="tm-noimg" />}
                    <div>
                      {c ? (
                        <p className="a-sub">{c.category}{c.reasons.length ? ` · ${c.reasons.join(" · ")}` : ""}</p>
                      ) : (
                        <p className="a-error">지금 티오 제품 리스트에 없는 제품이에요. 빼고 다른 제품으로 바꿔 주세요.</p>
                      )}
                      {it.why && <p className="tm-why">AI가 고른 이유: {it.why}</p>}
                    </div>
                  </div>
                  <label className="a-sub" htmlFor={`i-tag-${si}-${ii}`}>한 줄 태그 (쓰는 장면)</label>
                  <input id={`i-tag-${si}-${ii}`} className="a-input" value={it.tag} maxLength={60} onChange={(e) => editItem(si, ii, { tag: e.target.value })} />
                  <label className="a-sub" htmlFor={`i-desc-${si}-${ii}`}>소개 (두 문장)</label>
                  <textarea id={`i-desc-${si}-${ii}`} className="a-textarea tm-short" value={it.desc} maxLength={400} onChange={(e) => editItem(si, ii, { desc: e.target.value })} />
                  <div className="a-row">
                    <a className="a-btn is-ghost" href={`https://to.vigtiger.com/apply?brand=${it.brandId}&product=${it.productId}`} target="_blank" rel="noopener noreferrer">신청 링크 열기 ↗</a>
                    <button type="button" className="a-btn is-ghost" onClick={() => moveItem(si, ii, -1)} disabled={ii === 0} aria-label={`${ii + 1}번 제품 위로`}>↑</button>
                    <button type="button" className="a-btn is-ghost" onClick={() => moveItem(si, ii, 1)} disabled={ii === s.items.length - 1} aria-label={`${ii + 1}번 제품 아래로`}>↓</button>
                    {ai && (
                      <button type="button" className="a-btn is-ghost" onClick={() => aiReplace(si, ii)} disabled={locked}>
                        {busy === `${si}-${ii}` ? "AI가 고르는 중…" : "AI로 다른 제품"}
                      </button>
                    )}
                    <button type="button" className="a-btn is-danger-ghost" onClick={() => removeItem(si, ii)}>빼기</button>
                  </div>
                </fieldset>
              );
            })}
            {picker === si ? (
              <div className="tm-picker">
                <div className="tm-inline">
                  <input className="a-input" placeholder="브랜드·제품명·분류 검색" value={q} onChange={(e) => setQ(e.target.value)} autoFocus aria-label="추가할 제품 검색" />
                  <button type="button" className="a-btn is-ghost" onClick={() => { setPicker(null); setQ(""); }}>닫기</button>
                </div>
                <p className="a-sub">점수 높은 순 (상담 신청·신규·핫딜·추천). 최근 3회 메일에 들어간 제품은 맨 아래에 있어요.</p>
                <ul className="tm-pick-list">
                  {filtered.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => addItem(si, c)}>
                        {c.image ? <img src={c.image} alt="" width={40} height={40} /> : <span className="tm-noimg" />}
                        <span>
                          <b>{c.brandName}</b> {c.name}
                          <small>{c.category}{c.reasons.length ? ` · ${c.reasons.join(" · ")}` : ""}</small>
                        </span>
                      </button>
                    </li>
                  ))}
                  {filtered.length === 0 && <li className="a-sub">맞는 제품이 없어요.</li>}
                </ul>
              </div>
            ) : (
              <div className="a-row">
                <button type="button" className="a-btn is-ghost" onClick={() => { setPicker(si); setQ(""); }}>제품 추가</button>
                {doc.sections.length > 1 && (
                  <button type="button" className="a-btn is-danger-ghost" onClick={() => edit({ sections: doc.sections.filter((_, k) => k !== si) })}>이 주제 빼기</button>
                )}
              </div>
            )}
          </section>
        ))}
        {doc.sections.length < 4 && (
          <button type="button" className="a-btn is-ghost" onClick={() => edit({ sections: [...doc.sections, { title: "", desc: "", items: [] }] })}>주제 추가</button>
        )}

        <section className="a-card a-sec">
          <h2>마무리</h2>
          <label className="a-label" htmlFor="m-ct">마무리 제목</label>
          <input id="m-ct" className="a-input" value={doc.closingTitle} maxLength={60} onChange={(e) => edit({ closingTitle: e.target.value })} />
          <label className="a-label" htmlFor="m-cb">마무리 안내</label>
          <textarea id="m-cb" className="a-textarea tm-short" value={doc.closingBody} maxLength={400} onChange={(e) => edit({ closingBody: e.target.value })} />
          <p className="a-sub">신청 전 안내, 이용 방법 4단계, 성공 사례, 연락처, 수신거부는 매번 같은 내용으로 자동으로 들어가요.</p>
        </section>

        <section className="a-card a-sec" aria-label="미리 보기">
          <div className="tm-inline">
            <h2>미리 보기</h2>
            <div className="a-row" role="group" aria-label="화면 폭">
              <button type="button" className={`a-btn ${width === 375 ? "" : "is-ghost"}`} onClick={() => setWidth(375)} aria-pressed={width === 375}>휴대폰</button>
              <button type="button" className={`a-btn ${width === 600 ? "" : "is-ghost"}`} onClick={() => setWidth(600)} aria-pressed={width === 600}>PC</button>
            </div>
          </div>
          <p className="a-sub">수신거부·웹에서 보기 링크는 스티비에서 실제로 보낼 때만 작동해요.</p>
          <div className="tm-preview">
            <iframe ref={frame} title="메일 미리 보기" srcDoc={`<!doctype html><meta charset="utf-8"><body style="margin:0">${html}</body>`} style={{ width }} />
          </div>
        </section>
      </div>

      <aside className="a-detail-side tm-side">
        <section className="a-card a-sec">
          <h2>상태</h2>
          <p>
            <span className="a-badge" style={{ background: sb.bg, color: sb.fg }}>{sb.label}</span> · 제품 {total}개
            {dirty && <span className="a-note-dot">저장 안 한 수정 있음</span>}
          </p>
          <button type="button" className="a-btn" onClick={() => save()} disabled={locked} style={{ justifyContent: "center" }}>
            {pending && !busy ? "처리 중…" : "저장"}
          </button>
          {status === "draft" && (
            <button type="button" className="a-btn is-ghost" onClick={() => save("ready")} disabled={locked} style={{ justifyContent: "center" }}>저장하고 검토 끝으로 표시</button>
          )}
          {status === "ready" && !askSent && (
            <button type="button" className="a-btn is-ghost" onClick={() => setAskSent(true)} disabled={locked} style={{ justifyContent: "center" }}>발송함으로 표시</button>
          )}
          {status === "ready" && askSent && (
            <div className="tm-confirm" role="group" aria-label="발송함 표시 확인">
              <p><b>스티비로 보낸 뒤에 표시해 주세요.</b> 이 회차 제품은 다음 3회 동안 AI 추천에서 빠져요.</p>
              <label className="tm-check tm-check-top">
                <input type="checkbox" checked={replacePicks} onChange={(e) => setReplacePicks(e.target.checked)} />
                <span>
                  TO 사이트 ‘이번 주 추천’을 이 메일 제품 {total}개로 바꾸기
                  <small>{pickCount ? `지금 추천 중인 제품 ${pickCount}개는 내려가요. ` : ""}핫딜은 그대로예요.</small>
                </span>
              </label>
              <div className="a-row">
                <button type="button" className="a-btn" onClick={() => save("sent", { replacePicks })} disabled={locked}>{replacePicks ? "발송함 표시하고 추천 바꾸기" : "발송함으로 표시"}</button>
                <button type="button" className="a-btn is-ghost" onClick={() => setAskSent(false)}>아직 안 보냈어요</button>
              </div>
            </div>
          )}
          {status === "sent" && (
            <div className="tm-picks-state">
              {picksAt ? <p className="tm-picked">TO 이번 주 추천에 올림 · {kst(picksAt)}</p> : <p className="a-sub">아직 TO 이번 주 추천에 올리지 않았어요.</p>}
              {!askPicks ? (
                <button type="button" className="a-btn is-ghost" disabled={locked} style={{ justifyContent: "center" }} onClick={() => setAskPicks(true)}>
                  {picksAt ? "TO 추천으로 다시 올리기" : "TO 추천으로 올리기"}
                </button>
              ) : (
                <div className="tm-confirm" role="group" aria-label="TO 추천 교체 확인">
                  <p>
                    <b>TO 사이트 ‘이번 주 추천’을 이 메일 제품 {total}개로 바꿀까요?</b> {pickCount ? `지금 추천 중인 제품 ${pickCount}개는 내려가요. ` : ""}핫딜은 그대로예요.
                  </p>
                  <div className="a-row">
                    <button
                      type="button"
                      className="a-btn"
                      disabled={locked}
                      onClick={() => {
                        setMsg(null);
                        setAskPicks(false);
                        start(async () => {
                          const r = await safe(applyPicksAction(mail.id));
                          setMsg(r);
                          if (r.ok) setPicksAt(new Date().toISOString());
                        });
                      }}
                    >
                      추천 바꾸기
                    </button>
                    <button type="button" className="a-btn is-ghost" onClick={() => setAskPicks(false)}>그대로 두기</button>
                  </div>
                </div>
              )}
            </div>
          )}
          {status !== "draft" && (
            <button type="button" className="a-btn is-ghost" onClick={() => save("draft")} disabled={locked} style={{ justifyContent: "center" }}>검토 대기로 되돌리기</button>
          )}
          {msg && <p className={msg.ok ? "a-saved" : "a-error"} role={msg.ok ? "status" : "alert"}>{msg.message}</p>}
        </section>

        <section className="a-card a-sec">
          <h2>스티비로 보내기</h2>
          <ol className="tm-steps">
            <li>스티비 새 이메일 → 템플릿에서 <b>HTML 에디터로 만들기</b></li>
            <li>아래 버튼으로 복사한 HTML을 왼쪽 코드 칸에 붙여 넣기</li>
            <li>발송 정보의 제목에 메일 제목 붙여 넣기</li>
            <li>테스트 발송으로 휴대폰에서 확인 후 발송</li>
          </ol>
          <button type="button" className="a-btn" onClick={() => copy(html, "스티비용 HTML")} style={{ justifyContent: "center" }}>스티비용 HTML 복사</button>
          <button type="button" className="a-btn is-ghost" onClick={download} style={{ justifyContent: "center" }}>HTML 파일 받기</button>
          {dirty && <p className="a-sub">복사는 지금 화면 내용 그대로 됩니다. 저장도 잊지 마세요.</p>}
        </section>

        <section className="a-card a-sec">
          <h2>{empty ? "AI로 초안 만들기" : "AI로 다시 만들기"}</h2>
          {!ai ? (
            <p className="a-sub">AI 기능이 아직 연결되지 않았어요. <a href="/settings/system">시스템 설정</a>에서 연결 상태를 확인해 주세요.</p>
          ) : status !== "draft" ? (
            <p className="a-sub">검토 대기 상태에서만 쓸 수 있어요. 위 ‘검토 대기로 되돌리기’를 먼저 눌러 주세요.</p>
          ) : busy === "all" ? (
            <p className="tm-running" role="status" aria-live="polite">
              <span className="tm-spin" aria-hidden="true" /> AI가 초안을 만드는 중이에요. 1분 안팎 걸려요. 이 화면을 닫지 마세요.
            </p>
          ) : (
            <>
              <label className="a-sub" htmlFor="m-ins">원하는 방향 (선택)</label>
              <textarea id="m-ins" className="a-textarea tm-short" value={instruction} maxLength={500} placeholder="예: 설 연휴 귀성길 위주로, 주방용품은 빼고" onChange={(e) => setInstruction(e.target.value)} />
              {!askRegen ? (
                <button type="button" className={`a-btn ${empty && !mail.ai_meta?.manual ? "" : "is-ghost"}`} onClick={() => (empty ? regenerate() : setAskRegen(true))} disabled={locked} style={{ justifyContent: "center" }}>
                  {empty ? "AI로 초안 만들기" : "AI로 다시 만들기"}
                </button>
              ) : (
                <div className="tm-confirm" role="group" aria-label="AI로 다시 만들기 확인">
                  <p>
                    <b>AI로 다시 만들까요?</b> 지금 초안의 제목·제품·문구가 모두 새 초안으로 바뀌고, 되돌릴 수 없어요.
                    {dirty ? " 저장하지 않은 수정 내용도 사라져요." : ""}
                  </p>
                  <div className="a-row">
                    <button type="button" className="a-btn" onClick={regenerate}>다시 만들기</button>
                    <button type="button" className="a-btn is-ghost" onClick={() => setAskRegen(false)}>지금 초안 유지</button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        <section className="a-card a-sec">
          <h2>삭제</h2>
          {!asking ? (
            <button type="button" className="a-btn is-danger-ghost" onClick={() => setAsking(true)}>회차 삭제</button>
          ) : (
            <>
              <p className="a-error"><b>이 회차를 삭제할까요?</b> 삭제하면 되돌릴 수 없어요.</p>
              <div className="a-row">
                <button type="button" className="a-btn is-danger" onClick={() => start(async () => { const r = await safe(deleteMailAction(mail.id)); if (r && !r.ok) setMsg(r); })}>회차 삭제</button>
                <button type="button" className="a-btn is-ghost" onClick={() => setAsking(false)}>그대로 두기</button>
              </div>
            </>
          )}
        </section>
      </aside>
    </div>
  );
}
