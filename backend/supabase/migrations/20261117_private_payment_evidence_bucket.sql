INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'payment-evidence',
  'payment-evidence',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET
  name = EXCLUDED.name,
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS payment_evidence_service_role_only ON storage.objects;
CREATE POLICY payment_evidence_service_role_only
ON storage.objects
FOR ALL
TO service_role
USING (bucket_id = 'payment-evidence')
WITH CHECK (bucket_id = 'payment-evidence');
