import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ArrowLeft } from 'lucide-react';
import { useAdminStore } from '@/store/adminStore';
import { ADMIN_BASE_PATH } from '@/lib/adminRoutes';
import { Link } from 'react-router-dom';
import BrandLogo from '@/components/BrandLogo';
import { useThemeStore } from '@/store/themeStore';

export default function AdminLoginPage() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';
  
  const navigate = useNavigate();
  const login = useAdminStore((s) => s.login);
  const isAdmin = useAdminStore((s) => s.isAdmin);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isAdmin) navigate(ADMIN_BASE_PATH, { replace: true });
  }, [isAdmin, navigate]);

  if (isAdmin) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (login(username.trim(), password)) {
      navigate(ADMIN_BASE_PATH);
    } else {
      setError('Invalid credentials');
    }
  };

  return (
    <div className={`flex min-h-screen items-center justify-center px-4 ${
      isLight 
        ? 'bg-gray-100' 
        : 'bg-gradient-to-br from-night-950 via-night-900 to-night-950'
    }`}>
      <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-2 lg:items-center lg:gap-16">
        <Link
          to="/"
          className={`inline-flex items-center gap-2 text-sm font-medium transition-colors lg:col-span-2 ${
            isLight 
              ? 'text-gray-600 hover:text-[#C9A84C]' 
              : 'text-night-400 hover:text-[#D9B85C]'
          }`}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to store
        </Link>
        <div className="text-center lg:text-left">
          <div className="relative inline-block">
            <BrandLogo size="xl" className="mx-auto ring-2 ring-[#C9A84C]/40 shadow-2xl shadow-[#C9A84C]/20 lg:mx-0" />
            <div className="absolute -inset-4 -z-10 rounded-full bg-[#C9A84C]/10 blur-xl"></div>
          </div>
          <h1 className={`mt-6 font-display text-3xl font-bold tracking-tight ${isLight ? 'text-gray-900' : 'text-white'}`}>Admin Panel</h1>
          <p className={`mt-2 text-sm ${isLight ? 'text-gray-600' : 'text-night-300'}`}>Night Owl Liquors - staff login</p>
        </div>

        <form onSubmit={handleSubmit} className={`panel space-y-5 border p-5 shadow-2xl sm:p-8 ${
          isLight 
            ? 'bg-white border-gray-200' 
            : 'bg-gradient-to-br from-night-900/80 to-night-800/40 border-white/10'
        }`}>
          <div>
            <label htmlFor="admin-username" className={`mb-2 block text-xs font-bold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-night-400'}`}>
              Username
            </label>
            <input
              id="admin-username"
              className={`input-field w-full focus:border-[#C9A84C]/60 focus:ring-[#C9A84C]/20 ${
                isLight 
                  ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                  : 'bg-night-800/50 border-white/10 text-white'
              }`}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              autoComplete="username"
              required
            />
          </div>
          <div>
            <label htmlFor="admin-password" className={`mb-2 block text-xs font-bold uppercase tracking-wider ${isLight ? 'text-gray-500' : 'text-night-400'}`}>
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              className={`input-field w-full focus:border-[#C9A84C]/60 focus:ring-[#C9A84C]/20 ${
                isLight 
                  ? 'bg-gray-50 border-gray-300 text-gray-900 focus:bg-white' 
                  : 'bg-night-800/50 border-white/10 text-white'
              }`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <div className="rounded-lg bg-neon-rose/10 border border-neon-rose/30 px-4 py-3 text-center text-xs font-semibold text-neon-rose">
              {error}
            </div>
          )}

          <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A84C] py-3 text-sm font-bold text-black shadow-lg shadow-[#C9A84C]/20 transition-all hover:bg-[#D9B85C] hover:shadow-[#C9A84C]/30">
            <Lock className="h-4 w-4" />
            Sign in as Admin
          </button>
        </form>

        <div className="text-center lg:col-start-2">
          <p className="text-xs text-night-500">
            Secure admin access • Jhyaap Station Management System
          </p>
        </div>
      </div>
    </div>
  );
}
