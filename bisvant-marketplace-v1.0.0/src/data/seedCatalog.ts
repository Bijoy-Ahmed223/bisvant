import {
  Advertisement,
  Banner,
  Category,
  Coupon,
  DeliveryPartnerConfig,
  HeaderNavLink,
  Product,
  RoleDefinition,
  SiteContentConfig,
  SocialLinkItem,
  StoreSettings,
} from '../types/marketplace';

export const HERO_CAMPAIGN_IMAGE = '/src/assets/images/hero_bisvant_atelier_1797099093129.jpg';
export const WOMEN_EDITORIAL_IMAGE = '/src/assets/images/product_women_silk_coat_1797099093870.jpg';
export const MEN_TAILORING_IMAGE = '/src/assets/images/product_men_merino_tailoring_1797099093677.jpg';
export const BABY_KNIT_IMAGE = '/src/assets/images/product_baby_organic_knit_1797099094089.jpg';
export const ELECTRONICS_AUDIO_IMAGE = '/src/assets/images/product_electronics_studio_audio_1797099094835.jpg';
export const ACCESSORIES_ATELIER_IMAGE = '/src/assets/images/product_accessories_atelier_1797099095571.jpg';

export const INITIAL_CATEGORIES: Category[] = [
  {
    id: 'cat-women',
    name: 'Women',
    slug: 'women',
    description: 'Architectural outerwear, mulberry silk silhouettes, and evening tailoring.',
    imageUrl: WOMEN_EDITORIAL_IMAGE,
    subcategories: ['Outerwear', 'Silk & Blouses', 'Tailored Trousers', 'Eveningwear'],
    displayOrder: 1,
    active: true,
  },
  {
    id: 'cat-men',
    name: 'Men',
    slug: 'men',
    description: 'Fine merino suiting, Egyptian cotton shirting, and artisanal leather goods.',
    imageUrl: MEN_TAILORING_IMAGE,
    subcategories: ['Blazers & Coats', 'Shirts', 'Leather Belts', 'Trousers'],
    displayOrder: 2,
    active: true,
  },
  {
    id: 'cat-baby',
    name: 'Baby',
    slug: 'baby',
    description: 'Organic cashmere knits, unbleached muslin swaddles, and heirloom toys.',
    imageUrl: BABY_KNIT_IMAGE,
    subcategories: ['Knitwear', 'Organic Muslin', 'Nursery & Gifts'],
    displayOrder: 3,
    active: true,
  },
  {
    id: 'cat-electronics',
    name: 'Electronics',
    slug: 'electronics',
    description: 'Precision acoustic hardware, minimalist desk instruments, and smart audio.',
    imageUrl: ELECTRONICS_AUDIO_IMAGE,
    subcategories: ['Studio Audio', 'Desk Hardware', 'Smart Accessories'],
    displayOrder: 4,
    active: true,
  },
  {
    id: 'cat-accessories',
    name: 'Accessories',
    slug: 'accessories',
    description: 'Full-grain leather carry, fine fragrances, and curated everyday objects.',
    imageUrl: ACCESSORIES_ATELIER_IMAGE,
    subcategories: ['Fine Fragrance', 'Small Leather Goods', 'Timepieces'],
    displayOrder: 5,
    active: true,
  },
  {
    id: 'cat-lifestyle',
    name: 'Lifestyle',
    slug: 'lifestyle',
    description: 'Travertine home objects, ceramic tableware, and refined travel companions.',
    imageUrl: HERO_CAMPAIGN_IMAGE,
    subcategories: ['Home Objects', 'Travel Carry', 'Gifting'],
    displayOrder: 6,
    active: true,
  },
];

