-- 브랜드가 올린 상품 제안서를 AI가 분석한 결과 (확인 후 제품 등록 요청으로 넘어감)
create table if not exists public.to_product_imports (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.partner_brands (id) on delete cascade,
  created_by uuid,
  created_label text,
  status text not null default 'uploading' check (status in ('uploading', 'analyzing', 'ready', 'submitted', 'failed')),
  files jsonb not null default '[]' check (jsonb_typeof(files) = 'array'),
  result jsonb,
  error text,
  created_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.to_product_imports is '파트너스 상품 제안서 AI 분석 기록 — 서버 전용';
comment on column public.to_product_imports.files is '올린 파일 [{name, path, size}] — 원본은 분석이 끝나면 저장소에서 지움';
create index if not exists to_product_imports_brand_idx on public.to_product_imports (brand_id, created_at desc);
alter table public.to_product_imports enable row level security;
revoke all on public.to_product_imports from anon, authenticated;
grant select, insert, update, delete on public.to_product_imports to service_role;

-- 제안서 원본을 잠깐 두는 비공개 저장소 (공급가가 들어 있어 공개 금지)
insert into storage.buckets (id, name, public, file_size_limit)
values ('proposals', 'proposals', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;
