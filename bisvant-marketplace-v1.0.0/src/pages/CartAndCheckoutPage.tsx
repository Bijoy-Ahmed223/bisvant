import React, { useEffect, useState } from 'react';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { SafeImage } from '../components/SafeImage';
import { useStore } from '../context/StoreContext';
import { BANGLADESH_DISTRICTS } from '../data/seedCatalog';
import { buildWhatsAppUrl, formatBDT, normalizeTrackingKey } from '../lib/currency';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CustomerGenderSegment, Order, PaymentMethodId } from '../types/marketplace';

interface CartAndCheckoutPageProps {
  mode: 'cart' | 'checkout';
}

interface ValidatedQuote {
  validated: boolean;
  subtotal: number;
  discountAmount: number;
  couponCode: string | null;
  deliveryCharge: number;
  grandTotal: number;
  items: Array<{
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
  }>;
}

interface GatewayStatusMap {
  bkash?: { configured: boolean; mode: string; requiredEnv: string[] };
  nagad?: { configured: boolean; mode: string; requiredEnv: string[] };
  upay?: { configured: boolean; mode: string; requiredEnv: string[] };
}

export const CartAndCheckoutPage: React.FC<CartAndCheckoutPageProps> = ({ mode }) => {
  const {
    cart,
    products,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    navigate,
    settings,
    user,
    userProfile,
    catalogLoadedFromFirestore,
    setAuthModalOpen,
    resendVerification,
    showToast,
    refreshCatalog,
  } = useStore();

  const [fullName, setFullName] = useState(userProfile?.fullName || user?.displayName || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [email, setEmail] = useState(userProfile?.email || user?.email || '');
  const [customerGender, setCustomerGender] = useState<CustomerGenderSegment>('Unspecified');
  const [address, setAddress] = useState(userProfile?.defaultAddress || '');
  const [district, setDistrict] = useState(userProfile?.defaultDistrict || 'Dhaka');
  const [city, setCity] = useState(userProfile?.defaultCity || 'Dhaka');
  const [postalCode, setPostalCode] = useState(userProfile?.defaultPostalCode || '');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);

  const enabledPayments = settings.paymentMethods.filter((m) => m.enabled);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(
    enabledPayments[0]?.id || 'cod',
  );
  const [paymentReference, setPaymentReference] = useState('');
  const [senderAccount, setSenderAccount] = useState('');

  const [serverQuote, setServerQuote] = useState<ValidatedQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatusMap>({});

  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (userProfile) {
      if (!fullName && userProfile.fullName) setFullName(userProfile.fullName);
      if (!phone && userProfile.phone) setPhone(userProfile.phone);
      if (!email && userProfile.email) setEmail(userProfile.email);
      if (!address && userProfile.defaultAddress) setAddress(userProfile.defaultAddress);
    } else if (user) {
      if (!fullName && user.displayName) setFullName(user.displayName);
      if (!email && user.email) setEmail(user.email);
    }
  }, [user, userProfile]);

  useEffect(() => {
    fetch('/api/payments/gateway-status')
      .then((r) => r.json())
      .then((data) => setGatewayStatus(data))
      .catch(() => null);
  }, []);

  // Re-validate prices, stock, coupon, and delivery fee on the server
  useEffect(() => {
    if (cart.length === 0) {
      setServerQuote(null);
      return;
    }
    const controller = new AbortController();
    fetch('/api/checkout/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        items: cart.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          size: i.size,
          color: i.color,
        })),
        district,
        couponCode: appliedCoupon,
      }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setQuoteError(data.error || 'Unable to validate cart items on server.');
          if (appliedCoupon && String(data.error || '').toLowerCase().includes('coupon')) {
            setCouponError(data.error);
          }
          setServerQuote(null);
          return;
        }
        setQuoteError(null);
        setCouponError(null);
        setServerQuote(data as ValidatedQuote);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setQuoteError('Could not reach server pricing validation.');
        }
      });
    return () => controller.abort();
  }, [cart, district, appliedCoupon]);

  const localSubtotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const hasFreeDeliveryProduct = cart.some(
    (item) => products.find((p) => p.id === item.productId)?.freeDelivery === true,
  );
  const globalFreeDelivery =
    settings.dhakaDeliveryFee === 0 && settings.outsideDhakaDeliveryFee === 0;
  const localDelivery =
    hasFreeDeliveryProduct || globalFreeDelivery || localSubtotal >= settings.freeShippingThreshold
      ? 0
      : district.toLowerCase() === 'dhaka'
        ? settings.dhakaDeliveryFee
        : settings.outsideDhakaDeliveryFee;

  const displaySubtotal = serverQuote?.subtotal ?? localSubtotal;
  const displayDiscount = serverQuote?.discountAmount ?? 0;
  const displayDelivery = serverQuote?.deliveryCharge ?? localDelivery;
  const displayGrandTotal =
    serverQuote?.grandTotal ?? Math.max(0, localSubtotal - displayDiscount) + localDelivery;

  const selectedPaymentConfig =
    enabledPayments.find((m) => m.id === paymentMethod) || enabledPayments[0];

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    setAppliedCoupon(couponInput.trim().toUpperCase());
  };

  const submitExpressOrderFallback = async () => {
    const res = await fetch('/api/orders/express', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: fullName.trim(),
        customerPhone: phone.trim(),
        customerEmail: email.trim(),
        customerGender,
        address: address.trim(),
        district: district.trim(),
        city: city.trim(),
        postalCode: postalCode.trim(),
        deliveryInstructions: deliveryInstructions.trim(),
        paymentMethod,
        paymentReference: paymentReference.trim(),
        couponCode: appliedCoupon,
        items: cart.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          size: i.size,
          color: i.color,
        })),
      }),
    });
    const data = (await res.json()) as Order & { error?: string };
    if (!res.ok || !data.orderNumber) {
      throw new Error(data.error || 'Unable to place express order.');
    }
    clearCart();
    setPlacedOrder(data);
    showToast(`Order ${data.orderNumber} placed.`);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    if (paymentMethod !== 'cod' && !paymentReference.trim()) {
      showToast('Please provide your transaction or reference ID for payment verification.');
      return;
    }

    setSubmitting(true);
    try {
      // Guest Direct Express Checkout OR Starter Catalog not yet synced to Firestore
      if (!user || !user.emailVerified || !catalogLoadedFromFirestore) {
        await submitExpressOrderFallback();
        return;
      }

      // Final authoritative server-side check right before committing Firestore transaction
      const valRes = await fetch('/api/checkout/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            size: i.size,
            color: i.color,
          })),
          district,
          couponCode: appliedCoupon,
        }),
      });
      const valData = (await valRes.json()) as ValidatedQuote & { error?: string };
      if (!valRes.ok || !valData.validated) {
        showToast(valData.error || 'Server stock or price validation failed.');
        return;
      }

      const nowIso = new Date().toISOString();
      const orderNumber = `BSV-${new Date().getFullYear()}-${Math.floor(
        100000 + Math.random() * 900000,
      )}`;
      const orderId = `${orderNumber}-${Date.now()}`.slice(0, 64);
      const trackingKey = normalizeTrackingKey(orderNumber, phone);
      const paymentId = `PAY-${orderNumber}`;

      const initialPaymentStatus =
        paymentMethod === 'cod' ? 'unpaid' : 'pending_verification';

      const orderPayload: Order = {
        orderNumber,
        userId: user.uid,
        customerName: fullName.trim(),
        customerPhone: phone.trim(),
        customerEmail: email.trim(),
        customerGender,
        address: address.trim(),
        district: district.trim(),
        city: city.trim(),
        postalCode: postalCode.trim(),
        deliveryInstructions: deliveryInstructions.trim(),
        items: valData.items,
        subtotal: valData.subtotal,
        discountAmount: valData.discountAmount,
        couponCode: valData.couponCode || '',
        deliveryCharge: valData.deliveryCharge,
        grandTotal: valData.grandTotal,
        paymentMethod,
        paymentStatus: initialPaymentStatus,
        paymentReference: paymentReference.trim(),
        status: 'Pending',
        statusHistory: [
          {
            status: 'Pending',
            timestamp: nowIso,
            note:
              paymentMethod === 'cod'
                ? 'Order placed with Cash on Delivery.'
                : `Order placed with ${paymentMethod.toUpperCase()} reference (${paymentReference.trim()}) awaiting Order Manager verification.`,
          },
        ],
        trackingNumber: '',
        internalNotes: '',
      };

      await runTransaction(db, async (tx) => {
        for (const item of valData.items) {
          const prodRef = doc(db, 'products', item.productId);
          const prodSnap = await tx.get(prodRef);
          if (!prodSnap.exists()) {
            throw new Error(`Product ${item.name} is not yet synced in Firestore.`);
          }
          const currentStock = Number(prodSnap.data().stock ?? 0);
          if (currentStock < item.quantity) {
            throw new Error(`Insufficient stock for ${item.name}. Available: ${currentStock}`);
          }
          tx.update(prodRef, {
            stock: currentStock - item.quantity,
            updatedAt: serverTimestamp(),
          });
        }

        if (valData.couponCode) {
          const couponRef = doc(db, 'coupons', valData.couponCode);
          const couponSnap = await tx.get(couponRef);
          if (couponSnap.exists()) {
            const currentUsed = Number(couponSnap.data().usedCount ?? 0);
            tx.update(couponRef, { usedCount: currentUsed + 1 });
          }
        }

        tx.set(doc(db, 'orders', orderId), {
          ...orderPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'order_tracking', trackingKey), {
          orderNumber,
          status: 'Pending',
          paymentMethod,
          paymentStatus: initialPaymentStatus,
          city: city.trim(),
          grandTotal: valData.grandTotal,
          trackingNumber: '',
          statusHistory: orderPayload.statusHistory,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'payments', paymentId), {
          orderId,
          orderNumber,
          userId: user.uid,
          method: paymentMethod,
          mode: selectedPaymentConfig?.mode || 'sandbox',
          amount: valData.grandTotal,
          currency: 'BDT',
          status: initialPaymentStatus,
          transactionRef: paymentReference.trim(),
          senderAccount: senderAccount.trim(),
          notes:
            paymentMethod === 'cod'
              ? 'Cash on Delivery scheduled.'
              : 'Manual reference submitted; requires Order Manager verification.',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      if (paymentMethod === 'bkash' && gatewayStatus.bkash?.configured) {
        const idToken = await user.getIdToken();
        const bkashRes = await fetch('/api/payments/bkash/create', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ orderNumber, amount: valData.grandTotal }),
        });
        const bkashData = (await bkashRes.json()) as { bkashURL?: string };
        if (bkashData.bkashURL) {
          window.location.assign(bkashData.bkashURL);
          return;
        }
      }

      clearCart();
      await refreshCatalog();
      setPlacedOrder({ ...orderPayload, id: orderId });
      showToast(`Order ${orderNumber} placed.`);
    } catch (error) {
      if (error instanceof Error && error.message.includes('not yet synced in Firestore')) {
        try {
          await submitExpressOrderFallback();
          return;
        } catch (fallbackErr) {
          showToast(fallbackErr instanceof Error ? fallbackErr.message : 'Unable to place order.');
        }
      } else if (
        error instanceof Error &&
        error.message.includes('Missing or insufficient permissions')
      ) {
        handleFirestoreError(error, OperationType.WRITE, 'orders');
      } else {
        showToast(error instanceof Error ? error.message : 'Unable to place order.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (placedOrder) {
    const trackingUrl = `${
      typeof window !== 'undefined' ? window.location.origin : ''
    }/track-order?order=${encodeURIComponent(placedOrder.orderNumber)}&phone=${encodeURIComponent(
      placedOrder.customerPhone,
    )}`;

    const brandTitle = (settings.brandName || 'BISVANT').trim() || 'BISVANT';
    const etaWindow =
      placedOrder.district.toLowerCase() === 'dhaka'
        ? '24–48 Hours (Dhaka Metro Express)'
        : '2–4 Business Days (Nationwide Courier)';

    const transparencyMessage = [
      `✅ ${brandTitle} OFFICIAL ORDER CONFIRMATION & TRANSPARENCY RECEIPT`,
      `Order Number: ${placedOrder.orderNumber}`,
      `Customer: ${placedOrder.customerName} (${placedOrder.customerPhone})`,
      `Delivery Address: ${placedOrder.address}, ${placedOrder.city}, ${placedOrder.district}`,
      `Items Ordered:`,
      ...placedOrder.items.map(
        (i) =>
          `  • ${i.name} (${i.sku}) × ${i.quantity} = ${formatBDT(i.lineTotal)}`,
      ),
      `Subtotal: ${formatBDT(placedOrder.subtotal)}`,
      placedOrder.discountAmount > 0
        ? `Discount (${placedOrder.couponCode}): -${formatBDT(placedOrder.discountAmount)}`
        : null,
      `Delivery Fee (${placedOrder.district}): ${
        placedOrder.deliveryCharge === 0 ? 'Complimentary (৳0)' : formatBDT(placedOrder.deliveryCharge)
      }`,
      `Authoritative Grand Total: ${formatBDT(placedOrder.grandTotal)}`,
      `Payment Channel: ${placedOrder.paymentMethod.toUpperCase()} · Status: ${placedOrder.paymentStatus}${
        placedOrder.paymentReference ? ` (Ref: ${placedOrder.paymentReference})` : ''
      }`,
      `Dispatch & Courier Partners: Pathao / Steadfast / Carrybee / RedX (${etaWindow})`,
      `7-Day Quality & Outer-Seal Inspection Guarantee included.`,
      `Live Order Tracking Link: ${trackingUrl}`,
    ]
      .filter(Boolean)
      .join('\n');

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-16">
        <div className="bg-white border border-[#E6E0D6] p-8 sm:p-12 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-[#166534]">
              <CheckCircle2 className="w-6 h-6" />
              <span className="text-xs font-semibold uppercase tracking-[0.16em]">
                Order Confirmed · Transparent Receipt Issued
              </span>
            </div>
            <span className="font-mono text-xs bg-[#FAF8F5] border border-[#E6E0D6] px-3 py-1 text-[#171717]">
              {placedOrder.orderNumber}
            </span>
          </div>

          <div className="space-y-2 border-b border-[#F0ECE4] pb-6">
            <h1 className="font-editorial text-4xl text-[#171717]">
              Thank you, {placedOrder.customerName}
            </h1>
            <p className="text-sm text-[#525252] leading-relaxed">
              Your order <strong className="font-mono text-[#171717]">{placedOrder.orderNumber}</strong>{' '}
              is officially confirmed. Below is your complete, transparent cost, courier dispatch,
              and live tracking record for phone{' '}
              <span className="font-mono text-[#171717]">{placedOrder.customerPhone}</span>.
            </p>
            {placedOrder.paymentStatus === 'pending_verification' && (
              <p className="text-xs text-[#8A6D32] bg-[#FAF8F5] border border-[#E6E0D6] p-3 mt-3">
                Payment Verification Pending: Manual reference ({placedOrder.paymentReference}) is
                verified by our Order Manager before courier dispatch begins.
              </p>
            )}
          </div>

          {/* Delivery & Logistics Transparency Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#FAF8F5] border border-[#E6E0D6] p-4 text-xs">
            <div>
              <p className="text-[#736D63]">Recipient &amp; Phone</p>
              <p className="font-semibold text-[#171717] mt-0.5">{placedOrder.customerName}</p>
              <p className="font-mono text-[#525252]">{placedOrder.customerPhone}</p>
            </div>
            <div>
              <p className="text-[#736D63]">Delivery Destination</p>
              <p className="font-medium text-[#171717] mt-0.5">
                {placedOrder.address}, {placedOrder.city}
              </p>
              <p className="text-[#525252]">District: {placedOrder.district}</p>
            </div>
            <div>
              <p className="text-[#736D63]">Estimated Courier Delivery</p>
              <p className="font-semibold text-[#8A6D32] mt-0.5">{etaWindow}</p>
              <p className="text-[#525252]">Via Verified BD Couriers</p>
            </div>
          </div>

          {/* Transparent Cost Breakdown */}
          <div className="space-y-3 text-sm">
            {placedOrder.items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between">
                <span className="text-[#403D39]">
                  {item.name}{' '}
                  <span className="text-xs text-[#736D63]">
                    ({item.sku} · {formatBDT(item.unitPrice)} × {item.quantity})
                  </span>
                </span>
                <span className="font-medium tabular-nums">{formatBDT(item.lineTotal)}</span>
              </div>
            ))}
            <div className="border-t border-[#F0ECE4] pt-3 flex items-center justify-between text-xs text-[#6B665E]">
              <span>Payment Method &amp; Status</span>
              <span className="uppercase font-medium text-[#171717]">
                {placedOrder.paymentMethod} · {placedOrder.paymentStatus}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#6B665E]">
              <span>Delivery ({placedOrder.district})</span>
              <span className="tabular-nums">
                {placedOrder.deliveryCharge === 0
                  ? 'Complimentary'
                  : formatBDT(placedOrder.deliveryCharge)}
              </span>
            </div>
            {placedOrder.discountAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-[#166534]">
                <span>Discount ({placedOrder.couponCode})</span>
                <span className="tabular-nums">-{formatBDT(placedOrder.discountAmount)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-base font-semibold pt-2 border-t border-[#E6E0D6]">
              <span>Authoritative Grand Total</span>
              <span className="tabular-nums">{formatBDT(placedOrder.grandTotal)}</span>
            </div>
          </div>

          {/* Official Confirmation & Tracking Copy Box */}
          <div className="border border-[#C6A25A] bg-[#FAF8F5] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8A6D32]">
                Customer Confirmation &amp; Tracking Message
              </p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(transparencyMessage);
                  showToast('Full confirmation & tracking message copied!');
                }}
                className="px-3 py-1 bg-white border border-[#171717] text-[11px] font-medium text-[#171717] hover:bg-[#171717] hover:text-white transition-colors"
              >
                Copy Confirmation Message
              </button>
            </div>
            <pre className="text-[11px] font-mono text-[#403D39] whitespace-pre-wrap leading-relaxed">
              {transparencyMessage}
            </pre>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() =>
                navigate(
                  `/track-order?order=${encodeURIComponent(
                    placedOrder.orderNumber,
                  )}&phone=${encodeURIComponent(placedOrder.customerPhone)}`,
                )
              }
              className="px-6 py-3 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#8A6D32] transition-colors"
            >
              Open Live Order Tracker →
            </button>
            <a
              href={buildWhatsAppUrl(settings.whatsappNumber, transparencyMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 border border-[#171717] text-xs font-medium text-[#171717] hover:bg-[#F2EEE7]"
            >
              <MessageCircle className="w-4 h-4 text-[#8A6D32]" />
              Save / Send Receipt via WhatsApp
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-8 py-24 text-center space-y-5">
        <h1 className="font-editorial text-4xl text-[#171717]">Your Shopping Bag is Empty</h1>
        <p className="text-sm text-[#736D63]">
          Add curated apparel, electronics, or accessories to proceed to checkout.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-8 py-3 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.12em]"
        >
          Explore Collection
        </button>
      </div>
    );
  }

  const guestWhatsAppOrderText = `Hello BISVANT, I would like to order:\n${cart
    .map((i) => `- ${i.name} (${i.sku}) x${i.quantity} = ${formatBDT(i.price * i.quantity)}`)
    .join('\n')}\nEstimated Total: ${formatBDT(displayGrandTotal)}\nName: ${fullName}\nPhone: ${phone}\nAddress: ${address}, ${city}, ${district}`;

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-12 space-y-10">
      <div className="border-b border-[#E6E0D6] pb-6 flex items-baseline justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#8A6D32]">BISVANT Bag</p>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#171717] mt-1">
            {mode === 'cart' ? 'Shopping Bag' : 'Secure Checkout'}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => navigate(mode === 'cart' ? '/checkout' : '/cart')}
          className="text-xs font-medium text-[#8A6D32] hover:underline"
        >
          {mode === 'cart' ? 'Proceed to Checkout →' : '← Edit Shopping Bag'}
        </button>
      </div>

      {quoteError && (
        <div className="bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Server Catalog Validation Notice</p>
            <p className="mt-0.5">{quoteError}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Column: Cart Items (in cart mode) or Checkout Form (in checkout mode) */}
        <div className="lg:col-span-7 space-y-6">
          {mode === 'cart' ? (
            <div className="bg-white border border-[#E6E0D6] divide-y divide-[#F0ECE4]">
              {cart.map((item) => (
                <div
                  key={`${item.productId}-${item.size || ''}-${item.color || ''}`}
                  className="p-6 flex flex-col sm:flex-row gap-5"
                >
                  <div className="w-28 h-24 bg-[#F2EEE7] shrink-0 overflow-hidden border border-[#E6E0D6]">
                    <SafeImage src={item.image} alt={item.name} />
                  </div>
                  <div className="flex-1 flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <button
                          type="button"
                          onClick={() => navigate(`/product/${item.slug}`)}
                          className="text-base font-semibold text-[#171717] hover:text-[#8A6D32]"
                        >
                          {item.name}
                        </button>
                        <p className="text-xs text-[#736D63] mt-1">
                          {[item.sku, item.size, item.color].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId, item.size, item.color)}
                        className="text-[#8C857B] hover:text-[#B91C1C]"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#D6CEC0]">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(
                              item.productId,
                              item.size,
                              item.color,
                              item.quantity - 1,
                            )
                          }
                          className="w-9 h-9 flex items-center justify-center hover:bg-[#F2EEE7]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-9 text-center text-xs font-medium tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(
                              item.productId,
                              item.size,
                              item.color,
                              item.quantity + 1,
                            )
                          }
                          className="w-9 h-9 flex items-center justify-center hover:bg-[#F2EEE7]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="text-base font-semibold tabular-nums">
                        {formatBDT(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-8">
              {/* Express Guest Checkout Notice + Optional Account Sign-In */}
              {(!user || !user.emailVerified) && (
                <div className="bg-white border border-[#C6A25A] p-6 space-y-3">
                  <p className="text-xs uppercase tracking-[0.14em] text-[#8A6D32] font-semibold">
                    Express Direct Order Active
                  </p>
                  <p className="text-sm text-[#403D39]">
                    {!user
                      ? 'You can order directly below without creating an account, or optionally sign in to save order history to your BISVANT profile.'
                      : 'You can place an express order right away, or verify your email to sync this order to your profile.'}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {!user ? (
                      <button
                        type="button"
                        onClick={() => setAuthModalOpen(true)}
                        className="px-5 py-2.5 border border-[#171717] text-[#171717] text-xs font-medium hover:bg-[#F2EEE7]"
                      >
                        Optional: Continue with Google
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={resendVerification}
                        className="px-5 py-2.5 border border-[#171717] text-[#171717] text-xs font-medium hover:bg-[#F2EEE7]"
                      >
                        Resend Verification Email
                      </button>
                    )}
                    <a
                      href={buildWhatsAppUrl(settings.whatsappNumber, guestWhatsAppOrderText)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 border border-[#D6CEC0] text-xs font-medium text-[#171717]"
                    >
                      <MessageCircle className="w-4 h-4 text-[#8A6D32]" />
                      Order via WhatsApp Concierge
                    </a>
                  </div>
                </div>
              )}

              {/* Shipping Details */}
              <div className="bg-white border border-[#E6E0D6] p-6 sm:p-8 space-y-5">
                <h2 className="font-editorial text-2xl text-[#171717]">
                  01. Delivery Information
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#403D39] mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nadia Karim"
                      className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#403D39] mb-1">
                      Mobile Number (Bangladesh) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#403D39] mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="client@example.com"
                      className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#403D39] mb-1">
                      District *
                    </label>
                    <select
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-[#D6CEC0] bg-white text-sm outline-none focus:border-[#171717]"
                    >
                      {BANGLADESH_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#403D39] mb-1">
                      City / Area *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Banani, Gulshan, Dhanmondi..."
                      className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#403D39] mb-1">
                      Postal Code
                    </label>
                    <input
                      type="text"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="1213"
                      className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#403D39] mb-1">
                    Full Street Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House, Road, Block, Apartment"
                    className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#403D39] mb-1">
                      Recipient Segment (For Tailoring & Sizing Analytics)
                    </label>
                    <select
                      value={customerGender}
                      onChange={(e) => setCustomerGender(e.target.value as CustomerGenderSegment)}
                      className="w-full px-3.5 py-2.5 border border-[#D6CEC0] bg-white text-sm outline-none focus:border-[#171717]"
                    >
                      <option value="Unspecified">Prefer not to say</option>
                      <option value="Female">Women / Female</option>
                      <option value="Male">Men / Male</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#403D39] mb-1">
                      Delivery Instructions (Optional)
                    </label>
                    <input
                      type="text"
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                      placeholder="Preferred courier window or gate notes"
                      className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
                    />
                  </div>
                </div>
              </div>

              {/* Payment Method */}
              <div className="bg-white border border-[#E6E0D6] p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-editorial text-2xl text-[#171717]">02. Payment Method</h2>
                  <CreditCard className="w-5 h-5 text-[#8A6D32]" />
                </div>

                <div className="space-y-3">
                  {enabledPayments.map((method) => {
                    const active = paymentMethod === method.id;
                    const gwState =
                      method.id === 'bkash'
                        ? gatewayStatus.bkash
                        : method.id === 'nagad'
                          ? gatewayStatus.nagad
                          : method.id === 'upay'
                            ? gatewayStatus.upay
                            : null;

                    return (
                      <label
                        key={method.id}
                        className={`block border p-4 cursor-pointer transition-colors ${
                          active ? 'border-[#171717] bg-[#FAF8F5]' : 'border-[#E6E0D6]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="paymentMethod"
                              checked={active}
                              onChange={() => setPaymentMethod(method.id)}
                              className="accent-[#171717]"
                            />
                            <span className="text-sm font-medium text-[#171717]">
                              {method.label}
                            </span>
                          </div>
                          {gwState && (
                            <span className="text-[11px] text-[#736D63]">
                              {gwState.configured
                                ? `Official API (${gwState.mode})`
                                : 'Manual TrxID Verification'}
                            </span>
                          )}
                        </div>

                        {active && (
                          <div className="mt-3 pl-6 space-y-3 text-xs text-[#525252]">
                            <p>{method.instructions}</p>
                            {method.merchantAccount && (
                              <p className="font-medium text-[#171717]">
                                Account / Channel: {method.merchantAccount}
                              </p>
                            )}
                            {method.id !== 'cod' && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                <input
                                  type="text"
                                  required
                                  value={senderAccount}
                                  onChange={(e) => setSenderAccount(e.target.value)}
                                  placeholder="Sender Mobile / Bank Account"
                                  className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs outline-none focus:border-[#171717]"
                                />
                                <input
                                  type="text"
                                  required
                                  value={paymentReference}
                                  onChange={(e) => setPaymentReference(e.target.value)}
                                  placeholder="Transaction ID (TrxID / Reference)"
                                  className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs outline-none focus:border-[#171717]"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Right Column: Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-[#E6E0D6] p-6 sm:p-8 space-y-6 lg:sticky lg:top-24">
          <h2 className="font-editorial text-2xl text-[#171717] pb-4 border-b border-[#F0ECE4]">
            Order Summary
          </h2>

          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div
                key={`${item.productId}-${item.size || ''}-${item.color || ''}`}
                className="flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#171717] truncate">{item.name}</p>
                  <p className="text-[#736D63]">
                    Qty {item.quantity}
                    {item.size ? ` · ${item.size}` : ''}
                  </p>
                </div>
                <span className="font-medium tabular-nums shrink-0">
                  {formatBDT(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          {/* Coupon Form */}
          <form onSubmit={handleApplyCoupon} className="pt-4 border-t border-[#F0ECE4] space-y-2">
            <label className="block text-xs font-medium text-[#403D39]">Coupon Code</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="WELCOME10"
                className="flex-1 px-3 py-2 border border-[#D6CEC0] text-xs uppercase outline-none focus:border-[#171717]"
              />
              <button
                type="submit"
                className="px-4 py-2 border border-[#171717] text-xs font-medium hover:bg-[#171717] hover:text-white transition-colors"
              >
                Apply
              </button>
            </div>
            {couponError && <p className="text-xs text-[#B91C1C]">{couponError}</p>}
            {serverQuote?.couponCode && (
              <p className="text-xs text-[#166534]">
                Applied {serverQuote.couponCode} (-{formatBDT(serverQuote.discountAmount)})
              </p>
            )}
          </form>

          {/* Totals */}
          <div className="space-y-2.5 pt-4 border-t border-[#F0ECE4] text-sm">
            <div className="flex justify-between text-[#525252]">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatBDT(displaySubtotal)}</span>
            </div>
            {displayDiscount > 0 && (
              <div className="flex justify-between text-[#166534]">
                <span>Coupon Discount</span>
                <span className="tabular-nums">-{formatBDT(displayDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#525252]">
              <span>Delivery ({district})</span>
              <span className="tabular-nums">
                {displayDelivery === 0 ? 'Complimentary' : formatBDT(displayDelivery)}
              </span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#171717] pt-3 border-t border-[#E6E0D6]">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatBDT(displayGrandTotal)}</span>
            </div>
          </div>

          {mode === 'cart' ? (
            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="w-full py-3.5 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#8A6D32] transition-colors"
            >
              Continue to Checkout
            </button>
          ) : (
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || Boolean(quoteError)}
              className="w-full py-3.5 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#8A6D32] disabled:bg-[#C8C2B8] transition-colors"
            >
              {submitting ? 'Validating & Placing Order...' : 'Confirm & Place Order'}
            </button>
          )}

          <div className="flex items-center gap-2 text-xs text-[#736D63]">
            <ShieldCheck className="w-4 h-4 text-[#8A6D32] shrink-0" />
            <span>Prices, coupons, and stock levels are verified server-side.</span>
          </div>
        </aside>
      </div>
    </div>
  );
};