export const STUDIO_SAMPLE_LIBRARY = [
  { label: 'Atelier Campaign Carry', url: HERO_CAMPAIGN_IMAGE },
  { label: 'Women Silk & Cashmere', url: WOMEN_EDITORIAL_IMAGE },
  { label: 'Men Merino & Leather', url: MEN_TAILORING_IMAGE },
  { label: 'Baby Organic Knit', url: BABY_KNIT_IMAGE },
  { label: 'Electronics Acoustic', url: ELECTRONICS_AUDIO_IMAGE },
  { label: 'Fragrance & Leather Craft', url: ACCESSORIES_ATELIER_IMAGE },
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-camel-cashmere-coat',
    name: 'Atelier Double-Faced Cashmere Coat',
    slug: 'atelier-double-faced-cashmere-coat',
    sku: 'BSV-WM-0101',
    description:
      'Hand-finished in warm camel double-faced cashmere with a brushed champagne-gold clasp and relaxed architectural drape. Engineered for breathable warmth across Dhaka winters and international travel.',
    images: [
      WOMEN_EDITORIAL_IMAGE,
      HERO_CAMPAIGN_IMAGE,
      ACCESSORIES_ATELIER_IMAGE,
      MEN_TAILORING_IMAGE,
    ],
    categoryId: 'cat-women',
    categoryName: 'Women',
    subcategory: 'Outerwear',
    regularPrice: 28500,
    discountedPrice: 24900,
    sizes: ['XS', 'S', 'M', 'L'],
    colors: ['Warm Camel', 'Ivory', 'Charcoal'],
    material: '100% Grade-A Inner Mongolian Cashmere',
    stock: 14,
    tags: ['cashmere', 'outerwear', 'atelier', 'women'],
    featured: true,
    newArrival: true,
    bestSeller: true,
    visible: true,
    seoTitle: 'Atelier Double-Faced Cashmere Coat | BISVANT Women',
    seoDescription: 'Hand-finished camel cashmere coat with champagne-gold clasp by BISVANT.',
  },
  {
    id: 'prod-ivory-mulberry-blouse',
    name: 'Draped Mulberry Silk Tie Blouse',
    slug: 'draped-mulberry-silk-tie-blouse',
    sku: 'BSV-WM-0108',
    description:
      'Cut from 22-momme ivory mulberry silk with fluid elongated neck ties and French-seamed cuffs for effortless day-to-evening dressing.',
    images: [
      WOMEN_EDITORIAL_IMAGE,
      ACCESSORIES_ATELIER_IMAGE,
      HERO_CAMPAIGN_IMAGE,
    ],
    categoryId: 'cat-women',
    categoryName: 'Women',
    subcategory: 'Silk & Blouses',
    regularPrice: 11800,
    discountedPrice: 9900,
    sizes: ['XS', 'S', 'M', 'L'],
    colors: ['Alabaster Ivory', 'Champagne'],
    material: '22-Momme Mulberry Silk',
    stock: 22,
    tags: ['silk', 'blouse', 'women'],
    featured: true,
    newArrival: true,
    bestSeller: false,
    visible: true,
    seoTitle: 'Draped Mulberry Silk Tie Blouse | BISVANT',
    seoDescription: 'Fluid 22-momme mulberry silk blouse crafted for modern luxury wardrobes.',
  },
  {
    id: 'prod-charcoal-merino-blazer',
    name: 'Savile Charcoal Merino Tailored Blazer',
    slug: 'savile-charcoal-merino-tailored-blazer',
    sku: 'BSV-MN-0204',
    description:
      'Half-canvassed charcoal super-130s merino wool blazer featuring horn buttons, breathable cupro lining, and sharp natural shoulders.',
    images: [
      MEN_TAILORING_IMAGE,
      HERO_CAMPAIGN_IMAGE,
      ACCESSORIES_ATELIER_IMAGE,
    ],
    categoryId: 'cat-men',
    categoryName: 'Men',
    subcategory: 'Blazers & Coats',
    regularPrice: 24500,
    discountedPrice: 21500,
    sizes: ['38', '40', '42', '44'],
    colors: ['Charcoal Slate', 'Midnight Navy'],
    material: 'Super-130s Australian Merino Wool',
    stock: 18,
    tags: ['blazer', 'merino', 'menswear', 'tailoring'],
    featured: true,
    newArrival: false,
    bestSeller: true,
    visible: true,
    seoTitle: 'Savile Charcoal Merino Tailored Blazer | BISVANT Men',
    seoDescription: 'Half-canvassed super-130s merino wool blazer by BISVANT.',
  },
  {
    id: 'prod-espresso-leather-belt',
    name: 'Full-Grain Espresso Brass Buckle Belt',
    slug: 'full-grain-espresso-brass-buckle-belt',
    sku: 'BSV-MN-0219',
    description:
      'Vegetable-tanned full-grain calfskin belt with waxed saddle stitching and a solid brushed champagne-brass buckle.',
    images: [
      MEN_TAILORING_IMAGE,
      ACCESSORIES_ATELIER_IMAGE,
      HERO_CAMPAIGN_IMAGE,
    ],
    categoryId: 'cat-men',
    categoryName: 'Men',
    subcategory: 'Leather Belts',
    regularPrice: 4800,
    sizes: ['30', '32', '34', '36', '38'],
    colors: ['Espresso', 'Cognac'],
    material: 'Vegetable-Tanned Full-Grain Calfskin',
    stock: 35,
    tags: ['leather', 'belt', 'men'],
    featured: false,
    newArrival: true,
    bestSeller: true,
    visible: true,
  },
  {
    id: 'prod-baby-organic-romper',
    name: 'Organic Cashmere Cable-Knit Baby Set',
    slug: 'organic-cashmere-cable-knit-baby-set',
    sku: 'BSV-BB-0302',
    description:
      'Hypoallergenic unbleached organic cotton-cashmere knit romper paired with an organic muslin swaddle and untreated beechwood teething ring.',
    images: [
      BABY_KNIT_IMAGE,
      WOMEN_EDITORIAL_IMAGE,
      HERO_CAMPAIGN_IMAGE,
    ],
    categoryId: 'cat-baby',
    categoryName: 'Baby',
    subcategory: 'Knitwear',
    regularPrice: 6400,
    discountedPrice: 5600,
    sizes: ['0-3M', '3-6M', '6-12M', '12-18M'],
    colors: ['Oat Cream', 'Warm Sand'],
    material: '85% Organic GOTS Cotton, 15% Cashmere',
    stock: 28,
    tags: ['baby', 'organic', 'gift-set'],
    featured: true,
    newArrival: true,
    bestSeller: false,
    visible: true,
  },
  {
    id: 'prod-studio-anc-headphones',
    name: 'Bisvant Acoustic Studio Wireless ANC',
    slug: 'bisvant-acoustic-studio-wireless-anc',
    sku: 'BSV-EL-0401',
    description:
      'Reference-grade 40mm beryllium dynamic drivers housed in anodized champagne-aluminum yokes and acoustic memory-foam lambskin earcups. 48-hour battery life with USB-C lossless DAC.',
    images: [
      ELECTRONICS_AUDIO_IMAGE,
      HERO_CAMPAIGN_IMAGE,
      ACCESSORIES_ATELIER_IMAGE,
    ],
    categoryId: 'cat-electronics',
    categoryName: 'Electronics',
    subcategory: 'Studio Audio',
    regularPrice: 32000,
    discountedPrice: 28900,
    sizes: ['Standard'],
    colors: ['Matte Charcoal / Champagne', 'Graphite'],
    material: 'Anodized Aluminum & Lambskin',
    stock: 11,
    tags: ['headphones', 'audio', 'electronics', 'wireless'],
    featured: true,
    newArrival: true,
    bestSeller: true,
    visible: true,
  },
  {
    id: 'prod-nocturne-parfum-set',
    name: 'Atelier Eau de Parfum & Leather Carry Set',
    slug: 'atelier-eau-de-parfum-leather-carry-set',
    sku: 'BSV-AC-0505',
    description:
      'Notes of Calabrian bergamot, white oud, sandalwood, and warm ambergris presented in a fluted glass 50ml flacon alongside a stitched calfskin cardholder.',
    images: [
      ACCESSORIES_ATELIER_IMAGE,
      HERO_CAMPAIGN_IMAGE,
      MEN_TAILORING_IMAGE,
    ],
    categoryId: 'cat-accessories',
    categoryName: 'Accessories',
    subcategory: 'Fine Fragrance',
    regularPrice: 14200,
    discountedPrice: 12500,
    sizes: ['50ml + Cardholder'],
    colors: ['Cognac / Amber'],
    material: 'Fluted Glass & Full-Grain Calfskin',
    stock: 19,
    tags: ['fragrance', 'leather', 'accessories', 'gift'],
    featured: true,
    newArrival: false,
    bestSeller: true,
    visible: true,
  },
  {
    id: 'prod-cognac-atelier-tote',
    name: 'Structured Cognac Calfskin Atelier Bag',
    slug: 'structured-cognac-calfskin-atelier-bag',
    sku: 'BSV-LS-0603',
    description:
      'Architectural top-handle carryall sculpted from Italian-tanned cognac calfskin with suede-lined interior compartments and brushed brass turn-lock hardware.',
    images: [
      HERO_CAMPAIGN_IMAGE,
      ACCESSORIES_ATELIER_IMAGE,
      WOMEN_EDITORIAL_IMAGE,
    ],
    categoryId: 'cat-lifestyle',
    categoryName: 'Lifestyle',
    subcategory: 'Travel Carry',
    regularPrice: 36000,
    discountedPrice: 32500,
    sizes: ['Medium', 'Grand'],
    colors: ['Cognac', 'Noir'],
    material: 'Full-Grain Calfskin & Suede Lining',
    stock: 8,
    tags: ['handbag', 'lifestyle', 'luxury', 'leather'],
    featured: true,
    newArrival: true,
    bestSeller: true,
    visible: true,
  },
];

