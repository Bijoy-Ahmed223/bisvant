import React, { useState } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import { SafeImage } from '../components/SafeImage';
import { useStore } from '../context/StoreContext';
import { HERO_CAMPAIGN_IMAGE, parseSiteContent } from '../data/seedCatalog';
import { buildWhatsAppUrl, safeExternalUrl } from '../lib/currency';

interface InfoPageProps {
  page: 'about' | 'contact' | 'faq' | 'privacy' | 'terms' | 'returns';
}

export const InfoPages: React.FC<InfoPageProps> = ({ page }) => {
  const { settings, showToast } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  const brandName = (settings.brandName || 'BISVANT').trim() || 'BISVANT';
  const siteContent = parseSiteContent(settings.siteContentJson);

  if (page === 'about') {
    return (
      <div className="max-w-[1100px] mx-auto px-4 sm:px-8 py-14 space-y-10">
        <div className="space-y-3 border-b border-[#E6E0D6] pb-8">
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A6D32]">
            {siteContent.aboutEyebrow}
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#171717]">
            {siteContent.aboutTitle}
          </h1>
        </div>
        <div className="aspect-[16/9] bg-[#F2EEE7] border border-[#E6E0D6] overflow-hidden">
          <SafeImage src={HERO_CAMPAIGN_IMAGE} alt={`${brandName} Editorial Atelier`} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-sm text-[#403D39] leading-relaxed">
          <p>{siteContent.aboutParagraph1}</p>
          <p>{siteContent.aboutParagraph2}</p>
        </div>
      </div>
    );
  }

  if (page === 'contact') {
    const handleContact = (e: React.FormEvent) => {
      e.preventDefault();
      if (!message.trim()) return;
      const url = buildWhatsAppUrl(
        settings.whatsappNumber,
        `${brandName} Client Inquiry from ${name} (${email}): ${message}`,
      );
      setName('');
      setEmail('');
      setMessage('');
      showToast(`Inquiry prepared for ${brandName} Concierge.`);
      window.open(url, '_blank', 'noopener,noreferrer');
    };

    return (
      <div className="max-w-[1100px] mx-auto px-4 sm:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-5">
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A6D32]">Client Concierge</p>
          <h1 className="font-editorial text-4xl text-[#171717]">{siteContent.contactTitle}</h1>
          <p className="text-sm text-[#525252] leading-relaxed">{siteContent.contactSubtitle}</p>
          <div className="space-y-3 pt-2 text-sm">
            <p>
              <strong className="text-[#171717]">WhatsApp Direct:</strong>{' '}
              <span className="font-mono">{settings.whatsappNumber}</span>
            </p>
            <p>
              <strong className="text-[#171717]">Service Hours:</strong> {siteContent.contactHours}
            </p>
            <p>
              <strong className="text-[#171717]">Headquarters:</strong> {siteContent.footerAddress}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href={buildWhatsAppUrl(
                settings.whatsappNumber,
                `Hello ${brandName} Concierge, I need support.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#171717] text-white text-xs font-medium"
            >
              <MessageCircle className="w-4 h-4 text-[#C6A25A]" />
              Chat on WhatsApp
            </a>
            <a
              href={safeExternalUrl(settings.messengerPageUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 border border-[#171717] text-xs font-medium"
            >
              <Send className="w-4 h-4 text-[#8A6D32]" />
              Facebook Messenger
            </a>
          </div>
        </div>

        <form
          onSubmit={handleContact}
          className="lg:col-span-7 bg-white border border-[#E6E0D6] p-8 space-y-4"
        >
          <h2 className="font-editorial text-2xl text-[#171717]">Send a Message</h2>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your Name"
            className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email Address"
            className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
          />
          <textarea
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="How may our concierge assist you?"
            className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
          />
          <button
            type="submit"
            className="px-6 py-3 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#8A6D32] transition-colors"
          >
            Send via WhatsApp Concierge
          </button>
        </form>
      </div>
    );
  }

  const legalDocs: Record<string, { title: string; sections: Array<{ h: string; p: string }> }> = {
    faq: {
      title: 'Frequently Asked Questions',
      sections: [
        {
          h: 'Concierge Overview',
          p: siteContent.faqIntro,
        },
        {
          h: 'How long does delivery take across Bangladesh?',
          p: 'Inside Dhaka Metro, deliveries arrive within 24–48 hours. Nationwide courier deliveries across all 64 districts typically arrive within 2–4 business days.',
        },
        {
          h: 'How are mobile & gateway payments verified?',
          p: 'Automated gateway callbacks or manual Transaction ID (TrxID) submissions are verified by our Order Management team before dispatch.',
        },
        {
          h: 'Can I inspect my Cash on Delivery parcel?',
          p: `Yes. ${brandName} supports outer seal inspection and order verification upon delivery with our designated courier partners.`,
        },
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      sections: [
        {
          h: 'Data Protection & Isolation',
          p: siteContent.privacyBody,
        },
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      sections: [
        {
          h: 'Pricing, Validation & Order Acceptance',
          p: siteContent.termsBody,
        },
      ],
    },
    returns: {
      title: 'Return & Refund Policy',
      sections: [
        {
          h: 'Return Window & Refund Schedule',
          p: siteContent.returnsBody,
        },
      ],
    },
  };

  const docData = legalDocs[page];
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-14 space-y-8">
      <div className="border-b border-[#E6E0D6] pb-6 space-y-2">
        <p className="text-xs uppercase tracking-[0.16em] text-[#8A6D32]">{brandName} Policy</p>
        <h1 className="font-editorial text-4xl text-[#171717]">{docData.title}</h1>
      </div>
      <div className="space-y-6">
        {docData.sections.map((sec) => (
          <div key={sec.h} className="bg-white border border-[#E6E0D6] p-6 space-y-2">
            <h2 className="text-base font-semibold text-[#171717]">{sec.h}</h2>
            <p className="text-sm text-[#525252] leading-relaxed whitespace-pre-line">{sec.p}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
