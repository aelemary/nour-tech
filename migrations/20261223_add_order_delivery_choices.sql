begin;

-- Stores the choices made at checkout. The site works before this is applied:
-- until then the payment method and delivery fee are written into the order notes.
alter table public.orders
  add column if not exists governorate text,
  add column if not exists delivery_fee numeric check (delivery_fee >= 0),
  add column if not exists payment_method text;

commit;

notify pgrst, 'reload schema';
