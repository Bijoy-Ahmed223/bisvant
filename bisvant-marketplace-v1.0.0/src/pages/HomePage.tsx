import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, MessageCircle, Send } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { useStore } from '../context/StoreContext';
import { parseSiteContent } from '../data/seedCatalog';
import { buildWhatsAppUrl, safeExternalUrl } from '../lib/currency';

export const HomePage: React.FC = () => {
  const { navigate, banners, categories, products, advertisements, settings } = useStore();
  const siteContent = parseSiteContent(settings.siteContentJson);
  const [heroIndex, setHeroIndex] = useState(0);
  const [collectionTab, setCollectionTab] = useState<
    'featured' | 'new' | 'bestsellers' | 'offers'
  >('featured');

  const heroBanners = useMemo(() => {
    const list = banners.filter((b) => b.placement === 'hero' && b.active);
    return list.length > 0 ? list : banners.slice(0, 2);
  }, [banners]);

  useEffect(() => {
    if (heroBanners.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((i) => (i + 1) % heroBanners.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [heroBanners.length]);

  const activeHero = heroBanners[heroIndex % Math.max(1, heroBanners.length)];

  const curatedProducts = useMemo(() => {
    if (collectionTab === 'new') return products.filter((p) => p.newArrival).slice(0, 6);
    if (collectionTab === 'bestsellers') return products.filter((p) => p.bestSeller).slice(0, 6);
    if (collectionTab === 'offers') {
      return products
        .filter((p) => p.discountedPrice && p.discountedPrice < p.regularPrice)
        .slice(0, 6);
    }
    return products.filter((p) => p.featured).slice(0, 6);
  }, [products, collectionTab]);

  const middleBanner = banners.find((b) => b.placement === 'middle' && b.active);
  const activeAd = advertisements.find((a) => a.active);

  return (
    <div className="space-y-20 pb-20">
      {/* 1. Hero Showcase */}
      <section className="relative bg-[#171717] text-white overflow-hidden">
        <div className="max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[540px] lg:min-h-[600px]">
          <div className="lg:col-span-5 px-6 sm:px-10 py-14 lg:py-20 flex flex-col justify-between z-10 bg-[#171717]">
            <div className="space-y-6">
              <p className="text-xs tracking-[0.22em] uppercase text-[#C6A25A]">
                {settings.heroEyebrow || 'BISVANT — A World of Choices'}
              </p>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeHero?.id || 'default-hero'}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.35 }}
                  className="space-y-4"
                >
                  <h1 className="font-editorial text-4xl sm:text-5xl xl:text-[3.5rem] leading-[1.06] text-white">
                    {activeHero?.title || settings.heroTitle || 'Curated Luxury for Modern Living'}
                  </h1>
                  <p className="text-sm sm:text-base text-[#C8C2B8] leading-relaxed max-w-md">
                    {activeHero?.subtitle || settings.heroSubtitle}
                  </p>
                </motion.div>
              </AnimatePresence>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => navigate(activeHero?.destinationUrl || '/shop')}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-[#C6A25A] text-[#171717] text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#D4B370] transition-colors whitespace-nowrap shrink-0"
                >
                  {activeHero?.ctaLabel || 'Explore Collection'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/track-order')}
                  className="px-5 py-3.5 border border-[#3A3834] text-xs font-medium text-[#FAF8F5] hover:border-[#C6A25A] transition-colors whitespace-nowrap shrink-0"
                >
                  Track Order
                </button>
              </div>
            </div>

            {heroBanners.length > 1 && (
              <div className="pt-10 flex items-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex((i) => (i - 1 + heroBanners.length) % heroBanners.length)
                  }
                  aria-label="Previous campaign slide"
                  className="w-9 h-9 border border-[#3A3834] flex items-center justify-center hover:border-[#C6A25A] transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono tabular-nums text-[#A8A29E]">
                  0{(heroIndex % heroBanners.length) + 1} / 0{heroBanners.length}
                </span>
                <button
                  type="button"
                  onClick={() => setHeroIndex((i) => (i + 1) % heroBanners.length)}
                  aria-label="Next campaign slide"
                  className="w-9 h-9 border border-[#3A3834] flex items-center justify-center hover:border-[#C6A25A] transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 relative min-h-[340px] lg:min-h-full bg-[#242320]">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeHero?.imageUrl || 'hero-img'}
                initial={{ opacity: 0.4 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0.4 }}
                transition={{ duration: 0.45 }}
                className="w-full h-full"
              >
                <SafeImage
                  src={activeHero?.imageUrl}
                  alt={activeHero?.title || 'BISVANT Campaign'}
                  className="w-full h-full object-cover lg:h-full"
                />
              </motion.div>
            </AnimatePresence>
            <div className="absolute inset-0 bg-gradient-to-r from-[#171717]/40 via-transparent to-transparent pointer-events-none" />
          </div>
        </div>
      </section>

      {/* 2. Featured Categories Strip */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E6E0D6]">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#8A6D32]">
              {siteContent.departmentsEyebrow}
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl text-[#171717] mt-1">
              {siteContent.departmentsTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/categories')}
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#171717] hover:text-[#8A6D32] transition-colors whitespace-nowrap shrink-0"
          >
            All Categories
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {categories.slice(0, 6).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(`/category/${cat.slug}`)}
              className="group text-left bg-white border border-[#E6E0D6] hover:border-[#171717] transition-colors overflow-hidden"
            >
              <div className="aspect-[4/3] bg-[#F2EEE7] overflow-hidden">
                <SafeImage
                  src={cat.imageUrl}
                  alt={cat.name}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="p-3.5">
                <p className="text-sm font-semibold text-[#171717] group-hover:text-[#8A6D32] transition-colors">
                  {cat.name}
                </p>
                <p className="text-xs text-[#736D63] truncate mt-0.5">
                  {cat.subcategories.slice(0, 2).join(' · ')}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Curated Collection Grid (Featured / New Arrivals / Best Sellers / Offers) */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-8 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-4 border-b border-[#E6E0D6]">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#8A6D32]">
              {siteContent.signatureEyebrow}
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl text-[#171717] mt-1">
              {siteContent.signatureTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F2EEE7] border border-[#E6E0D6] self-start">
            {(
              [
                { id: 'featured', label: 'Featured' },
                { id: 'new', label: 'New Arrivals' },
                { id: 'bestsellers', label: 'Best Sellers' },
                { id: 'offers', label: 'Special Offers' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCollectionTab(tab.id)}
                className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  collectionTab === tab.id
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#6B665E] hover:text-[#171717]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {curatedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>

        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-8 py-3.5 border border-[#171717] text-xs font-semibold uppercase tracking-[0.14em] text-[#171717] hover:bg-[#171717] hover:text-white transition-colors"
          >
            View Complete Catalog ({products.length})
          </button>
        </div>
      </section>

      {/* 4. Editorial Promotional Campaign & Private Concierge */}
      <section className="max-w-[1360px] mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 bg-white border border-[#E6E0D6] items-stretch">
          <div className="lg:col-span-6 aspect-[4/3] lg:aspect-auto bg-[#F2EEE7] overflow-hidden">
            <SafeImage
              src={middleBanner?.imageUrl || activeAd?.imageUrl}
              alt={middleBanner?.title || 'BISVANT Atelier'}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-center space-y-6">
            <p className="text-xs uppercase tracking-[0.18em] text-[#8A6D32]">
              {activeAd?.kicker || siteContent.conciergeKicker}
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl text-[#171717] leading-tight">
              {middleBanner?.title || siteContent.conciergeTitle}
            </h2>
            <p className="text-sm sm:text-base text-[#525252] leading-relaxed">
              {activeAd?.description ||
                middleBanner?.subtitle ||
                siteContent.conciergeDescription}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate(middleBanner?.destinationUrl || '/shop')}
                className="px-6 py-3 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#8A6D32] transition-colors"
              >
                {middleBanner?.ctaLabel || 'Explore Edit'}
              </button>
              <a
                href={buildWhatsAppUrl(
                  settings.whatsappNumber,
                  'Hello BISVANT Concierge, I would like personal styling or product assistance.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 border border-[#D6CEC0] text-xs font-medium text-[#171717] hover:border-[#171717] transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#8A6D32]" />
                WhatsApp Concierge
              </a>
              <a
                href={safeExternalUrl(settings.messengerPageUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 border border-[#D6CEC0] text-xs font-medium text-[#171717] hover:border-[#171717] transition-colors"
              >
                <Send className="w-4 h-4 text-[#8A6D32]" />
                Messenger
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
