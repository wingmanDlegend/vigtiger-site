-- 티오 첫 화면 '크리에이터 커머스 노트' (글당 0~2건, [{title, tip}])
alter table public.insight_posts add column if not exists creator_notes jsonb
  check (creator_notes is null or (jsonb_typeof(creator_notes) = 'array' and jsonb_array_length(creator_notes) <= 2));
comment on column public.insight_posts.creator_notes is '티오 첫 화면 크리에이터 커머스 노트 [{title, tip}] 0~2건';
