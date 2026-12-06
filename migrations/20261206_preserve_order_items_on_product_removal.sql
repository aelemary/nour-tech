begin;

alter table public.order_items
  add column if not exists product_title text,
  alter column product_id drop not null;

update public.order_items as item
set product_title = product.title
from public.products as product
where item.product_id = product.id and item.product_title is null;

-- Deployed and legacy installations may use different constraint names.
do $$
declare
  product_fk record;
begin
  for product_fk in
    select constraint_row.conname
    from pg_constraint as constraint_row
    join pg_attribute as column_row
      on column_row.attrelid = constraint_row.conrelid
      and column_row.attname = 'product_id'
    where constraint_row.contype = 'f'
      and constraint_row.conrelid = 'public.order_items'::regclass
      and constraint_row.confrelid = 'public.products'::regclass
      and constraint_row.conkey = array[column_row.attnum]
  loop
    execute format('alter table public.order_items drop constraint %I', product_fk.conname);
  end loop;
end $$;

alter table public.order_items
  add constraint order_items_product_id_fkey
  foreign key (product_id) references public.products(id) on delete set null;

create index if not exists idx_order_items_product_id on public.order_items(product_id);

create or replace function public.snapshot_order_item_product_title()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.product_id is not null then
    select title into new.product_title from public.products where id = new.product_id;
  end if;
  return new;
end;
$$;

drop trigger if exists snapshot_order_item_product_title on public.order_items;
create trigger snapshot_order_item_product_title
before insert or update of product_id on public.order_items
for each row execute function public.snapshot_order_item_product_title();

commit;
