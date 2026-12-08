import { useState } from 'react';
import { Clock, Mail, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import { STORE_INFO } from '@/lib/storeInfo';
import PageBackButton from '@/components/PageBackButton';

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-night-950 text-night-100 pb-16">
      <div className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <header className="rounded-[28px] border border-night-700/50 bg-night-900/50 p-6 sm:p-8 lg:p-10">
          <PageBackButton to="home" label="Back to home" className="mb-6" />
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C9A84C]">Customer support</p>
          <h1 className="mt-3 font-display text-4xl font-bold text-white sm:text-5xl">Get in touch</h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-night-400 sm:text-lg sm:leading-8">
            Order stuck? Not sure we deliver to your area? Just want to ask if something’s in stock? Call, email, or WhatsApp — a real person picks up during shop hours.
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(320px,0.85fr)_minmax(0,1.15fr)]">
          <div className="grid content-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-[28px] border border-white/5 bg-[#16110F]/50 p-5 sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">Reach us</p>
              <h2 className="mt-2 text-xl font-bold text-white">Contact Details</h2>
              <div className="mt-5 space-y-4 text-sm text-[#DDDDDD]">
                <a href={`tel:${STORE_INFO.phoneTel}`} className="flex items-center gap-3 hover:text-[#C9A84C]">
                  <Phone className="h-5 w-5 shrink-0 text-[#C9A84C]" />
                  {STORE_INFO.phone}
                </a>
                <a href={`mailto:${STORE_INFO.email}`} className="flex items-center gap-3 hover:text-[#C9A84C]">
                  <Mail className="h-5 w-5 shrink-0 text-[#C9A84C]" />
                  {STORE_INFO.email}
                </a>
                <a href={STORE_INFO.googleMapsUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 hover:text-[#C9A84C]">
                  <MapPin className="h-5 w-5 shrink-0 text-[#C9A84C]" />
                  {STORE_INFO.address}
                </a>
                <p className="flex items-center gap-3">
                  <Clock className="h-5 w-5 shrink-0 text-[#C9A84C]" />
                  Night delivery across Kathmandu Valley
                </p>
              </div>
            </div>

            <div className="rounded-[28px] border border-white/5 bg-[#16110F]/50 p-5 sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">Coverage</p>
              <h2 className="mt-2 text-xl font-bold text-white">Delivery Areas</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {STORE_INFO.deliveryCities.map((city) => (
                  <span key={city} className="rounded-full bg-[#C9A84C]/10 px-3 py-1.5 text-xs font-semibold text-[#C9A84C]">
                    {city}
                  </span>
                ))}
              </div>
              <a
                href={STORE_INFO.whatsapp}
                target="_blank"
                rel="noreferrer"
                className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#C9A84C]/30 bg-[#C9A84C]/10 px-5 py-3 text-sm font-semibold text-[#C9A84C] transition hover:bg-[#C9A84C]/20"
              >
                <MessageCircle className="h-5 w-5" />
                Chat on WhatsApp
              </a>
            </div>

            <div className="h-64 overflow-hidden rounded-[28px] border border-white/5 sm:col-span-2 lg:col-span-1">
              <iframe
                title="Jhyaap Station Location"
                src={STORE_INFO.mapsEmbedUrl}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>

          <form onSubmit={handleSubmit} className="rounded-[28px] border border-white/5 bg-[#16110F]/50 p-5 sm:p-8 lg:p-10">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">Message us</p>
            <h2 className="mt-2 text-2xl font-bold text-white">Send a Message</h2>
            <p className="mt-2 text-sm text-[#888888]">We typically respond during service hours.</p>

            {submitted ? (
              <div className="mt-8 rounded-xl border border-[#C9A84C]/30 bg-[#C9A84C]/10 p-5 text-sm text-[#DDDDDD]">
                Thank you for reaching out. Our team will get back to you shortly.
              </div>
            ) : (
              <div className="mt-8 space-y-5">
              <div>
                <label htmlFor="name" className="mb-1 md:mb-1.5 block text-[10px] md:text-xs font-semibold uppercase tracking-wider text-[#888888]">
                  Name
                </label>
                <input id="name" name="name" required className="input-field w-full text-xs md:text-sm" placeholder="Your name" />
              </div>
              <div>
                <label htmlFor="phone" className="mb-1 md:mb-1.5 block text-[10px] md:text-xs font-semibold uppercase tracking-wider text-[#888888]">
                  Phone
                </label>
                <input id="phone" name="phone" required className="input-field w-full text-xs md:text-sm" placeholder="+977 ..." />
              </div>
              <div>
                <label htmlFor="email" className="mb-1 md:mb-1.5 block text-[10px] md:text-xs font-semibold uppercase tracking-wider text-[#888888]">
                  Email
                </label>
                <input id="email" name="email" type="email" className="input-field w-full text-xs md:text-sm" placeholder="you@email.com" />
              </div>
              <div>
                <label htmlFor="message" className="mb-1 md:mb-1.5 block text-[10px] md:text-xs font-semibold uppercase tracking-wider text-[#888888]">
                  Message
                </label>
                <textarea
                  id="message"
                  name="message"
                  required
                  rows={4}
                  className="input-field w-full resize-none text-xs md:text-sm"
                  placeholder="How can we help?"
                />
              </div>
              <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-5 py-3 text-sm font-bold text-black transition hover:bg-[#D9B85C]">
                <Send className="h-4 w-4" />
                Send Message
              </button>
            </div>
          )}
          </form>
        </div>
      </div>
    </div>
  );
}
