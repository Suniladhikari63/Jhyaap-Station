-- Safe, additive Supabase updates for the recent inventory, checkout,
-- customer-app, campaign, payment, and loyalty changes.
-- Does not delete products, clear campaigns, or reset existing data.
-- Run in the Supabase SQL Editor after the base application schema exists.

BEGIN;

-- Customer map/address coordinates used by checkout.
ALTER TABLE public.customer_addresses
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location_url TEXT;

CREATE INDEX IF NOT EXISTS idx_customer_addresses_coordinates
  ON public.customer_addresses(latitude, longitude)
  WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

-- Nullable tracked stock lets the storefront availability flag continue to
-- work for products whose exact quantity has not yet been entered.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS stockquantity INTEGER;

ALTER TABLE public.products
  ALTER COLUMN stockquantity DROP NOT NULL,
  ALTER COLUMN stockquantity DROP DEFAULT;

-- Durable customer-side application state and site configuration.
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

-- Checkout idempotency and the QR wallet used to prepay a COD delivery fee.
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(120),
  ADD COLUMN IF NOT EXISTS delivery_fee_payment_method VARCHAR(20),
  ADD COLUMN IF NOT EXISTS delivery_location_url TEXT,
  ADD COLUMN IF NOT EXISTS payment_status VARCHAR(50) DEFAULT 'pending';

ALTER TABLE public.orders
  ALTER COLUMN payment_status TYPE VARCHAR(50);

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key
  ON public.orders(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Persistent order status timeline.
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  changed_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order_time
  ON public.order_status_history(order_id, changed_at);

-- Server-managed loyalty balances and transaction ledger.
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

-- Payment records and idempotency key used by retry-safe order/payment writes.
CREATE TABLE IF NOT EXISTS public.payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  customer_id TEXT,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  method TEXT NOT NULL DEFAULT 'cod',
  status TEXT NOT NULL DEFAULT 'pending',
  transaction_reference TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_idempotency_key
  ON public.payments(idempotency_key);

-- Auditable manual adjustments, sales, and returns. Product-name snapshots
-- preserve history even after a product is removed.
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id TEXT PRIMARY KEY,
  product_id TEXT,
  product_name TEXT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('add', 'subtract', 'sale', 'return')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  previous_quantity INTEGER NOT NULL CHECK (previous_quantity >= 0),
  new_quantity INTEGER NOT NULL CHECK (new_quantity >= 0),
  reason TEXT,
  reference_id TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.inventory_movements
  ADD COLUMN IF NOT EXISTS product_name TEXT;

UPDATE public.inventory_movements AS movement
SET product_name = COALESCE(
  (SELECT product.name
   FROM public.products AS product
   WHERE product.id = movement.product_id),
  'Deleted product'
)
WHERE movement.product_name IS NULL;

UPDATE public.inventory_movements AS movement
SET product_id = NULL
WHERE movement.product_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.products AS product WHERE product.id = movement.product_id
  );

ALTER TABLE public.inventory_movements
  ALTER COLUMN product_name SET NOT NULL,
  ALTER COLUMN product_id DROP NOT NULL;

ALTER TABLE public.inventory_movements
  DROP CONSTRAINT IF EXISTS inventory_movements_product_id_fkey;

ALTER TABLE public.inventory_movements
  ADD CONSTRAINT inventory_movements_product_id_fkey
  FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_created
  ON public.inventory_movements(product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_created
  ON public.inventory_movements(created_at DESC);

-- Keep new application tables inaccessible to anon/authenticated Supabase API
-- roles; the FastAPI backend accesses them using its server-side DB credentials.
DO $$
DECLARE
  table_name TEXT;
  policy_record RECORD;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'customer_app_data',
    'app_configs',
    'order_status_history',
    'customer_loyalty_accounts',
    'customer_loyalty_transactions',
    'inventory_movements',
    'payments'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    FOR policy_record IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = table_name
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', policy_record.policyname, table_name);
    END LOOP;
    EXECUTE format(
      'CREATE POLICY "service role only %s" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
      table_name, table_name
    );
  END LOOP;
END $$;

COMMIT;

-- Optional verification: each query should return the listed schema object.
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (table_name, column_name) IN (
    ('products', 'stockquantity'),
    ('orders', 'idempotency_key'),
    ('orders', 'delivery_fee_payment_method'),
    ('customer_addresses', 'latitude'),
    ('customer_addresses', 'longitude')
  )
ORDER BY table_name, column_name;

SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'customer_app_data',
    'app_configs',
    'order_status_history',
    'customer_loyalty_accounts',
    'customer_loyalty_transactions',
    'inventory_movements',
    'payments'
  )
ORDER BY tablename;
