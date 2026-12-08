# Jhyaap Station COD Workflow Audit

## Scope and evidence

This audit traced the current Admin and Rider UI through the FastAPI endpoints, database initialization/migrations, authorization dependencies, and SQL-backed payment/remittance records. It describes the repository state at the time of review; it does not represent a live Supabase inspection.

| Feature | Current state | Evidence | Required action |
|---|---|---|---|
| Rider-submitted COD collection | Partial | Rider reports cash and rider-QR amounts on delivery; backend validates assigned rider, COD order, remaining due, and saves a `reported` payment alongside the delivered order. `frontend/rider-panel/src/pages/OrderDetail.jsx`; `backend/app/api/v1/endpoints/orders.py`; `backend/app/db/database.py` | Keep; add auditable evidence/reference/tip fields and explicit payment verification. |
| Rider-submitted payment references | Missing | Runtime `payments` schema has method/status/split amounts/rider but no transaction reference, evidence, or rider notes. `backend/app/db/database.py`; `backend/supabase/migrations/20261027_rider_cod_settlements.sql` | Build on existing payment rows; preserve internal IDs separately from provider references. |
| Customer payment screenshots | Partial | Orders carry `payment_screenshot`; customer screenshot upload is written under `uploads/` and served as static files. `backend/app/api/v1/endpoints/uploads.py`; `backend/app/models/order.py` | Keep existing records; review evidence access/storage before exposing more evidence actions. |
| Admin payment verification | Insecure / inconsistent | Admin order update allows `orders:write` to set payment status to `paid`; order/delivery roles have that permission. The first screenshot proof record is written as `paid` even for `under_review`. `backend/app/api/v1/endpoints/orders.py`; `backend/app/middleware/auth.py` | Fix authorization and verification semantics; make payment decisions separately auditable. |
| Admin Payments workspace | Missing | No standalone Payments route or navigation item; payment controls are embedded in Orders. `frontend/admin/src/App.jsx`; `frontend/admin/src/components/admin/AdminLayout.jsx`; `frontend/admin/src/pages/admin/AdminOrdersPage.jsx` | Reuse Orders verification as a queue or integrate a dedicated view without duplicating payment data. |
| Admin COD collection records | Partial | Settlement API lists delivered website COD orders with rider-reported cash/QR and unallocated balances. It only returns payments with rider IDs and does not provide verification/evidence lifecycle. `backend/app/api/v1/endpoints/admin_operations.py` | Extend existing records and dashboard with explicit reported/verified/rejected/disputed values. |
| Rider remittance submission | Missing | Rider Finance shows unsettled cash/QR amounts but has no submit action. `frontend/rider-panel/src/pages/Earnings.jsx` | Add rider-authenticated submission; never let rider self-confirm receipt. |
| Admin remittance confirmation / partial allocations | Partial | Admin can allocate a partial remittance across orders and mark pending settlement paid/void. Paid status is the receipt confirmation; pending allocations reserve balances. `backend/app/api/v1/endpoints/admin_operations.py`; `frontend/admin/src/pages/admin/AdminOperationsPage.jsx` | Keep; separate rider submission from actual receipt and preserve multiple remittance events. |
| Tips | Missing | Rider delivery and earnings records do not store tips. `backend/app/models/order.py`; `backend/app/models/earning.py`; Rider order and finance pages | Add a separate tip amount and status; never add tips to business COD liability or delivery-fee earnings. |
| Rider deduction requests | Missing | No request, review, approval, or adjustment records/routes/UI found. | Build a request/decision ledger; pending/rejected requests must not change balances. |
| Admin-to-rider balance sync | Partial | Rider balance is calculated from reported rider payment rows minus allocations in settlements marked paid. Order/payment changes appear via polling, not push. `backend/app/api/v1/endpoints/earnings.py`; Rider Earnings page | Keep server-derived balances; expose verification and remittance changes to Rider Finance. |
| Revenue and reports | Partial | Revenue page includes a COD report, but reporting aggregates order/payment/remittance totals rather than separate verification states, tips, adjustments, disputes, and reversals. `backend/app/api/v1/endpoints/admin_operations.py`; `frontend/admin/src/pages/admin/AdminRevenuePage.jsx` | Separate sales, collections, verification, remittance, tips, adjustments, disputes, and reversals. |
| Sales / POS separation | Implemented for basic POS | POS records a separate sale and decrements inventory; it does not create website COD rider liability by default. `backend/app/api/v1/endpoints/admin_operations.py`; `frontend/admin/src/pages/admin/AdminOperationsPage.jsx` | Preserve existing separation. |
| Financial audit history | Partial | Admin settlement and order actions write audit-log rows; rider delivery/payment collection is not auditable in the same financial history, and order audit is committed separately. `backend/app/services/admin_audit.py`; `backend/app/api/v1/endpoints/admin_operations.py`; `backend/app/api/v1/endpoints/orders.py` | Extend auditable events and make financial decisions/adjustments append-only. |
| Authorization and RLS | Partial / incomplete | Backend dependencies enforce admin roles and rider identity, but the order-edit route conflates order and payment permission. Later COD/admin tables have no RLS setup in their migrations; service-role backend is the intended access path. `backend/app/middleware/auth.py`; `backend/supabase/migrations/20261027_admin_operations.sql`; `backend/supabase/migrations/20261027_rider_cod_settlements.sql` | Enforce financial permissions server-side and add service-role-only RLS policies for financial tables. |
| Concurrency and duplicate prevention | Partial | Rider delivery payment uses an idempotency key and settlement creation reserves amounts under order-row locks. Settlement status update is guarded to pending. `backend/app/db/database.py`; `backend/app/api/v1/endpoints/admin_operations.py` | Preserve and extend protections to payment decisions, remittance submissions, and deductions. |

