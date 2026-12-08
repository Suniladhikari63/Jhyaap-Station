import { useState, useRef, useEffect } from 'react';
import { LifeBuoy, MessageCircle, Send, X } from 'lucide-react';
import { useCatalogStore } from '@/store/catalogStore';
import { useOrdersStore } from '@/store/ordersStore';
import { useAuthStore } from '@/store/authStore';
import { useLoyaltyStore } from '@/store/loyaltyStore';
import { useAppStore } from '@/store/appStore';
import { useThemeStore } from '@/store/themeStore';
import { getChatbotReply, QUICK_PROMPTS } from '@/lib/chatbotBrain';
import { STORE_INFO } from '@/lib/storeInfo';

const WELCOME = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Namaste! Welcome to Jhyaap Station. I can help with orders, delivery, store details, or product questions. What can I help you find?',
  createdAt: new Date().toISOString(),
};

export default function AiChatbot() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([WELCOME]);
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef(null);

  const products = useCatalogStore((s) => s.products);
  const orders = useOrdersStore((s) => s.orders);
  const user = useAuthStore((s) => s.user);
  const getPoints = useLoyaltyStore((s) => s.getPoints);
  const { setPage } = useAppStore();
  const { theme } = useThemeStore();
  const isLight = theme === 'light';

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, typing]);

  const sendMessage = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || typing) return;

    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setTyping(true);

    const reply = await getChatbotReply(trimmed, {
      products,
      orders,
      userId: user?.id,
      userName: user?.name,
      loyaltyPoints: user ? getPoints(user.id) : 0,
    });

    const botMsg = {
      id: `a_${Date.now()}`,
      role: 'assistant',
      content: typeof reply === 'object' ? reply.text : reply,
      type: typeof reply === 'object' ? reply.type : 'text',
      data: typeof reply === 'object' ? reply : null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, botMsg]);
    setTyping(false);

    if (trimmed.toLowerCase().includes('track') && orders.length > 0) {
      const latest = orders[orders.length - 1];
      useOrdersStore.getState().selectOrder(latest.id);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="fixed bottom-[72px] right-3 z-[1004] flex flex-col items-end gap-3 md:bottom-6 md:right-6">
      {open && (
        <section
          id="store-support-panel"
          aria-label="Jhyaap help desk"
          className={`flex h-[min(34rem,calc(100dvh-9rem))] w-[min(360px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isLight 
            ? 'bg-white border-gray-200' 
            : 'border-night-700 bg-night-900/98'
        }`}
        >
          <header className={`flex items-center justify-between border-b px-4 py-3 ${
            isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-night-900'
          }`}>
            <div className="flex items-center gap-3">
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                isLight ? 'bg-[#C9A84C]/15 text-[#8a6410]' : 'bg-gold-primary/10 text-gold-primary'
              }`}>
                <LifeBuoy className="h-5 w-5" />
              </span>
              <div>
                <p className={`text-sm font-semibold ${isLight ? 'text-gray-900' : 'text-night-100'}`}>Jhyaap Help Desk</p>
                <p className={`mt-0.5 text-xs ${isLight ? 'text-gray-500' : 'text-night-400'}`}>
                  Orders, delivery &amp; store information
                </p>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                isLight 
                  ? 'text-gray-500 hover:bg-gray-100 hover:text-gray-900' 
                  : 'text-night-400 hover:bg-white/5 hover:text-white'
              }`}
              aria-label="Close help"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div ref={scrollRef} role="log" aria-live="polite" className={`min-w-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto p-4 ${
            isLight ? 'bg-gray-50' : 'bg-[#1C1410]/50'
          }`}>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex min-w-0 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`flex min-w-0 max-w-[85%] flex-col gap-1 ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}>
                  <div
                    className={`max-w-full break-words rounded-2xl px-3.5 py-3 text-[13px] leading-5 whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-gold-primary text-black font-medium'
                        : isLight 
                          ? 'border border-gray-200 bg-white text-gray-700 shadow-sm' 
                          : 'border border-white/5 bg-night-800 text-night-200 shadow-sm'
                    }`}
                  >
                    {typeof msg.content === 'string' ? msg.content.replace(/\*\*(.*?)\*\*/g, '$1') : msg.content}
                  </div>
                  {msg.type === 'location' && msg.data?.location && (
                    <div className={`w-full rounded-lg overflow-hidden border ${
                      isLight ? 'border-gray-200' : 'border-white/10'
                    }`}>
                      <iframe
                        src={msg.data.location.mapsEmbedUrl}
                        width="100%"
                        height="170"
                        style={{ border: 0 }}
                        allowFullScreen
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        title="Jhyaap Station Location"
                      />
                      <a
                        href={msg.data.location.googleMapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`block w-full py-1.5 text-center text-[10px] font-medium transition-colors ${
                          isLight 
                            ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' 
                            : 'bg-white/5 text-night-300 hover:bg-white/10'
                        }`}
                      >
                        Open in Google Maps →
                      </a>
                    </div>
                  )}
                  {msg.type === 'social' && msg.data?.social && (
                    <div className={`flex gap-1.5 ${
                      isLight ? 'text-gray-600' : 'text-night-400'
                    }`}>
                      <a
                        href={msg.data.social.instagram}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[10px] hover:text-[#E1306C]"
                      >
                        <span className="font-semibold">Instagram</span>
                      </a>
                      <a
                        href={msg.data.social.facebook}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[10px] hover:text-[#1877F2]"
                      >
                        <span className="font-semibold">Facebook</span>
                      </a>
                      <a
                        href={msg.data.social.whatsapp}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[10px] hover:text-green-500"
                      >
                        <span className="font-semibold">WhatsApp</span>
                      </a>
                    </div>
                  )}
                  {msg.type === 'contact' && msg.data?.contact && (
                    <div className={`flex flex-col gap-1 w-full ${
                      isLight ? 'text-gray-600' : 'text-night-400'
                    }`}>
                      <a
                        href={`tel:${msg.data.contact.phone}`}
                        className={`flex items-center gap-1.5 text-[10px] py-1 px-2 rounded hover:bg-gray-100 dark:hover:bg-white/5 ${
                          isLight ? 'hover:text-gray-900' : 'hover:text-white'
                        }`}
                      >
                        <span className="font-semibold">📞 Call</span>
                        <span>{msg.data.contact.phone}</span>
                      </a>
                      <a
                        href={`tel:${msg.data.contact.phone2}`}
                        className={`flex items-center gap-1.5 text-[10px] py-1 px-2 rounded hover:bg-gray-100 dark:hover:bg-white/5 ${
                          isLight ? 'hover:text-gray-900' : 'hover:text-white'
                        }`}
                      >
                        <span className="font-semibold">📞 Call (Alt)</span>
                        <span>{msg.data.contact.phone2}</span>
                      </a>
                      <a
                        href={msg.data.contact.whatsapp}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 text-[10px] py-1 px-2 rounded hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600"
                      >
                        <span className="font-semibold">💬 WhatsApp</span>
                      </a>
                      <a
                        href={msg.data.contact.googleMapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 text-[10px] py-1 px-2 rounded hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:text-blue-600"
                      >
                        <span className="font-semibold">📍 Google Maps</span>
                      </a>
                    </div>
                  )}
                  {msg.type === 'delivery' && msg.data?.delivery && (
                    <div className={`flex flex-col gap-1 w-full text-[10px] ${
                      isLight ? 'text-gray-600' : 'text-night-400'
                    }`}>
                      <div className={`py-1 px-2 rounded ${
                        isLight ? 'bg-gray-100' : 'bg-white/5'
                      }`}>
                        <span className="font-semibold">🚚 Service Areas:</span>
                        <span className="ml-1">{msg.data.delivery.cities.join(', ')}</span>
                      </div>
                      <div className={`py-1 px-2 rounded ${
                        isLight ? 'bg-gray-100' : 'bg-white/5'
                      }`}>
                        <span className="font-semibold">📍 Total Areas:</span>
                        <span className="ml-1">{msg.data.delivery.totalAreas}+ locations</span>
                      </div>
                      <div className={`py-1 px-2 rounded ${
                        isLight ? 'bg-gray-100' : 'bg-white/5'
                      }`}>
                        <span className="font-semibold">🕐 Hours:</span>
                        <span className="ml-1">{msg.data.delivery.hours}</span>
                      </div>
                      <div className={`py-1 px-2 rounded ${
                        isLight ? 'bg-gray-100' : 'bg-white/5'
                      }`}>
                        <span className="font-semibold">🎁 Free Delivery:</span>
                        <span className="ml-1">Above Rs {msg.data.delivery.freeDeliveryThreshold.toLocaleString()}</span>
                      </div>
                    </div>
                  )}
                  {msg.type === 'hours' && msg.data?.hours && (
                    <div className={`flex flex-col gap-1 w-full text-[10px] ${
                      isLight ? 'text-gray-600' : 'text-night-400'
                    }`}>
                      <div className={`py-1 px-2 rounded ${
                        isLight ? 'bg-gray-100' : 'bg-white/5'
                      }`}>
                        <span className="font-semibold">🕙 Delivery:</span>
                        <span className="ml-1">{msg.data.hours.deliveryStart} - {msg.data.hours.deliveryEnd}</span>
                      </div>
                      <a
                        href={msg.data.hours.googleMapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`flex items-center gap-1.5 py-1 px-2 rounded hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:text-blue-600 ${
                          isLight ? 'hover:text-gray-900' : 'hover:text-white'
                        }`}
                      >
                        <span className="font-semibold">📍 Location</span>
                      </a>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {typing && (
              <div className="flex justify-start">
                <div className={`flex items-center gap-1 rounded-xl border px-3 py-2 ${
                  isLight 
                    ? 'border-gray-200 bg-white' 
                    : 'border-white/5 bg-night-800'
                }`}>
                  <span className={`h-1 w-1 animate-bounce rounded-full ${isLight ? 'bg-gray-400' : 'bg-night-400'} [animation-delay:0ms]`} />
                  <span className={`h-1 w-1 animate-bounce rounded-full ${isLight ? 'bg-gray-400' : 'bg-night-400'} [animation-delay:150ms]`} />
                  <span className={`h-1 w-1 animate-bounce rounded-full ${isLight ? 'bg-gray-400' : 'bg-night-400'} [animation-delay:300ms]`} />
                </div>
              </div>
            )}
          </div>

          <div className={`border-t p-4 ${
            isLight ? 'border-gray-200 bg-gray-50' : 'border-white/10 bg-night-900'
          }`}>
            <div className="mb-3 flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    if (prompt === 'Track my order' && orders.length > 0) {
                      setPage('order-tracking');
                    }
                    sendMessage(prompt);
                  }}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors ${
                    isLight 
                      ? 'border-gray-200 bg-gray-100 text-gray-600 hover:border-[#C9A84C]/40 hover:text-[#C9A84C]' 
                      : 'border-white/10 bg-white/5 text-night-400 hover:border-gold-primary/40 hover:text-gold-primary'
                  }`}
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask us a question…"
                className={`input-field min-w-0 flex-1 px-3 py-2.5 text-sm ${
                  isLight 
                    ? 'bg-white border-gray-200 text-gray-900 placeholder:text-gray-400' 
                    : 'bg-night-800 border-white/10 text-white placeholder:text-night-400'
                }`}
              />
              <button
                type="submit"
                disabled={!input.trim() || typing}
                className="btn-primary flex h-11 w-11 shrink-0 items-center justify-center p-0 disabled:opacity-50"
                aria-label="Send"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
            <a
              href={STORE_INFO.whatsapp}
              target="_blank"
              rel="noreferrer"
              className={`mt-3 flex items-center justify-center gap-2 text-xs transition-colors ${
                isLight ? 'text-gray-500 hover:text-green-600' : 'text-night-500 hover:text-green-500'
              }`}
            >
              <MessageCircle className="h-4 w-4" />
              Prefer WhatsApp? Message our team
            </a>
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`group flex h-12 items-center gap-2 rounded-full border px-4 text-sm font-semibold text-gold-primary shadow-lg transition-all active:scale-95 ${
          isLight 
            ? 'border-[#C9A84C]/40 bg-white hover:bg-[#C9A84C]/10'
            : 'border-gold-primary/40 bg-night-900 hover:bg-night-800'
        }`}
        aria-expanded={open}
        aria-controls={open ? 'store-support-panel' : undefined}
        aria-label={open ? 'Close Jhyaap help' : 'Open Jhyaap help'}
      >
        {open ? <X className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
        <span>{open ? 'Close' : 'Need help?'}</span>
      </button>
    </div>
  );
}

