-- Jhyaap Station database updates.
-- This script adds campaign, stock, order-integrity, payment, and loyalty storage.
BEGIN;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS stockquantity INTEGER;

ALTER TABLE public.products
  ALTER COLUMN stockquantity DROP NOT NULL,
  ALTER COLUMN stockquantity DROP DEFAULT;

CREATE TABLE IF NOT EXISTS public.customer_app_data (
  customer_id TEXT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  data_key VARCHAR(40) NOT NULL,
  payload TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, data_key)
);

CREATE TABLE IF NOT EXISTS public.app_configs (
  config_key VARCHAR(80) PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

UPDATE public.app_configs
SET payload = '{"ids":[],"products":[]}', updated_at = now()
WHERE config_key IN ('trending_products', 'flash_sale_products');

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(120);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_fee_payment_method VARCHAR(20);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_location_url TEXT;

ALTER TABLE public.orders
  ALTER COLUMN payment_status TYPE VARCHAR(50);

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key
  ON public.orders(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  changed_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order_time
  ON public.order_status_history(order_id, changed_at);

CREATE TABLE IF NOT EXISTS public.customer_loyalty_accounts (
  customer_id TEXT PRIMARY KEY REFERENCES public.customers(id) ON DELETE CASCADE,
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_loyalty_transactions (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('earn', 'redeem', 'refund')),
  points INTEGER NOT NULL CHECK (points > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (customer_id, order_id, transaction_type)
);

CREATE INDEX IF NOT EXISTS idx_customer_loyalty_transactions_customer_time
  ON public.customer_loyalty_transactions(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  customer_id TEXT,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  method TEXT NOT NULL DEFAULT 'cod',
  status TEXT NOT NULL DEFAULT 'pending',
  transaction_reference TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_idempotency_key
  ON public.payments(idempotency_key);

COMMIT;
