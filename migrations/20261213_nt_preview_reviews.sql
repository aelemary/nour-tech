create table public.nt_preview_reviews (
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null,
 user_id text not null,
 rating smallint not null check (rating between 1 and 5),
 comment text not null check (char_length(btrim(comment)) between 3 and 1000),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),
 unique(product_id,user_id)
);
alter table public.nt_preview_reviews enable row level security;
revoke all on public.nt_preview_reviews from public,anon,authenticated;
grant select,insert,update on public.nt_preview_reviews to service_role;
create index nt_preview_reviews_feed on public.nt_preview_reviews(product_id,status,created_at desc);
