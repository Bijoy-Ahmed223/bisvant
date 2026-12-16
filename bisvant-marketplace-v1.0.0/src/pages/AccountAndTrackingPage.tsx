import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { CheckCircle2, LogOut, Package, Search, ShieldCheck, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BANGLADESH_DISTRICTS } from '../data/seedCatalog';
import { formatBDT, normalizeTrackingKey } from '../lib/currency';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Order, OrderStatus } from '../types/marketplace';

interface AccountAndTrackingPageProps {
  mode: 'account' | 'orders' | 'track';
}

const TIMELINE_STEPS: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

export const AccountAndTrackingPage: React.FC<AccountAndTrackingPageProps> = ({ mode }) => {
  const {
    user,
    userProfile,
    isAdmin,
    adminRecord,
    setAuthModalOpen,
    resendVerification,
    logout,
    saveUserProfile,
    navigate,
  } = useStore();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultDistrict, setDefaultDistrict] = useState('Dhaka');
  const [defaultCity, setDefaultCity] = useState('');
  const [defaultAddress, setDefaultAddress] = useState('');
  const [defaultPostalCode, setDefaultPostalCode] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Order Tracking Lookup
  const [trackOrderNum, setTrackOrderNum] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [trackedResult, setTrackedResult] = useState<{
    orderNumber: string;
    status: OrderStatus;
    paymentMethod: string;
    paymentStatus: string;
    city: string;
    grandTotal: number;
    trackingNumber?: string;
    statusHistory: Array<{ status: OrderStatus; timestamp: string; note: string }>;
  } | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [searchingTrack, setSearchingTrack] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setFullName(userProfile.fullName || '');
      setPhone(userProfile.phone || '');
      setDefaultDistrict(userProfile.defaultDistrict || 'Dhaka');
      setDefaultCity(userProfile.defaultCity || '');
      setDefaultAddress(userProfile.defaultAddress || '');
      setDefaultPostalCode(userProfile.defaultPostalCode || '');
    }
  }, [userProfile]);

  useEffect(() => {
    if (!user || !user.emailVerified || mode === 'track') return;
    setLoadingOrders(true);
    getDocs(
      query(
        collection(db, 'orders'),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(25),
      ),
    )
      .then((snap) => {
        setMyOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
      })
      .catch((err) => {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      })
      .finally(() => setLoadingOrders(false));
  }, [user, mode]);

  const performTrackLookup = async (orderNumberVal: string, phoneVal: string) => {
    setTrackError(null);
    setTrackedResult(null);
    const key = normalizeTrackingKey(orderNumberVal, phoneVal);
    if (!orderNumberVal.trim() || !phoneVal.trim()) return;
    setSearchingTrack(true);
    try {
      const snap = await getDoc(doc(db, 'order_tracking', key)).catch(() => null);
      if (snap && snap.exists()) {
        setTrackedResult(snap.data() as typeof trackedResult);
        return;
      }
      const expressRes = await fetch(
        `/api/orders/express/track?orderNumber=${encodeURIComponent(
          orderNumberVal.trim(),
        )}&phone=${encodeURIComponent(phoneVal.trim())}`,
      );
      if (expressRes.ok) {
        const expressData = (await expressRes.json()) as typeof trackedResult;
        setTrackedResult(expressData);
        return;
      }
      setTrackError(
        'No matching order found. Confirm both your Order Number (e.g., BSV-2026-123456) and phone number.',
      );
    } catch {
      setTrackError('Unable to retrieve order tracking details.');
    } finally {
      setSearchingTrack(false);
    }
  };

  useEffect(() => {
    if (mode !== 'track' || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qOrder = params.get('order')?.trim() || '';
    const qPhone = params.get('phone')?.trim() || '';
    if (qOrder && qPhone) {
      setTrackOrderNum(qOrder);
      setTrackPhone(qPhone);
      performTrackLookup(qOrder, qPhone);
    }
  }, [mode]);

  const handleTrackLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await performTrackLookup(trackOrderNum, trackPhone);
  };

  if (mode === 'track') {
    const activeIdx = trackedResult ? TIMELINE_STEPS.indexOf(trackedResult.status) : -1;

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-14 space-y-10">
        <div className="space-y-2 border-b border-[#E6E0D6] pb-6">
          <p className="text-xs uppercase tracking-[0.16em] text-[#8A6D32]">BISVANT Logistics</p>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#171717]">Track Your Order</h1>
          <p className="text-sm text-[#525252]">
            Enter your BISVANT Order Number and the mobile phone number used at checkout.
          </p>
        </div>

        <form
          onSubmit={handleTrackLookup}
          className="bg-white border border-[#E6E0D6] p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
        >
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-[#403D39] mb-1">Order Number</label>
            <input
              type="text"
              required
              value={trackOrderNum}
              onChange={(e) => setTrackOrderNum(e.target.value)}
              placeholder="BSV-2026-123456"
              className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm font-mono uppercase outline-none focus:border-[#171717]"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-[#403D39] mb-1">Phone Number</label>
            <input
              type="tel"
              required
              value={trackPhone}
              onChange={(e) => setTrackPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm font-mono outline-none focus:border-[#171717]"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={searchingTrack}
              className="w-full py-2.5 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.1em] hover:bg-[#8A6D32] flex items-center justify-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" />
              Track
            </button>
          </div>
        </form>

        {trackError && (
          <div className="bg-red-50 border border-red-200 p-4 text-xs text-[#B91C1C]">
            {trackError}
          </div>
        )}

        {trackedResult && (
          <div className="bg-white border border-[#E6E0D6] p-6 sm:p-8 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F0ECE4] pb-5">
              <div>
                <p className="text-xs text-[#736D63]">Order Number</p>
                <p className="font-mono text-xl font-semibold text-[#171717]">
                  {trackedResult.orderNumber}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#736D63]">Current Status</p>
                <p className="text-base font-semibold text-[#8A6D32]">{trackedResult.status}</p>
              </div>
            </div>

            {activeIdx >= 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
                {TIMELINE_STEPS.map((step, idx) => {
                  const reached = idx <= activeIdx;
                  return (
                    <div key={step} className="space-y-1.5">
                      <div
                        className={`h-1.5 ${reached ? 'bg-[#C6A25A]' : 'bg-[#EAE5DC]'}`}
                      />
                      <p
                        className={`text-[11px] leading-tight ${
                          reached ? 'font-semibold text-[#171717]' : 'text-[#8C857B]'
                        }`}
                      >
                        {step}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs border-t border-[#F0ECE4] pt-5">
              <div>
                <p className="text-[#736D63]">Destination</p>
                <p className="font-medium text-[#171717] mt-0.5">{trackedResult.city}</p>
              </div>
              <div>
                <p className="text-[#736D63]">Total</p>
                <p className="font-medium text-[#171717] tabular-nums mt-0.5">
                  {formatBDT(trackedResult.grandTotal)}
                </p>
              </div>
              <div>
                <p className="text-[#736D63]">Payment</p>
                <p className="font-medium text-[#171717] mt-0.5 uppercase">
                  {trackedResult.paymentMethod} · {trackedResult.paymentStatus}
                </p>
              </div>
              <div>
                <p className="text-[#736D63]">Courier Tracking</p>
                <p className="font-mono font-medium text-[#171717] mt-0.5">
                  {trackedResult.trackingNumber || 'Pending assignment'}
                </p>
              </div>
            </div>

            <div className="space-y-3 border-t border-[#F0ECE4] pt-5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#736D63]">
                Status History
              </p>
              <div className="space-y-2.5">
                {trackedResult.statusHistory.map((h, i) => (
                  <div key={i} className="flex items-start justify-between gap-4 text-xs">
                    <div>
                      <span className="font-semibold text-[#171717]">{h.status}</span>
                      <span className="text-[#736D63]"> — {h.note}</span>
                    </div>
                    <span className="font-mono text-[#8C857B] shrink-0">
                      {new Date(h.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-8 py-24 text-center space-y-5">
        <h1 className="font-editorial text-4xl text-[#171717]">Customer Account</h1>
        <p className="text-sm text-[#525252]">
          Sign in to manage your delivery address book, view your order history, and sync your
          shopping bag across devices.
        </p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-8 py-3 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.12em]"
        >
          Continue with Google
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await saveUserProfile({
        fullName,
        phone,
        defaultDistrict,
        defaultCity,
        defaultAddress,
        defaultPostalCode,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-12 space-y-12">
      <div className="border-b border-[#E6E0D6] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#8A6D32]">Client Profile</p>
          <h1 className="font-editorial text-4xl text-[#171717] mt-1">
            {userProfile?.fullName || user.displayName || user.email}
          </h1>
          <div className="flex items-center gap-3 text-xs text-[#736D63] mt-1">
            <span>{user.email}</span>
            <span aria-hidden="true">·</span>
            <span>{user.emailVerified ? 'Verified Account' : 'Email Unverified'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!user.emailVerified && (
            <button
              type="button"
              onClick={resendVerification}
              className="px-4 py-2 border border-[#C6A25A] text-xs font-medium text-[#8A6D32]"
            >
              Send Verification Email
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#171717] text-white text-xs font-medium"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#C6A25A]" />
              Open Admin ({adminRecord?.role || 'Owner'})
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#D6CEC0] text-xs font-medium text-[#171717] hover:border-[#171717]"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Address Book & Profile Editor */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-5 bg-white border border-[#E6E0D6] p-6 sm:p-8 space-y-4"
        >
          <h2 className="font-editorial text-2xl text-[#171717]">Saved Address & Preferences</h2>

          <div>
            <label className="block text-xs font-medium text-[#403D39] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#403D39] mb-1">Phone Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#403D39] mb-1">District</label>
              <select
                value={defaultDistrict}
                onChange={(e) => setDefaultDistrict(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#D6CEC0] bg-white text-sm outline-none"
              >
                {BANGLADESH_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#403D39] mb-1">City / Area</label>
              <input
                type="text"
                value={defaultCity}
                onChange={(e) => setDefaultCity(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#403D39] mb-1">Street Address</label>
            <input
              type="text"
              value={defaultAddress}
              onChange={(e) => setDefaultAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#403D39] mb-1">Postal Code</label>
            <input
              type="text"
              value={defaultPostalCode}
              onChange={(e) => setDefaultPostalCode(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile || !user.emailVerified}
            className="w-full py-3 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#8A6D32] disabled:bg-[#C8C2B8]"
          >
            {savingProfile ? 'Saving...' : 'Save Profile & Address'}
          </button>
        </form>

        {/* Order History */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl text-[#171717]">Order History</h2>
            <button
              type="button"
              onClick={() => navigate('/track-order')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A6D32]"
            >
              <Truck className="w-3.5 h-3.5" />
              Public Order Tracker
            </button>
          </div>

          {loadingOrders ? (
            <div className="bg-white border border-[#E6E0D6] p-8 text-sm text-[#736D63]">
              Loading your orders...
            </div>
          ) : myOrders.length === 0 ? (
            <div className="bg-white border border-[#E6E0D6] p-10 text-center space-y-3">
              <Package className="w-8 h-8 text-[#A8A29E] mx-auto stroke-[1.25]" />
              <p className="text-sm text-[#525252]">You have not placed any orders yet.</p>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="px-5 py-2.5 bg-[#171717] text-white text-xs font-medium"
              >
                Explore Catalog
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {myOrders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white border border-[#E6E0D6] p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F0ECE4]">
                    <div>
                      <p className="font-mono text-sm font-semibold text-[#171717]">
                        {order.orderNumber}
                      </p>
                      <p className="text-xs text-[#736D63]">
                        {order.district} · {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold text-[#8A6D32] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {order.status}
                      </p>
                      <p className="text-sm font-semibold tabular-nums">
                        {formatBDT(order.grandTotal)}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1 text-xs text-[#403D39]">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>
                          {item.name} × {item.quantity}
                        </span>
                        <span className="tabular-nums">{formatBDT(item.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                  {order.trackingNumber && (
                    <p className="text-xs font-mono text-[#736D63]">
                      Tracking: {order.trackingNumber}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
