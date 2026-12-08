import { MapPin, ShieldCheck, Clock } from 'lucide-react';
import { useAppStore } from '@/store/appStore';
import { STORE_INFO } from '@/lib/storeInfo';
import PageBackButton from '@/components/PageBackButton';

export default function AboutPage() {
  const { setPage } = useAppStore();

  return (
    <div className="min-h-screen bg-night-950 pb-16 text-night-100">
      <div className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <section className="grid gap-6 rounded-[28px] border border-night-700/50 bg-night-900/50 p-6 sm:p-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)] lg:items-end lg:p-12">
          <div>
            <PageBackButton to="home" label="Back to home" className="mb-6" />
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C9A84C]">About Jhyaap Station</p>
            <h1 className="mt-3 font-display text-4xl font-bold text-white sm:text-5xl lg:text-6xl">About us</h1>
            <p className="mt-5 max-w-3xl text-base leading-7 text-night-300 sm:text-lg sm:leading-8">
              Jhyaap Station started because ordering drinks at night in Kathmandu used to mean calling around,
              getting vague answers, and hoping the bottle was real. We wanted something simpler: see the price,
              see the size, order, and get a straight answer on delivery.
            </p>
          </div>
          <div className="rounded-2xl border border-[#C9A84C]/25 bg-[#C9A84C]/10 p-5 sm:p-6">
            <p className="text-sm font-semibold text-[#C9A84C]">Our store</p>
            <p className="mt-2 text-2xl font-bold text-white">{STORE_INFO.name}</p>
            <p className="mt-2 text-sm leading-6 text-night-300">Kathmandu, Lalitpur, and Bhaktapur</p>
            <button
              onClick={() => setPage('products')}
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#C9A84C] px-5 py-3 text-sm font-bold text-black transition hover:bg-[#D9B85C]"
            >
              Browse the shelf
            </button>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.8fr)]">
          <div className="rounded-[28px] border border-night-700/50 bg-night-900/40 p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">Our approach</p>
            <h2 className="mt-2 text-2xl font-semibold text-white">What we actually do</h2>
            <div className="mt-5 space-y-4 text-sm leading-7 text-night-300 sm:text-base">
              <p>
                We run <strong className="text-white">{STORE_INFO.name}</strong> in Kathmandu and deliver across Kathmandu, Lalitpur, and Bhaktapur. The website
                is our shelf — same stock, same prices you’d ask for at the counter. When you checkout, our team packs
                the order and hands it to a rider. That’s it. No marketplace, no mystery third parties.
              </p>
              <p>
                Night orders are a big part of what we do. Birthdays run late. Guests show up unannounced. You finish
                work and realise the fridge is empty. We built the store around those moments.
              </p>
            </div>
          </div>

          <section className="rounded-[28px] border border-night-700/50 bg-night-900/40 p-6 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">Our standards</p>
            <h2 className="mt-2 text-2xl font-semibold text-white">Three things we won’t compromise on</h2>
            <ul className="mt-5 grid gap-3">
              {[
                {
                  icon: ShieldCheck,
                  title: 'Genuine bottles',
                  text: 'We source from proper channels and check what goes out. If something looks off, we don’t ship it.',
                },
                {
                  icon: Clock,
                  title: 'Honest timing',
                  text: 'We’d rather say “45 minutes” and mean it than promise 15 and leave you waiting.',
                },
                {
                  icon: MapPin,
                  title: 'ID at the door',
                  text: '18+ only. Our riders verify age on delivery. Non-negotiable.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.title} className="flex gap-4 rounded-2xl border border-night-600/30 bg-black/10 p-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C9A84C]/10">
                      <Icon className="h-5 w-5 text-[#C9A84C]" />
                    </span>
                    <div>
                      <p className="font-medium text-white">{item.title}</p>
                      <p className="mt-1 text-sm leading-6 text-night-400">{item.text}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </section>

        <section className="grid gap-6 rounded-[28px] border border-night-600/40 bg-night-900/40 p-6 sm:p-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">Coverage</p>
            <h2 className="mt-2 text-2xl font-semibold text-white">Where we deliver</h2>
            <p className="mt-3 text-sm leading-7 text-night-400">
              Kathmandu, Lalitpur, and Bhaktapur — coverage depends on your exact area and the time of night.
              Message us on WhatsApp before a big order if you’re not sure.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {STORE_INFO.deliveryCities.map((city) => (
                <span key={city} className="rounded-full bg-night-800 px-3 py-1.5 text-xs font-medium text-night-300">
                  {city}
                </span>
              ))}
            </div>
          </div>
          <div className="h-64 overflow-hidden rounded-2xl border border-night-700/50 lg:h-80">
            <iframe
              title="Jhyaap Station location"
              src={STORE_INFO.mapsEmbedUrl}
              className="h-full w-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </section>
      </div>
    </div>
  );
}
