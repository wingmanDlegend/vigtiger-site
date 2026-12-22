import { notFound, redirect } from "next/navigation";
import { isAuthed } from "@/lib/admin/auth";
import { getApplication } from "@/lib/admin/db";
import { STATUS_LABEL, STATUS_STYLE, TYPE_LABEL, detailRows, kst, sourceLabel } from "@/lib/admin/format";
import AdminTop from "../../AdminTop";
import EditForm from "./EditForm";
import DeleteBox from "./DeleteBox";
import { getBrand, listUsers } from "@/lib/partners/db";

export const dynamic = "force-dynamic";

export default async function ApplicationDetail({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { id } = await params;
  const a = await getApplication(id);
  if (!a) notFound();
  const st = STATUS_STYLE[a.status] ?? STATUS_STYLE.new;
  // 상품 파트너 신청 → 티오 브랜드 연결 상태
  const linked = a.type === "partner" && a.partner_brand_id ? await getBrand(a.partner_brand_id).catch(() => null) : null;
  const linkedUsers = linked ? await listUsers(linked.id).catch(() => []) : [];

  const basic = [
    { label: "이름", value: a.name },
    { label: "이메일", value: a.email },
    { label: "연락처", value: a.phone ?? "-" },
    { label: "회사·채널", value: a.company ?? "-" },
    { label: "접수일시", value: kst(a.created_at) },
    { label: "신청 페이지", value: a.type === "to" ? "to.vigtiger.com" : a.lang === "en" ? "영문 홈페이지" : "한국어 홈페이지" },
    ...(a.source ? [{ label: "유입", value: sourceLabel(a.source) ?? "-" }] : []),
    { label: "개인정보 동의", value: a.privacy_agreed ? "동의함" : "-" },
  ];

  return (
    <>
      <AdminTop current="applications" />
      <main className="a-wrap">
        <a className="a-back" href={`/applications?type=${a.type}`}>&larr; {TYPE_LABEL[a.type]} 목록으로</a>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <span className="a-type">{TYPE_LABEL[a.type]}</span>
          <h1 className="a-h1">{a.name}{a.company ? ` · ${a.company}` : ""}</h1>
          <span className="a-badge" style={{ background: st.bg, color: st.fg }}>{STATUS_LABEL[a.status]}</span>
        </div>

        <div className="a-detail">
          <div className="a-detail-main">
            <section className="a-card a-sec">
              <h2>신청자 정보</h2>
              <dl className="a-dl">
                {basic.map((r) => (
                  <div key={r.label}>
                    <dt>{r.label}</dt>
                    <dd>
                      {r.label === "이메일" ? <a href={`mailto:${r.value}`}>{r.value}</a> : r.label === "연락처" && a.phone ? <a href={`tel:${a.phone}`}>{r.value}</a> : r.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="a-card a-sec">
              <h2>신청 내용</h2>
              <dl className="a-dl">
                {detailRows(a).map((r) => (
                  <div key={r.label}>
                    <dt>{r.label}</dt>
                    <dd>
                      {/^https?:\/\//.test(r.value) ? <a href={r.value} target="_blank" rel="noopener noreferrer">{r.value}</a> : r.value || "-"}
                    </dd>
                  </div>
                ))}
              </dl>
              <h2 style={{ marginTop: 8 }}>남긴 메시지</h2>
              <p className="a-msg">{a.message || "없음"}</p>
            </section>
          </div>
          <aside className="a-detail-side">
            {a.type === "partner" &&
              (linked ? (
                <section className="a-card a-sec ob-link">
                  <h2>티오 브랜드</h2>
                  <p>
                    <b>{linked.name_ko}</b> (코드 {linked.code}) · 담당자 계정 {linkedUsers.length}개 · {linked.active ? "리스트 노출 중" : "리스트 비노출"}
                  </p>
                  <a className="a-btn is-ghost" href={`/to/brands/${linked.id}`}>브랜드 화면으로 →</a>
                </section>
              ) : (
                <section className="a-card a-sec ob-link ob-same">
                  <h2>티오 브랜드로 등록</h2>
                  <p className="a-sub">이 신청 내용으로 브랜드를 만들고 담당자 계정까지 한 번에 발급해요.</p>
                  <a className="a-btn" href={`/applications/${a.id}/onboard`}>브랜드·담당자 계정 만들기 →</a>
                </section>
              ))}
            <EditForm id={a.id} status={a.status} note={a.admin_note ?? ""} updatedAt={kst(a.updated_at)} />
            <DeleteBox id={a.id} type={a.type} name={a.name} />
          </aside>
        </div>
      </main>
    </>
  );
}
