-- 협찬·대여 대신 제품 지원 방식 하나로. 협찬이 가능하다고 적혀 있던 제품은 방식을 알 수 없어 비워 둠
-- (sponsor·rental 칸은 예전 값 확인용으로 남겨 두고 더 쓰지 않음)
alter table public.to_products add column if not exists support text;
alter table public.to_products drop constraint if exists to_products_support_check;
alter table public.to_products add constraint to_products_support_check check (support in ('free', 'conditional', 'paid', 'rental_only'));
alter table public.to_products alter column sponsor set default false;
alter table public.to_products alter column rental set default false;
update public.to_products set support = 'rental_only' where support is null and rental and not sponsor;
