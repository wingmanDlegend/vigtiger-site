"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ACCEPT, FILE_EXTS, MAX_FILES, MAX_TOTAL_BYTES, fileExt } from "@/lib/partners/proposal/types";
import { analyzeImportAction, prepareImportAction } from "./actions";

const mb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`);

export default function UploadBox() {
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [step, setStep] = useState<"" | "upload" | "analyze">("");
  const [sec, setSec] = useState(0);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!step) return;
    const t = setInterval(() => setSec((n) => n + 1), 1000);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      clearInterval(t);
      window.removeEventListener("beforeunload", warn);
    };
  }, [step]);

  function add(list: FileList | null) {
    if (!list?.length) return;
    setErr("");
    const next = [...files];
    for (const f of Array.from(list)) if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f);
    const bad = next.find((f) => !FILE_EXTS.includes(fileExt(f.name)));
    if (bad) return setErr(`'${bad.name}'은(는) 읽을 수 없는 형식이에요. 한글(hwp)이나 예전 엑셀(xls)은 PDF로 저장해 올려 주세요.`);
    if (next.length > MAX_FILES) return setErr(`파일은 ${MAX_FILES}개까지 올릴 수 있어요.`);
    if (next.reduce((n, f) => n + f.size, 0) > MAX_TOTAL_BYTES) return setErr("파일은 모두 합쳐 20MB까지 올릴 수 있어요.");
    setFiles(next);
  }

  async function run() {
    setErr("");
    setSec(0);
    setStep("upload");
    try {
      const p = await prepareImportAction(files.map((f) => ({ name: f.name, size: f.size })));
      if (!p.ok) throw new Error(p.message);
      const done = await Promise.all(files.map((f, i) => fetch(p.urls[i], { method: "PUT", headers: { "Content-Type": f.type || "application/octet-stream" }, body: f }).then((r) => r.ok, () => false)));
      if (done.includes(false)) throw new Error("파일을 올리지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.");
      setStep("analyze");
      const r = await analyzeImportAction(p.id);
      if (!r.ok) throw new Error(r.message);
      router.push(`/my/import/${p.id}`);
    } catch (e) {
      setStep("");
      setErr(e instanceof Error && !/fetch|unexpected|server/i.test(e.message) ? e.message : "연결이 끊겼어요. 화면을 새로 고치면 끝난 분석 결과가 보일 수 있어요.");
    }
  }

  if (step)
    return (
      <section className="a-card a-sec pi-busy" role="status" aria-live="polite">
        <span className="pi-spin" aria-hidden="true" />
        <h2>{step === "upload" ? "파일을 올리고 있어요" : "AI가 제안서를 읽고 있어요"}</h2>
        <p>{step === "upload" ? "잠시만 기다려 주세요." : "제품이 많으면 몇 분 걸릴 수 있어요. 이 화면을 닫지 말아 주세요."}</p>
        <p className="a-sub" aria-hidden="true">{sec}초 지남</p>
      </section>
    );
  return (
    <section className="a-card a-sec">
      <h2>상품 제안서 첨부</h2>
      <div
        className={`pi-drop ${over ? "is-over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
      >
        <p><b>파일을 여기에 끌어다 놓거나 골라 주세요</b></p>
        <button type="button" className="a-btn is-ghost" onClick={() => ref.current?.click()}>파일 고르기</button>
        <input ref={ref} id="pi-file" className="sr-only" type="file" multiple accept={ACCEPT} aria-label="상품 제안서 파일" tabIndex={-1} onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        <p className="a-sub">PDF, 엑셀(xlsx), 파워포인트(pptx), 워드(docx), 사진 · {MAX_FILES}개까지, 모두 합쳐 20MB</p>
      </div>
      {files.length > 0 && (
        <ul className="pi-files">
          {files.map((f, i) => (
            <li key={f.name + f.size}>
              <span>{f.name} <span className="a-sub">{mb(f.size)}</span></span>
              <button type="button" className="p-link" aria-label={`${f.name} 빼기`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>빼기</button>
            </li>
          ))}
        </ul>
      )}
      <p className="a-sub">제안서 안의 제품 사진도 자동으로 가져와요. 더 큰 제품 사진이 있으면 함께 올려 주세요. AI가 제품에 맞춰 넣어요. 올린 파일은 AI(클로드) 분석에만 쓰고, 분석이 끝나면 지워요.</p>
      <div className="gb-actions">
        <button type="button" className="a-btn" disabled={!files.length} onClick={run}>AI로 분석하기</button>
        <a className="a-btn is-ghost" href="/my/new">직접 등록하기</a>
        {err && <p className="a-error" role="alert">{err}</p>}
      </div>
    </section>
  );
}
