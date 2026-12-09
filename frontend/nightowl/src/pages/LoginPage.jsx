import CustomerEmailAuth from '@/components/CustomerEmailAuth';
import { useThemeStore } from '@/store/themeStore';

export default function LoginPage() {
  const isLight = useThemeStore((state) => state.theme === 'light');

  return (
    <div className={`min-h-[65vh] px-4 py-10 sm:py-16 ${isLight ? 'bg-[#f5f4f0]' : 'bg-[#0d0c0a]'}`}>
      <div className="mx-auto w-full max-w-md">
        <CustomerEmailAuth />
      </div>
    </div>
  );
}
