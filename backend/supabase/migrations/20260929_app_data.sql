CREATE TABLE IF NOT EXISTS public.customer_app_data (
  customer_id text NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  data_key varchar(40) NOT NULL,
  payload text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, data_key)
);

CREATE TABLE IF NOT EXISTS public.app_configs (
  config_key varchar(80) PRIMARY KEY,
  payload text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
