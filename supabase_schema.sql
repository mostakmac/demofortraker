-- Run this entire script in Supabase Dashboard > SQL Editor.
-- Each account must sign in. Authenticated users in this demo share the same order list.
create table if not exists public.orders (
  order_id bigint primary key check (order_id > 0),
  customer text not null check (char_length(trim(customer)) between 1 and 49),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 10),
  status text not null default 'Pending' check (status in ('Pending','Packed','Shipped')),
  created_at timestamptz not null default now()
);

create or replace function public.enforce_order_status_progress()
returns trigger
language plpgsql
as $$
begin
  if new.status = old.status then
    return new;
  end if;
  if not (
    (old.status = 'Pending' and new.status = 'Packed') or
    (old.status = 'Packed' and new.status = 'Shipped')
  ) then
    raise exception 'Invalid status transition. Allowed: Pending -> Packed -> Shipped.';
  end if;
  return new;
end;
$$;

drop trigger if exists order_status_progress_guard on public.orders;
create trigger order_status_progress_guard
before update of status on public.orders
for each row execute function public.enforce_order_status_progress();

alter table public.orders enable row level security;

drop policy if exists "Authenticated users can view orders" on public.orders;
create policy "Authenticated users can view orders"
on public.orders for select to authenticated using (true);

drop policy if exists "Authenticated users can create orders" on public.orders;
create policy "Authenticated users can create orders"
on public.orders for insert to authenticated with check (
  status = 'Pending'
  and jsonb_typeof(items) = 'array'
  and jsonb_array_length(items) between 1 and 10
);

drop policy if exists "Authenticated users can update orders" on public.orders;
create policy "Authenticated users can update orders"
on public.orders for update to authenticated using (true) with check (
  status in ('Pending','Packed','Shipped')
);
