-- حساب پیک: جداسازی امن اطلاعات هر حساب کاربری
-- این migration داده‌ها را حذف یا تغییر نمی‌دهد؛ فقط سیاست‌های دسترسی را تنظیم می‌کند.
-- فرض: جدول‌های orders و settlements و motorcycle_expenses ستون user_id دارند.
-- اجرای این فایل، سیاست‌های قبلی همین سه جدول را جایگزین می‌کند.

alter table public.orders enable row level security;
alter table public.settlements enable row level security;
alter table public.motorcycle_expenses enable row level security;

-- سیاست‌های قبلی را پاک می‌کنیم تا یک policy باز و قدیمی، محدودیت جدید را دور نزند.
do $$
declare
  policy_row record;
begin
  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('orders', 'settlements', 'motorcycle_expenses')
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );
  end loop;
end
$$;

-- سفارش‌ها: هر کاربر فقط ردیف‌هایی را می‌بیند یا تغییر می‌دهد که user_id خود اوست.
create policy "orders_select_own" on public.orders
for select using (auth.uid() = user_id);
create policy "orders_insert_own" on public.orders
for insert with check (auth.uid() = user_id);
create policy "orders_update_own" on public.orders
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);
create policy "orders_delete_own" on public.orders
for delete using (auth.uid() = user_id);

-- تسویه‌ها
create policy "settlements_select_own" on public.settlements
for select using (auth.uid() = user_id);
create policy "settlements_insert_own" on public.settlements
for insert with check (auth.uid() = user_id);
create policy "settlements_update_own" on public.settlements
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);
create policy "settlements_delete_own" on public.settlements
for delete using (auth.uid() = user_id);

-- هزینه‌های موتور
create policy "motorcycle_expenses_select_own" on public.motorcycle_expenses
for select using (auth.uid() = user_id);
create policy "motorcycle_expenses_insert_own" on public.motorcycle_expenses
for insert with check (auth.uid() = user_id);
create policy "motorcycle_expenses_update_own" on public.motorcycle_expenses
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);
create policy "motorcycle_expenses_delete_own" on public.motorcycle_expenses
for delete using (auth.uid() = user_id);