## Current flow traced

1. The assigned rider marks a picked-up COD order delivered and submits cash/QR totals.
2. The backend stores a rider-reported payment and delivery state; this is not independent confirmation that the payment reached a business account.
3. Admin finance allocates reported collections to a pending settlement.
4. An admin marks the settlement paid after receipt; its allocations reduce the rider's displayed outstanding collection balance.

## Completion boundary

Existing order, payment, rider, POS, and settlement data must be retained. This audit found no live Supabase connection or production RLS inspection in the evidence available to this task. Any migration must be additive, reviewed, and applied by the database owner; no destructive or live database action is authorized by this audit.

## Implementation status

The workflow has now been implemented in the repository as an additive change:

- Rider delivery submissions record reported cash/QR collections, reference/evidence URL/notes, and tips separately. Reported payment is not treated as verified money.
- Admin has a dedicated Payments & COD workspace to verify/reject/dispute reported payments, approve/reject deduction requests, confirm/void remittances, and inspect append-only financial audit events.
- Rider Finance supports remittance and deduction submissions, shows remittance/deduction histories, and separates verified money outstanding from reported collections awaiting review.
- Remittance allocations and balances use verified collections only; a remittance reduces the balance only after an administrator confirms receipt. Pending/rejected deductions do not reduce balances.
- Payment, remittance, deduction, and audit data have additive runtime schema support and a Supabase migration with service-role-only financial table access.
- Migration/runtime initialization demotes legacy `proof:` screenshot records that were previously mislabeled as paid before backfilling verified totals, avoiding accidental verification of evidence-only payments.
- The legacy order editing route no longer grants payment verification by virtue of order-edit permission; payment decisions use the dedicated finance workflow.

## Deployment and verification status

Admin and Rider production builds passed, and backend Python compilation passed. The backend test suite could not be rerun in this environment because `pytest` is not installed; previously reported tests remain as described in the task handoff. No live Supabase migration, production database verification, authenticated end-to-end finance flow, or secure private evidence upload has been performed. The current rider evidence field accepts a URL; it is not a private upload/storage mechanism. Review and apply `backend/supabase/migrations/20261028_cod_verification_ledger.sql` before deploying these backend/UI changes.
