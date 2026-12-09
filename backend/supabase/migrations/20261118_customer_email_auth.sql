DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.customers
    WHERE email IS NOT NULL
      AND trim(email) <> ''
    GROUP BY lower(trim(email))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot enable customer email sign-in: duplicate email addresses exist (case-insensitive). Resolve duplicates in public.customers, then rerun this migration.';
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_email_normalized_unique
  ON public.customers (lower(trim(email)))
  WHERE email IS NOT NULL AND trim(email) <> '';
