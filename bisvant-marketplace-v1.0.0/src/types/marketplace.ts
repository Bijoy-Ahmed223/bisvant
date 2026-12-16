export type AdminRole =
  | 'Owner'
  | 'Super Admin'
  | 'Product Manager'
  | 'Order Manager'
  | 'Marketing Manager'
  | 'Support Staff';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned'
  | 'Refunded';

export type PaymentMethodId = string;

export type PaymentStatus =
  | 'unpaid'
  | 'pending_verification'
  | 'paid'
  | 'failed'
  | 'refunded';

export type CustomerGenderSegment = 'Female' | 'Male' | 'Unspecified';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  defaultDistrict?: string;
  defaultCity?: string;
  defaultAddress?: string;
  defaultPostalCode?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoleDefinition {
  id?: string;
  name: AdminRole;
  description: string;
  permissions: string[];
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  subcategories: string[];
  displayOrder: number;
  active: boolean;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string;
  images: string[];
  videoUrl?: string;
  categoryId: string;
  categoryName: string;
  subcategory?: string;
  regularPrice: number;
  discountedPrice?: number;
  sizes?: string[];
  colors?: string[];
  material?: string;
  stock: number;
  tags?: string[];
  featured?: boolean;
  newArrival?: boolean;
  bestSeller?: boolean;
  freeDelivery?: boolean;
  visible: boolean;
  seoTitle?: string;
  seoDescription?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  name: string;
  slug: string;
  sku: string;
  price: number;
  regularPrice: number;
  image: string;
  quantity: number;
  size?: string;
  color?: string;
  categoryId: string;
  maxStock: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  categoryId?: string;
  categoryName?: string;
  size?: string;
  color?: string;
  image?: string;
}

export interface OrderStatusEntry {
  status: OrderStatus;
  timestamp: string;
  note: string;
}

export interface Order {
  id?: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerGender?: CustomerGenderSegment;
  address: string;
  district: string;
  city: string;
  postalCode?: string;
  deliveryInstructions?: string;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  deliveryCharge: number;
  grandTotal: number;
  paymentMethod: PaymentMethodId;
  paymentStatus: PaymentStatus;
  paymentReference?: string;
  status: OrderStatus;
  statusHistory: OrderStatusEntry[];
  trackingNumber?: string;
  internalNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id?: string;
  orderId: string;
  orderNumber: string;
  userId: string;
  method: PaymentMethodId;
  mode: 'sandbox' | 'production';
  amount: number;
  currency: string;
  status: 'unpaid' | 'pending_verification' | 'verified' | 'failed' | 'refunded';
  transactionRef?: string;
  senderAccount?: string;
  verifiedBy?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coupon {
  id?: string;
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  minPurchase: number;
  maxDiscount: number;
  expiresAt?: string;
  usageLimit: number;
  usedCount: number;
  firstOrderOnly: boolean;
  categoryId?: string;
  productId?: string;
  active: boolean;
  createdAt?: unknown;
}

export interface Banner {
  id?: string;
  title: string;
  subtitle: string;
  ctaLabel?: string;
  imageUrl: string;
  mobileImageUrl?: string;
  destinationUrl: string;
  placement: 'hero' | 'middle' | 'bottom' | 'category' | 'product' | 'footer';
  startDate?: string;
  endDate?: string;
  active: boolean;
  displayOrder: number;
  updatedAt?: unknown;
}

export interface Advertisement {
  id?: string;
  title: string;
  kicker?: string;
  description: string;
  imageUrl: string;
  linkUrl: string;
  placement: string;
  active: boolean;
  updatedAt?: unknown;
}

export interface Review {
  id?: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  approved: boolean;
  createdAt?: unknown;
}

export interface PaymentMethodConfig {
  id: PaymentMethodId;
  label: string;
  enabled: boolean;
  mode: 'sandbox' | 'production';
  merchantAccount: string;
  instructions: string;
  logoUrl?: string;
}

export interface HeaderNavLink {
  label: string;
  path: string;
}

export interface SocialLinkItem {
  id: string;
  platform: string;
  label: string;
  url: string;
  iconUrl?: string;
  enabled: boolean;
}

export interface DeliveryPartnerConfig {
  id: string;
  name: string;
  logoUrl?: string;
  coverage: string;
  estimatedTime: string;
  trackingUrl?: string;
  notes: string;
  enabled: boolean;
}

export interface SiteContentConfig {
  departmentsEyebrow: string;
  departmentsTitle: string;
  signatureEyebrow: string;
  signatureTitle: string;
  conciergeKicker: string;
  conciergeTitle: string;
  conciergeDescription: string;
  newsletterTitle: string;
  newsletterSubtitle: string;
  footerAddress: string;
  aboutEyebrow: string;
  aboutTitle: string;
  aboutParagraph1: string;
  aboutParagraph2: string;
  contactTitle: string;
  contactSubtitle: string;
  contactHours: string;
  faqIntro: string;
  privacyBody: string;
  termsBody: string;
  returnsBody: string;
}

export interface StoreSettings {
  brandName?: string;
  brandTagline?: string;
  logoUrl?: string;
  logoHeightPx?: number;
  logoTextSize?: 'compact' | 'large' | 'editorial';
  headerNavLinks?: HeaderNavLink[];
  socialLinks?: SocialLinkItem[];
  deliveryPartners?: DeliveryPartnerConfig[];
  footerBio?: string;
  footerCopyright?: string;
  siteContentJson?: string;
  announcementText: string;
  announcementActive: boolean;
  heroEyebrow?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  whatsappNumber: string;
  whatsappTemplate?: string;
  messengerPageUrl: string;
  dhakaDeliveryFee: number;
  outsideDhakaDeliveryFee: number;
  freeShippingThreshold: number;
  paymentMethods: PaymentMethodConfig[];
  gaMeasurementId?: string;
  metaPixelId?: string;
  updatedAt?: unknown;
}

export interface DeletedBackup {
  id?: string;
  entityType:
    | 'product'
    | 'category'
    | 'subcategory'
    | 'coupon'
    | 'banner'
    | 'advertisement'
    | 'review'
    | 'admin'
    | 'paymentMethod'
    | 'snapshot';
  sourceCollection: string;
  sourceId: string;
  label: string;
  details: string;
  payloadJson: string;
  restored: boolean;
  deletedBy: string;
  createdAt?: unknown;
}

export interface SourceRelease {
  id?: string;
  version: string;
  notes: string;
  fileName: string;
  sizeBytes: number;
  isLatest: boolean;
  createdBy: string;
  createdAt?: unknown;
}

export interface AuditLog {
  id?: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details: string;
  createdAt?: unknown;
}

export interface DeletePermissionRequest {
  title: string;
  targetType: string;
  targetLabel: string;
  details: string;
  onConfirm: () => Promise<void>;
}


