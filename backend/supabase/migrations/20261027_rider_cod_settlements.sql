-- Rider COD collection and remittance tracking for admin settlements.
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS cash_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS online_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rider_id TEXT REFERENCES public.rider_credentials(id);

UPDATE public.payments
SET cash_amount = CASE WHEN method IN ('cod', 'cash') THEN amount ELSE cash_amount END,
    online_amount = CASE
      WHEN method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN amount
      ELSE online_amount
    END
WHERE cash_amount = 0 AND online_amount = 0;

UPDATE public.payments p
SET rider_id = o.rider_id
FROM public.orders o
WHERE p.order_id = o.id
  AND p.rider_id IS NULL
  AND o.payment_method = 'cod'
  AND o.status = 'delivered'
  AND p.method IN ('cod', 'online', 'split')
  AND o.rider_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_rider_order
  ON public.payments(rider_id, order_id);

CREATE TABLE IF NOT EXISTS public.rider_cod_settlements (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL REFERENCES public.rider_credentials(id),
  settlement_date DATE NOT NULL,
  reference VARCHAR(120),
  notes TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'void')),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rider_cod_settlement_items (
  id TEXT PRIMARY KEY,
  settlement_id TEXT NOT NULL
    REFERENCES public.rider_cod_settlements(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES public.orders(id),
  cash_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (cash_amount >= 0),
  online_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (online_amount >= 0),
  CHECK (cash_amount + online_amount > 0),
  UNIQUE (settlement_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_rider_cod_settlements_rider_date
  ON public.rider_cod_settlements(rider_id, settlement_date DESC);

CREATE INDEX IF NOT EXISTS idx_rider_cod_settlement_items_order
  ON public.rider_cod_settlement_items(order_id);
