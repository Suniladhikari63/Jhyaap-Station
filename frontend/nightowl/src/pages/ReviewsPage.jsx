import { useMemo, useState } from 'react';
import { ShoppingBag, Minus, Plus, Star } from 'lucide-react';
import { reviewStats, storeTestimonials } from '@/data/reviews';
import { useCatalogStore } from '@/store/catalogStore';
import { useAppStore } from '@/store/appStore';
import { useCustomerStore } from '@/store/customerStore';
import PageBackButton from '@/components/PageBackButton';

const ratingFilters = ['All', '5', '4'];

export default function ReviewsPage() {
  const { setPage } = useAppStore();
  const products = useCatalogStore((s) => s.products);
  const customerReviews = useCustomerStore((s) => s.reviews);
  const [filter, setFilter] = useState('All');
  const [expandedReview, setExpandedReview] = useState(null);

  const productReviews = useMemo(() => {
    return customerReviews.map((review) => {
      const product = products.find((p) => p.id === review.productId);
      return {
        ...review,
        productName: product?.name ?? 'Product',
        productImage: product?.image,
      };
    });
  }, [customerReviews, products]);

  const filteredTestimonials = storeTestimonials.filter((item) => {
    if (filter === 'All') return true;
    return item.rating === Number(filter);
  });

  return (
    <div className="min-h-screen bg-[#0D0908] pb-10 text-[#F5ECD7] md:pb-16">
      <div className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <header className="grid gap-6 rounded-[28px] border border-white/5 bg-[#16110F]/60 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-end lg:p-10">
          <div>
            <PageBackButton to="home" label="Back to Jhyaap Station" className="mb-6" />
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C9A84C]">Customer feedback</p>
            <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-5xl">Reviews</h1>
            <p className="mt-4 max-w-3xl text-base leading-7 text-[#888888] sm:text-lg sm:leading-8">
              Feedback from people who've ordered from us — not a marketing deck.
            </p>
          </div>
          <div className="rounded-2xl border border-[#C9A84C]/25 bg-[#C9A84C]/10 p-5">
            <div className="flex items-center gap-2 text-[#C9A84C]">
              <Star className="h-5 w-5 fill-current" />
              <span className="text-3xl font-bold">{reviewStats.averageRating}/5</span>
            </div>
            <p className="mt-2 text-sm text-[#DDDDDD]">Across {reviewStats.totalReviews} written reviews</p>
          </div>
        </header>

      <section className="rounded-[28px] border border-white/5 bg-[#16110F]/40 p-4 sm:p-7 lg:p-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">From our customers</p>
            <h2 className="mt-2 text-2xl font-bold text-white">What people say</h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-[#888888]">Filter by rating</p>
            <div className="flex gap-2">
              {ratingFilters.map((option) => (
                <button
                  key={option}
                  onClick={() => setFilter(option)}
                  className={`min-h-10 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    filter === option
                      ? 'bg-[#C9A84C] text-black'
                      : 'border border-white/10 text-[#888888] hover:text-white'
                  }`}
                >
                  {option === 'All' ? 'All' : `${option} stars`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {filteredTestimonials.map((review) => {
            const isExpanded = expandedReview === review.id;
            return (
              <article
                key={review.id}
                className="rounded-2xl border border-white/5 bg-[#16110F] p-5"
              >
                <button
                  onClick={() => setExpandedReview(isExpanded ? null : review.id)}
                  aria-expanded={isExpanded}
                  className="group mb-4 flex w-full items-center justify-between gap-4 text-left"
                >
                  <span>
                    <span className="block text-base font-semibold text-white transition-colors group-hover:text-[#C9A84C]">{review.name} &middot; {review.area}</span>
                    <span className="mt-1 block text-xs text-[#888888]">{review.rating}/5 · {review.highlight}</span>
                  </span>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C9A84C]/30 bg-[#1A1A1A] text-[#C9A84C] transition-all group-hover:bg-[#C9A84C] group-hover:text-black">
                    {isExpanded ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  </span>
                </button>
                <p className={`text-sm leading-7 text-[#DDDDDD] ${!isExpanded ? 'line-clamp-3' : ''}`}>
                  &ldquo;{review.text}&rdquo;
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {productReviews.length > 0 && (
        <section className="rounded-[28px] border border-white/5 bg-[#16110F]/40 p-5 sm:p-7 lg:p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">Product feedback</p>
            <h2 className="mt-2 text-2xl font-semibold text-white">Reviews on specific bottles</h2>
            <p className="mt-1 text-sm text-[#888888]">Left by customers after purchase</p>
          </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {productReviews.map((review) => (
                <article
                  key={review.id}
                  className="rounded-2xl border border-white/5 bg-[#0D0908] p-4"
                >
                  <div className="flex gap-4">
                    {review.productImage && (
                      <img
                        src={review.productImage}
                        alt={review.productName}
                        className="h-14 w-14 rounded-xl object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white">{review.productName}</p>
                      <p className="mt-2 text-sm leading-6 text-[#DDDDDD]">{review.comment}</p>
                      <p className="mt-2 text-xs text-[#888888]">
                        {review.userName} &middot; {review.rating}/5
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
        </section>
      )}

      <section className="rounded-[28px] border border-white/5 bg-[#16110F] p-6 text-center sm:p-8">
        <p className="text-sm text-[#888888]">Ordered from us? Leave a review on the product page after delivery.</p>
        <button onClick={() => setPage('products')} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#C9A84C] px-5 py-3 text-sm font-bold uppercase tracking-wider text-black transition hover:bg-[#D9B85C]">
          <ShoppingBag className="h-4 w-4" />
          Browse products
        </button>
      </section>
      </div>
    </div>
  );
}
