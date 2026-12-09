import { useState } from 'react';
import { ShieldCheck, XCircle } from 'lucide-react';
import { useThemeStore } from '@/store/themeStore';

const STORAGE_KEY = 'jhyaap_age_verified';

export default function AgeConsentGate() {
  const { theme } = useThemeStore();
  const isLight = theme === 'light';

  const [status, setStatus] = useState(() => {
    return localStorage.getItem(STORAGE_KEY) === 'true' ? 'accepted' : 'pending';
  });

  const accept = () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    setStatus('accepted');
  };

  if (status === 'accepted') {
    return null;
  }

  return (
    <div className={`fixed inset-0 z-[100] flex items-center justify-center px-4 transition-colors ${
      isLight ? 'bg-white/80' : 'bg-black/90'
    }`}>
      <div className={`w-full max-w-md rounded-xl border p-6 text-center shadow-lg sm:p-8 ${
        isLight 
          ? 'bg-white border-gray-200'
          : 'bg-[#181715] border-white/10'
      }`}>
        {status === 'blocked' ? (
          <div>
            <div className={`mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full ${
              isLight ? 'bg-red-50 text-red-500' : 'bg-red-500/10 text-red-400'
            }`}>
              <XCircle className="h-6 w-6" />
            </div>
            <h1 className={`text-2xl font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>
              Access Denied
            </h1>
            <p className={`mt-3 text-sm leading-relaxed ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
              You must be of legal drinking age (18+) to access this site. Please close this window.
            </p>
          </div>
        ) : (
          <div>
            <div className={`mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full ${
              isLight ? 'bg-amber-50 text-amber-500 shadow-sm' : 'bg-gold-primary/10 text-gold-primary'
            }`}>
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className={`text-2xl font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>
              Are you 18 or older?
            </h1>
            <p className={`mt-3 text-sm leading-relaxed ${isLight ? 'text-gray-600' : 'text-gray-400'}`}>
              We sell alcohol. Nepali law requires you to be of legal drinking age. Our riders will verify your ID upon delivery.
            </p>
            
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button 
                onClick={accept} 
                className={`flex min-h-11 items-center justify-center rounded-lg px-4 font-semibold transition-colors ${
                  isLight 
                    ? 'bg-gray-900 text-white hover:bg-gray-800'
                    : 'bg-gold-primary text-black hover:bg-gold-primary/90'
                }`}
              >
                Yes, I am 18+
              </button>
              <button 
                onClick={() => setStatus('blocked')} 
                className={`flex min-h-11 items-center justify-center rounded-lg border px-4 font-medium transition-colors ${
                  isLight 
                    ? 'border-gray-300 bg-white text-gray-700 hover:bg-gray-100'
                    : 'border-white/10 bg-white/5 text-white hover:bg-white/10'
                }`}
              >
                No, I am under 18
              </button>
            </div>
            
            <p className={`mt-5 text-xs ${isLight ? 'text-gray-500' : 'text-gray-400'}`}>
              Jhyaap Station checks age at delivery.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

