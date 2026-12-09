import { useState, useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { useThemeStore } from '@/store/themeStore';

export default function PWAInstallPrompt() {
  const isLight = useThemeStore((state) => state.theme === 'light');
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      // Show prompt after 3 seconds
      setTimeout(() => setShowPrompt(true), 3000);
    };

    window.addEventListener('beforeinstallprompt', handler);

    // Check if already installed
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setShowPrompt(false);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    
    if (outcome === 'accepted') {
      console.log('PWA installation accepted');
    } else {
      console.log('PWA installation dismissed');
    }

    setDeferredPrompt(null);
    setShowPrompt(false);
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    // Don't show again for this session
    localStorage.setItem('pwa-prompt-dismissed', Date.now().toString());
  };

  // Check if user dismissed recently
  useEffect(() => {
    const dismissed = localStorage.getItem('pwa-prompt-dismissed');
    if (dismissed) {
      const hoursSinceDismiss = (Date.now() - parseInt(dismissed)) / (1000 * 60 * 60);
      if (hoursSinceDismiss < 24) {
        setShowPrompt(false);
      }
    }
  }, []);

  if (!showPrompt || !deferredPrompt) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 md:left-auto md:right-4 md:w-96 z-[1005] animate-in slide-in-from-bottom-4 duration-300">
      <div className={`rounded-xl border p-4 shadow-2xl backdrop-blur-xl ${
        isLight
          ? 'border-gray-200 bg-white text-gray-900'
          : 'border-gold-primary/30 bg-gradient-to-r from-night-800 to-night-900 text-white'
      }`}>
        <div className="flex items-start gap-3">
          <div className="flex-shrink-0">
            <img 
              src="/logo-192.png" 
              alt="Jhyaap Station" 
              className="w-12 h-12 rounded-lg"
            />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className={`mb-1 text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-white'}`}>
              Install Jhyaap Station App
            </h3>
            <p className={`mb-3 text-xs ${isLight ? 'text-gray-600' : 'text-night-300'}`}>
              Get the full experience with faster loading, offline access, and quick home screen access.
            </p>
            <div className="flex gap-2">
              <button
                onClick={handleInstall}
                className="flex items-center gap-1.5 px-4 py-2 bg-gold-primary text-black text-xs font-semibold rounded-lg hover:bg-gold-primary/90 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Install
              </button>
              <button
                onClick={handleDismiss}
                className={`px-3 py-2 text-xs transition-colors ${
                  isLight ? 'text-gray-600 hover:text-gray-900' : 'text-night-400 hover:text-white'
                }`}
              >
                Not now
              </button>
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className={`flex-shrink-0 transition-colors ${
              isLight ? 'text-gray-600 hover:text-gray-900' : 'text-night-400 hover:text-white'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
