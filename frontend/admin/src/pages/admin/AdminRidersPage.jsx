import { useState, useMemo, useEffect } from 'react';
import { Search, Plus, Edit2, Trash2, MapPin, Navigation, XCircle, Loader2 } from 'lucide-react';
import AdminBackButton from '@/components/admin/AdminBackButton';
import { useThemeStore } from '@/store/themeStore';
import DeliveryMap from '@/components/DeliveryMap';
import { createBackendRider, deleteBackendRider, getBackendRiders, updateBackendRider } from '@/lib/backendAPI';
import { showActionFeedback } from '../../../../../shared/actionFeedback.js';


export default function AdminRidersPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';

  const [riders, setRiders] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [showMap, setShowMap] = useState(false);
  const [selectedRider, setSelectedRider] = useState(null);
  const [savingRider, setSavingRider] = useState(false);
  const [deletingRiderId, setDeletingRiderId] = useState('');
  useEffect(() => {
    let active = true;
    getBackendRiders().then((data) => {
      if (!active || !Array.isArray(data)) return;
      setRiders((previous) => data.map((rider) => {
        const previousRider = previous.find((item) => item.id === rider.id);
        const lat = Number(rider.lat ?? rider.latitude ?? rider.location?.lat ?? rider.coordinates?.lat);
        const lng = Number(rider.lng ?? rider.longitude ?? rider.location?.lng ?? rider.coordinates?.lng);
        const coordinates = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : previousRider?.coordinates || null;
        return {
        id: rider.id,
        riderName: rider.name && rider.name !== 'undefined' && rider.name.trim() ? rider.name : 'Unnamed rider',
        phoneNumber: rider.phone_number || '',
        password: '',
        email: '',
        vehicleType: rider.vehicle_type || 'bike',
        vehicleNumber: rider.vehicle_number || '',
        status: rider.status || 'active',
        createdAt: rider.created_at || '',
        earnings: rider.total_earnings || 0,
        currentLocation: Number.isFinite(lat) && Number.isFinite(lng) ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : previousRider?.currentLocation || 'Location unavailable',
        coordinates,
        isAvailable: rider.is_available ?? true,
        activeOrders: rider.active_orders ?? rider.activeOrders ?? previousRider?.activeOrders ?? 0,
      };
      }));
    }).catch((error) => { console.error('Failed to load live admin data:', error); });
    return () => { active = false; };
  }, []);

  const [formData, setFormData] = useState({
    riderName: '',
    phoneNumber: '',
    password: '',
    email: '',
    vehicleType: 'bike',
    vehicleNumber: '',
    status: 'active',
    isAvailable: true,
  });

  const filteredRiders = useMemo(() => {
    let list = riders;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (r) =>
          r.riderName.toLowerCase().includes(q) ||
          r.phoneNumber.includes(q) ||
          r.email?.toLowerCase().includes(q),
      );
    }
    if (statusFilter !== 'all') {
      list = list.filter((r) => r.status === statusFilter);
    }
    return list;
  }, [riders, searchQuery, statusFilter]);

  const openModal = (rider) => {
    if (rider) {
      setFormData({
        riderName: rider.riderName,
        phoneNumber: rider.phoneNumber,
        password: '',
        email: rider.email || '',
        vehicleType: rider.vehicleType,
        vehicleNumber: rider.vehicleNumber || '',
        status: rider.status,
        isAvailable: rider.isAvailable,
      });
      setEditingId(rider.id);
    } else {
      setFormData({
        riderName: '',
        phoneNumber: '',
        password: '',
        email: '',
        vehicleType: 'bike',
        vehicleNumber: '',
        status: 'active',
        isAvailable: true,
      });
      setEditingId(null);
    }
    setShowModal(true);
  };

  const handleSave = async () => {
    if (
      !formData.riderName.trim()
      || !formData.phoneNumber.trim()
      || (!editingId && !formData.password)
      || (!editingId && !formData.vehicleNumber.trim())
    ) {
      showActionFeedback('Please fill in the rider name, phone number, vehicle number, and password.', 'error');
      return;
    }

    setSavingRider(true);
    try {
      if (editingId) {
        const saved = await updateBackendRider(editingId, {
          name: formData.riderName,
          phone_number: formData.phoneNumber,
          vehicle_type: formData.vehicleType,
          vehicle_number: formData.vehicleNumber,
          status: formData.status,
          is_available: formData.isAvailable,
          ...(formData.password ? { password: formData.password } : {}),
        });
        setRiders((prev) => prev.map((rider) => rider.id === editingId ? {
          ...rider,
          riderName: saved.name || formData.riderName,
          phoneNumber: saved.phone_number || formData.phoneNumber,
          vehicleType: saved.vehicle_type || formData.vehicleType,
          vehicleNumber: saved.vehicle_number || formData.vehicleNumber,
          status: saved.status || formData.status,
          isAvailable: saved.is_available ?? formData.isAvailable,
        } : rider));
      } else {
        const saved = await createBackendRider({
          name: formData.riderName,
          phone_number: formData.phoneNumber,
          password: formData.password,
          vehicle_type: formData.vehicleType,
          vehicle_number: formData.vehicleNumber,
          status: formData.status,
          is_available: formData.isAvailable,
        });
        setRiders((prev) => [{
          id: saved.id,
          riderName: saved.name || formData.riderName,
          phoneNumber: saved.phone_number || formData.phoneNumber,
          password: '',
          email: '',
          vehicleType: saved.vehicle_type || formData.vehicleType,
          vehicleNumber: saved.vehicle_number || formData.vehicleNumber,
          status: saved.status || formData.status,
          createdAt: saved.created_at || new Date().toISOString(),
          earnings: saved.total_earnings || 0,
          currentLocation: '',
          coordinates: null,
          isAvailable: saved.is_available ?? true,
          activeOrders: 0,
        }, ...prev]);
      }
      setShowModal(false);
      showActionFeedback(editingId ? 'Rider details updated.' : 'Rider saved successfully.');
    } catch (error) {
      showActionFeedback(error.message || 'Could not save rider registration.', 'error');
    } finally {
      setSavingRider(false);
    }
  };
  const handleDelete = async (id) => {
    if (deletingRiderId || !window.confirm('Remove this rider login? If the rider has linked orders or financial history, the account will be deactivated instead so those records are kept.')) return;
    setDeletingRiderId(id);
    try {
      const result = await deleteBackendRider(id);
      if (result.archived) {
        setRiders((prev) => prev.map((rider) => (
          rider.id === id ? { ...rider, status: 'inactive', isAvailable: false } : rider
        )));
        showActionFeedback('Rider account deactivated, not deleted. Linked history was retained; use Edit to reactivate it.');
      } else {
        setRiders((prev) => prev.filter((rider) => rider.id !== id));
        showActionFeedback('Rider deleted successfully.');
      }
    } catch (error) {
      showActionFeedback(error.message || 'Could not delete rider.', 'error');
    } finally {
      setDeletingRiderId('');
    }
  };
  const getStatusColor = (status) => {
    switch (status) {
      case 'active':
        return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'inactive':
        return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
      case 'suspended':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      default:
        return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    }
  };

  return (
    <div className={`min-h-screen ${isLight ? 'bg-gray-50' : 'bg-gray-900'}`}>
      <div className="mx-auto w-full max-w-screen-2xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <AdminBackButton />

        <div className="mt-6 mb-6 rounded-2xl border border-[#C9A84C]/25 bg-gradient-to-r from-[#C9A84C]/10 via-transparent to-transparent p-5 sm:p-7">
          <h1 className={`text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'} mb-2 sm:text-3xl`}>
            Rider Credentials
          </h1>
          <p className={`${isLight ? 'text-gray-600' : 'text-gray-400'}`}>
            Manage rider login credentials and access
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 gap-4 mb-6 sm:grid-cols-3">
          <div
            className={`${
              isLight
                ? 'bg-white border-gray-200'
                : 'bg-[#151515] border-white/10'
            } border rounded-2xl p-5 sm:p-6`}
          >
            <p className={`text-sm ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Total Riders</p>
            <p className={`text-3xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>
              {riders.length}
            </p>
          </div>
          <div
            className={`${
              isLight
                ? 'bg-white border-gray-200'
                : 'bg-[#151515] border-white/10'
            } border rounded-2xl p-5 sm:p-6`}
          >
            <p className={`text-sm ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Active Riders</p>
            <p className="text-3xl font-bold text-green-400">
              {riders.filter((r) => r.status === 'active').length}
            </p>
          </div>
          <div
            className={`${
              isLight
                ? 'bg-white border-gray-200'
                : 'bg-[#151515] border-white/10'
            } border rounded-2xl p-5 sm:p-6`}
          >
            <p className={`text-sm ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Total Earnings</p>
            <p className="text-3xl font-bold text-[#C9A84C]">
              रु {riders.reduce((sum, r) => sum + r.earnings, 0).toLocaleString()}
            </p>
          </div>
        </div>

        {/* Search and Filters */}
        <div className={`mb-5 grid gap-3 rounded-2xl border p-4 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-center ${isLight ? 'bg-white border-gray-200' : 'bg-[#151515] border-white/10'}`}>
          <div className="min-w-0">
            <div
              className={`relative ${isLight ? 'bg-white' : 'bg-[#151515]'} rounded-lg border ${
                isLight ? 'border-gray-300' : 'border-white/10'
              }`}
            >
              <Search
                className={`absolute left-3 top-3 w-5 h-5 ${
                  isLight ? 'text-gray-400' : 'text-gray-500'
                }`}
              />
              <input
                type="text"
                placeholder="Search riders..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full pl-10 pr-4 py-2 rounded-lg outline-none ${
                  isLight
                    ? 'bg-white text-gray-900'
                    : 'bg-[#151515] text-white'
                }`}
              />
            </div>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`w-full px-4 py-2 rounded-lg border outline-none ${
              isLight
                ? 'bg-white border-gray-300 text-gray-900'
                : 'bg-[#151515] border-white/10 text-white'
            }`}
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </select>
          <button
            onClick={() => openModal()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#C9A84C] px-4 py-2.5 font-bold text-black transition-colors hover:bg-[#D9B85C]"
          >
            <Plus className="w-5 h-5" />
            Add Rider
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
          {filteredRiders.length === 0 ? (
            <div className={`rounded-2xl border p-8 text-center sm:col-span-2 ${isLight ? 'bg-white border-gray-200' : 'bg-[#151515] border-white/10'}`}>
              <p className={isLight ? 'text-gray-500' : 'text-gray-400'}>No riders found</p>
            </div>
          ) : filteredRiders.map((rider) => (
            <article key={rider.id} className={`rounded-2xl border p-4 sm:p-5 ${isLight ? 'bg-white border-gray-200' : 'bg-[#151515] border-white/10'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className={`truncate font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>{rider.riderName}</h2>
                  <p className={`mt-1 text-sm ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>{rider.phoneNumber}</p>
                </div>
                <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusColor(rider.status)}`}>{rider.status}</span>
              </div>
              <dl className={`mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4 text-sm ${isLight ? 'border-gray-100' : 'border-white/10'}`}>
                <div><dt className="text-xs text-gray-500">Vehicle</dt><dd className={`mt-1 capitalize ${isLight ? 'text-gray-800' : 'text-gray-200'}`}>{rider.vehicleType}</dd></div>
                <div><dt className="text-xs text-gray-500">Vehicle No.</dt><dd className={`mt-1 ${isLight ? 'text-gray-800' : 'text-gray-200'}`}>{rider.vehicleNumber || '-'}</dd></div>
                <div><dt className="text-xs text-gray-500">Dispatch availability</dt><dd className={`mt-1 font-semibold ${rider.isAvailable ? 'text-emerald-500' : 'text-gray-500'}`}>{rider.isAvailable ? 'Online' : 'Offline'}</dd></div>
                <div className="col-span-2 min-w-0"><dt className="text-xs text-gray-500">Location</dt><dd className={`mt-1 flex items-center gap-1.5 ${isLight ? 'text-gray-800' : 'text-gray-200'}`}><MapPin className="h-4 w-4 shrink-0 text-gray-400" /><span className="truncate">{rider.currentLocation}</span></dd></div>
                <div><dt className="text-xs text-gray-500">Earnings</dt><dd className={`mt-1 font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>रु {rider.earnings.toLocaleString()}</dd></div>
              </dl>
              <div className={`mt-4 flex gap-2 border-t pt-4 ${isLight ? 'border-gray-100' : 'border-white/10'}`}>
                <button type="button" onClick={() => setSelectedRider(rider) || setShowMap(true)} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium ${isLight ? 'border-gray-200 text-gray-700 hover:bg-gray-50' : 'border-white/10 text-gray-200 hover:bg-white/5'}`} title="Track on Map">
                  <Navigation className="mr-1 inline h-4 w-4" /> Track on Map
                </button>
                <button type="button" onClick={() => openModal(rider)} className={`rounded-lg border p-2 ${isLight ? 'border-gray-200 text-gray-700 hover:bg-gray-50' : 'border-white/10 text-gray-200 hover:bg-white/5'}`} aria-label={`Edit ${rider.riderName}`}>
                  <Edit2 className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => handleDelete(rider.id)} disabled={Boolean(deletingRiderId)} className="rounded-lg border border-red-500/20 p-2 text-red-400 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50" aria-label={deletingRiderId === rider.id ? `Removing ${rider.riderName}` : `Delete ${rider.riderName}`} title={deletingRiderId === rider.id ? 'Removing rider…' : 'Remove or deactivate rider'}>
                  {deletingRiderId === rider.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </button>
              </div>
            </article>
          ))}
        </div>

        {/* Table */}
        <div
          className={`hidden overflow-x-auto rounded-2xl border lg:block ${
            isLight ? 'bg-white border-gray-200' : 'bg-[#151515] border-white/10'
          }`}
        >
          <table className="w-full min-w-[1120px]">
            <thead>
              <tr
                className={`border-b ${
                  isLight
                    ? 'bg-gray-50 border-gray-200'
                    : 'bg-[#1A1A1A] border-white/10'
                }`}
              >
                <th
                  className={`px-6 py-3 text-left text-sm font-semibold ${
                    isLight ? 'text-gray-900' : 'text-gray-100'
                  }`}
                >
                  Rider Name
                </th>
                <th
                  className={`px-6 py-3 text-left text-sm font-semibold ${
                    isLight ? 'text-gray-900' : 'text-gray-100'
                  }`}
                >
                  Phone
                </th>
                <th
                  className={`px-6 py-3 text-left text-sm font-semibold ${
                    isLight ? 'text-gray-900' : 'text-gray-100'
                  }`}
                >
                  Vehicle
                </th>
                <th
                  className={`px-6 py-3 text-left text-sm font-semibold ${
                    isLight ? 'text-gray-900' : 'text-gray-100'
                  }`}
                >
                  Vehicle No.
                </th>
                <th
                  className={`px-6 py-3 text-left text-sm font-semibold ${
                    isLight ? 'text-gray-900' : 'text-gray-100'
                  }`}
                >
                  Account / availability
                </th>
                <th
                  className={`px-6 py-3 text-left text-sm font-semibold ${
                    isLight ? 'text-gray-900' : 'text-gray-100'
                  }`}
                >
                  Location
                </th>
                <th
                  className={`px-6 py-3 text-left text-sm font-semibold ${
                    isLight ? 'text-gray-900' : 'text-gray-100'
                  }`}
                >
                  Earnings
                </th>
                <th
                  className={`px-6 py-3 text-left text-sm font-semibold ${
                    isLight ? 'text-gray-900' : 'text-gray-100'
                  }`}
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRiders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center">
                    <p className={isLight ? 'text-gray-500' : 'text-gray-400'}>
                      No riders found
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRiders.map((rider) => (
                  <tr
                    key={rider.id}
                    className={`border-b ${
                      isLight
                        ? 'border-gray-200 hover:bg-gray-50'
                        : 'border-white/10 hover:bg-white/[0.03]'
                    }`}
                  >
                    <td className={`px-6 py-4 font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>
                      {rider.riderName}
                    </td>
                    <td className={`px-3 py-4 md:px-6 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>
                      {rider.phoneNumber}
                    </td>
                    <td className={`px-6 py-4 capitalize ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>
                      {rider.vehicleType}
                    </td>
                    <td className={`px-6 py-4 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>
                      {rider.vehicleNumber || '-'}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col items-start gap-1">
                        <span className={`inline-block rounded-full border px-3 py-1 text-xs font-semibold ${getStatusColor(rider.status)}`}>
                          Account: {rider.status}
                        </span>
                        <span className={`text-xs font-semibold ${rider.isAvailable ? 'text-emerald-500' : 'text-gray-500'}`}>
                          {rider.isAvailable ? 'Online for dispatch' : 'Offline'}
                        </span>
                      </div>
                    </td>
                    <td className={`px-6 py-4 ${isLight ? 'text-gray-600' : 'text-gray-300'}`}>
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-gray-400" />
                        <span>{rider.currentLocation}</span>
                      </div>
                    </td>
                    <td className={`px-6 py-4 font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>
                      रु {rider.earnings.toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setSelectedRider(rider) || setShowMap(true)}
                          className="p-2 rounded hover:bg-[#C9A84C]/15 text-[#C9A84C] transition"
                          title="Track on Map"
                          type="button"
                        >
                          <Navigation className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openModal(rider)}
                          className="p-2 rounded hover:bg-[#C9A84C]/15 text-[#C9A84C] transition"
                          aria-label={`Edit ${rider.riderName}`}
                          type="button"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(rider.id)}
                          className="p-2 rounded hover:bg-red-500/20 text-red-400 transition disabled:cursor-not-allowed disabled:opacity-50"
                          aria-label={deletingRiderId === rider.id ? `Removing ${rider.riderName}` : `Delete ${rider.riderName}`}
                          type="button"
                          disabled={Boolean(deletingRiderId)}
                          title={deletingRiderId === rider.id ? 'Removing rider…' : 'Remove or deactivate rider'}
                        >
                          {deletingRiderId === rider.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div
              className={`max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl ${
                isLight ? 'bg-white' : 'bg-[#151515]'
              }`}
            >
              <div
                className={`border-b ${
                  isLight ? 'border-gray-200' : 'border-white/10'
                } px-6 py-4`}
              >
                <h2
                  className={`text-lg font-bold ${
                    isLight ? 'text-gray-900' : 'text-white'
                  }`}
                >
                  {editingId ? 'Edit Rider' : 'Add New Rider'}
                </h2>
              </div>

              <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
                <div>
                  <label
                    className={`block text-sm font-medium mb-2 ${
                      isLight ? 'text-gray-700' : 'text-gray-300'
                    }`}
                  >
                    Rider Name *
                  </label>
                  <input
                    type="text"
                    value={formData.riderName}
                    onChange={(e) =>
                      setFormData({ ...formData, riderName: e.target.value })
                    }
                    className={`w-full px-4 py-2 rounded-lg border outline-none ${
                      isLight
                        ? 'bg-white border-gray-300 text-gray-900'
                        : 'bg-[#1A1A1A] border-white/10 text-white'
                    }`}
                    placeholder="Rider's full name"
                  />
                </div>

                <div>
                  <label
                    className={`block text-sm font-medium mb-2 ${
                      isLight ? 'text-gray-700' : 'text-gray-300'
                    }`}
                  >
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    value={formData.phoneNumber}
                    onChange={(e) =>
                      setFormData({ ...formData, phoneNumber: e.target.value })
                    }
                    className={`w-full px-4 py-2 rounded-lg border outline-none ${
                      isLight
                        ? 'bg-white border-gray-300 text-gray-900'
                        : 'bg-[#1A1A1A] border-white/10 text-white'
                    }`}
                    placeholder="+977 98XXXXXXXX"
                  />
                </div>

                <div>
                  <label
                    className={`block text-sm font-medium mb-2 ${
                      isLight ? 'text-gray-700' : 'text-gray-300'
                    }`}
                  >
                    {editingId ? 'New password (optional)' : 'Password *'}
                  </label>
                  <input
                    type="password"
                    value={formData.password}
                    onChange={(e) =>
                      setFormData({ ...formData, password: e.target.value })
                    }
                    className={`w-full px-4 py-2 rounded-lg border outline-none ${
                      isLight
                        ? 'bg-white border-gray-300 text-gray-900'
                        : 'bg-[#1A1A1A] border-white/10 text-white'
                    }`}
                    placeholder={editingId ? 'Leave blank to keep the current password' : 'Create a login password'}
                  />
                </div>

                <div>
                  <label
                    className={`block text-sm font-medium mb-2 ${
                      isLight ? 'text-gray-700' : 'text-gray-300'
                    }`}
                  >
                    Email
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) =>
                      setFormData({ ...formData, email: e.target.value })
                    }
                    className={`w-full px-4 py-2 rounded-lg border outline-none ${
                      isLight
                        ? 'bg-white border-gray-300 text-gray-900'
                        : 'bg-[#1A1A1A] border-white/10 text-white'
                    }`}
                    placeholder="rider@example.com"
                  />
                </div>

                <div>
                  <label
                    className={`block text-sm font-medium mb-2 ${
                      isLight ? 'text-gray-700' : 'text-gray-300'
                    }`}
                  >
                    Vehicle Type
                  </label>
                  <select
                    value={formData.vehicleType}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        vehicleType: e.target.value,
                      })
                    }
                    className={`w-full px-4 py-2 rounded-lg border outline-none ${
                      isLight
                        ? 'bg-white border-gray-300 text-gray-900'
                        : 'bg-[#1A1A1A] border-white/10 text-white'
                    }`}
                  >
                    <option value="bike">Bike</option>
                    <option value="scooter">Scooter</option>
                    <option value="car">Car</option>
                  </select>
                </div>
                <div>
                  <label
                    className={`block text-sm font-medium mb-2 ${
                      isLight ? 'text-gray-700' : 'text-gray-300'
                    }`}
                  >
                    Dispatch Availability
                  </label>
                  <select
                    value={formData.isAvailable ? 'online' : 'offline'}
                    onChange={(e) =>
                      setFormData({ ...formData, isAvailable: e.target.value === 'online' })
                    }
                    className={`w-full px-4 py-2 rounded-lg border outline-none ${
                      isLight
                        ? 'bg-white border-gray-300 text-gray-900'
                        : 'bg-[#1A1A1A] border-white/10 text-white'
                    }`}
                  >
                    <option value="online">Online</option>
                    <option value="offline">Offline</option>
                  </select>
                </div>

                <div>
                  <label
                    className={`block text-sm font-medium mb-2 ${
                      isLight ? 'text-gray-700' : 'text-gray-300'
                    }`}
                  >
                    Vehicle Number *
                  </label>
                  <input
                    type="text"
                    value={formData.vehicleNumber}
                    onChange={(e) =>
                      setFormData({ ...formData, vehicleNumber: e.target.value })
                    }
                    className={`w-full px-4 py-2 rounded-lg border outline-none ${
                      isLight
                        ? 'bg-white border-gray-300 text-gray-900'
                        : 'bg-[#1A1A1A] border-white/10 text-white'
                    }`}
                    placeholder="BA 1 PA 1234"
                  />
                </div>

                <div>
                  <label
                    className={`block text-sm font-medium mb-2 ${
                      isLight ? 'text-gray-700' : 'text-gray-300'
                    }`}
                  >
                    Status
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value })
                    }
                    className={`w-full px-4 py-2 rounded-lg border outline-none ${
                      isLight
                        ? 'bg-white border-gray-300 text-gray-900'
                        : 'bg-[#1A1A1A] border-white/10 text-white'
                    }`}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-gray-200 px-6 py-4 flex gap-3 justify-end">
                <button
                  onClick={() => setShowModal(false)}
                  className={`px-4 py-2 rounded-lg border ${
                    isLight
                      ? 'border-gray-300 text-gray-700 hover:bg-gray-50'
                      : 'border-white/10 text-gray-300 hover:bg-white/5'
                  }`}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={savingRider}
                  className="px-4 py-2 rounded-lg bg-[#C9A84C] font-bold text-black transition-colors hover:bg-[#D9B85C] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingRider ? 'Saving…' : editingId ? 'Update Rider' : 'Save Rider'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Map Modal */}
        {showMap && selectedRider && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div
              className={`w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl ${
                isLight ? 'bg-white' : 'bg-[#151515]'
              }`}
            >
              <div
                className={`border-b ${
                  isLight ? 'border-gray-200' : 'border-white/10'
                } px-6 py-4 flex justify-between items-center`}
              >
                <div>
                  <h2
                    className={`text-lg font-bold ${
                      isLight ? 'text-gray-900' : 'text-white'
                    }`}
                  >
                    Track {selectedRider.riderName}
                  </h2>
                  <p className={`text-sm ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>
                    {selectedRider.status === 'busy' ? 'Driving to Customer Destination' : selectedRider.currentLocation}
                  </p>
                </div>
                <button
                  onClick={() => setShowMap(false)}
                  className={`p-2 rounded hover:bg-gray-200 transition ${
                    isLight ? 'text-gray-600' : 'text-gray-400'
                  }`}
                >
                  <XCircle className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 sm:p-6">
                <div className="aspect-video rounded-lg overflow-hidden">
                  <DeliveryMap 
                    riders={riders.filter(r => r.coordinates)}
                    selectedRider={selectedRider}
                    height="100%"
                  />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div className={`p-4 rounded-lg border ${
                    isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#1A1A1A] border-white/10'
                  }`}>
                    <p className={`text-sm ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Status</p>
                    <p className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>
                      {selectedRider.isAvailable ? 'Available' : 'Busy'}
                    </p>
                  </div>
                  <div className={`p-4 rounded-lg border ${
                    isLight ? 'bg-gray-50 border-gray-200' : 'bg-[#1A1A1A] border-white/10'
                  }`}>
                    <p className={`text-sm ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>Active Orders</p>
                    <p className={`font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>
                      {selectedRider.activeOrders}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
