# Courier Ledger v3.0.0

- Replaced all user-facing calendar date inputs with Jalali date entry and Jalali display, while keeping ISO dates in Supabase for backward compatibility.
- Removed the customer-change and other-expense order fields from the form and exports.
- Added explicit tracking for whether a personal purchase paid from the courier’s pocket is already included in the office POS total. Purchases outside the POS are added to the office receivable; purchases inside the POS are not double-counted. Personal purchases are reimbursed at 100% and are excluded from the 20% commission base.
- Replaced the pull-to-refresh instruction with a compact refresh icon button; pull-to-refresh remains supported.
- Added the selected Jalali date range to the motorcycle-expense summary label.
- Added Supabase migration `supabase/migration_v3_personal_purchase_pos.sql`.
- Updated package and Android artifact version naming to v3.

## Deployment note

Run the v3 Supabase migration before deploying. For older orders with a personal-purchase amount already included in the office POS total, edit the order and enable “مبلغ خرید شخصی داخل مبلغ پوز دفتر ثبت شده است” to prevent double-counting.
