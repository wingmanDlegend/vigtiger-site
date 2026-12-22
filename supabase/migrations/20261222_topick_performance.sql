-- 티오픽 메일 성과 측정
alter table public.applications add column if not exists source jsonb
  check (source is null or (jsonb_typeof(source) = 'object' and pg_column_size(source) < 1000));
comment on column public.applications.source is '유입 경로: 티오픽 메일 회차(campaign)·누른 자리(content)·누른 시각';

alter table public.to_mails
  add column if not exists stats jsonb,
  add column if not exists review jsonb;
comment on column public.to_mails.stats is '스티비 발송 성공·오픈·클릭 수 (자동 조회 또는 직접 입력)';
comment on column public.to_mails.review is '성과 분석과 다음 회차에 반영할 점';

create table if not exists public.topick_visits (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  send_date date not null,
  content text check (content is null or content ~ '^([0-9a-f]{8}|hero|all|contact)$')
);
comment on table public.topick_visits is '티오픽 메일 링크로 들어온 티오 방문 (회차·누른 자리만, 개인정보 없음) — 서버 전용';
create index if not exists topick_visits_send_date_idx on public.topick_visits (send_date, content);
alter table public.topick_visits enable row level security;
revoke all on public.topick_visits from anon, authenticated;
grant select, insert, delete on public.topick_visits to service_role;

create or replace view public.topick_visit_counts with (security_invoker = true) as
  select send_date, content, count(*)::int as visits from public.topick_visits group by send_date, content;
revoke all on public.topick_visit_counts from anon, authenticated;
grant select on public.topick_visit_counts to service_role;
