import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Shield, UserRound } from 'lucide-react';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useThemeStore } from '@/store/themeStore';
import { createAdminUser, listAdminUsers, updateAdminUser } from '@/lib/teamAPI';

const roles = [
  ['order_manager', 'Order Manager'],
  ['inventory_manager', 'Inventory Manager'],
  ['marketing_manager', 'Marketing Manager'],
  ['delivery_coordinator', 'Delivery Coordinator'],
  ['finance_manager', 'Finance Manager'],
  ['customer_support', 'Customer Support'],
];

const emptyForm = { name: '', email: '', password: '', role: 'order_manager' };

export default function AdminProfessionalsPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  const [professionals, setProfessionals] = useState([]);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadTeam = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setProfessionals(await listAdminUsers());
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadTeam(); }, [loadTeam]);

  const filtered = useMemo(() => professionals.filter((person) => {
    const search = query.trim().toLowerCase();
    const matchesQuery = !search || [person.name, person.email].some((value) => value?.toLowerCase().includes(search));
    return matchesQuery && (!roleFilter || person.role === roleFilter);
  }), [professionals, query, roleFilter]);

  const updateMember = async (person, changes) => {
    setError('');
    setNotice('');
    try {
      const updated = await updateAdminUser(person.id, changes);
      setProfessionals((current) => current.map((member) => member.id === updated.id ? updated : member));
      setNotice(`${updated.name}'s access was updated.`);
    } catch (updateError) {
      setError(updateError.message);
    }
  };

  const addMember = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const created = await createAdminUser(form);
      setProfessionals((current) => [created, ...current]);
      setForm(emptyForm);
      setShowAddModal(false);
      setNotice(`${created.name} was added to the team.`);
    } catch (createError) {
      setError(createError.message);
    } finally {
      setSaving(false);
    }
  };

  const activeCount = professionals.filter((person) => person.is_active).length;

  return (
    <div className="mx-auto w-full max-w-screen-2xl space-y-6 animate-fade-in">
      <AdminBackButton />
      <header className={`panel flex flex-col gap-5 border p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6 ${isLight ? 'bg-white border-gray-200' : 'border-white/10'}`}>
        <div>
          <h1 className={`font-display text-2xl font-bold sm:text-3xl ${isLight ? 'text-gray-900' : 'text-white'}`}>Team & Access</h1>
          <p className={`mt-2 text-sm ${isLight ? 'text-gray-600' : 'text-night-300'}`}>Create staff logins and grant least-privilege roles.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <span className={`text-sm ${isLight ? 'text-gray-600' : 'text-night-300'}`}>{activeCount} active accounts</span>
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-5 py-3 text-sm font-bold text-black transition-colors hover:bg-[#D9B85C]"
          >
            <Plus size={17} /> Add team member
          </button>
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-500">{notice}</p>}

      <div className={`grid gap-3 rounded-2xl border p-4 sm:grid-cols-[minmax(0,1fr)_220px] sm:p-5 ${isLight ? 'border-gray-200 bg-white' : 'border-white/10 bg-[#16181D]'}`}>
        <div className="relative min-w-0">
          <Search className={`absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${isLight ? 'text-gray-400' : 'text-night-500'}`} />
          <input
            className="input-field w-full pl-10"
            placeholder="Search name or email"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <select className="input-field w-full" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
          <option value="">All roles</option>
          {roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      <div className={`panel overflow-hidden border ${isLight ? 'bg-white border-gray-200' : 'border-white/10'}`}>
        <div className="space-y-3 p-3 lg:hidden">
          {loading ? (
            <p className="p-6 text-center text-gray-500">Loading team...</p>
          ) : filtered.length === 0 ? (
            <p className="p-6 text-center text-gray-500">No team members found.</p>
          ) : filtered.map((person) => (
            <article key={person.id} className={`rounded-xl border p-4 ${isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-black/20'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#C9A84C]/15 text-[#C9A84C]"><UserRound size={18} /></span>
                  <div className="min-w-0">
                    <p className={`truncate font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{person.name}</p>
                    <p className="truncate text-xs text-gray-500">{person.email}</p>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${person.is_active ? 'bg-green-500/10 text-green-500' : 'bg-gray-500/10 text-gray-500'}`}>
                  {person.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className={`mt-4 grid grid-cols-2 gap-3 border-t pt-4 ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
                <label className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Role
                  <select
                    aria-label={`Role for ${person.name}`}
                    className="input-field mt-1 w-full py-2"
                    disabled={!roles.some(([value]) => value === person.role)}
                    value={person.role}
                    onChange={(event) => updateMember(person, { role: event.target.value })}
                  >
                    {roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    {person.role === 'owner' && <option value="owner">Owner</option>}
                    {person.role === 'super_admin' && <option value="super_admin">Super Admin</option>}
                    {person.role === 'admin' && <option value="admin">Legacy Admin</option>}
                    {!roles.some(([value]) => value === person.role) && !['owner', 'super_admin', 'admin'].includes(person.role) && (
                      <option value={person.role}>{person.role}</option>
                    )}
                  </select>
                </label>
                <div className={`text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>Joined
                  <p className={`mt-2 text-sm ${isLight ? 'text-gray-800' : 'text-gray-200'}`}>{person.created_at ? new Date(person.created_at).toLocaleDateString() : '—'}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={['owner', 'super_admin', 'admin'].includes(person.role)}
                onClick={() => updateMember(person, { is_active: !person.is_active })}
                className="mt-4 w-full rounded-lg border border-gray-500/20 px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              >
                {person.is_active ? 'Deactivate' : 'Reactivate'}
              </button>
            </article>
          ))}
        </div>
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className={isLight ? 'bg-gray-50 text-gray-500' : 'bg-night-950/60 text-night-400'}>
              <tr>
                <th className="px-5 py-4">Team member</th>
                <th className="px-5 py-4">Role</th>
                <th className="px-5 py-4">Joined</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4 text-right">Access</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isLight ? 'divide-gray-200' : 'divide-white/5'}`}>
              {filtered.map((person) => (
                <tr key={person.id}>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#C9A84C]/15 text-[#C9A84C]">
                        <UserRound size={18} />
                      </span>
                      <div>
                        <p className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{person.name}</p>
                        <p className="text-xs text-gray-500">{person.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <Shield size={15} className="text-[#C9A84C]" />
                      <select
                        aria-label={`Role for ${person.name}`}
                        className="input-field py-2"
                        disabled={!roles.some(([value]) => value === person.role)}
                        value={person.role}
                        onChange={(event) => updateMember(person, { role: event.target.value })}
                      >
                        {roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        {person.role === 'owner' && <option value="owner">Owner</option>}
                        {person.role === 'super_admin' && <option value="super_admin">Super Admin</option>}
                        {person.role === 'admin' && <option value="admin">Legacy Admin</option>}
                        {!roles.some(([value]) => value === person.role) && !['owner', 'super_admin', 'admin'].includes(person.role) && (
                          <option value={person.role}>{person.role}</option>
                        )}
                      </select>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-gray-500">{person.created_at ? new Date(person.created_at).toLocaleDateString() : '—'}</td>
                  <td className="px-5 py-4">
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${person.is_active ? 'bg-green-500/10 text-green-500' : 'bg-gray-500/10 text-gray-500'}`}>
                      {person.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      disabled={['owner', 'super_admin', 'admin'].includes(person.role)}
                      onClick={() => updateMember(person, { is_active: !person.is_active })}
                      className="rounded-lg border border-gray-500/20 px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {person.is_active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && <p className="p-8 text-center text-gray-500">Loading team...</p>}
        {!loading && filtered.length === 0 && <p className="p-8 text-center text-gray-500">No team members found.</p>}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form onSubmit={addMember} className={`panel max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto border p-5 sm:p-6 ${isLight ? 'bg-white border-gray-200' : 'bg-night-900 border-white/10'}`}>
            <h2 className={`text-xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>Add team member</h2>
            <label className="block text-sm">Name
              <input required maxLength={255} className="input-field mt-1 w-full" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </label>
            <label className="block text-sm">Email
              <input required type="email" maxLength={255} className="input-field mt-1 w-full" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </label>
            <label className="block text-sm">Initial password (at least 12 characters; share securely)
              <input required type="password" minLength={12} maxLength={72} autoComplete="new-password" className="input-field mt-1 w-full" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
            </label>
            <label className="block text-sm">Role
              <select className="input-field mt-1 w-full" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
                {roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <div className="flex flex-col-reverse justify-end gap-3 pt-2 sm:flex-row">
              <button type="button" onClick={() => setShowAddModal(false)} className="rounded-lg border border-gray-500/30 px-4 py-2">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#C9A84C] px-4 py-2 font-bold text-black transition-colors hover:bg-[#D9B85C] disabled:opacity-60">{saving ? 'Creating...' : 'Create account'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
