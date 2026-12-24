-- 조건부 제품 지원일 때의 조건 (크리에이터에게 공개)
alter table public.to_products add column if not exists support_note text;