export const INITIAL_BANNERS: Banner[] = [
  {
    id: 'banner-hero-01',
    title: 'A World of Choices, Curated for Modern Living',
    subtitle:
      'Architectural tailoring, heirloom cashmere, precision acoustics, and artisanal accessories delivered nationwide across Bangladesh.',
    ctaLabel: 'Explore Collection',
    imageUrl: HERO_CAMPAIGN_IMAGE,
    destinationUrl: '/shop',
    placement: 'hero',
    active: true,
    displayOrder: 1,
  },
  {
    id: 'banner-hero-02',
    title: 'Precision Acoustics Meets Brushed Champagne',
    subtitle:
      'Introducing the Bisvant Acoustic Studio ANC — lossless wireless clarity crafted in anodized aluminum.',
    ctaLabel: 'Shop Electronics',
    imageUrl: ELECTRONICS_AUDIO_IMAGE,
    destinationUrl: '/category/electronics',
    placement: 'hero',
    active: true,
    displayOrder: 2,
  },
  {
    id: 'banner-middle-01',
    title: 'The Winter Tailoring & Silk Edit',
    subtitle: 'Double-faced cashmere outerwear paired with 22-momme mulberry silk.',
    ctaLabel: 'Shop Women & Men',
    imageUrl: WOMEN_EDITORIAL_IMAGE,
    destinationUrl: '/category/women',
    placement: 'middle',
    active: true,
    displayOrder: 1,
  },
];

