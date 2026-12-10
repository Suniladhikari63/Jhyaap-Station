import { useState } from 'react'
import { ChevronDown, CircleHelp, MapPinned, Phone, WalletCards } from 'lucide-react'

const faqs = [
  {
    question: 'Where do my orders come from?',
    answer: 'Dispatch assigns website orders to a rider. The Assigned tab only shows work assigned to your rider account; it is not an unassigned order marketplace.',
  },
  {
    question: 'What is the correct order workflow?',
    answer: 'Review the address and customer notes, then wait for dispatch approval. Once accepted, collect the order from the store and confirm pickup at handoff. Use the map and customer call action for delivery, then report any cash or rider-QR payment when marking it delivered.',
  },
  {
    question: 'How should I record a COD payment?',
    answer: 'At delivery, enter the amount actually received as cash, rider-QR payment, or both. Do not enter the order total if the customer paid only the displayed remaining due. The business verifies reported collections.',
  },
  {
    question: 'What does pending handover mean?',
    answer: 'It is the cash and rider-QR amount you reported on delivered COD orders that has not yet been marked remitted by the business. Delivery earnings are tracked separately.',
  },
  {
    question: 'How do I go offline without losing account access?',
    answer: 'Riders cannot change dispatch availability from this panel. Contact your dispatch manager to pause new assignments; your account remains active and you can still sign in.',
  },
  {
    question: 'I cannot complete a delivery or the customer is unavailable. What now?',
    answer: 'Call the customer from the order details and contact your dispatch manager before changing the order outcome. Do not mark an order delivered unless the handoff is complete.',
  },
]

export default function Support() {
  const [openFaq, setOpenFaq] = useState(0)

  return (
    <div className="rider-page pb-24 lg:pb-8">
      <div className="mx-auto max-w-3xl">
        <header className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#C9A84C]">Rider guide</p>
          <h1 className="mt-1 text-2xl font-extrabold">Help & support</h1>
          <p className="mt-1 text-sm text-gray-400">Practical guidance for assigned deliveries, customer handoff, and COD reporting.</p>
        </header>

        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <GuideCard icon={MapPinned} title="Delivery route" detail="Use the order map and confirm the store handoff before heading to the customer." />
          <GuideCard icon={WalletCards} title="Money handling" detail="Customer collections and rider earnings are separate records." />
          <GuideCard icon={Phone} title="Need dispatch?" detail="Use your established store/dispatch contact channel." />
        </div>

        <section>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold"><CircleHelp className="h-4 w-4 text-[#C9A84C]" /> Common questions</h2>
          <div className="space-y-2">
            {faqs.map((faq, index) => {
              const isOpen = openFaq === index
              return (
                <div key={faq.question} className="rider-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : index)}
                    aria-expanded={isOpen}
                    className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left"
                  >
                    <span className="text-sm font-bold">{faq.question}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-[#C9A84C] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && <p className="px-4 pb-4 text-sm leading-relaxed text-gray-400">{faq.answer}</p>}
                </div>
              )
            })}
          </div>
        </section>

        <p className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-relaxed text-gray-400">
          This panel does not have a configured phone number or in-app live chat. For urgent order exceptions, use your existing dispatch contact rather than relying on a placeholder support number.
        </p>
      </div>
    </div>
  )
}

function GuideCard({ icon: Icon, title, detail }) {
  return (
    <div className="rider-card p-4">
      <Icon className="mb-3 h-5 w-5 text-[#C9A84C]" />
      <h3 className="text-sm font-bold">{title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-gray-400">{detail}</p>
    </div>
  )
}
