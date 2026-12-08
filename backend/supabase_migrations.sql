-- Supabase Migrations for Jhyaap Station
-- Run these in Supabase SQL Editor to update the database schema

-- Keep rider account activation separate from online delivery availability.
ALTER TABLE public.rider_credentials
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT TRUE;

-- Migration 1: Add order_number column to orders table
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_number INTEGER;

-- Migration 2: Create sequence for order_number
CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1;

-- Migration 3: Update existing orders without order_number
-- This assigns sequential numbers to existing orders
DO $$
DECLARE
    max_num INTEGER;
    order_record RECORD;
BEGIN
    -- Get current max order number (cast to integer to handle type mismatch)
    SELECT COALESCE(MAX(CAST(order_number AS INTEGER)), 0) INTO max_num FROM orders;
    
    -- Update orders without order_number
    FOR order_record IN 
        SELECT id FROM orders WHERE order_number IS NULL OR CAST(order_number AS INTEGER) = 0
    LOOP
        max_num := max_num + 1;
        UPDATE orders SET order_number = max_num::TEXT WHERE id = order_record.id;
        RAISE NOTICE 'Updated order % to order_number %', order_record.id, max_num;
    END LOOP;
END $$;

-- Migration 4: Add index on order_number for better query performance
CREATE INDEX IF NOT EXISTS idx_orders_order_number ON orders(order_number);

-- Migration 5: Ensure customers table has all required columns
ALTER TABLE customers ADD COLUMN IF NOT EXISTS password_hash TEXT DEFAULT '';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- Migration 6: Add indexes for customers table
CREATE INDEX IF NOT EXISTS idx_customers_phone_number ON customers(phone_number);
CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email);

-- Migration 7: Add indexes for orders table
CREATE INDEX IF NOT EXISTS idx_orders_rider_id ON orders(rider_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id);

-- Migration 8: Track the amount still due for each order
ALTER TABLE orders ADD COLUMN IF NOT EXISTS remaining_due DOUBLE PRECISION;
UPDATE orders SET remaining_due = total WHERE remaining_due IS NULL;

-- Verify the migration
SELECT 
    'orders table has order_number column' as check_result,
    COUNT(*) as count
FROM information_schema.columns 
WHERE table_name = 'orders' AND column_name = 'order_number';

SELECT 
    'orders with order_number assigned' as check_result,
    COUNT(*) as count
FROM orders 
WHERE order_number IS NOT NULL AND CAST(order_number AS INTEGER) > 0;

-- COD payment verification and rider finance ledger (additive; do not apply to a live DB without review).
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS reference VARCHAR(160),
  ADD COLUMN IF NOT EXISTS evidence_url TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS tip_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tip_status VARCHAR(30),
  ADD COLUMN IF NOT EXISTS verified_amount NUMERIC(14, 2),
  ADD COLUMN IF NOT EXISTS verified_by TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS decision_reason TEXT;

UPDATE public.payments
SET verified_amount = amount
WHERE verified_amount IS NULL
  AND status IN ('paid', 'completed', 'succeeded');

ALTER TABLE public.rider_cod_settlements
  ADD COLUMN IF NOT EXISTS method VARCHAR(30),
  ADD COLUMN IF NOT EXISTS evidence_url TEXT,
  ADD COLUMN IF NOT EXISTS submitted_by TEXT,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS submission_source VARCHAR(30);

CREATE UNIQUE INDEX IF NOT EXISTS idx_rider_cod_settlement_idempotency
  ON public.rider_cod_settlements(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.rider_tips (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL REFERENCES public.rider_credentials(id),
  order_id TEXT NOT NULL REFERENCES public.orders(id),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  method VARCHAR(30) NOT NULL,
  reference VARCHAR(160),
  evidence_url TEXT,
  notes TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'reported',
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rider_deduction_requests (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL REFERENCES public.rider_credentials(id),
  requested_amount NUMERIC(14, 2) NOT NULL CHECK (requested_amount > 0),
  approved_amount NUMERIC(14, 2),
  reason TEXT NOT NULL,
  evidence_url TEXT,
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  decision_reason TEXT,
  idempotency_key TEXT UNIQUE,
  decided_by TEXT,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.financial_audit_events (
  id TEXT PRIMARY KEY,
  actor_type VARCHAR(30) NOT NULL,
  actor_id TEXT,
  event_type VARCHAR(80) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rider_tips_rider_created
  ON public.rider_tips(rider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rider_deduction_rider_status
  ON public.rider_deduction_requests(rider_id, status);
CREATE INDEX IF NOT EXISTS idx_financial_audit_entity
  ON public.financial_audit_events(entity_type, entity_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_financial_audit_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'financial_audit_events is append-only';
END;
$$;

DROP TRIGGER IF EXISTS financial_audit_events_append_only
  ON public.financial_audit_events;
CREATE TRIGGER financial_audit_events_append_only
  BEFORE UPDATE OR DELETE ON public.financial_audit_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_audit_mutation();

DO $$
DECLARE
  table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'payments',
    'rider_cod_settlements',
    'rider_cod_settlement_items',
    'rider_tips',
    'rider_deduction_requests',
    'financial_audit_events'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', table_name || '_service_role_only', table_name);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
      table_name || '_service_role_only',
      table_name
    );
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', table_name);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', table_name);
  END LOOP;
END;
$$;