export const INITIAL_ADVERTISEMENTS: Advertisement[] = [
  {
    id: 'ad-concierge-01',
    title: 'Private WhatsApp Concierge & Same-Day Dhaka Dispatch',
    kicker: 'BISVANT Concierge',
    description:
      'Consult directly with our Dhaka stylists and product specialists for sizing, corporate gifting, or bespoke orders.',
    imageUrl: ACCESSORIES_ATELIER_IMAGE,
    linkUrl: '/contact',
    placement: 'homepage-editorial',
    active: true,
  },
];

export const INITIAL_COUPONS: Coupon[] = [
  {
    id: 'WELCOME10',
    code: 'WELCOME10',
    type: 'percentage',
    value: 10,
    minPurchase: 3000,
    maxDiscount: 3500,
    expiresAt: '2027-12-31',
    usageLimit: 500,
    usedCount: 0,
    firstOrderOnly: false,
    active: true,
  },
  {
    id: 'BISVANT500',
    code: 'BISVANT500',
    type: 'fixed',
    value: 500,
    minPurchase: 5000,
    maxDiscount: 500,
    expiresAt: '2027-12-31',
    usageLimit: 300,
    usedCount: 0,
    firstOrderOnly: false,
    active: true,
  },
];

export const INITIAL_ROLES: RoleDefinition[] = [
  {
    id: 'owner',
    name: 'Owner',
    description: 'Full platform ownership, security settings, RBAC, and source releases.',
    permissions: ['all'],
  },
  {
    id: 'super-admin',
    name: 'Super Admin',
    description: 'Complete catalog, orders, payments, marketing, and team administration.',
    permissions: ['products', 'orders', 'payments', 'marketing', 'analytics', 'users', 'releases'],
  },
  {
    id: 'product-manager',
    name: 'Product Manager',
    description: 'Manage products, categories, subcategories, inventory, and media.',
    permissions: ['products', 'categories', 'inventory'],
  },
  {
    id: 'order-manager',
    name: 'Order Manager',
    description: 'Process orders, update tracking numbers, verify payments, and issue refunds.',
    permissions: ['orders', 'payments', 'invoices'],
  },
  {
    id: 'marketing-manager',
    name: 'Marketing Manager',
    description: 'Manage coupons, banners, advertisements, and homepage highlights.',
    permissions: ['coupons', 'banners', 'advertisements', 'homepage'],
  },
  {
    id: 'support-staff',
    name: 'Support Staff',
    description: 'View customer orders, assist tracking inquiries, and moderate reviews.',
    permissions: ['orders_read', 'reviews', 'customers_read'],
  },
];

