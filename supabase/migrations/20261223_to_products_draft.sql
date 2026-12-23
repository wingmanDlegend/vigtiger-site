-- 저장만 하고 아직 등록을 요청하지 않은 제품 (브랜드 화면에만 보임)
alter table public.to_products drop constraint if exists to_products_status_check;
alter table public.to_products add constraint to_products_status_check check (status in ('draft', 'pending', 'approved', 'rejected', 'hidden'));
-- 저장만 한 제품에 딸린 확인할 점: 등록을 요청하면 pending으로 바뀌어 직원에게 보임
alter table public.to_product_updates drop constraint if exists to_product_updates_status_check;
alter table public.to_product_updates add constraint to_product_updates_status_check check (status in ('draft', 'pending', 'done', 'dismissed'));
