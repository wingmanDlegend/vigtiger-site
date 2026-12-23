-- 우리가 받은 제안서로 고칠 제품 정보: 상품 담당자가 확인한 뒤 반영
create table if not exists public.to_product_updates (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.to_products (id) on delete cascade,
  brand_id uuid not null references public.partner_brands (id) on delete cascade,
  changes jsonb not null default '{}' check (jsonb_typeof(changes) = 'object'),
  checks jsonb not null default '[]' check (jsonb_typeof(checks) = 'array'),
  applied jsonb not null default '[]' check (jsonb_typeof(applied) = 'array'),
  source text check (source is null or char_length(source) <= 200),
  status text not null default 'pending' check (status in ('pending', 'done', 'dismissed')),
  dismiss_reason text,
  created_by uuid,
  created_label text,
  decided_label text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.to_product_updates is '제품 정보 수정안 (직원이 올리고 상품 담당자가 확인 후 반영) — 서버 전용';
comment on column public.to_product_updates.changes is '아직 반영하지 않은 항목과 값';
comment on column public.to_product_updates.checks is '확인할 점 [{text, field?, done}] — field가 있으면 확인 전에는 그 항목을 반영할 수 없음';
comment on column public.to_product_updates.applied is '반영 기록 [{at, by, fields: {항목: {from, to}}}]';
create unique index if not exists to_product_updates_one_pending on public.to_product_updates (product_id) where status = 'pending';
create index if not exists to_product_updates_status_idx on public.to_product_updates (status, created_at desc);
create index if not exists to_product_updates_brand_idx on public.to_product_updates (brand_id);
alter table public.to_product_updates enable row level security;
revoke all on public.to_product_updates from anon, authenticated;
grant select, insert, update, delete on public.to_product_updates to service_role;
