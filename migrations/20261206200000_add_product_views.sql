begin;

create table if not exists public.product_view_totals (
  product_id uuid primary key references public.products(id) on delete cascade,
  view_count bigint not null default 0 check (view_count >= 0)
);

create table if not exists public.product_view_visits (
  product_id uuid not null references public.products(id) on delete cascade,
  visitor_hash text not null,
  viewed_at timestamptz not null,
  primary key (product_id, visitor_hash)
);

create index if not exists idx_product_view_visits_expiry
  on public.product_view_visits (product_id, viewed_at);

alter table public.product_view_totals enable row level security;
alter table public.product_view_visits enable row level security;
revoke all on table public.product_view_totals, public.product_view_visits from public, anon, authenticated;
grant select, insert, update on table public.product_view_totals to service_role;
grant select, insert, update, delete on table public.product_view_visits to service_role;

create or replace function public.record_product_view(p_product_id uuid, p_visitor_hash text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  seen_at timestamptz := statement_timestamp();
  total bigint;
begin
  perform 1 from public.products where id = p_product_id for key share;
  if not found then
    return null;
  end if;

  if p_visitor_hash is not null then
    delete from public.product_view_visits
    where product_id = p_product_id and viewed_at <= seen_at - interval '48 hours';

    insert into public.product_view_visits as visits (product_id, visitor_hash, viewed_at)
    values (p_product_id, p_visitor_hash, seen_at)
    on conflict (product_id, visitor_hash) do update
      set viewed_at = excluded.viewed_at
      where visits.viewed_at <= excluded.viewed_at - interval '24 hours';

    if found then
      insert into public.product_view_totals as totals (product_id, view_count)
      values (p_product_id, 1)
      on conflict (product_id) do update
        set view_count = totals.view_count + 1
      returning view_count into total;
      return total;
    end if;
  end if;

  select view_count into total from public.product_view_totals where product_id = p_product_id;
  return coalesce(total, 0);
end;
$$;

revoke execute on function public.record_product_view(uuid, text) from public, anon, authenticated;
grant execute on function public.record_product_view(uuid, text) to service_role;

commit;
