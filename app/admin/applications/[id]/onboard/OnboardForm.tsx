"use client";

import { useState, useTransition } from "react";
import { IssuedBox, message } from "@/app/admin/to/AccountsPanel";
import { onboardAction, type OnboardResult } from "./actions";

type Draft = {
  brand: { name_ko: string; name_en: string; code: string; category: string; description: string; active: boolean };
  account: { name: string; email: string; phone: string };
  same: { id: string; name: string; code: string } | null;
};

const STATUS_OPTS = [
  { v: "done", l: "진행 확정" },
  { v: "contacted", l: "연락함" },
  { v: "in_review", l: "검토 중" },
  { v: "", l: "지금 상태 그대로" },
];

// 상품 파트너 신청 → 브랜드 + 담당자 계정 한 번에 (신청 내용으로 미리 채움)
export default function OnboardForm({
  appId,
  draft,
  categories,
  linked,
}: {
  appId: string;
  draft: Draft;
  categories: { key: string; label: string }[];
  linked: { id: string; name: string; code: string } | null;
}) {
  const [mode, setMode] = useState<"new" | "existing">(draft.same ? "existing" : "new");
  const [b, setB] = useState(draft.brand);
  const [acc, setAcc] = useState(draft.account);
  const [withAccount, setWithAccount] = useState(true);
  const [status, setStatus] = useState("done");
  const [res, setRes] = useState<OnboardResult | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof typeof b>(k: K, v: (typeof b)[K]) => setB((x) => ({ ...x, [k]: v }));

  if (res?.ok) {
    return (
      <section className="a-card a-sec ob-done" aria-live="polite">
        <h2>{res.message}</h2>
        <ul className="ob-steps">
          <li className="is-ok">브랜드 {mode === "existing" ? "연결" : "등록"} — {res.brandName}</li>
          <li className={res.account ? "is-ok" : res.accountError ? "is-warn" : ""}>
            {res.account ? `담당자 계정 발급 — ${res.account.email}` : res.accountError ? `담당자 계정은 만들지 못했어요: ${res.accountError}` : "담당자 계정은 만들지 않았어요"}
          </li>
          <li className="is-ok">신청서에 브랜드를 연결하고 메모를 남겼어요</li>
        </ul>
        {res.account && (
          <IssuedBox
            text={message("brand", { ...res.account, kind: "new" }, res.brandName)}
            onClose={() => setRes({ ...res, account: null })}
          />
        )}
        <div className="a-row">
          <a className="a-btn" href={`/to/brands/${res.brandId}`}>브랜드 화면으로 (로고·소개·제품 이어서)</a>
          <a className="a-btn is-ghost" href={`/applications/${appId}`}>신청서로 돌아가기</a>
        </div>
      </section>
    );
  }

  if (linked) {
    return (
      <section className="a-card a-sec">
        <h2>이미 연결된 브랜드가 있어요</h2>
        <p>
          이 신청은 <b>{linked.name}</b>(코드 {linked.code}) 브랜드와 연결돼 있어요. 담당자 추가나 정보 수정은 브랜드 화면에서 해 주세요.
        </p>
        <div className="a-row">
          <a className="a-btn" href={`/to/brands/${linked.id}`}>브랜드 화면으로</a>
        </div>
      </section>
    );
  }

  const submit = () =>
    start(async () => {
      setRes(null);
      const r = await onboardAction(appId, {
        mode,
        existing_id: draft.same?.id,
        ...b,
        active: b.active,
        with_account: withAccount,
        acc_name: acc.name,
        acc_email: acc.email,
        acc_phone: acc.phone,
        status,
      });
      setRes(r);
      if (r.ok) window.scrollTo({ top: 0, behavior: "smooth" });
    });

  return (
    <form
      className="ob-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {draft.same && (
        <section className="a-card a-sec ob-same">
          <h2>비슷한 이름의 브랜드가 이미 있어요</h2>
          <p className="a-sub">
            <b>{draft.same.name}</b> (코드 {draft.same.code}) — 같은 브랜드라면 새로 만들지 말고 연결만 해 주세요.
          </p>
          <div className="ob-choice" role="radiogroup" aria-label="브랜드 처리 방법">
            <label className="gb-check">
              <input type="radio" name="mode" checked={mode === "existing"} onChange={() => setMode("existing")} /> 기존 브랜드 &lsquo;{draft.same.name}&rsquo;에 연결
            </label>
            <label className="gb-check">
              <input type="radio" name="mode" checked={mode === "new"} onChange={() => setMode("new")} /> 다른 브랜드예요, 새로 만들기
            </label>
          </div>
        </section>
      )}

      {mode === "new" && (
        <section className="a-card a-sec">
          <h2>1. 브랜드 기본 정보</h2>
          <p className="a-sub">신청서 내용으로 채워 두었어요. 확인만 하고 고쳐 주세요. 로고·사진·강점 같은 나머지는 만든 뒤 브랜드 화면에서 이어서 넣을 수 있어요.</p>
          <div className="ob-grid">
            <div className="gb-field">
              <label className="a-label" htmlFor="ob-name">브랜드 이름 <span className="gb-req">*</span></label>
              <input id="ob-name" className="a-input" value={b.name_ko} maxLength={60} onChange={(e) => set("name_ko", e.target.value)} />
            </div>
            <div className="gb-field">
              <label className="a-label" htmlFor="ob-en">영문 이름</label>
              <input id="ob-en" className="a-input" value={b.name_en} maxLength={120} onChange={(e) => set("name_en", e.target.value)} placeholder="예: OSANG" />
            </div>
            <div className="gb-field">
              <label className="a-label" htmlFor="ob-code">브랜드 코드 <span className="gb-req">*</span></label>
              <input id="ob-code" className="a-input" value={b.code} maxLength={8} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="영문 대문자·숫자 1~8자" />
              <span className="a-sub">일련번호 앞부분이 돼요 (예: {b.code || "CODE"}-1). 스토어 주소로 추천했어요.</span>
            </div>
            <div className="gb-field">
              <label className="a-label" htmlFor="ob-cat">분류 <span className="gb-req">*</span></label>
              <select id="ob-cat" className="a-select" value={b.category} onChange={(e) => set("category", e.target.value)}>
                <option value="">골라 주세요</option>
                {categories.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="gb-field">
            <label className="a-label" htmlFor="ob-desc">브랜드 소개</label>
            <textarea id="ob-desc" className="a-textarea ob-short" value={b.description} maxLength={1000} onChange={(e) => set("description", e.target.value)} />
          </div>
          <label className="gb-check">
            <input type="checkbox" checked={b.active} onChange={(e) => set("active", e.target.checked)} /> 리스트에 노출 (승인된 제품이 생기면 to.vigtiger.com·제품 리스트에 보여요)
          </label>
        </section>
      )}

      <section className="a-card a-sec">
        <h2>{mode === "new" ? "2" : "1"}. 담당자 계정 (partners.vigtiger.com)</h2>
        <label className="gb-check">
          <input type="checkbox" checked={withAccount} onChange={(e) => setWithAccount(e.target.checked)} /> 신청한 담당자에게 계정도 바로 발급
        </label>
        {withAccount && (
          <div className="ob-grid">
            <div className="gb-field">
              <label className="a-label" htmlFor="ob-an">담당자 이름</label>
              <input id="ob-an" className="a-input" value={acc.name} maxLength={60} onChange={(e) => setAcc({ ...acc, name: e.target.value })} />
            </div>
            <div className="gb-field">
              <label className="a-label" htmlFor="ob-ae">이메일 (로그인 아이디)</label>
              <input id="ob-ae" className="a-input" type="email" value={acc.email} maxLength={200} onChange={(e) => setAcc({ ...acc, email: e.target.value })} />
            </div>
            <div className="gb-field">
              <label className="a-label" htmlFor="ob-ap">연락처</label>
              <input id="ob-ap" className="a-input" value={acc.phone} maxLength={30} onChange={(e) => setAcc({ ...acc, phone: e.target.value })} />
            </div>
          </div>
        )}
        {withAccount && <p className="a-sub">저장하면 임시 비밀번호와 전달용 안내문이 한 번만 보여요.</p>}
      </section>

      <section className="a-card a-sec">
        <h2>{mode === "new" ? "3" : "2"}. 신청서 정리</h2>
        <div className="gb-field">
          <label className="a-label" htmlFor="ob-st">신청 상태</label>
          <select id="ob-st" className="a-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_OPTS.map((o) => (
              <option key={o.v} value={o.v}>{o.l}</option>
            ))}
          </select>
        </div>
        <p className="a-sub">신청서에 이 브랜드가 연결되고, 메모에 처리 기록 한 줄이 남아요.</p>
      </section>

      {res && !res.ok && (
        <div className="a-error" role="alert">
          {res.message}
          {res.errors && (
            <ul>
              {res.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="gb-actions">
        <button type="submit" className="a-btn" disabled={pending}>
          {pending ? "만드는 중…" : mode === "existing" ? `연결${withAccount ? "하고 계정 발급" : "하기"}` : `브랜드 만들기${withAccount ? " + 계정 발급" : ""}`}
        </button>
        <a className="a-btn is-ghost" href={`/applications/${appId}`}>취소</a>
      </div>
    </form>
  );
}
