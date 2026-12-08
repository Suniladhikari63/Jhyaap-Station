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

ALTER TABLE public.inventory_movements ADD COLUMN IF NOT EXISTS product_name TEXT;

UPDATE public.inventory_movements AS movement
SET product_name = COALESCE(
  (SELECT product.name FROM public.products AS product WHERE product.id = movement.product_id),
  'Deleted product'
)
WHERE product_name IS NULL;

ALTER TABLE public.inventory_movements ALTER COLUMN product_name SET NOT NULL;
ALTER TABLE public.inventory_movements ALTER COLUMN product_id DROP NOT NULL;
ALTER TABLE public.inventory_movements DROP CONSTRAINT IF EXISTS inventory_movements_product_id_fkey;
ALTER TABLE public.inventory_movements
  ADD CONSTRAINT inventory_movements_product_id_fkey
  FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_inventory_movements_product_created
  ON public.inventory_movements(product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_created
  ON public.inventory_movements(created_at DESC);
