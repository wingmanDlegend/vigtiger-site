-- 등록하지 않기로 한 분석 결과를 목록에서 지울 수 있게
alter table public.to_product_imports drop constraint if exists to_product_imports_status_check;
alter table public.to_product_imports add constraint to_product_imports_status_check check (status in ('uploading', 'analyzing', 'ready', 'submitted', 'failed', 'discarded'));