export const DEFAULT_HEADER_LINKS: HeaderNavLink[] = [
  { label: 'Shop', path: '/shop' },
  { label: 'Women', path: '/category/women' },
  { label: 'Men', path: '/category/men' },
  { label: 'Electronics', path: '/category/electronics' },
  { label: 'Categories', path: '/categories' },
];

export const DEFAULT_SOCIAL_LINKS: SocialLinkItem[] = [
  {
    id: 'social-facebook',
    platform: 'facebook',
    label: 'Facebook',
    url: 'https://facebook.com/bisvant.official',
    enabled: true,
  },
  {
    id: 'social-instagram',
    platform: 'instagram',
    label: 'Instagram',
    url: 'https://instagram.com/bisvant.official',
    enabled: true,
  },
  {
    id: 'social-tiktok',
    platform: 'tiktok',
    label: 'TikTok',
    url: 'https://tiktok.com/@bisvant.official',
    enabled: true,
  },
  {
    id: 'social-youtube',
    platform: 'youtube',
    label: 'YouTube',
    url: 'https://youtube.com/@bisvant',
    enabled: true,
  },
  {
    id: 'social-whatsapp',
    platform: 'whatsapp',
    label: 'WhatsApp',
    url: 'https://wa.me/8801790478606',
    enabled: true,
  },
  {
    id: 'social-messenger',
    platform: 'messenger',
    label: 'Messenger',
    url: 'https://m.me/bisvant.official',
    enabled: true,
  },
];

