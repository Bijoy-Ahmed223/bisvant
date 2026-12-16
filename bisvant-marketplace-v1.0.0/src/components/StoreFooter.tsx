import React, { useState } from 'react';
import {
  Camera,
  ExternalLink,
  Globe,
  Info,
  MessageCircle,
  Play,
  Send,
  Share2,
  Truck,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  DEFAULT_DELIVERY_PARTNERS,
  DEFAULT_SOCIAL_LINKS,
  parseSiteContent,
} from '../data/seedCatalog';
import { buildWhatsAppUrl, safeExternalUrl } from '../lib/currency';
import {
  DeliveryPartnerConfig,
  PaymentMethodConfig,
  SocialLinkItem,
} from '../types/marketplace';

type SelectedFooterInfo =
  | { kind: 'social'; item: SocialLinkItem }
  | { kind: 'delivery'; item: DeliveryPartnerConfig }
  | { kind: 'payment'; item: PaymentMethodConfig };

const renderSocialMark = (soc: SocialLinkItem) => {
  if (soc.iconUrl) {
    return (
      <img
        src={soc.iconUrl}
        alt={soc.label}
        referrerPolicy="no-referrer"
        className="h-6 max-w-[68px] w-auto object-contain opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5"
      />
    );
  }
  const key = soc.platform.toLowerCase();
  if (key.includes('facebook')) {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6 opacity-90 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="#1877F2" />
        <path
          d="M14.8 12.6l.3-2.3h-2.1V8.8c0-.6.3-1.2 1.3-1.2h1V5.7s-.9-.1-1.7-.1c-1.8 0-3 1.1-3 3.1v1.6H8.6v2.3h2V18h2.4v-5.4h1.8z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }
  if (key.includes('instagram')) {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6 opacity-90 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <defs>
          <linearGradient id="igGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F58529" />
            <stop offset="50%" stopColor="#DD2A7B" />
            <stop offset="100%" stopColor="#8134AF" />
          </linearGradient>
        </defs>
        <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#igGrad)" />
        <rect x="5.5" y="5.5" width="13" height="13" rx="3.5" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
        <circle cx="12" cy="12" r="3" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
        <circle cx="15.8" cy="8.2" r="0.9" fill="#FFFFFF" />
      </svg>
    );
  }
  if (key.includes('tiktok')) {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6 opacity-90 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="#2A2926" />
        <path
          d="M14 6.5c.6 1.2 1.6 2 2.9 2.2v1.9c-1.1-.1-2.1-.4-2.9-1v4.2a3.7 3.7 0 11-3.2-3.6v2a1.7 1.7 0 101.2 1.7V6.5H14z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }
  if (key.includes('youtube')) {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6 opacity-90 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <rect x="1.5" y="4.5" width="21" height="15" rx="4" fill="#FF0000" />
        <polygon points="10,8.5 16,12 10,15.5" fill="#FFFFFF" />
      </svg>
    );
  }
  if (key.includes('whatsapp')) {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6 opacity-90 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="#25D366" />
        <path
          d="M16.5 13.9c-.3-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1-.2.2-.6.8-.7.9-.1.1-.3.2-.5.1-1.2-.6-2.1-1.1-2.9-2.4-.2-.3.2-.3.6-1.1.1-.1 0-.3-.1-.4-.1-.1-.5-1.3-.7-1.8-.2-.4-.4-.4-.5-.4h-.5c-.2 0-.4.1-.6.3-.3.3-.9.9-.9 2s.9 2.3 1 2.5c.1.2 1.8 2.7 4.2 3.7 1.6.7 2.2.7 3 .6.5-.1 1.4-.6 1.6-1.2.2-.6.2-1 .1-1.1-.1-.1-.2-.2-.4-.3z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }
  if (key.includes('messenger')) {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6 opacity-90 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="#0084FF" />
        <path
          d="M12.9 14.5l-2.2-2.4-4.3 2.4 4.7-5 2.2 2.4 4.3-2.4-4.7 5z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }
  if (key.includes('linkedin')) {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6 opacity-90 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <rect x="1.5" y="1.5" width="21" height="21" rx="4" fill="#0A66C2" />
        <text x="12" y="16" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="sans-serif">
          in
        </text>
      </svg>
    );
  }
  if (key.includes('camera')) return <Camera className="w-5 h-5 text-[#C6A25A]" />;
  if (key.includes('play')) return <Play className="w-5 h-5 text-[#C6A25A]" />;
  if (key.includes('share')) return <Share2 className="w-5 h-5 text-[#C6A25A]" />;
  return <Globe className="w-5 h-5 text-[#C6A25A]" />;
};

const renderDeliveryLogo = (dp: DeliveryPartnerConfig) => {
  if (dp.logoUrl) {
    return (
      <img
        src={dp.logoUrl}
        alt={dp.name}
        referrerPolicy="no-referrer"
        className="h-6 max-w-[84px] w-auto object-contain opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5"
      />
    );
  }
  const key = `${dp.id} ${dp.name}`.toLowerCase();
  if (key.includes('pathao')) {
    return (
      <svg viewBox="0 0 88 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <circle cx="11" cy="13" r="9" fill="#E83338" />
        <path d="M8 9h4.2a2.9 2.9 0 010 5.8H10v3.2H8V9zm2 1.9v2h2a1 1 0 000-2h-2z" fill="#FFFFFF" />
        <text x="25" y="17" fill="#FAF8F5" fontSize="11.5" fontWeight="600" fontFamily="sans-serif" letterSpacing="0.2">
          Pathao
        </text>
      </svg>
    );
  }
  if (key.includes('steadfast')) {
    return (
      <svg viewBox="0 0 100 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <rect x="2" y="4" width="18" height="18" rx="4.5" fill="#00A884" />
        <path d="M6.8 13l2.8 2.8 5.4-5.4" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <text x="25" y="17" fill="#FAF8F5" fontSize="11.5" fontWeight="600" fontFamily="sans-serif" letterSpacing="0.2">
          Steadfast
        </text>
      </svg>
    );
  }
  if (key.includes('carrybee') || key.includes('keribi')) {
    return (
      <svg viewBox="0 0 96 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <polygon points="11,3.5 18.5,8 18.5,18 11,22.5 3.5,18 3.5,8" fill="#F59E0B" />
        <circle cx="11" cy="13" r="3" fill="#171717" />
        <text x="24" y="17" fill="#FAF8F5" fontSize="11.5" fontWeight="600" fontFamily="sans-serif" letterSpacing="0.2">
          Carrybee
        </text>
      </svg>
    );
  }
  if (key.includes('redx')) {
    return (
      <svg viewBox="0 0 78 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <rect x="2" y="4" width="18" height="18" rx="4" fill="#D9232E" />
        <path d="M7.5 9l7 8m0-8l-7 8" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
        <text x="25" y="17" fill="#FAF8F5" fontSize="11.5" fontWeight="700" fontFamily="sans-serif" letterSpacing="0.4">
          REDX
        </text>
      </svg>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-[#E6E0D6] opacity-85 group-hover:opacity-100 whitespace-nowrap">
      <Truck className="w-4 h-4 text-[#C6A25A]" />
      {dp.name}
    </span>
  );
};

const renderPaymentLogo = (pm: PaymentMethodConfig) => {
  if (pm.logoUrl) {
    return (
      <img
        src={pm.logoUrl}
        alt={pm.label}
        referrerPolicy="no-referrer"
        className="h-6 max-w-[80px] w-auto object-contain opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5"
      />
    );
  }
  const key = `${pm.id} ${pm.label}`.toLowerCase();
  if (key.includes('bkash')) {
    return (
      <svg viewBox="0 0 78 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <polygon points="5,7 16,4.5 12.5,16.5 19.5,14.5 8,21.5 10.5,13" fill="#E2136E" />
        <text x="24" y="17" fill="#FAF8F5" fontSize="11.5" fontWeight="600" fontFamily="sans-serif">
          bKash
        </text>
      </svg>
    );
  }
  if (key.includes('nagad')) {
    return (
      <svg viewBox="0 0 80 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <circle cx="11" cy="13" r="8.5" fill="#F7941D" />
        <path d="M7.5 16V10l7 6V10" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <text x="24" y="17" fill="#FAF8F5" fontSize="11.5" fontWeight="600" fontFamily="sans-serif">
          Nagad
        </text>
      </svg>
    );
  }
  if (key.includes('upay')) {
    return (
      <svg viewBox="0 0 74 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <rect x="2.5" y="4.5" width="17" height="17" rx="8.5" fill="#FACC15" />
        <path d="M7.5 10v3.5a3.5 3.5 0 007 0V10" fill="none" stroke="#1E3A8A" strokeWidth="1.9" strokeLinecap="round" />
        <text x="24" y="17" fill="#FAF8F5" fontSize="11.5" fontWeight="600" fontFamily="sans-serif">
          Upay
        </text>
      </svg>
    );
  }
  if (key.includes('rocket')) {
    return (
      <svg viewBox="0 0 82 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <circle cx="11" cy="13" r="8.5" fill="#8C3494" />
        <text x="11" y="16.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
          R
        </text>
        <text x="24" y="17" fill="#FAF8F5" fontSize="11.5" fontWeight="600" fontFamily="sans-serif">
          Rocket
        </text>
      </svg>
    );
  }
  if (key.includes('cod') || key.includes('cash')) {
    return (
      <svg viewBox="0 0 66 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <circle cx="11" cy="13" r="8.5" fill="#C6A25A" />
        <text x="11" y="16.5" textAnchor="middle" fill="#171717" fontSize="10" fontWeight="800" fontFamily="sans-serif">
          ৳
        </text>
        <text x="24" y="17" fill="#FAF8F5" fontSize="11" fontWeight="600" fontFamily="sans-serif" letterSpacing="0.3">
          COD
        </text>
      </svg>
    );
  }
  if (key.includes('bank')) {
    return (
      <svg viewBox="0 0 74 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        <rect x="2.5" y="4.5" width="17" height="17" rx="3.5" fill="#2563EB" />
        <path d="M6.5 11.5h9M7.5 11.5v4.5m3.5-4.5v4.5m3.5-4.5v4.5M6 16.5h10M11 8l-4.5 3h9L11 8z" stroke="#FFFFFF" strokeWidth="1.2" fill="none" />
        <text x="24" y="17" fill="#FAF8F5" fontSize="11.5" fontWeight="600" fontFamily="sans-serif">
          Bank
        </text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 84 26" className="h-6 w-auto opacity-85 group-hover:opacity-100 transition-all duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
      <rect x="2" y="6" width="18" height="14" rx="2.5" fill="#10B981" />
      <rect x="2" y="9.5" width="18" height="2.8" fill="#064E3B" />
      <text x="24" y="17" fill="#FAF8F5" fontSize="11" fontWeight="600" fontFamily="sans-serif">
        {pm.label.slice(0, 8)}
      </text>
    </svg>
  );
};

export const StoreFooter: React.FC = () => {
  const { navigate, categories, settings, isAdmin, showToast } = useStore();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [selectedInfo, setSelectedInfo] = useState<SelectedFooterInfo | null>(null);

  const brandName = (settings.brandName || 'BISVANT').trim() || 'BISVANT';
  const brandTagline = (settings.brandTagline || 'A World of Choices.').trim();
  const siteContent = parseSiteContent(settings.siteContentJson);

  const activeSocials = (
    settings.socialLinks && settings.socialLinks.length > 0
      ? settings.socialLinks
      : DEFAULT_SOCIAL_LINKS
  ).filter((s) => s.enabled && s.url.trim());

  const activeCouriers = (
    settings.deliveryPartners && settings.deliveryPartners.length > 0
      ? settings.deliveryPartners
      : DEFAULT_DELIVERY_PARTNERS
  ).filter((d) => d.enabled);

  const enabledPayments = settings.paymentMethods.filter((m) => m.enabled);

  const handleNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterEmail('');
    showToast(`Subscribed to ${brandName} private dispatches.`);
  };

  const whatsappHref = buildWhatsAppUrl(
    settings.whatsappNumber,
    `Hello ${brandName} Concierge, I would like assistance with an order or product inquiry.`,
  );

  const toggleInfo = (next: SelectedFooterInfo) => {
    setSelectedInfo((prev) => {
      if (!prev || prev.kind !== next.kind) return next;
      const prevId =
        prev.kind === 'social' ? prev.item.id : prev.kind === 'delivery' ? prev.item.id : prev.item.id;
      const nextId =
        next.kind === 'social' ? next.item.id : next.kind === 'delivery' ? next.item.id : next.item.id;
      return prevId === nextId ? null : next;
    });
  };

  return (
    <footer className="bg-[#171717] text-[#E6E0D6] border-t border-[#2A2926]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-8 pt-16 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-[#2A2926]">
          <div className="md:col-span-4 space-y-4">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={brandName}
                className="h-12 max-w-[220px] w-auto object-contain bg-white/95 px-2.5 py-1.5"
              />
            ) : (
              <h2 className="font-editorial text-4xl tracking-[0.14em] text-white">{brandName}</h2>
            )}
            <p className="text-xs uppercase tracking-[0.18em] text-[#C6A25A]">{brandTagline}</p>
            <p className="text-sm text-[#A8A29E] leading-relaxed max-w-sm">
              {settings.footerBio ||
                'Bangladesh’s luxury-inspired international marketplace uniting architectural fashion, organic baby essentials, studio electronics, and refined lifestyle objects.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 border border-[#3A3834] text-xs font-medium text-white hover:border-[#C6A25A] transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#C6A25A]" />
                WhatsApp {settings.whatsappNumber}
              </a>
              <a
                href={safeExternalUrl(settings.messengerPageUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 border border-[#3A3834] text-xs font-medium text-white hover:border-[#C6A25A] transition-colors"
              >
                <Send className="w-3.5 h-3.5 text-[#C6A25A]" />
                Messenger
              </a>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-white">
              Collections
            </h3>
            <ul className="space-y-2 text-sm text-[#A8A29E]">
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/category/${cat.slug}`)}
                    className="hover:text-white transition-colors"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-white">
              Client Services
            </h3>
            <ul className="space-y-2 text-sm text-[#A8A29E]">
              <li>
                <button type="button" onClick={() => navigate('/track-order')} className="hover:text-white">
                  Track Your Order
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/about')} className="hover:text-white">
                  About {brandName}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/contact')} className="hover:text-white">
                  Contact Concierge
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/faq')} className="hover:text-white">
                  FAQ
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/returns')} className="hover:text-white">
                  Return &amp; Refund Policy
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-white">
              {siteContent.newsletterTitle}
            </h3>
            <p className="text-xs text-[#A8A29E] leading-relaxed">
              {siteContent.newsletterSubtitle}
            </p>
            <form onSubmit={handleNewsletter} className="flex border border-[#3A3834] bg-[#1F1E1C]">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Email address"
                className="w-full px-3 py-2.5 bg-transparent text-xs text-white placeholder:text-[#78746E] outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2.5 bg-[#C6A25A] text-[#171717] text-xs font-semibold hover:bg-[#D4B370] transition-colors whitespace-nowrap shrink-0"
              >
                Join
              </button>
            </form>
          </div>
        </div>

        {/* Clean Borderless Logo Bar: Social · Courier Partners · Payments */}
        <div className="py-7 border-b border-[#2A2926] space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* 1. Social Channels */}
            <div className="lg:col-span-3 space-y-2.5">
              <p className="text-[11px] font-medium tracking-[0.08em] text-[#A8A29E]">
                Connect &amp; Follow
              </p>
              <div className="flex flex-wrap items-center gap-3.5">
                {activeSocials.map((soc) => {
                  const isActive = selectedInfo?.kind === 'social' && selectedInfo.item.id === soc.id;
                  return (
                    <button
                      key={soc.id}
                      type="button"
                      title={`${soc.label} — Click for official channel info & link`}
                      aria-label={soc.label}
                      onClick={() => toggleInfo({ kind: 'social', item: soc })}
                      className={`group p-0 bg-transparent border-0 outline-none cursor-pointer flex items-center justify-center shrink-0 transition-opacity ${
                        isActive ? 'opacity-100 underline decoration-[#C6A25A] underline-offset-4' : ''
                      }`}
                    >
                      {renderSocialMark(soc)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Delivery Partners (Bangladesh) */}
            <div className="lg:col-span-4 lg:border-l lg:border-[#2A2926] lg:pl-6 space-y-2.5">
              <p className="text-[11px] font-medium tracking-[0.08em] text-[#A8A29E]">
                Delivery Partners
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {activeCouriers.map((dp) => {
                  const isActive = selectedInfo?.kind === 'delivery' && selectedInfo.item.id === dp.id;
                  return (
                    <button
                      key={dp.id}
                      type="button"
                      title={`${dp.name} (${dp.estimatedTime}) — Click for courier info`}
                      aria-label={dp.name}
                      onClick={() => toggleInfo({ kind: 'delivery', item: dp })}
                      className={`group p-0 bg-transparent border-0 outline-none cursor-pointer flex items-center justify-center shrink-0 ${
                        isActive ? 'opacity-100' : ''
                      }`}
                    >
                      {renderDeliveryLogo(dp)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Verified Payment Methods */}
            <div className="lg:col-span-5 lg:border-l lg:border-[#2A2926] lg:pl-6 space-y-2.5">
              <p className="text-[11px] font-medium tracking-[0.08em] text-[#A8A29E]">
                Accepted Payments
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {enabledPayments.map((pm) => {
                  const isActive = selectedInfo?.kind === 'payment' && selectedInfo.item.id === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      title={`${pm.label} — Click for account & payment details`}
                      aria-label={pm.label}
                      onClick={() => toggleInfo({ kind: 'payment', item: pm })}
                      className={`group p-0 bg-transparent border-0 outline-none cursor-pointer flex items-center justify-center shrink-0 ${
                        isActive ? 'opacity-100' : ''
                      }`}
                    >
                      {renderPaymentLogo(pm)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Interactive Customer Details Panel (Shown when customer clicks any logo, or gentle hint) */}
          {selectedInfo ? (
            <div className="bg-[#1F1E1C] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="space-y-1.5 max-w-3xl">
                {selectedInfo.kind === 'social' && (
                  <>
                    <p className="text-[#C6A25A] font-semibold uppercase tracking-[0.12em]">
                      Official Social Channel · {selectedInfo.item.label}
                    </p>
                    <p className="text-sm font-medium text-white">
                      {brandName} on {selectedInfo.item.label}
                    </p>
                    <p className="text-[#A8A29E]">
                      Verified Link: <span className="font-mono text-[#E6E0D6]">{selectedInfo.item.url}</span>
                    </p>
                  </>
                )}

                {selectedInfo.kind === 'delivery' && (
                  <>
                    <p className="text-[#C6A25A] font-semibold uppercase tracking-[0.12em]">
                      Bangladesh Courier Partner · {selectedInfo.item.name}
                    </p>
                    <p className="text-sm font-medium text-white">
                      {selectedInfo.item.coverage} · {selectedInfo.item.estimatedTime}
                    </p>
                    <p className="text-[#A8A29E] leading-relaxed">{selectedInfo.item.notes}</p>
                  </>
                )}

                {selectedInfo.kind === 'payment' && (
                  <>
                    <p className="text-[#C6A25A] font-semibold uppercase tracking-[0.12em]">
                      Payment Information · {selectedInfo.item.label} ({selectedInfo.item.mode === 'production' ? 'Live' : 'Verified Manual / Sandbox'})
                    </p>
                    <p className="text-sm font-medium text-white">
                      Channel: {selectedInfo.item.merchantAccount}
                    </p>
                    <p className="text-[#A8A29E] leading-relaxed">{selectedInfo.item.instructions}</p>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {selectedInfo.kind === 'social' && (
                  <a
                    href={safeExternalUrl(selectedInfo.item.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#C6A25A] text-[#171717] font-semibold hover:bg-[#D4B370]"
                  >
                    Visit {selectedInfo.item.label}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {selectedInfo.kind === 'delivery' && (
                  <>
                    <button
                      type="button"
                      onClick={() => navigate('/track-order')}
                      className="px-4 py-2 bg-[#C6A25A] text-[#171717] font-semibold hover:bg-[#D4B370]"
                    >
                      Track BISVANT Order
                    </button>
                    {selectedInfo.item.trackingUrl && (
                      <a
                        href={safeExternalUrl(selectedInfo.item.trackingUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2A2926] text-white hover:text-[#C6A25A]"
                      >
                        Courier Portal
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </>
                )}
                {selectedInfo.kind === 'payment' && (
                  <button
                    type="button"
                    onClick={() => navigate('/checkout')}
                    className="px-4 py-2 bg-[#C6A25A] text-[#171717] font-semibold hover:bg-[#D4B370]"
                  >
                    Proceed to Checkout
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedInfo(null)}
                  aria-label="Close channel info"
                  className="p-2 text-[#A8A29E] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-[#8C857B] inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#C6A25A]" />
              Click any social, courier partner (Pathao, Steadfast, Carrybee, RedX), or payment logo above to view customer instructions &amp; tracking details.
            </p>
          )}
        </div>

        {/* Copyright & Legal Links (Admin Console strictly restricted to verified admins) */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8C857B]">
          <p>
            {settings.footerCopyright ||
              `© ${new Date().getFullYear()} ${brandName} Marketplace. ${siteContent.footerAddress}.`}
          </p>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => navigate('/privacy')} className="hover:text-white">
              Privacy Policy
            </button>
            <button type="button" onClick={() => navigate('/terms')} className="hover:text-white">
              Terms &amp; Conditions
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="text-[#C6A25A] hover:text-white"
              >
                Admin Console
              </button>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
};
