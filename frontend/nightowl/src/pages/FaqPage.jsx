import FaqSection from '@/components/FaqSection';
import { useAppStore } from '@/store/appStore';
import { useThemeStore } from '@/store/themeStore';
import { MessageCircle } from 'lucide-react';
import PageBackButton from '@/components/PageBackButton';

export default function FaqPage() {
  const { setPage } = useAppStore();
  const { theme } = useThemeStore();
  const isLight = theme === 'light';

  return (
    <div className={`min-h-screen pb-10 md:pb-16 ${isLight ? 'bg-gray-50 text-gray-900' : 'bg-[#0D0908] text-[#F5ECD7]'}`}>
      <div className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <header className={`rounded-[28px] border p-6 sm:p-8 lg:p-10 ${isLight ? 'border-gray-200 bg-white' : 'border-white/5 bg-[#16110F]/60'}`}>
          <PageBackButton to="home" label="Back to Jhyaap Station" className="mb-6" />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(260px,0.7fr)] lg:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C9A84C]">Help Center</p>
              <h1 className={`mt-3 font-display text-3xl font-extrabold sm:text-5xl ${isLight ? 'text-gray-900' : 'text-white'}`}>Questions we get a lot</h1>
              <p className={`mt-4 max-w-2xl text-base leading-7 sm:text-lg sm:leading-8 ${isLight ? 'text-gray-600' : 'text-[#888888]'}`}>
                Ordering, delivery times, payments, ID checks — the practical stuff.
              </p>
            </div>
            <div className={`rounded-2xl border p-5 ${isLight ? 'border-amber-200 bg-amber-50' : 'border-[#C9A84C]/20 bg-[#C9A84C]/10'}`}>
              <p className="text-sm font-semibold text-[#C9A84C]">Need a hand?</p>
              <p className={`mt-1 text-sm leading-6 ${isLight ? 'text-gray-700' : 'text-[#DDDDDD]'}`}>Still stuck? Call or message us.</p>
              <button
                onClick={() => setPage('contact')}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#C9A84C] px-5 py-3 text-sm font-bold text-black transition hover:bg-[#D9B85C]"
              >
                <MessageCircle className="h-4 w-4" />
                Call or message us
              </button>
            </div>
          </div>
        </header>

        <main className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className={`rounded-[28px] border p-4 sm:p-7 lg:p-8 ${isLight ? 'border-gray-200 bg-white' : 'border-white/5 bg-[#16110F]/40'}`}>
            <div className="mb-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">Quick answers</p>
              <h2 className={`mt-2 text-2xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>How can we help?</h2>
            </div>
            <FaqSection showHeader={false} isLight={isLight} className="max-w-none px-0 py-0" />
          </section>

          <aside className={`rounded-[28px] border p-6 ${isLight ? 'border-gray-200 bg-white' : 'border-white/5 bg-[#16110F]/50'}`}>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">Before you order</p>
            <h2 className={`mt-2 text-xl font-bold ${isLight ? 'text-gray-900' : 'text-white'}`}>The practical details</h2>
            <p className={`mt-3 text-sm leading-6 ${isLight ? 'text-gray-600' : 'text-[#888888]'}`}>
              Ordering, delivery timing, payments, and age verification are covered in the answers. If your question is specific to an order, contact the team directly.
            </p>
            <button
              onClick={() => setPage('contact')}
              className={`mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${isLight ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100' : 'border-[#C9A84C]/30 bg-[#C9A84C]/10 text-[#C9A84C] hover:bg-[#C9A84C]/20'}`}
            >
              <MessageCircle className="h-4 w-4" />
              Contact support
            </button>
          </aside>
        </main>
      </div>
    </div>
  );
}
