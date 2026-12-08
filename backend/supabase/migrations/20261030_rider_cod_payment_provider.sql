-- Store the selected provider for rider-collected digital COD payments.
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS online_provider VARCHAR(30);
