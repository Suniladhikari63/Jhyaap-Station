# Backend Production Checklist

## Code safeguards completed

- `SECRET_KEY` and `BACKEND_API_KEY` are required and must be at least 32 characters.
- `DEBUG=true` is rejected in production.
- Production rejects SQLite, requires PostgreSQL, and fails on PostgreSQL connection errors.
- Production rejects mock OTPs, fixed test OTP codes, and localhost Redis URLs.
- Rate limiting uses the configured Redis service so limits are shared across backend workers.
- `/health` checks PostgreSQL and Redis and returns `503` when either dependency is unavailable.
- CORS uses configured origins; development localhost origins are development-only.
- Auth, OTP request, OTP verification, and admin login routes have strict rate limits.
- Security headers and HTTPS redirect middleware activate in production.
- Unused Google Maps SDK modules and dependencies were removed. Leaflet/OpenStreetMap maps remain.

## Deployment configuration required

- [ ] Set `APP_ENV=production` and `DEBUG=false`.
- [ ] Generate and store fresh `SECRET_KEY` and `BACKEND_API_KEY` values.
- [ ] Rotate any credentials that appeared in local files, documentation, chat, or Git history.
- [ ] Set `USE_POSTGRESQL=true` and provide a managed PostgreSQL `DATABASE_URL`.
- [ ] Apply `backend/supabase_migrations.sql`, then the dated migrations in `backend/supabase/migrations/` in order; verify all endpoint tables and indexes.
- [ ] Do not run `backend/supabase/FINAL_DATABASE_UPDATE.sql` on a populated catalog unless intended: its final statement deletes every row from `public.products`.
- [ ] Configure managed Redis through `REDIS_URL`.
- [ ] Set `OTP_MODE=sparrow` or another real provider and configure SMS credentials.
- [ ] Set `ALLOWED_ORIGINS` or `FRONTEND_ORIGIN` to deployed frontend domains only.
- [ ] Configure `VITE_BACKEND_API_URL` for the Nightowl, Admin, and Rider production builds. Production builds now fail visibly if it is missing.
- [ ] Use HTTPS-only deployed frontend origins for `ALLOWED_ORIGINS` / `FRONTEND_ORIGIN`; production startup rejects local or non-HTTPS origins.
- [ ] Confirm the Admin is routed at `/station/night-desk` and Rider at `/rider`; check the merged Netlify output and actual JS/CSS requests.
- [ ] Apply `backend/supabase/migrations/20261029_service_role_only_operations.sql` after the preceding dated migrations.
- [ ] Apply `backend/supabase/migrations/20261117_private_payment_evidence_bucket.sql` and set `PAYMENT_EVIDENCE_BUCKET` to that private bucket.
- [ ] Migrate any existing payment evidence referenced by orders into the private Supabase bucket before removing local uploads.
- [ ] Verify payment evidence is inaccessible through `/uploads/` and can only be opened by an authorized Admin.
- [ ] Set `ROUTING_API_URL` to the approved OSRM service. Checkout sends exact delivery coordinates to this service; the current default is the public OSRM demo endpoint and is not an uptime guarantee.
- [ ] Terminate TLS at the hosting provider or reverse proxy before Uvicorn.
- [ ] Configure database backups, monitoring, error tracking, and alerting.

## Verification before launch

- [ ] Run backend tests and `python -m compileall app`.
- [ ] Build `nightowl`, `admin`, `rider-panel`, and `API` independently, then verify the merged Netlify output.
- [ ] Test `/health` readiness, authentication, OTP delivery, database access, and Redis access in staging.
- [ ] Verify customer order creation rejects requests without `age_confirmed: true` and accepts the storefront's 18+ confirmation.
- [ ] Confirm customer age confirmation is self-attestation only; determine whether this satisfies the laws and delivery procedures for each service area.
- [ ] Confirm rider profile and availability reload from the authenticated backend; do not persist rider profile or availability in browser storage.
- [ ] Confirm no `.env`, database files, dynamic settings, or build artifacts are tracked.
- [ ] Review dependency audit results and apply updates deliberately, avoiding unreviewed force upgrades.
