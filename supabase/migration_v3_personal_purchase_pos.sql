-- Courier Ledger v3: track whether the personal purchase is already included in the office POS total.
-- Run this migration once in the Supabase SQL Editor before deploying v3.
ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS personal_purchase_in_pos boolean NOT NULL DEFAULT false;
