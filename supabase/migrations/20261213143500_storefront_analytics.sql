create table public.nt_store_events (
  id bigint generated always as identity primary key,
  at_time timestamptz not null default now(),
  visitor text not null check(length(visitor)=64),
  kind text not null check(kind in ('visit','view','cart','whatsapp','search','checkout','ordered')),
  product_id uuid references public.products(id) on delete set null,
  term text check(length(term) between 1 and 80),
  matches integer check(matches>=0),
  attempt uuid,
  unique(visitor,attempt,kind)
);
alter table public.nt_store_events enable row level security;
revoke all on public.nt_store_events from public, anon, authenticated;
grant select,insert,delete on public.nt_store_events to service_role;
create index nt_store_time on public.nt_store_events(at_time);
create index nt_store_rate on public.nt_store_events(visitor,at_time);

create function public.nt_store_record(v text,k text,p uuid default null,q text default null,n integer default null,a uuid default null)
returns void language plpgsql set search_path='' as $$
begin
 if k <> 'ordered' and (select count(*) from public.nt_store_events where visitor=v and at_time>now()-interval '1 minute')>=60 then return; end if;
 insert into public.nt_store_events(visitor,kind,product_id,term,matches,attempt) values(v,k,p,q,n,a)
 on conflict(visitor,attempt,kind) do nothing;
 if random()<0.01 then
   delete from public.nt_store_events where id in (select id from public.nt_store_events where at_time<now()-interval '91 days' limit 1000);
 end if;
end $$;

create function public.nt_store_report(days integer)
returns jsonb language sql stable set search_path='' as $$
with bounds as (select now()-make_interval(days=>least(greatest(days,1),90)) as start_time),
e as materialized (select * from public.nt_store_events,bounds where at_time>=start_time),
attempts as (
 select s.id,case when f.id is not null then 'submitted'
   when s.at_time<=now()-interval '30 minutes' then 'abandoned' else 'open' end as stage
 from e s left join e f on f.visitor=s.visitor and s.attempt=f.attempt and f.kind='ordered'
 where s.kind='checkout'
),
pairs as (
 select product_id,visitor,count(*) filter(where kind='view') as views,
 count(*) filter(where kind='cart') as adds,count(*) filter(where kind='whatsapp') as clicks,
 coalesce(max(at_time) filter(where kind='cart')>=min(at_time) filter(where kind='view'),false) as converted
 from e where product_id is not null group by product_id,visitor
),
traffic as (
 select product_id,sum(views) as views,count(*) filter(where views>0) as viewers,
 sum(adds) as adds,sum(clicks) as clicks,count(*) filter(where converted) as converted
 from pairs group by product_id
),
sales as (
 select i.product_id,sum(i.quantity) as units,sum(i.unit_price*i.quantity) as revenue
 from public.order_items i join public.orders o on i.order_id=o.id cross join bounds
 where o.status='completed' and o.created_at>=start_time group by i.product_id
),
items as (
 select p.id,p.title,coalesce(b.name,'Unbranded') as brand,p.type as category,
 coalesce(t.views,0) as views,coalesce(t.viewers,0) as viewers,coalesce(t.adds,0) as adds,
 coalesce(t.clicks,0) as clicks,coalesce(t.converted,0) as converted,
 coalesce(s.units,0) as units,coalesce(s.revenue,0) as revenue
 from public.products p left join public.brands b on b.id=p.brand_id
 left join traffic t on t.product_id=p.id left join sales s on s.product_id=p.id
),
searches as (select term,count(*) as hits,count(*) filter(where matches=0) as misses from e where kind='search' group by term)
select jsonb_build_object(
 'visitors',(select count(distinct visitor) from e),
 'views',(select count(*) from e where kind='view'),
 'viewers',(select count(distinct visitor) from pairs where views>0),
 'converted',(select count(distinct visitor) from pairs where converted),
 'adds',(select count(*) from e where kind='cart'),
 'clicks',(select count(*) from e where kind='whatsapp'),
 'starts',(select count(*) from attempts),
 'submitted',(select count(*) from attempts where stage='submitted'),
 'abandoned',(select count(*) from attempts where stage='abandoned'),
 'revenue',(select coalesce(sum(revenue),0) from sales),
 'orders',(select count(*) from public.orders,bounds where status='completed' and created_at>=start_time),
 'products',(select jsonb_agg(items order by revenue desc,units desc,views desc,title) from items),
 'popular',(select jsonb_agg(x) from (select * from searches order by hits desc,term limit 30)x),
 'missed',(select jsonb_agg(x) from (select * from searches where misses>0 order by misses desc,term limit 30)x)
) $$;
revoke all on function public.nt_store_record(text,text,uuid,text,integer,uuid),public.nt_store_report(integer) from public,anon,authenticated;
grant execute on function public.nt_store_record(text,text,uuid,text,integer,uuid),public.nt_store_report(integer) to service_role;
notify pgrst,'reload schema';