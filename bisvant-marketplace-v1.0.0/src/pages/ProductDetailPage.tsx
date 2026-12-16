import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Expand,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Send,
  ShieldCheck,
  ShoppingBag,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { useStore } from '../context/StoreContext';
import { BANGLADESH_DISTRICTS } from '../data/seedCatalog';
import { buildWhatsAppUrl, formatBDT, safeExternalUrl } from '../lib/currency';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Review } from '../types/marketplace';

interface ProductDetailPageProps {
  slug: string;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ slug }) => {
  const {
    products,
    settings,
    navigate,
    addToCart,
    buyNow,
    toggleWishlist,
    wishlist,
    user,
    userProfile,
    setAuthModalOpen,
    showToast,
  } = useStore();

  const product = useMemo(() => products.find((p) => p.slug === slug), [products, slug]);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [selectedSize, setSelectedSize] = useState<string | undefined>(undefined);
  const [selectedColor, setSelectedColor] = useState<string | undefined>(undefined);
  const [quantity, setQuantity] = useState(1);

  // Quick Express Order inline panel
  const [expressOpen, setExpressOpen] = useState(false);
  const [expressName, setExpressName] = useState(userProfile?.fullName || user?.displayName || '');
  const [expressPhone, setExpressPhone] = useState(userProfile?.phone || '');
  const [expressDistrict, setExpressDistrict] = useState(userProfile?.defaultDistrict || 'Dhaka');
  const [expressAddress, setExpressAddress] = useState(userProfile?.defaultAddress || '');
  const enabledPayments = useMemo(
    () => settings.paymentMethods.filter((m) => m.enabled),
    [settings.paymentMethods],
  );
  const [expressPayment, setExpressPayment] = useState<string>(enabledPayments[0]?.id || 'cod');
  const [expressGender, setExpressGender] = useState<'Female' | 'Male' | 'Unspecified'>('Unspecified');
  const [expressTrxId, setExpressTrxId] = useState('');
  const [expressSubmitting, setExpressSubmitting] = useState(false);
  const [expressReceipt, setExpressReceipt] = useState<{
    orderNumber: string;
    grandTotal: number;
    subtotal: number;
    deliveryCharge: number;
    customerName: string;
    customerPhone: string;
    district: string;
    address: string;
    paymentMethod: string;
    paymentStatus: string;
    itemName: string;
    quantity: number;
  } | null>(null);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setActiveImageIdx(0);
    setLightboxOpen(false);
    setQuantity(1);
    setExpressOpen(false);
    setExpressReceipt(null);
    setSelectedSize(product?.sizes?.[0]);
    setSelectedColor(product?.colors?.[0]);
    setExpressGender(
      product?.categoryName === 'Women'
        ? 'Female'
        : product?.categoryName === 'Men'
          ? 'Male'
          : 'Unspecified',
    );
  }, [product]);

  // Dynamic SEO Title & Product Schema.org JSON-LD
  useEffect(() => {
    if (!product) return;
    const prevTitle = document.title;
    document.title = product.seoTitle || `${product.name} | BISVANT`;
    return () => {
      document.title = prevTitle;
    };
  }, [product]);

  // Load approved reviews for this product
  useEffect(() => {
    if (!product) return;
    getDocs(
      query(
        collection(db, 'reviews'),
        where('productId', '==', product.id),
        where('approved', '==', true),
        orderBy('createdAt', 'desc'),
        limit(20),
      ),
    )
      .then((snap) => {
        setReviews(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) })));
      })
      .catch(() => null);
  }, [product]);

  if (!product) {
    return (
      <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-24 text-center space-y-4">
        <h1 className="font-editorial text-4xl text-[#171717]">Piece Not Found</h1>
        <p className="text-sm text-[#736D63]">
          This item may have been archived or moved to another seasonal collection.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-3 bg-[#171717] text-white text-xs font-medium"
        >
          Return to Catalog
        </button>
      </div>
    );
  }

  const galleryImages = product.images?.length ? product.images : [''];
  const effectivePrice =
    product.discountedPrice && product.discountedPrice < product.regularPrice
      ? product.discountedPrice
      : product.regularPrice;
  const hasDiscount = Boolean(
    product.discountedPrice && product.discountedPrice < product.regularPrice,
  );
  const isWishlisted = wishlist.includes(product.id);

  const isFreeDelivery = Boolean(
    product.freeDelivery ||
      (settings.dhakaDeliveryFee === 0 && settings.outsideDhakaDeliveryFee === 0),
  );
  const lineEstimate = effectivePrice * quantity;
  const deliveryEstimate =
    isFreeDelivery || lineEstimate >= settings.freeShippingThreshold
      ? 0
      : expressDistrict.toLowerCase() === 'dhaka'
        ? settings.dhakaDeliveryFee
        : settings.outsideDhakaDeliveryFee;
  const totalEstimate = lineEstimate + deliveryEstimate;

  const whatsappInquiryMsg = (
    settings.whatsappTemplate ||
    'Hello BISVANT Concierge, I would like to inquire about {product} (SKU: {sku}).'
  )
    .replace('{product}', product.name)
    .replace('{sku}', product.sku);

  const related = products
    .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
    .slice(0, 3);

  const handleExpressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (expressPayment !== 'cod' && !expressTrxId.trim()) {
      showToast('Please enter your transaction ID (TrxID) for mobile payment.');
      return;
    }
    setExpressSubmitting(true);
    try {
      const res = await fetch('/api/orders/express', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: expressName.trim(),
          customerPhone: expressPhone.trim(),
          customerEmail: user?.email || '',
          customerGender: expressGender,
          address: expressAddress.trim(),
          district: expressDistrict,
          city: expressDistrict,
          paymentMethod: expressPayment,
          paymentReference: expressTrxId.trim(),
          items: [
            {
              productId: product.id,
              quantity,
              size: selectedSize,
              color: selectedColor,
            },
          ],
        }),
      });
      const data = (await res.json()) as {
        orderNumber?: string;
        subtotal?: number;
        deliveryCharge?: number;
        grandTotal?: number;
        customerPhone?: string;
        paymentStatus?: string;
        error?: string;
      };
      if (!res.ok || !data.orderNumber) {
        showToast(data.error || 'Could not place express order.');
        return;
      }
      setExpressReceipt({
        orderNumber: data.orderNumber,
        subtotal: data.subtotal ?? lineEstimate,
        deliveryCharge: data.deliveryCharge ?? deliveryEstimate,
        grandTotal: data.grandTotal ?? totalEstimate,
        customerName: expressName.trim(),
        customerPhone: data.customerPhone || expressPhone.trim(),
        district: expressDistrict,
        address: expressAddress.trim(),
        paymentMethod: expressPayment,
        paymentStatus:
          data.paymentStatus || (expressPayment === 'cod' ? 'unpaid' : 'pending_verification'),
        itemName: product.name,
        quantity,
      });
      showToast(`Order ${data.orderNumber} confirmed!`);
    } catch {
      showToast('Network error submitting express order.');
    } finally {
      setExpressSubmitting(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      setAuthModalOpen(true);
      return;
    }
    if (!commentInput.trim()) return;
    setSubmittingReview(true);
    const reviewId = `rev-${product.id}-${user.uid}-${Date.now()}`.slice(0, 120);
    try {
      await setDoc(doc(db, 'reviews', reviewId), {
        productId: product.id,
        userId: user.uid,
        userName: user.displayName || 'Verified Client',
        rating: ratingInput,
        comment: commentInput.trim(),
        approved: true,
        createdAt: serverTimestamp(),
      });
      setReviews((prev) => [
        {
          id: reviewId,
          productId: product.id,
          userId: user.uid,
          userName: user.displayName || 'Verified Client',
          rating: ratingInput,
          comment: commentInput.trim(),
          approved: true,
        },
        ...prev,
      ]);
      setCommentInput('');
      showToast('Thank you for your review.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-10 space-y-20">
      {/* Structured Data for Search Engines */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            sku: product.sku,
            description: product.description,
            category: product.categoryName,
            offers: {
              '@type': 'Offer',
              priceCurrency: 'BDT',
              price: effectivePrice,
              availability:
                product.stock > 0
                  ? 'https://schema.org/InStock'
                  : 'https://schema.org/OutOfStock',
            },
          }),
        }}
      />

      {/* Breadcrumbs */}
      <nav className="flex items-center gap-2 text-xs text-[#736D63]" aria-label="Breadcrumb">
        <button type="button" onClick={() => navigate('/')} className="hover:text-[#171717]">
          Home
        </button>
        <span aria-hidden="true">/</span>
        <button
          type="button"
          onClick={() => navigate(`/category/${product.categoryName.toLowerCase()}`)}
          className="hover:text-[#171717]"
        >
          {product.categoryName}
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-[#171717] truncate">{product.name}</span>
      </nav>

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left Sample Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative aspect-[4/3] bg-[#F2EEE7] border border-[#E6E0D6] overflow-hidden group">
            <SafeImage
              src={galleryImages[activeImageIdx] || galleryImages[0]}
              alt={`${product.name} sample ${activeImageIdx + 1}`}
              className="w-full h-full object-cover"
            />

            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveImageIdx((i) => (i - 1 + galleryImages.length) % galleryImages.length)
                  }
                  aria-label="Previous sample photo"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/90 border border-[#E6E0D6] flex items-center justify-center text-[#171717] hover:bg-[#171717] hover:text-white transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveImageIdx((i) => (i + 1) % galleryImages.length)}
                  aria-label="Next sample photo"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/90 border border-[#E6E0D6] flex items-center justify-center text-[#171717] hover:bg-[#171717] hover:text-white transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Expand sample view"
              className="absolute bottom-3 right-3 px-3 py-2 bg-white/90 backdrop-blur-xs border border-[#E6E0D6] text-xs font-medium text-[#171717] hover:bg-[#171717] hover:text-white transition-colors inline-flex items-center gap-1.5"
            >
              <Expand className="w-3.5 h-3.5" />
              View Sample ({activeImageIdx + 1}/{galleryImages.length})
            </button>
          </div>

          {/* Sample Photos & Angles Strip (Always visible) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[#6B665E]">
              <span className="font-medium text-[#171717]">Sample Photos & Angles</span>
              <span className="font-mono tabular-nums">
                {galleryImages.length} {galleryImages.length === 1 ? 'sample' : 'samples'}
              </span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
              {galleryImages.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`aspect-[4/3] bg-[#F2EEE7] border overflow-hidden transition-all relative ${
                    idx === activeImageIdx
                      ? 'border-[#171717] ring-1 ring-[#171717]'
                      : 'border-[#E6E0D6] opacity-75 hover:opacity-100'
                  }`}
                >
                  <SafeImage src={img} alt={`${product.name} sample ${idx + 1}`} />
                </button>
              ))}
            </div>
          </div>

          {product.videoUrl && (
            <div className="border border-[#E6E0D6] bg-white p-4">
              <p className="text-xs font-medium text-[#736D63] mb-2">Product Motion Preview</p>
              <video src={safeExternalUrl(product.videoUrl)} controls className="w-full max-h-80 bg-black" />
            </div>
          )}
        </div>

        {/* Right Sticky Purchase Details */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#E6E0D6] p-6 sm:p-8 space-y-6">
          <div className="space-y-2 border-b border-[#F0ECE4] pb-5">
            <div className="flex items-center gap-2 text-xs text-[#736D63]">
              <span>{product.categoryName}</span>
              {product.subcategory && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{product.subcategory}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl text-[#171717] leading-tight">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-2 tabular-nums">
              <span className="text-2xl font-semibold text-[#171717]">
                {formatBDT(effectivePrice)}
              </span>
              {hasDiscount && (
                <span className="text-base text-[#8C857B] line-through">
                  {formatBDT(product.regularPrice)}
                </span>
              )}
              {isFreeDelivery && (
                <>
                  <span aria-hidden="true" className="text-sm text-[#8C857B]">
                    ·
                  </span>
                  <span className="text-xs font-medium text-[#166534] whitespace-nowrap">
                    Free Delivery
                  </span>
                </>
              )}
            </div>
          </div>

          <p className="text-sm text-[#403D39] leading-relaxed">{product.description}</p>

          {product.material && (
            <p className="text-xs text-[#6B665E]">
              <strong className="font-medium text-[#171717]">Material:</strong> {product.material}
            </p>
          )}

          {/* Variant Selectors */}
          {product.sizes && product.sizes.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#171717]">Size / Edition</p>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`px-4 py-2 text-xs font-medium border transition-colors ${
                      selectedSize === size
                        ? 'bg-[#171717] text-white border-[#171717]'
                        : 'bg-white text-[#171717] border-[#D6CEC0] hover:border-[#171717]'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.colors && product.colors.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#171717]">Colorway</p>
              <div className="flex flex-wrap gap-2">
                {product.colors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`px-4 py-2 text-xs font-medium border transition-colors ${
                      selectedColor === color
                        ? 'bg-[#171717] text-white border-[#171717]'
                        : 'bg-white text-[#171717] border-[#D6CEC0] hover:border-[#171717]'
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity & Direct Order Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between text-xs text-[#6B665E]">
              <span>Availability</span>
              <span className="font-medium text-[#171717] tabular-nums">
                {product.stock > 0 ? `${product.stock} in stock` : 'Out of Stock'}
              </span>
            </div>

            <div className="flex items-stretch gap-3">
              <div className="inline-flex items-center border border-[#D6CEC0] bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-11 h-12 flex items-center justify-center hover:bg-[#F2EEE7]"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-10 text-center text-sm font-medium tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))}
                  aria-label="Increase quantity"
                  className="w-11 h-12 flex items-center justify-center hover:bg-[#F2EEE7]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => addToCart(product, quantity, selectedSize, selectedColor)}
                className="flex-1 h-12 border border-[#171717] bg-white text-[#171717] text-xs font-semibold uppercase tracking-[0.1em] hover:bg-[#F2EEE7] disabled:border-[#D6CEC0] disabled:text-[#8C857B] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4" />
                {product.stock > 0 ? 'Add to Bag' : 'Out of Stock'}
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label="Toggle wishlist"
                className="w-12 h-12 border border-[#D6CEC0] flex items-center justify-center hover:border-[#171717] transition-colors shrink-0"
              >
                <Heart
                  className={`w-4 h-4 ${isWishlisted ? 'fill-[#B08B45] text-[#B08B45]' : ''}`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => buyNow(product, quantity, selectedSize, selectedColor)}
                className="h-12 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#8A6D32] disabled:bg-[#D6CEC0] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Zap className="w-4 h-4 text-[#C6A25A]" />
                Order Now
              </button>
              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => {
                  setExpressReceipt(null);
                  setExpressOpen((prev) => !prev);
                }}
                className="h-12 border border-[#C6A25A] bg-[#FAF8F5] text-[#171717] text-xs font-semibold uppercase tracking-[0.08em] hover:bg-[#F2EEE7] disabled:opacity-50 transition-colors whitespace-nowrap px-3"
              >
                {expressOpen ? 'Hide Quick Order' : 'Quick 1-Step Order'}
              </button>
            </div>
          </div>

          {/* Inline 1-Step Direct Express Order Panel */}
          {expressOpen && (
            <div className="border border-[#C6A25A] bg-[#FAF8F5] p-5 space-y-4">
              {expressReceipt ? (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[#166534] font-semibold uppercase tracking-[0.12em]">
                      <CheckCircle2 className="w-4 h-4" />
                      Order Confirmed · Full Transparency Receipt
                    </div>
                    <span className="font-mono font-semibold text-[#171717]">
                      {expressReceipt.orderNumber}
                    </span>
                  </div>
                  <div className="bg-white border border-[#E6E0D6] p-3 space-y-1.5 text-[#403D39]">
                    <p>
                      <strong className="text-[#171717]">{expressReceipt.itemName}</strong> ×{' '}
                      {expressReceipt.quantity} — Subtotal: {formatBDT(expressReceipt.subtotal)}
                    </p>
                    <p>
                      Delivery ({expressReceipt.district}):{' '}
                      {expressReceipt.deliveryCharge === 0
                        ? 'Complimentary (৳0)'
                        : formatBDT(expressReceipt.deliveryCharge)}{' '}
                      · Total Payable:{' '}
                      <strong className="text-[#171717]">{formatBDT(expressReceipt.grandTotal)}</strong>
                    </p>
                    <p>
                      Recipient: {expressReceipt.customerName} ({expressReceipt.customerPhone}) ·{' '}
                      {expressReceipt.address}
                    </p>
                    <p className="text-[#736D63]">
                      Payment: {expressReceipt.paymentMethod.toUpperCase()} ({expressReceipt.paymentStatus}) ·
                      Dispatch via verified Bangladesh couriers (24–48h Dhaka / 2–4d Nationwide) with outer-seal inspection.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/track-order?order=${encodeURIComponent(
                            expressReceipt.orderNumber,
                          )}&phone=${encodeURIComponent(expressReceipt.customerPhone)}`,
                        )
                      }
                      className="flex-1 py-2.5 px-3 bg-[#171717] text-white font-medium hover:bg-[#8A6D32]"
                    >
                      Live Track Order →
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const trackingLink = `${
                          typeof window !== 'undefined' ? window.location.origin : ''
                        }/track-order?order=${encodeURIComponent(
                          expressReceipt.orderNumber,
                        )}&phone=${encodeURIComponent(expressReceipt.customerPhone)}`;
                        const msg = `BISVANT Confirmation Receipt\nOrder: ${expressReceipt.orderNumber}\nItem: ${expressReceipt.itemName} x${expressReceipt.quantity}\nTotal: ${formatBDT(expressReceipt.grandTotal)} (${expressReceipt.paymentMethod.toUpperCase()})\nAddress: ${expressReceipt.address}, ${expressReceipt.district}\nLive Tracking: ${trackingLink}`;
                        navigator.clipboard?.writeText(msg);
                        showToast('Confirmation & tracking message copied!');
                      }}
                      className="py-2.5 px-3 bg-white border border-[#171717] text-[#171717] font-medium"
                    >
                      Copy Confirmation Message
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleExpressSubmit} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[#E6E0D6] pb-2">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8A6D32]">
                      Direct Express Order
                    </span>
                    <span className="text-xs font-semibold tabular-nums">
                      Total: {formatBDT(totalEstimate)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={expressName}
                      onChange={(e) => setExpressName(e.target.value)}
                      placeholder="Full Name *"
                      className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs outline-none focus:border-[#171717]"
                    />
                    <input
                      type="tel"
                      required
                      value={expressPhone}
                      onChange={(e) => setExpressPhone(e.target.value)}
                      placeholder="Mobile Number (017...) *"
                      className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs outline-none focus:border-[#171717]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select
                      value={expressDistrict}
                      onChange={(e) => setExpressDistrict(e.target.value)}
                      className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs outline-none"
                    >
                      {BANGLADESH_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                    <select
                      value={expressPayment}
                      onChange={(e) => setExpressPayment(e.target.value)}
                      className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs outline-none"
                    >
                      {enabledPayments.map((pm) => (
                        <option key={pm.id} value={pm.id}>
                          {pm.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={expressGender}
                      onChange={(e) => setExpressGender(e.target.value as 'Female' | 'Male' | 'Unspecified')}
                      className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs outline-none"
                    >
                      <option value="Unspecified">Segment: Unspecified</option>
                      <option value="Female">Women / Female</option>
                      <option value="Male">Men / Male</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    required
                    value={expressAddress}
                    onChange={(e) => setExpressAddress(e.target.value)}
                    placeholder="Full Delivery Address (House, Road, Area) *"
                    className="w-full px-3 py-2 bg-white border border-[#D6CEC0] text-xs outline-none focus:border-[#171717]"
                  />
                  {expressPayment !== 'cod' && (
                    <input
                      type="text"
                      required
                      value={expressTrxId}
                      onChange={(e) => setExpressTrxId(e.target.value)}
                      placeholder={`Enter ${expressPayment.toUpperCase()} TrxID *`}
                      className="w-full px-3 py-2 bg-white border border-[#D6CEC0] text-xs font-mono outline-none focus:border-[#171717]"
                    />
                  )}
                  <button
                    type="submit"
                    disabled={expressSubmitting}
                    className="w-full py-2.5 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.1em] hover:bg-[#8A6D32] transition-colors"
                  >
                    {expressSubmitting
                      ? 'Confirming Order...'
                      : `Confirm Order · ${formatBDT(totalEstimate)}`}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Direct WhatsApp & Messenger Product Inquiry */}
          <div className="pt-4 border-t border-[#F0ECE4] grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={buildWhatsAppUrl(settings.whatsappNumber, whatsappInquiryMsg)}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-4 border border-[#E6E0D6] text-xs font-medium text-[#171717] hover:border-[#171717] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#8A6D32]" />
              Ask on WhatsApp
            </a>
            <a
              href={safeExternalUrl(settings.messengerPageUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-4 border border-[#E6E0D6] text-xs font-medium text-[#171717] hover:border-[#171717] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Send className="w-3.5 h-3.5 text-[#8A6D32]" />
              Ask via Messenger
            </a>
          </div>

          <div className="pt-2 flex items-center gap-2 text-xs text-[#6B665E]">
            <ShieldCheck className="w-4 h-4 text-[#8A6D32] shrink-0" />
            <span>Authenticated quality inspection · Nationwide COD & verified mobile payments</span>
          </div>
        </div>
      </div>

      {/* Sample Photo Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#171717]/90 backdrop-blur-xs flex flex-col items-center justify-center p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="Sample gallery lightbox"
        >
          <div className="w-full max-w-4xl space-y-4">
            <div className="flex items-center justify-between text-white text-xs">
              <span className="font-mono">
                {product.name} · Sample {activeImageIdx + 1} / {galleryImages.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="w-9 h-9 border border-[#3A3834] flex items-center justify-center hover:border-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="relative aspect-[4/3] bg-[#242320] overflow-hidden">
              <SafeImage
                src={galleryImages[activeImageIdx] || galleryImages[0]}
                alt={`${product.name} zoom sample ${activeImageIdx + 1}`}
                className="w-full h-full object-contain"
              />
              {galleryImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveImageIdx((i) => (i - 1 + galleryImages.length) % galleryImages.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/90 text-[#171717] flex items-center justify-center"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveImageIdx((i) => (i + 1) % galleryImages.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-white/90 text-[#171717] flex items-center justify-center"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customer Reviews */}
      <section className="border-t border-[#E6E0D6] pt-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-editorial text-3xl text-[#171717]">Client Impressions</h2>
          <p className="text-sm text-[#525252]">
            Share your experience with sizing, fabric drape, or acoustic craftsmanship.
          </p>

          <form onSubmit={handleReviewSubmit} className="bg-white border border-[#E6E0D6] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#171717]">Rating:</span>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRatingInput(star)}
                  aria-label={`Rate ${star} stars`}
                  className="p-0.5"
                >
                  <Star
                    className={`w-4 h-4 ${
                      star <= ratingInput ? 'fill-[#C6A25A] text-[#C6A25A]' : 'text-[#D6CEC0]'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              required
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="Write your verified review..."
              className="w-full p-3 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
            />
            <button
              type="submit"
              disabled={submittingReview}
              className="px-5 py-2.5 bg-[#171717] text-white text-xs font-medium hover:bg-[#8A6D32] transition-colors"
            >
              {user ? 'Publish Review' : 'Sign In to Review'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {reviews.length === 0 ? (
            <div className="bg-white border border-[#E6E0D6] p-8 text-sm text-[#736D63]">
              No reviews yet for this piece. Be the first verified client to leave feedback.
            </div>
          ) : (
            reviews.map((rev) => (
              <div key={rev.id} className="bg-white border border-[#E6E0D6] p-6 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-[#171717]">{rev.userName}</p>
                  <span className="text-xs text-[#8A6D32] tabular-nums">{rev.rating} / 5</span>
                </div>
                <p className="text-sm text-[#403D39] leading-relaxed">{rev.comment}</p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="border-t border-[#E6E0D6] pt-12 space-y-6">
          <h2 className="font-editorial text-3xl text-[#171717]">You May Also Consider</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