export const DEFAULT_DELIVERY_PARTNERS: DeliveryPartnerConfig[] = [
  {
    id: 'courier-pathao',
    name: 'Pathao Courier',
    coverage: 'Dhaka Metro & All 64 Districts',
    estimatedTime: '24–48 hrs inside Dhaka · 2–3 business days nationwide',
    trackingUrl: 'https://merchant.pathao.com/tracking',
    notes: 'Priority hub-to-doorstep express delivery with SMS rider verification and Cash on Delivery support.',
    enabled: true,
  },
  {
    id: 'courier-steadfast',
    name: 'Steadfast Courier',
    coverage: 'Nationwide 64 Districts & Upazila Coverage',
    estimatedTime: '24–48 hrs Dhaka · 2–4 days nationwide',
    trackingUrl: 'https://steadfast.com.bd/tracking',
    notes: 'Reliable parcel dispatch across remote districts with live consignment ID tracking.',
    enabled: true,
  },
  {
    id: 'courier-carrybee',
    name: 'Carrybee Logistics',
    coverage: 'Dhaka City & Major Divisional Hubs',
    estimatedTime: 'Same-Day / Next-Day Dhaka Metro Express',
    trackingUrl: 'https://carrybee.com',
    notes: 'Dedicated white-glove parcel handling for luxury garments and fragile studio electronics.',
    enabled: true,
  },
  {
    id: 'courier-redx',
    name: 'RedX Courier',
    coverage: 'Pan-Bangladesh Doorstep & Hub Network',
    estimatedTime: '24–72 hrs Nationwide Delivery',
    trackingUrl: 'https://redx.com.bd/track-parcel',
    notes: 'Automated sorting hubs with real-time doorstep OTP confirmation and outer seal inspection.',
    enabled: true,
  },
];

export const DEFAULT_SITE_CONTENT: SiteContentConfig = {
  departmentsEyebrow: 'Departments',
  departmentsTitle: 'Shop by Category',
  signatureEyebrow: 'Curated Edit',
  signatureTitle: 'Signature Selections',
  conciergeKicker: 'BISVANT Bangladesh',
  conciergeTitle: 'Nationwide Dispatch & Direct Client Concierge',
  conciergeDescription:
    'Every BISVANT order undergoes quality verification prior to dispatch across Dhaka and all 64 districts of Bangladesh.',
  newsletterTitle: 'Private Dispatch',
  newsletterSubtitle: 'Receive seasonal edit previews and private collection releases.',
  footerAddress: 'Banani, Dhaka 1213, Bangladesh',
  aboutEyebrow: 'House of BISVANT',
  aboutTitle: 'A World of Choices, Rooted in Craftsmanship',
  aboutParagraph1:
    'BISVANT was established in Dhaka with a singular ambition: to offer Bangladesh an international-standard curated marketplace spanning architectural womenswear, fine menswear tailoring, organic baby knitwear, precision acoustics, and artisanal lifestyle goods.',
  aboutParagraph2:
    'Every item listed on BISVANT passes multi-point material authentication, transparent BDT pricing, and verified courier fulfillment across all 64 districts of Bangladesh—with an architecture designed for cross-border international expansion.',
  contactTitle: 'Contact BISVANT',
  contactSubtitle:
    'Our Dhaka client services desk is available daily from 10:00 AM to 10:00 PM BST for sizing guidance, corporate gifting, and order verification.',
  contactHours: '10:00 AM – 10:00 PM BST (Daily)',
  faqIntro: 'Answers to common questions on delivery across Bangladesh, verified payments, and 7-day returns.',
  privacyBody:
    'BISVANT collects only essential fulfillment details (name, delivery address, phone number, and verified email). Customer profiles and order histories are strictly isolated via Cloud Firestore security rules. We never store mobile banking pins or card secrets.',
  termsBody:
    'All prices are listed in Bangladeshi Taka (BDT). Final subtotals, coupon discounts, and delivery fees are validated authoritatively on the BISVANT server at checkout. Manual TrxID submissions remain in Pending Verification until confirmed.',
  returnsBody:
    'Unworn, unwashed garments with original tags and sealed electronics accessories may be returned or exchanged within 7 days of delivery. Verified refunds are issued back to the original account within 5–7 business days.',
};

