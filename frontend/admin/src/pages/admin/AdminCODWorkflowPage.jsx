import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CircleDollarSign, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { useThemeStore } from '@/store/themeStore';
import {
  decideAdminDeduction,
  decideAdminPayment,
  getAdminFinancialAuditEvents,
  getAdminDeductionRequests,
  getAdminPayments,
  getAdminRiderCodSettlements,
  getPaymentScreenshot,
  updateAdminRiderCodSettlementStatus,
} from '@/lib/backendAPI';
import { BACKEND_API_URL as API_BASE } from '@/lib/backendBaseUrl';

const money = (value) => `Rs ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const dateLabel = (value) => value ? new Date(value).toLocaleString() : '—';
const settledStatuses = new Set(['verified', 'paid', 'completed', 'succeeded', 'rejected']);
const providerLabel = (provider) => ({
  esewa: 'eSewa',
  khalti: 'Khalti',
  fonepay: 'Fonepay',
  rider_qr: 'Rider QR',
  other: 'Other QR',
}[provider] || 'QR');

function referenceUrl(value) {
  if (!value) return '';
  return value.startsWith('http') ? value : `${API_BASE}${value.startsWith('/') ? '' : '/'}${value}`;
}

export default function AdminCODWorkflowPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const [payments, setPayments] = useState([]);
  const [paymentCount, setPaymentCount] = useState(0);
  const [settlements, setSettlements] = useState([]);
  const [deductions, setDeductions] = useState([]);
  const [auditEvents, setAuditEvents] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const openEvidence = async (value) => {
    const isPaymentScreenshot = /(?:^|\/)payment_\d{8}_\d{6}_[0-9a-f]{8}\.(?:png|jpe?g|gif)(?:$|[?#])/i.test(value);
    if (!isPaymentScreenshot) {
      window.open(referenceUrl(value), '_blank', 'noopener,noreferrer');
      return;
    }
    const previewWindow = window.open('about:blank', '_blank');
    if (!previewWindow) {
      setError('Allow pop-ups to view the payment screenshot.');
      return;
    }
    previewWindow.opener = null;
    try {
      const image = await getPaymentScreenshot(value);
      const imageUrl = URL.createObjectURL(image);
      previewWindow.location.href = imageUrl;
      window.setTimeout(() => URL.revokeObjectURL(imageUrl), 60_000);
    } catch (openError) {
      previewWindow.close();
      setError(openError.message || 'Unable to open payment evidence.');
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [paymentResult, settlementRows, deductionResult, auditResult] = await Promise.all([
        getAdminPayments({ limit: 200 }),
        getAdminRiderCodSettlements(),
        getAdminDeductionRequests({ limit: 200 }),
        getAdminFinancialAuditEvents({ limit: 100 }),
      ]);
      setPayments(paymentResult.items || []);
      setPaymentCount(Number(paymentResult.total || 0));
      setSettlements(settlementRows || []);
      setDeductions(deductionResult.items || []);
      setAuditEvents(auditResult.items || []);
    } catch (loadError) {
      setError(loadError.message || 'Financial records could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredPayments = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return payments.filter((payment) => (
      (!statusFilter || payment.status === statusFilter) &&
      (!methodFilter || payment.method === methodFilter) &&
      (!needle || [
        payment.order_number,
        payment.order_id,
        payment.customer_name,
        payment.rider_name,
        payment.reference,
        payment.transaction_reference,
      ].some((value) => String(value || '').toLowerCase().includes(needle)))
    ));
  }, [payments, statusFilter, methodFilter, search]);

  const totals = useMemo(() => ({
    reported: payments.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    verified: payments.reduce((sum, item) => sum + (settledStatuses.has(item.status) && item.status !== 'rejected'
      ? Number(item.verified_amount ?? item.amount ?? 0)
      : 0), 0),
    awaiting: payments.filter((item) => ['reported', 'pending', 'under_review', 'needs_info', 'disputed'].includes(item.status))
      .reduce((sum, item) => sum + Number(item.amount || 0), 0),
    remitted: settlements.filter((item) => item.status === 'paid')
      .reduce((sum, item) => sum + Number(item.cash_amount || 0) + Number(item.online_amount || 0), 0),
  }), [payments, settlements]);

  const decidePayment = async (payment, action) => {
    const reason = window.prompt(
      action === 'verify' ? 'Verification note (required):' : `${action.replace('_', ' ')} reason (required):`,
    );
    if (!reason || reason.trim().length < 2) return;
    let verifiedAmount;
    if (action === 'verify') {
      const input = window.prompt('Amount verified as received:', String(payment.amount || 0));
      if (input === null) return;
      verifiedAmount = Number(input);
      if (!Number.isFinite(verifiedAmount) || verifiedAmount < 0 || verifiedAmount > Number(payment.amount || 0)) {
        setError('Verified amount must be between zero and the rider/customer reported amount.');
        return;
      }
    }
    setSavingId(payment.id);
    setError('');
    setNotice('');
    try {
      await decideAdminPayment(payment.id, {
        action,
        reason: reason.trim(),
        ...(action === 'verify' ? { verified_amount: verifiedAmount } : {}),
      });
      setNotice(`Payment ${action.replace('_', ' ')} decision saved.`);
      await load();
    } catch (saveError) {
      setError(saveError.message || 'Payment decision could not be saved.');
    } finally {
      setSavingId('');
    }
  };

  const decideDeductionRequest = async (request, action) => {
    const reason = window.prompt(`${action.replace('_', ' ')} reason (required):`);
    if (!reason || reason.trim().length < 2) return;
    let approvedAmount;
    if (action === 'approve') {
      const input = window.prompt('Approved deduction amount:', String(request.requested_amount || 0));
      if (input === null) return;
      approvedAmount = Number(input);
      if (!Number.isFinite(approvedAmount) || approvedAmount < 0 || approvedAmount > Number(request.requested_amount || 0)) {
        setError('Approved amount must be between zero and the requested amount.');
        return;
      }
    }
    setSavingId(request.id);
    setError('');
    setNotice('');
    try {
      await decideAdminDeduction(request.id, {
        action,
        reason: reason.trim(),
        ...(action === 'approve' ? { approved_amount: approvedAmount } : {}),
      });
      setNotice(`Deduction request ${action.replace('_', ' ')} decision saved.`);
      await load();
    } catch (saveError) {
      setError(saveError.message || 'Deduction decision could not be saved.');
    } finally {
      setSavingId('');
    }
  };

  const confirmRemittance = async (settlement, status) => {
    const promptText = status === 'paid'
      ? 'Confirm the business actually received this remittance?'
      : 'Void this pending remittance allocation?';
    if (!window.confirm(promptText)) return;
    setSavingId(settlement.id);
    setError('');
    setNotice('');
    try {
      await updateAdminRiderCodSettlementStatus(settlement.id, status);
      setNotice(status === 'paid' ? 'Business receipt confirmed and remittance settled.' : 'Pending remittance voided.');
      await load();
    } catch (saveError) {
      setError(saveError.message || 'Remittance status could not be updated.');
    } finally {
      setSavingId('');
    }
  };

  const cardClass = `rounded-xl border p-4 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#15171c]'}`;
  const muted = isLight ? 'text-gray-500' : 'text-gray-400';
  const heading = isLight ? 'text-gray-900' : 'text-white';
  const input = `h-10 rounded-lg border px-3 text-sm ${isLight ? 'border-gray-200 bg-white text-gray-900' : 'border-white/10 bg-[#1a1d23] text-gray-100'}`;

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#C9A84C]">Sales & finance</p>
          <h1 className={`mt-1 text-2xl font-extrabold ${heading}`}>Payments, COD & rider remittances</h1>
          <p className={`mt-1 text-sm ${muted}`}>Review payment reports, approve deductions, and confirm only money received by the business.</p>
        </div>
        <button type="button" onClick={load} disabled={loading} className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </header>

      {error && <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-500">{notice}</div>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard title="Reported in loaded payments" amount={totals.reported} icon={CircleDollarSign} className={cardClass} heading={heading} muted={muted} />
        <SummaryCard title="Verified customer receipts" amount={totals.verified} icon={Check} className={cardClass} heading={heading} muted={muted} />
        <SummaryCard title="Awaiting review" amount={totals.awaiting} icon={ShieldAlert} className={cardClass} heading={heading} muted={muted} />
        <SummaryCard title="Remitted to business" amount={totals.remitted} icon={CircleDollarSign} className={cardClass} heading={heading} muted={muted} />
      </div>
      <p className={`-mt-3 text-xs ${muted}`}>Payment summary covers the most recent 200 records. Remittance total includes confirmed settlements in the loaded history; these are distinct cash-flow events, not additional sales.</p>

      <section className={`${cardClass} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div><h2 className={`font-bold ${heading}`}>Customer payment review <span className={muted}>({paymentCount} records total)</span></h2><p className={`mt-1 text-xs ${muted}`}>Internal payment ID is not a bank or payment-provider transaction reference.</p></div>
          <div className="flex flex-wrap gap-2">
            <input aria-label="Search payments" className={input} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Order, rider, reference" />
            <select aria-label="Filter payment status" className={input} value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">All statuses</option>
              {['reported', 'pending', 'under_review', 'needs_info', 'disputed', 'verified', 'paid', 'rejected'].map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}
            </select>
            <select aria-label="Filter payment method" className={input} value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}>
              <option value="">All methods</option>
              {[...new Set(payments.map((item) => item.method).filter(Boolean))].sort().map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
        </div>
        {loading ? <p className={`p-5 text-sm ${muted}`}>Loading payment history…</p> : filteredPayments.length ? (
          <div className="divide-y divide-white/[0.06]">
            {filteredPayments.map((payment) => {
              const isFinal = settledStatuses.has(payment.status);
              const evidence = payment.evidence_url || payment.payment_screenshot;
              const orderAllocations = settlements.flatMap((settlement) => (
                (settlement.items || [])
                  .filter((item) => item.order_id === payment.order_id)
                  .map((item) => ({ ...item, status: settlement.status }))
              ));
              const pendingHandover = orderAllocations
                .filter((item) => item.status === 'pending')
                .reduce((sum, item) => sum + Number(item.cash_amount || 0) + Number(item.online_amount || 0), 0);
              const confirmedHandover = orderAllocations
                .filter((item) => item.status === 'paid')
                .reduce((sum, item) => sum + Number(item.cash_amount || 0) + Number(item.online_amount || 0), 0);
              return (
                <article key={payment.id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] lg:items-center">
                  <div className="min-w-0">
                    <p className={`text-sm font-bold ${heading}`}>Order #{payment.order_number || String(payment.order_id).slice(0, 10)} · {payment.rider_name || 'Customer / online'}</p>
                    <p className={`mt-1 text-xs ${muted}`}>{dateLabel(payment.created_at)} · {String(payment.method || 'unknown').toUpperCase()} · {payment.status.replace(/_/g, ' ')}</p>
                    {(Number(payment.cash_amount || 0) > 0 || Number(payment.online_amount || 0) > 0) && (
                      <p className={`mt-1 text-xs ${muted}`}>
                        Rider reported: {money(payment.cash_amount)} cash
                        {Number(payment.online_amount || 0) > 0 && ` · ${providerLabel(payment.online_provider)} ${money(payment.online_amount)}`}
                      </p>
                    )}
                    <p className={`mt-1 break-all text-xs ${muted}`}>External ref: {payment.reference || payment.transaction_reference || 'Not provided'} · Internal: {payment.id}</p>
                    {(pendingHandover > 0 || confirmedHandover > 0) && (
                      <p className={`mt-1 text-xs ${muted}`}>
                        Rider handover: {pendingHandover > 0 ? `${money(pendingHandover)} awaiting receipt confirmation` : ''}
                        {pendingHandover > 0 && confirmedHandover > 0 ? ' · ' : ''}
                        {confirmedHandover > 0 ? `${money(confirmedHandover)} confirmed received` : ''}
                      </p>
                    )}
                    {Number(payment.tip_amount || 0) > 0 && <p className={`mt-1 text-xs ${muted}`}>Rider-reported customer tip: {money(payment.tip_amount)} · excluded from COD liability</p>}
                    {payment.notes && <p className={`mt-1 text-xs ${muted}`}>{payment.notes}</p>}
                    {payment.decision_reason && <p className={`mt-1 text-xs ${muted}`}>Decision: {payment.decision_reason}</p>}
                    {evidence && <button type="button" className="mt-1 inline-block text-xs text-[#C9A84C] underline" onClick={() => openEvidence(evidence)}>View payment evidence</button>}
                  </div>
                  <div className={`grid grid-cols-2 gap-2 text-xs ${muted}`}>
                    <span>Order total<br /><strong className={heading}>{money(payment.order_total)}</strong></span>
                    <span>Reported<br /><strong className={heading}>{money(payment.amount)}</strong></span>
                    <span>Cash / QR<br /><strong className={heading}>{money(payment.cash_amount)} / {money(payment.online_amount)}</strong></span>
                    <span>Verified<br /><strong className={heading}>{money(payment.verified_amount)}</strong></span>
                    <span>Remaining due<br /><strong className={heading}>{money(payment.remaining_due)}</strong></span>
                  </div>
                  {!isFinal && (
                    <div className="flex flex-wrap gap-2 lg:justify-end">
                      <button type="button" disabled={savingId === payment.id} onClick={() => decidePayment(payment, 'verify')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Verify</button>
                      <button type="button" disabled={savingId === payment.id} onClick={() => decidePayment(payment, 'request_more_info')} className="rounded-lg border border-amber-500/30 px-3 py-2 text-xs text-amber-500 disabled:opacity-50">Request evidence</button>
                      <button type="button" disabled={savingId === payment.id} onClick={() => decidePayment(payment, 'dispute')} className="rounded-lg border border-orange-500/30 px-3 py-2 text-xs text-orange-500 disabled:opacity-50">Dispute</button>
                      <button type="button" disabled={savingId === payment.id} onClick={() => decidePayment(payment, 'reject')} className="rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-500 disabled:opacity-50">Reject</button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : <p className={`p-6 text-sm ${muted}`}>No payment records match these filters.</p>}
      </section>

      <section className={`${cardClass} overflow-hidden`}>
        <div className="border-b border-white/10 pb-3"><h2 className={`font-bold ${heading}`}>Rider remittance history</h2><p className={`mt-1 text-xs ${muted}`}>Confirm only when cash or transfer has actually reached the business. Pending handovers remain outstanding until confirmed.</p></div>
        {settlements.length ? settlements.map((settlement) => (
          <article key={settlement.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] py-4 last:border-0">
            <div>
              <p className={`text-sm font-semibold ${heading}`}>{settlement.rider_name} · {money(Number(settlement.cash_amount || 0) + Number(settlement.online_amount || 0))}</p>
              <p className={`mt-1 text-xs ${muted}`}>{settlement.method || 'Admin-allocated'} · {dateLabel(settlement.created_at)} · {settlement.item_count || settlement.items?.length || 0} orders · Ref {settlement.reference || settlement.id}</p>
              <p className={`mt-1 text-xs ${muted}`}>Allocated from collections: {money(settlement.cash_amount)} cash · {money(settlement.online_amount)} QR</p>
              {settlement.evidence_url && <a className="mt-1 inline-block text-xs text-[#C9A84C] underline" href={referenceUrl(settlement.evidence_url)} target="_blank" rel="noreferrer">View remittance evidence</a>}
            </div>
            <div className="flex items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs capitalize ${settlement.status === 'paid' ? 'bg-emerald-500/10 text-emerald-500' : settlement.status === 'void' ? 'bg-red-500/10 text-red-500' : 'bg-amber-500/10 text-amber-500'}`}>{settlement.status}</span>
              {settlement.status === 'pending' && <><button type="button" disabled={savingId === settlement.id} onClick={() => confirmRemittance(settlement, 'paid')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Confirm received</button><button type="button" disabled={savingId === settlement.id} onClick={() => confirmRemittance(settlement, 'void')} className="rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-500 disabled:opacity-50"><X size={14} /></button></>}
            </div>
          </article>
        )) : <p className={`py-5 text-sm ${muted}`}>No remittance submissions yet.</p>}
      </section>

      <section className={`${cardClass} overflow-hidden`}>
        <div className="border-b border-white/10 pb-3"><h2 className={`font-bold ${heading}`}>Rider deduction requests</h2><p className={`mt-1 text-xs ${muted}`}>Pending or rejected requests do not change balances.</p></div>
        {deductions.length ? deductions.map((request) => (
          <article key={request.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] py-4 last:border-0">
            <div><p className={`text-sm font-semibold ${heading}`}>{request.rider_name} · {money(request.requested_amount)}</p><p className={`mt-1 text-xs ${muted}`}>{request.reason} · {dateLabel(request.created_at)} · {request.status}</p>{request.evidence_url && <a className="mt-1 inline-block text-xs text-[#C9A84C] underline" href={referenceUrl(request.evidence_url)} target="_blank" rel="noreferrer">View supporting evidence</a>}{request.decision_reason && <p className={`mt-1 text-xs ${muted}`}>{request.decision_reason}</p>}</div>
            {!['approved', 'rejected'].includes(request.status) && <div className="flex gap-2"><button type="button" disabled={savingId === request.id} onClick={() => decideDeductionRequest(request, 'approve')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Approve</button><button type="button" disabled={savingId === request.id} onClick={() => decideDeductionRequest(request, 'request_more_info')} className="rounded-lg border border-amber-500/30 px-3 py-2 text-xs text-amber-500 disabled:opacity-50">Request info</button><button type="button" disabled={savingId === request.id} onClick={() => decideDeductionRequest(request, 'reject')} className="rounded-lg border border-red-500/30 px-3 py-2 text-xs text-red-500 disabled:opacity-50">Reject</button></div>}
          </article>
        )) : <p className={`py-5 text-sm ${muted}`}>No deduction requests have been submitted.</p>}
      </section>

      <section className={`${cardClass} overflow-hidden`}>
        <div className="border-b border-white/10 pb-3"><h2 className={`font-bold ${heading}`}>Financial audit history</h2><p className={`mt-1 text-xs ${muted}`}>Append-only record of payment decisions, remittance submissions, tips, and deduction decisions.</p></div>
        {auditEvents.length ? auditEvents.map((event) => (
          <article key={event.id} className="grid gap-1 border-b border-white/[0.06] py-3 last:border-0 sm:grid-cols-[180px_170px_minmax(0,1fr)]">
            <p className={`text-xs ${muted}`}>{dateLabel(event.created_at)}</p>
            <p className={`text-xs font-semibold ${heading}`}>{event.actor_type} · {event.event_type.replace(/_/g, ' ')}</p>
            <div className="min-w-0"><p className={`text-xs ${heading}`}>{event.entity_type} · {event.entity_id}</p><pre className={`mt-1 whitespace-pre-wrap break-words text-[10px] ${muted}`}>{JSON.stringify(event.details || {})}</pre></div>
          </article>
        )) : <p className={`py-5 text-sm ${muted}`}>No financial audit events recorded yet.</p>}
      </section>
    </div>
  );
}

function SummaryCard({ title, amount, icon: Icon, className, heading, muted }) {
  return <article className={className}><div className="flex items-center justify-between"><p className={`text-xs ${muted}`}>{title}</p><Icon size={16} className="text-[#C9A84C]" /></div><p className={`mt-3 text-xl font-extrabold ${heading}`}>{money(amount)}</p></article>;
}
