"use client";

import { ArrowUpRight } from "@/components/Icons";
import { track } from "@/lib/track";
import { WWW_URL } from "@/lib/tosite/site";

export type NoteView = { title: string; tip: string; kind: string; slug: string; post_date: string };

const UTM = "utm_source=to&utm_medium=family&utm_campaign=creator_note";
const day = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;

// 크리에이터 커머스 노트 — 홈페이지 인사이트에서 크리에이터에게 맞는 소식만. 글은 홈페이지에만 있고 새 창으로 연결
export default function CreatorNotes({ notes }: { notes: NoteView[] }) {
  return (
    <section className="container section stack-48 to-notes" aria-labelledby="to-notes-title">
      <div className="to-section-head">
        <div className="section-head">
          <h2 className="h2" id="to-notes-title">크리에이터 커머스 노트</h2>
          <p className="lead">대범한사람들이 매일 정리하는 업계 소식 중 크리에이터에게 필요한 내용을 골랐습니다.</p>
        </div>
        <a className="link-arrow" href={`${WWW_URL}/insights?${UTM}`} target="_blank" rel="noopener noreferrer" onClick={() => track("creator_note_click", { slug: "all" })}>
          인사이트 전체 보기
          <ArrowUpRight />
        </a>
      </div>
      <ul>
        {notes.map((n) => (
          <li key={`${n.kind}-${n.slug}-${n.title}`}>
            <a
              href={`${WWW_URL}/insights/${n.kind}/${n.slug}?${UTM}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track("creator_note_click", { slug: `${n.kind}/${n.slug}` })}
            >
              <time dateTime={n.post_date}>{day(n.post_date)}</time>
              <b>{n.title}</b>
              <span className="to-note-tip">{n.tip}</span>
              <span className="to-note-more">
                자세히 읽기
                <ArrowUpRight />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