export function parseSiteContent(json?: string): SiteContentConfig {
  if (!json) return DEFAULT_SITE_CONTENT;
  try {
    const parsed = JSON.parse(json) as Partial<SiteContentConfig>;
    return { ...DEFAULT_SITE_CONTENT, ...parsed };
  } catch {
    return DEFAULT_SITE_CONTENT;
  }
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  brandName: 'BISVANT',
  brandTagline: 'A World of Choices.',
  logoUrl: '',
  logoHeightPx: 52,
  logoTextSize: 'large',
  headerNavLinks: DEFAULT_HEADER_LINKS,
  socialLinks: DEFAULT_SOCIAL_LINKS,
  deliveryPartners: DEFAULT_DELIVERY_PARTNERS,
  footerBio:
    'Bangladesh’s luxury-inspired international marketplace uniting architectural fashion, organic baby essentials, studio electronics, and refined lifestyle objects.',
  footerCopyright: `© ${new Date().getFullYear()} BISVANT Marketplace. Dhaka, Bangladesh.`,
  siteContentJson: JSON.stringify(DEFAULT_SITE_CONTENT),
  announcementText: 'Complimentary nationwide delivery in Bangladesh on orders over ৳5,000',
  announcementActive: true,
  heroEyebrow: 'BISVANT — A World of Choices',
  heroTitle: 'Curated Luxury for Modern Living',
  heroSubtitle:
    'Discover architectural tailoring, organic essentials, acoustic instruments, and fine accessories.',
  whatsappNumber: '+8801790478606',
  whatsappTemplate:
    'Hello BISVANT Concierge, I would like to inquire about {product} (SKU: {sku}).',
  messengerPageUrl: 'https://m.me/bisvant.official',
  dhakaDeliveryFee: 80,
  outsideDhakaDeliveryFee: 150,
  freeShippingThreshold: 5000,
  paymentMethods: [
    {
      id: 'cod',
      label: 'Cash on Delivery (COD)',
      enabled: true,
      mode: 'production',
      merchantAccount: 'Pay upon doorstep inspection',
      instructions:
        'Pay in cash to the BISVANT courier upon delivery. Available across all 64 districts of Bangladesh.',
    },
    {
      id: 'bkash',
      label: 'bKash Merchant Payment',
      enabled: true,
      mode: 'sandbox',
      merchantAccount: 'Official bKash Tokenized Checkout / Merchant Verification',
      instructions:
        'Use official bKash Checkout when server credentials are active, or submit your verified bKash TrxID for Order Manager review before confirmation.',
    },
    {
      id: 'nagad',
      label: 'Nagad Merchant Payment',
      enabled: true,
      mode: 'sandbox',
      merchantAccount: 'Official Nagad Merchant Gateway',
      instructions:
        'Submit your Nagad Transaction ID after completing payment. Our team verifies every transaction prior to dispatch.',
    },
    {
      id: 'upay',
      label: 'Upay Merchant Payment',
      enabled: true,
      mode: 'sandbox',
      merchantAccount: 'Official Upay Merchant Gateway',
      instructions:
        'Enter your Upay transaction reference. Manual references remain pending verification until approved.',
    },
    {
      id: 'bank_transfer',
      label: 'Bank Transfer (BEFTN / NPSB)',
      enabled: true,
      mode: 'production',
      merchantAccount: 'BISVANT Marketplace Ltd. — Dhaka Commercial Branch',
      instructions:
        'Transfer order total via BEFTN/NPSB and provide your bank reference number. Orders ship once cleared.',
    },
  ],
  gaMeasurementId: '',
  metaPixelId: '',
};

export const BANGLADESH_DISTRICTS = [
  'Dhaka',
  'Chattogram',
  'Sylhet',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Rangpur',
  'Mymensingh',
  'Gazipur',
  'Narayanganj',
  'Cumilla',
  'Cox’s Bazar',
  'Bogura',
  'Jashore',
];
