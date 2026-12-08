import { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, ExternalLink, RefreshCw, Settings, Sun, Moon, Trash2, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useAuth } from '@/contexts/AuthContext';
import { useThemeStore } from '@/store/themeStore';
import { ADMIN_BASE_PATH, ADMIN_LOGIN_PATH, adminPath } from '@/lib/adminRoutes';
import { hasAdminPermission } from '@/lib/adminPermissions';
import { fetchAppConfig, saveAppConfig, uploadPaymentQr } from '@/lib/appConfigAPI';
import { clearAdminSession } from '@/lib/sessionManager';
import { BACKEND_API_URL as API_BASE, fetchWithTimeout } from '@/lib/backendBaseUrl';

const paymentQrMethods = [
  { id: 'esewa', label: 'eSewa' },
  { id: 'khalti', label: 'Khalti' },
  { id: 'fonepay', label: 'Phone Pay / Fonepay' },
];
const connectionNames = { postgres: 'PostgreSQL', supabase: 'Supabase' };

function imageUrl(path) {
  if (typeof path !== 'string' || !path.trim()) return '';
  return path.startsWith('http') ? path : `${API_BASE}${path}`;
}

export default function AdminSettingsPage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useThemeStore();
  const isLight = theme === 'light';
  const canManagePayments = hasAdminPermission(user?.role, 'payments:write');
  const canReadSystemStatus = hasAdminPermission(user?.role, 'settings:read');
  const [paymentQrs, setPaymentQrs] = useState({});
  const [qrLoading, setQrLoading] = useState(canManagePayments);
  const [qrBusy, setQrBusy] = useState('');
  const [qrMessage, setQrMessage] = useState('');
  const [qrError, setQrError] = useState('');
  const [connections, setConnections] = useState(null);
  const [connectionError, setConnectionError] = useState('');
  const [checkingConnections, setCheckingConnections] = useState(false);

  useEffect(() => {
    if (!canManagePayments) return undefined;
    let active = true;
    fetchAppConfig('payment_qr_codes')
      .then((data) => {
        if (active) setPaymentQrs(data && typeof data === 'object' ? data : {});
      })
      .catch((error) => {
        if (active) setQrError(error.message || 'Unable to load payment QR configuration.');
      })
      .finally(() => {
        if (active) setQrLoading(false);
      });
    return () => { active = false; };
  }, [canManagePayments]);

  const checkConnections = useCallback(async () => {
    if (!canReadSystemStatus) return;
    setCheckingConnections(true);
    setConnectionError('');
    try {
      const token = localStorage.getItem('nightowl_admin_token');
      const response = await fetchWithTimeout(`${API_BASE}/api/v1/settings/check-connections`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const body = await response.json().catch(() => ({}));
      if (response.status === 401) {
        clearAdminSession();
        window.location.assign(ADMIN_LOGIN_PATH);
        return;
      }
      if (!response.ok) throw new Error(body.detail || `Connection check failed (${response.status}).`);
      setConnections(body);
    } catch (error) {
      setConnectionError(error.message || 'Could not check backend connections.');
    } finally {
      setCheckingConnections(false);
    }
  }, [canReadSystemStatus]);

  useEffect(() => { checkConnections(); }, [checkConnections]);

  const handlePaymentQrChange = async (method, file) => {
    if (!file || qrBusy) return;
    setQrBusy(method);
    setQrError('');
    setQrMessage('');
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        throw new Error('Choose a PNG, JPEG, or WebP image up to 5MB.');
      }
      const path = await uploadPaymentQr(file);
      const nextCodes = { ...paymentQrs, [method]: path };
      await saveAppConfig('payment_qr_codes', nextCodes);
      setPaymentQrs(nextCodes);
      setQrMessage(`${paymentQrMethods.find((entry) => entry.id === method)?.label} QR saved.`);
    } catch (error) {
      setQrError(error.message || 'Unable to save this QR code.');
    } finally {
      setQrBusy('');
    }
  };

  const removePaymentQr = async (method) => {
    if (qrBusy) return;
    setQrBusy(method);
    setQrError('');
    setQrMessage('');
    try {
      const nextCodes = { ...paymentQrs, [method]: null };
      await saveAppConfig('payment_qr_codes', nextCodes);
      setPaymentQrs(nextCodes);
      setQrMessage(`${paymentQrMethods.find((entry) => entry.id === method)?.label} QR removed from checkout.`);
    } catch (error) {
      setQrError(error.message || 'Unable to remove this QR code.');
    } finally {
      setQrBusy('');
    }
  };

  const panelClass = `rounded-2xl border p-5 sm:p-6 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#16181D]'}`;
  const titleClass = isLight ? 'text-gray-900' : 'text-white';
  const secondaryClass = isLight ? 'text-gray-600' : 'text-gray-400';

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6">
      <AdminBackButton />
      <header className={`${panelClass} flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#C9A84C]/15 text-[#C9A84C]"><Settings size={22} /></span>
          <div>
            <h1 className={`font-display text-2xl font-bold sm:text-3xl ${titleClass}`}>System settings</h1>
            <p className={`mt-1 text-sm ${secondaryClass}`}>Manage supported payment configuration and check service connections.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold ${isLight ? 'border-gray-200 text-gray-700' : 'border-white/10 text-gray-200'}`}
        >
          {isLight ? <Moon size={16} /> : <Sun size={16} />}
          Switch to {isLight ? 'dark' : 'light'} theme
        </button>
      </header>

      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.4fr)]">
      <section className={`${panelClass} flex flex-col justify-between gap-5`}>
        <div>
          <h2 className={`text-lg font-bold ${titleClass}`}>Website controls</h2>
          <p className={`mt-1 text-sm ${secondaryClass}`}>Use the connected website builder rather than unsaved placeholder settings.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          {hasAdminPermission(user?.role, 'marketing:write') && (
            <Link to={adminPath('page-builder')} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#C9A84C] px-4 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#D9B85C]">
              Website Builder <ExternalLink size={15} />
            </Link>
          )}
          <Link to={ADMIN_BASE_PATH} className={`inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold ${isLight ? 'border-gray-200 text-gray-700' : 'border-white/10 text-gray-200'}`}>
            Dashboard <ExternalLink size={15} />
          </Link>
        </div>
      </section>

      {canManagePayments && (
        <section className={`${panelClass} space-y-5`}>
          <div>
            <h2 className={`text-xl font-bold ${titleClass}`}>Store payment QR codes</h2>
            <p className={`mt-1 text-sm ${secondaryClass}`}>Customers see these store-owned QRs during checkout. QR availability controls which payment options can be confirmed.</p>
          </div>
          {qrError && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-500">{qrError}</p>}
          {qrMessage && <p role="status" className="rounded-lg bg-green-500/10 p-3 text-sm text-green-500">{qrMessage}</p>}
          {qrLoading ? <p className={`text-sm ${secondaryClass}`}>Loading payment QR codes…</p> : (
            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {paymentQrMethods.map(({ id, label }) => {
                const path = imageUrl(paymentQrs[id]);
                return (
                  <article key={id} className={`space-y-3 rounded-xl border p-4 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className={`font-semibold ${titleClass}`}>{label}</h3>
                      <span className={`text-xs ${path ? 'text-green-500' : 'text-amber-500'}`}>{path ? 'Configured' : 'Not configured'}</span>
                    </div>
                    {path ? (
                      <img src={path} alt={`${label} store QR`} className="mx-auto aspect-square w-40 rounded-lg bg-white object-contain p-2" />
                    ) : (
                      <div className={`flex aspect-square w-40 mx-auto items-center justify-center rounded-lg border border-dashed text-center text-xs ${isLight ? 'border-gray-300 text-gray-500' : 'border-white/15 text-gray-500'}`}>
                        No QR uploaded
                      </div>
                    )}
                    <label className="block">
                      <span className="sr-only">{path ? 'Replace' : 'Upload'} {label} QR</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={Boolean(qrBusy)}
                        onChange={(event) => {
                          handlePaymentQrChange(id, event.target.files?.[0]);
                          event.target.value = '';
                        }}
                        className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-[#C9A84C] file:px-3 file:py-2 file:text-xs file:font-bold file:text-black disabled:opacity-60"
                      />
                    </label>
                    {qrBusy === id && <p className={`text-xs ${secondaryClass}`}>Saving…</p>}
                    {path && (
                      <button
                        type="button"
                        disabled={Boolean(qrBusy)}
                        onClick={() => removePaymentQr(id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-500 disabled:opacity-50"
                      >
                        <Trash2 size={14} /> Remove QR
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
      </div>

      {canReadSystemStatus && (
        <section className={`${panelClass} space-y-4`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className={`text-xl font-bold ${titleClass}`}>Backend connections</h2>
              <p className={`mt-1 text-sm ${secondaryClass}`}>Read-only connectivity check. Credentials are never shown here.</p>
            </div>
            <button
              type="button"
              onClick={checkConnections}
              disabled={checkingConnections}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50 ${isLight ? 'border-gray-200 text-gray-700' : 'border-white/10 text-gray-200'}`}
            >
              <RefreshCw size={15} className={checkingConnections ? 'animate-spin' : ''} />
              {checkingConnections ? 'Checking…' : 'Check again'}
            </button>
          </div>
          {connectionError && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-500">{connectionError}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(connectionNames).map(([key, label]) => {
              const status = connections?.[key] || 'checking';
              const active = status === 'active' || status === 'sqlite';
              return (
                <div key={key} className={`flex items-center justify-between rounded-xl border p-4 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
                  <div>
                    <p className={`font-semibold ${titleClass}`}>{label}</p>
                    {key === 'postgres' && status === 'sqlite' && <p className={`mt-1 text-xs ${secondaryClass}`}>Using local SQLite storage</p>}
                  </div>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${active ? 'text-green-500' : status === 'failed' ? 'text-red-500' : 'text-amber-500'}`}>
                    {active ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                    {status === 'checking' ? 'Checking' : status}
                  </span>
                </div>
              );
            })}
          </div>
          <div className={`flex items-center gap-2 text-xs ${secondaryClass}`}><Activity size={14} /> Connection status only indicates service reachability, not full application health.</div>
        </section>
      )}
    </div>
  );
}
