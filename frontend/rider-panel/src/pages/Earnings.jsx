import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, Banknote, CalendarDays, CircleDollarSign, RefreshCw, Wallet, Send, ReceiptText, Building2, ClipboardList } from 'lucide-react'
import { useAuthStore } from '../store/authStore'
import { getRiderCollectionLedger, getRiderCollections, getRiderEarnings, getRiderFinancialRecords, submitRiderFinancialRecord } from '../lib/riderApi'
import {
  getCurrentMonthRange,
  getCurrentWeekRange,
  getLast3MonthsRange,
  getTodayRange,
} from '../utils/dateUtils'
import { calculateTotal, downloadCSV, formatCurrency, formatDate, formatTime } from '../utils/earningsExport'

const periods = [
  { id: 'today', label: 'Today', getRange: getTodayRange },
  { id: 'week', label: 'This week', getRange: getCurrentWeekRange },
  { id: 'month', label: 'This month', getRange: getCurrentMonthRange },
  { id: 'all', label: 'Last 3 months', getRange: getLast3MonthsRange },
]

export default function Earnings() {
  const { rider } = useAuthStore()
  const [financeTab, setFinanceTab] = useState('collections')
  const [period, setPeriod] = useState('today')
  const [earnings, setEarnings] = useState([])
  const [collections, setCollections] = useState({ cash_on_hand: 0, online_on_hand: 0, total_unsettled: 0 })
  const [collectionRows, setCollectionRows] = useState([])
  const [remittances, setRemittances] = useState([])
  const [deductions, setDeductions] = useState([])
  const [remittanceForm, setRemittanceForm] = useState({ method: 'cash', amount: '', reference: '', notes: '' })
  const [deductionForm, setDeductionForm] = useState({ amount: '', reason: '' })
  const [savingFinance, setSavingFinance] = useState(false)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const refreshRef = useRef(null)

  const refresh = useCallback(async () => {
    if (!rider?.id) return
    if (refreshRef.current) return refreshRef.current
    const request = (async () => {
      setRefreshing(true)
      setError('')
      try {
        const { start, end } = getLast3MonthsRange()
        const [earningResult, collectionResult, ledgerResult, remittanceResult, deductionResult] = await Promise.all([
          getRiderEarnings(rider.id, start, end),
          getRiderCollections(rider.id),
          getRiderCollectionLedger(),
          getRiderFinancialRecords('remittances'),
          getRiderFinancialRecords('deductions'),
        ])
        setEarnings(Array.isArray(earningResult) ? earningResult : [])
        setCollections(collectionResult || { cash_on_hand: 0, online_on_hand: 0, total_unsettled: 0 })
        setCollectionRows(ledgerResult?.items || [])
        setRemittances(remittanceResult?.items || [])
        setDeductions(deductionResult?.items || [])
      } catch (requestError) {
        setError(requestError.message || 'Could not load earnings and collections.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    })()
    refreshRef.current = request
    try {
      return await request
    } finally {
      if (refreshRef.current === request) refreshRef.current = null
    }
  }, [rider?.id])

  useEffect(() => {
    refresh()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !refreshRef.current) refresh()
    }, 60000)
    return () => window.clearInterval(interval)
  }, [refresh])

  const selectedPeriod = periods.find((item) => item.id === period) || periods[0]
  const { start, end } = selectedPeriod.getRange()
  const filteredEarnings = useMemo(
    () => earnings.filter((earning) => {
      const earnedAt = new Date(earning.earned_at)
      return earnedAt >= start && earnedAt < end
    }),
    [earnings, start.getTime(), end.getTime()],
  )
  const totalEarnings = calculateTotal(filteredEarnings)

  const exportStatement = () => {
    if (!filteredEarnings.length) return
    downloadCSV(filteredEarnings, `Rider-Earnings-${period}-${formatDate(start)}.csv`)
  }

  const submitRemittance = async (event) => {
    event.preventDefault()
    const amount = Number(remittanceForm.amount)
    if (!Number.isFinite(amount) || amount <= 0) return setError('Enter a remittance amount greater than zero.')
    if (amount > Number(collections.total_unsettled || 0) + 0.005) {
      return setError('Remittance cannot exceed your verified amount currently due to the business.')
    }
    if (!window.confirm(`Submit ${formatCurrency(amount)} to the business for receipt confirmation? Only verified collections can be settled.`)) return
    setSavingFinance(true)
    setError('')
    setNotice('')
    try {
      const saved = await submitRiderFinancialRecord('remittances', {
        ...remittanceForm,
        amount,
        idempotency_key: crypto.randomUUID(),
      })
      setRemittanceForm({ method: 'cash', amount: '', reference: '', notes: '' })
      setNotice(`COD handover submitted for admin confirmation. Reference: ${saved.remittance?.id || 'recorded'}.`)
      await refresh()
    } catch (requestError) {
      setError(requestError.message || 'Remittance could not be submitted.')
    } finally {
      setSavingFinance(false)
    }
  }

  const submitDeduction = async (event) => {
    event.preventDefault()
    const amount = Number(deductionForm.amount)
    if (!Number.isFinite(amount) || amount <= 0 || !deductionForm.reason.trim()) {
      return setError('Enter a deduction amount and explanation.')
    }
    setSavingFinance(true)
    setError('')
    setNotice('')
    try {
      const saved = await submitRiderFinancialRecord('deductions', {
        amount,
        reason: deductionForm.reason.trim(),
        idempotency_key: crypto.randomUUID(),
      })
      setDeductionForm({ amount: '', reason: '' })
      setNotice(`Deduction request ${saved.id ? `#${saved.id}` : ''} submitted for admin review. It does not change your balance while pending.`)
      await refresh()
    } catch (requestError) {
      setError(requestError.message || 'Deduction request could not be submitted.')
    } finally {
      setSavingFinance(false)
    }
  }

  return (
    <div className="rider-page pb-24 lg:pb-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#C9A84C]">Rider finance</p>
            <h1 className="mt-1 text-2xl font-extrabold">Earnings & collections</h1>
            <p className="mt-1 text-sm text-gray-400">Delivery fees you earned are separate from customer COD/QR funds you collected.</p>
          </div>
          <button type="button" onClick={refresh} disabled={refreshing} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold hover:border-[#C9A84C]/40">
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </header>

        {error && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200" role="alert">
            <span>{error}</span><button type="button" onClick={refresh} className="min-h-11 rounded-xl border border-red-300/30 px-4 font-semibold">Try again</button>
          </div>
        )}
        {notice && <div role="status" className="mb-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">{notice}</div>}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Rider finance summary">
          <FinanceCard icon={Banknote} label="Unsettled cash collected" value={formatCurrency(collections.cash_on_hand)} />
          <FinanceCard icon={CircleDollarSign} label="Unsettled QR collections" value={formatCurrency(collections.online_on_hand)} />
          <FinanceCard icon={Building2} label="Available for handover" value={formatCurrency(collections.total_unsettled)} />
          <FinanceCard icon={ReceiptText} label="Approved deductions" value={formatCurrency(collections.approved_deductions)} />
          <FinanceCard icon={ReceiptText} label="Awaiting payment verification" value={formatCurrency(Number(collections.cash_awaiting_review || 0) + Number(collections.online_awaiting_review || 0))} />
        </section>

        <nav className="rider-card mt-5 grid grid-cols-3 gap-1 p-1" aria-label="Rider finance sections">
          {[
            { id: 'collections', label: 'COD collections', icon: ClipboardList },
            { id: 'settlements', label: 'Settle with company', icon: Building2 },
            { id: 'earnings', label: 'My earnings', icon: Wallet },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setFinanceTab(id)}
              aria-current={financeTab === id ? 'page' : undefined}
              className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 text-[11px] font-bold transition sm:text-sm ${
                financeTab === id ? 'bg-[#C9A84C] text-[#11100f]' : 'text-gray-400 hover:bg-white/5 hover:text-gray-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {financeTab === 'collections' && (
          <section className="rider-card mt-4 overflow-hidden">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-5">
              <div>
                <h2 className="font-bold">COD collection history</h2>
                <p className="mt-1 text-xs text-gray-400">Each delivered COD order, amount reported, payment channel, bill total, and verification state.</p>
              </div>
              <span className="text-xs text-gray-500">{collectionRows.length} delivered COD order{collectionRows.length === 1 ? '' : 's'}</span>
            </div>
            {loading ? (
              <div className="space-y-3 p-4" aria-label="Loading COD collections">
                {[1, 2, 3].map((item) => <div key={item} className="h-20 animate-pulse rounded-xl bg-white/[0.04]" />)}
              </div>
            ) : collectionRows.length ? (
              <div className="divide-y divide-white/[0.06]">
                {collectionRows.map((row) => {
                  const reported = Number(row.reported_amount || 0)
                  const cash = Number(row.cash_amount || 0)
                  const online = Number(row.online_amount || 0)
                  const pendingHandover = Number(row.cash_remittance_pending || 0) + Number(row.online_remittance_pending || 0)
                  const confirmedHandover = Number(row.cash_remitted || 0) + Number(row.online_remitted || 0)
                  const status = String(row.status || 'reported')
                  const statusClass = ['verified', 'paid', 'completed', 'succeeded'].includes(status)
                    ? 'rider-badge-success'
                    : status === 'rejected' ? 'rider-badge-danger' : 'rider-badge-warning'
                  return (
                    <article key={row.payment_id} className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] sm:items-center sm:px-5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold">Order #{row.order_number || String(row.order_id).slice(0, 8)}</h3>
                          <span className={`rider-badge ${statusClass}`}>{status.replace(/_/g, ' ')}</span>
                        </div>
                        <p className="mt-1 text-xs text-gray-400">Bill total {formatCurrency(row.order_total)} · Remaining customer due {formatCurrency(row.remaining_due)}</p>
                        <p className="mt-1 text-[11px] text-gray-500">
                          {row.collected_at ? new Date(row.collected_at).toLocaleString() : 'Collection time unavailable'}
                          {row.reference ? ` · Ref ${row.reference}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                        <span className="text-gray-400">Reported <strong className="text-white">{formatCurrency(reported)}</strong></span>
                        {cash > 0 && <span className="text-gray-400">Cash <strong className="text-white">{formatCurrency(cash)}</strong></span>}
                        {online > 0 && <span className="text-gray-400">{providerLabel(row.online_provider)} <strong className="text-white">{formatCurrency(online)}</strong></span>}
                        {Number(row.tip_amount || 0) > 0 && <span className="text-gray-400">Tip <strong className="text-emerald-300">{formatCurrency(row.tip_amount)}</strong></span>}
                        {row.verified_amount != null && <span className="text-gray-400">Verified <strong className="text-emerald-300">{formatCurrency(row.verified_amount)}</strong></span>}
                        {pendingHandover > 0 && <span className="text-amber-300">Handover pending {formatCurrency(pendingHandover)}</span>}
                        {confirmedHandover > 0 && <span className="text-emerald-300">Handed to company {formatCurrency(confirmedHandover)}</span>}
                      </div>
                      <p className="text-xs font-semibold text-gray-400 sm:text-right">Order payment: {String(row.method || 'cod').toUpperCase()}</p>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="px-5 py-10 text-center">
                <ClipboardList className="mx-auto mb-3 h-7 w-7 text-gray-500" />
                <p className="font-bold">No COD collections yet</p>
                <p className="mt-1 text-sm text-gray-400">After you complete a COD order and report what you received, it will appear here for tracking and staff verification.</p>
              </div>
            )}
            <div className="border-t border-white/10 px-4 py-3 sm:px-5">
              <p className="text-[11px] leading-relaxed text-gray-500">Reported collections are not treated as verified money until Admin reviews them. Only verified outstanding collections can be handed over to the business.</p>
            </div>
          </section>
        )}

        {financeTab === 'settlements' && (
          <>
        <section className="mt-4 grid gap-4 lg:grid-cols-2">
          <form onSubmit={submitRemittance} className="rider-card space-y-3 p-4">
            <div>
              <h2 className="font-bold">Settle COD with the company</h2>
              <p className="mt-1 text-xs text-gray-400">Submit verified collections you have handed over. Admin confirms the actual receipt; pending handovers do not close your balance.</p>
            </div>
            <div className="rounded-2xl border border-[#C9A84C]/20 bg-[#C9A84C]/[0.06] p-4">
              <p className="text-xs text-gray-400">Verified collection balance available to settle</p>
              <p className="mt-1 text-2xl font-extrabold text-[#C9A84C]">{formatCurrency(collections.total_unsettled)}</p>
              <p className="mt-1 text-[11px] text-gray-500">Cash {formatCurrency(collections.cash_on_hand)} · QR {formatCurrency(collections.online_on_hand)}</p>
              <button
                type="button"
                onClick={() => setRemittanceForm((current) => ({ ...current, amount: Number(collections.total_unsettled || 0).toFixed(2) }))}
                disabled={Number(collections.total_unsettled || 0) <= 0}
                className="mt-3 min-h-10 rounded-xl border border-[#C9A84C]/30 px-3 text-xs font-bold text-[#C9A84C] transition hover:bg-[#C9A84C]/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Use full available balance
              </button>
            </div>
            <label className="block text-xs text-gray-400">How are you handing it over?
              <select value={remittanceForm.method} onChange={(event) => setRemittanceForm({ ...remittanceForm, method: event.target.value })} className="rider-input mt-1">
                <option value="cash">Cash handover to company</option>
                <option value="online">Bank / digital transfer to company</option>
              </select>
            </label>
            <label className="block text-xs text-gray-400">Amount to settle
              <input required type="number" min="0.01" max={collections.total_unsettled || 0} step="0.01" value={remittanceForm.amount} onChange={(event) => setRemittanceForm({ ...remittanceForm, amount: event.target.value })} className="rider-input mt-1" placeholder="Enter handover amount" />
            </label>
            <label className="block text-xs text-gray-400">Transfer / handover reference (optional)
              <input value={remittanceForm.reference} onChange={(event) => setRemittanceForm({ ...remittanceForm, reference: event.target.value })} className="rider-input mt-1" />
            </label>
            <label className="block text-xs text-gray-400">Notes
              <input value={remittanceForm.notes} onChange={(event) => setRemittanceForm({ ...remittanceForm, notes: event.target.value })} className="rider-input mt-1" />
            </label>
            <button type="submit" disabled={savingFinance} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-4 text-sm font-bold text-[#0F0B08] disabled:opacity-50">
              <Send size={16} /> {savingFinance ? 'Submitting…' : 'Submit remittance for confirmation'}
            </button>
            <p className="text-xs text-amber-200/80">A remittance report does not reduce your balance until the company confirms it received the money.</p>
          </form>

          <form onSubmit={submitDeduction} className="rider-card space-y-3 p-4">
            <div>
              <h2 className="font-bold">Request an approved deduction</h2>
              <p className="mt-1 text-xs text-gray-400">Explain a permitted expense or adjustment. Only an admin decision can approve it; pending or rejected requests do not change balances.</p>
            </div>
            <label className="block text-xs text-gray-400">Requested amount
              <input required type="number" min="0.01" step="0.01" value={deductionForm.amount} onChange={(event) => setDeductionForm({ ...deductionForm, amount: event.target.value })} className="rider-input mt-1" />
            </label>
            <label className="block text-xs text-gray-400">Reason and category
              <textarea required maxLength={1000} value={deductionForm.reason} onChange={(event) => setDeductionForm({ ...deductionForm, reason: event.target.value })} className="rider-input mt-1 min-h-24" placeholder="For example: approved delivery expense, include details" />
            </label>
            <button type="submit" disabled={savingFinance} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold disabled:opacity-50">
              <ReceiptText size={16} /> {savingFinance ? 'Submitting…' : 'Submit deduction request'}
            </button>
          </form>
        </section>

        <section className="mt-5 grid gap-4 lg:grid-cols-2">
          <RecordHistory title="Remittance submissions" rows={remittances} amount={(row) => Number(row.cash_amount || 0) + Number(row.online_amount || 0)} subtitle={(row) => `${row.method || 'remittance'} · ${row.reference || row.id}`} />
          <RecordHistory title="Deduction requests" rows={deductions} amount={(row) => row.approved_amount ?? row.requested_amount} subtitle={(row) => row.decision_reason || row.reason} />
        </section>
          </>
        )}

        {financeTab === 'earnings' && <section className="mt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Earnings period">
              {periods.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPeriod(item.id)}
                  aria-pressed={period === item.id}
                  className={`min-h-11 rounded-xl px-4 text-sm font-bold transition ${
                    period === item.id ? 'bg-[#C9A84C] text-[#0F0B08]' : 'border border-white/10 text-gray-300 hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={exportStatement} disabled={!filteredEarnings.length} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40">
              <ArrowDownToLine className="h-4 w-4" /> Export statement
            </button>
          </div>

          <div className="rider-card overflow-hidden">
            <div className="border-b border-white/10 px-4 py-4 sm:px-5">
              <h2 className="font-bold">Completed delivery fees</h2>
              <p className="mt-1 text-xs text-gray-400">Customer order totals and COD collections are not rider earnings.</p>
            </div>
            {loading ? (
              <div className="space-y-3 p-5" aria-label="Loading earnings">
                {[1, 2, 3].map((item) => <div key={item} className="h-12 animate-pulse rounded-xl bg-white/[0.04]" />)}
              </div>
            ) : filteredEarnings.length ? (
              <div className="divide-y divide-white/[0.06]">
                {filteredEarnings.map((earning) => (
                  <div key={earning.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">Order #{String(earning.order_id).slice(0, 8)}</p>
                      <p className="mt-1 text-xs text-gray-500">{formatDate(new Date(earning.earned_at))} · {formatTime(earning.earned_at)}</p>
                    </div>
                    <p className="shrink-0 text-sm font-bold text-emerald-300">+{formatCurrency(earning.delivery_fee)}</p>
                  </div>
                ))}
                <div className="flex justify-between gap-3 bg-white/[0.02] px-4 py-4 text-sm font-bold sm:px-5">
                  <span>{filteredEarnings.length} completed deliveries</span><span>{formatCurrency(totalEarnings)}</span>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center">
                <CircleDollarSign className="mx-auto mb-3 h-8 w-8 text-gray-500" />
                <p className="font-bold">No completed deliveries in this period</p>
                <p className="mt-1 text-sm text-gray-400">Delivery fees appear here after a delivery is successfully recorded.</p>
              </div>
            )}
          </div>
        </section>}

      </div>
    </div>
  )
}

function RecordHistory({ title, rows, amount, subtitle }) {
  const [expanded, setExpanded] = useState(false)
  const visibleRows = expanded ? rows : rows.slice(0, 5)
  return (
    <section className="rider-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-4">
        <div>
          <h2 className="font-bold">{title}</h2>
          <p className="mt-1 text-[11px] text-gray-500">{rows.length} record{rows.length === 1 ? '' : 's'} · submitted records are kept for financial audit</p>
        </div>
      </div>
      {rows.length ? (
        <div className="divide-y divide-white/[0.06]">
          {visibleRows.map((row) => (
            <article key={row.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rider-badge ${row.status === 'paid' || row.status === 'approved' ? 'rider-badge-success' : row.status === 'void' || row.status === 'rejected' ? 'rider-badge-danger' : 'rider-badge-warning'}`}>
                    {String(row.status || 'pending').replace(/_/g, ' ')}
                  </span>
                  {row.created_at && <time dateTime={row.created_at} className="text-[11px] text-gray-500">{formatDate(new Date(row.created_at))} · {formatTime(row.created_at)}</time>}
                </div>
                <p className="mt-1 break-words text-xs text-gray-400">{subtitle(row)}</p>
                <p className="mt-1 break-all text-[10px] text-gray-500">Reference: {row.reference || row.id}</p>
              </div>
              <p className="shrink-0 pt-1 text-sm font-bold">{formatCurrency(amount(row))}</p>
            </article>
          ))}
          {rows.length > 5 && (
            <button type="button" onClick={() => setExpanded((value) => !value)} className="min-h-11 w-full px-4 text-xs font-bold text-[#C9A84C] transition hover:bg-white/[0.03]">
              {expanded ? 'Show fewer records' : `Show all ${rows.length} records`}
            </button>
          )}
        </div>
      ) : <p className="p-5 text-sm text-gray-400">No records yet. Submitted financial records will appear here with their review status.</p>}
    </section>
  )
}

function FinanceCard({ icon: Icon, label, value, accent = false }) {
  return (
    <div className="rider-card flex min-h-32 flex-col justify-between p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="max-w-[13rem] text-xs font-medium text-gray-400">{label}</p>
        <Icon className={`h-4 w-4 shrink-0 ${accent ? 'text-[#C9A84C]' : 'text-gray-500'}`} />
      </div>
      <p className={`text-xl font-extrabold ${accent ? 'text-[#C9A84C]' : ''}`}>{value}</p>
    </div>
  )
}

function providerLabel(provider) {
  const labels = {
    esewa: 'eSewa',
    khalti: 'Khalti',
    fonepay: 'Fonepay',
    rider_qr: 'My rider QR',
    other: 'Other QR',
  }
  return labels[provider] || 'QR'
}
