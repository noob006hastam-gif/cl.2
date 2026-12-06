-- حساب پیک — ساختار کامل دیتابیس (مرجع)
-- ساخته‌شده از روی کد برنامه؛ قبلاً در مخزن فقط migrationها بودند و تعریف جدول‌های orders و settlements وجود نداشت.
--
-- • پروژهٔ جدید Supabase: این فایل را یک‌بار در SQL Editor اجرا کن، بعد migration_user_isolation.sql را.
-- • پروژهٔ فعلی: لازم نیست اجرا کنی. همهٔ دستورها idempotent هستند (create ... if not exists) و داده را تغییر نمی‌دهند.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  order_number text not null,
  order_date date not null default current_date,
  order_time time,
  fare bigint not null default 0 check (fare >= 0),
  invoice_amount bigint not null default 0 check (invoice_amount >= 0),
  cash_received bigint not null default 0 check (cash_received >= 0),
  card_transfer bigint not null default 0 check (card_transfer >= 0),
  office_pos bigint not null default 0 check (office_pos >= 0),
  personal_purchase bigint not null default 0 check (personal_purchase >= 0),
  personal_purchase_in_pos boolean not null default false,
  status text not null default 'settled' check (status in ('pending', 'settled', 'cancelled')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  office_transfer_received bigint not null default 0 check (office_transfer_received >= 0),
  cash_handed_over bigint not null default 0 check (cash_handed_over >= 0),
  commission_paid bigint not null default 0 check (commission_paid >= 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- اختیاری و بی‌خطر: سرعت خواندن لیست‌ها را بالا می‌برد (برای جدول‌های موجود هم می‌توان اجرا کرد).
create index if not exists orders_user_date_idx on public.orders (user_id, order_date desc);
create index if not exists settlements_user_end_idx on public.settlements (user_id, period_end desc);

-- اختیاری: جلوگیری از ثبت دوبارهٔ یک شماره سفارش برای یک کاربر.
-- فقط اگر مطمئنی شمارهٔ سفارش دفترها با هم تداخل ندارد، و فقط وقتی داده‌ی تکراری ندارد، از حالت کامنت دربیاور:
-- create unique index if not exists orders_user_number_uidx on public.orders (user_id, order_number);

-- جدول motorcycle_expenses در migration_motorcycle_expenses.sql تعریف شده است.
