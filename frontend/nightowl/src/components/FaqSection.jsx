import { useState } from 'react';
import { ChevronDown, Minus, Plus, ArrowRight } from 'lucide-react';

const faqs = [
  {
    q: 'How do I actually place an order?',
    a: 'Pick your bottles, add them to the cart, and checkout with your address. We call or message to confirm timing — especially for night orders.',
  },
  {
    q: 'Do you deliver after dark?',
    a: "Yes, for many areas in the valley. It depends on where you are and how busy the night is. We'll tell you honestly when we confirm the order.",
  },
  {
    q: "Why do I need to confirm I'm 18+?",
    a: "It's the law, and our riders check ID at the door. We'd rather turn away one order than sell to someone underage.",
  },
  {
    q: 'Can I see where my order is?',
    a: "Once it's placed, check your account for status updates — placed, confirmed, out for delivery, and so on. If something's stuck, WhatsApp us.",
  },
  {
    q: 'Best way to reach you?',
    a: "WhatsApp or call +977 9801001101. Email works too (jhyaapstation@gmail.com), but phone is fastest when you're in a hurry.",
  },
];

export default function FaqSection({ showHeader = true, className = '', isLight = false }) {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section className={`mx-auto w-full max-w-[680px] px-4 py-4 md:py-12 ${className}`}>
      {showHeader && (
        <div className="mb-3 md:mb-6 text-left">
          <h2 className={`text-[18px] md:text-[28px] font-bold mb-1 ${isLight ? 'text-gray-900' : 'text-white'}`}>Common questions</h2>
          <p className={`text-[11px] md:text-[14px] leading-4 md:leading-6 ${isLight ? 'text-gray-600' : 'text-[#888888]'}`}>
            The stuff people usually ask before their first order.
          </p>
        </div>
      )}

      <div className="flex flex-col">
        {faqs.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={item.q}
              className={`${isLight ? 'border-gray-200' : 'border-[#222222]'} ${idx === 0 ? 'border-t' : ''} border-b`}
            >
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-2 md:gap-4 py-[10px] md:py-[16px] text-left group transition-all"
              >
                <p className={`text-[12px] md:text-[15px] font-medium transition-colors ${
                  isOpen
                    ? isLight ? 'text-amber-800' : 'text-gold-primary'
                    : isLight ? 'text-gray-800 group-hover:text-amber-800' : 'text-white group-hover:text-gold-primary'
                }`}>
                  {item.q}
                </p>
                <div className={`hidden md:flex items-center justify-center w-8 h-8 rounded-full border transition-all hover:bg-[#C9A84C] hover:text-black ${
                  isLight ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-[#C9A84C]/30 bg-[#1A1A1A] text-[#C9A84C]'
                }`}>
                  {isOpen ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                </div>
                <ChevronDown
                  className={`h-3.5 w-3.5 md:hidden shrink-0 transition-transform ${
                    isLight ? 'text-gray-500' : 'text-[#888888]'
                  } ${isOpen ? `rotate-180 ${isLight ? 'text-amber-800' : 'text-gold-primary'}` : ''}`}
                />
              </button>
              {isOpen && (
                <div className="pb-2 pt-1.5 md:pb-4 md:pt-3">
                  <p className={`text-[11px] md:text-[14px] leading-[1.4] md:leading-[1.6] ${isLight ? 'text-amber-800' : 'text-gold-primary'}`}>
                    {item.a}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-2 md:mt-4 flex justify-end">
        <button className={`flex items-center gap-1 text-[10px] md:text-[13px] font-bold transition-colors ${
          isLight ? 'text-amber-800 hover:text-gray-900' : 'text-gold-primary hover:text-white'
        }`}>
          See all FAQs <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
}
