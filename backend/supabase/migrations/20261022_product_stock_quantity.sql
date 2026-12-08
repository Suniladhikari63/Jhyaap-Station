ALTER TABLE public.products
ADD COLUMN IF NOT EXISTS stockquantity INTEGER;

ALTER TABLE public.products
ALTER COLUMN stockquantity DROP NOT NULL,
ALTER COLUMN stockquantity DROP DEFAULT;
