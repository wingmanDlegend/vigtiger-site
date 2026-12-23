-- 직원이 관리 사이트에서 올린 제안서 (브랜드 화면에는 안 보임)
alter table public.to_product_imports add column if not exists by_admin boolean not null default false;
-- 줄인 묶음 파일 여유분 (원본 수백 MB는 브라우저에서 줄여 올림)
update storage.buckets set file_size_limit = 31457280 where id = 'proposals';
