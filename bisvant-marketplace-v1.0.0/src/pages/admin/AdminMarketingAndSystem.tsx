import React, { useEffect, useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { Check, Download, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import {
  DEFAULT_DELIVERY_PARTNERS,
  DEFAULT_HEADER_LINKS,
  DEFAULT_SOCIAL_LINKS,
  INITIAL_ROLES,
  parseSiteContent,
} from '../../data/seedCatalog';
import { createDeletedBackup, logAdminAction } from '../../lib/audit';
import { formatBDT, optimizeImageToWebP, slugify } from '../../lib/currency';
import { auth, db, handleFirestoreError, OperationType, storage } from '../../lib/firebase';
import {
  AdminRole,
  AdminUser,
  Advertisement,
  AuditLog,
  Banner,
  Category,
  Coupon,
  DeletedBackup,
  DeletePermissionRequest,
  DeliveryPartnerConfig,
  HeaderNavLink,
  PaymentMethodConfig,
  PaymentRecord,
  Product,
  RoleDefinition,
  SiteContentConfig,
  SocialLinkItem,
  SourceRelease,
  StoreSettings,
} from '../../types/marketplace';

interface PaymentsAdminProps {
  payments: PaymentRecord[];
  settings: StoreSettings;
  actorRole: string;
  isHeadAdmin: boolean;
  onRequestDelete: (req: DeletePermissionRequest) => void;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}

export const AdminPaymentsView: React.FC<PaymentsAdminProps> = ({
  payments,
  settings,
  actorRole,
  isHeadAdmin,
  onRequestDelete,
  onRefresh,
  showToast,
}) => {
  const [methods, setMethods] = useState<PaymentMethodConfig[]>(settings.paymentMethods);
  const [gatewayStatus, setGatewayStatus] = useState<Record<string, { configured: boolean; mode: string; requiredEnv: string[] }>>({});

  // Add new payment method state (Head Admin only)
  const [newLabel, setNewLabel] = useState('');
  const [newId, setNewId] = useState('');
  const [newMode, setNewMode] = useState<'sandbox' | 'production'>('production');
  const [newAccount, setNewAccount] = useState('');
  const [newInstructions, setNewInstructions] = useState('');
  const [newLogoUrl, setNewLogoUrl] = useState('');

  useEffect(() => {
    setMethods(settings.paymentMethods);
  }, [settings]);

  useEffect(() => {
    fetch('/api/payments/gateway-status')
      .then((r) => r.json())
      .then((d) => setGatewayStatus(d))
      .catch(() => null);
  }, []);

  const handleVerifyPayment = async (
    p: PaymentRecord,
    newStatus: 'verified' | 'failed' | 'refunded',
  ) => {
    if (!p.id) return;
    const orderPayStatus = newStatus === 'verified' ? 'paid' : newStatus;
    try {
      await updateDoc(doc(db, 'payments', p.id), {
        status: newStatus,
        verifiedBy: auth.currentUser?.email || actorRole,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'orders', p.orderId), {
        paymentStatus: orderPayStatus,
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(
        actorRole,
        'VERIFY_PAYMENT',
        'payments',
        p.id,
        `Marked ${p.orderNumber} (${p.method}) as ${newStatus}`,
      );
      await onRefresh();
      showToast(`Payment ${p.orderNumber} marked ${newStatus}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payments/${p.id}`);
    }
  };

  const persistPaymentMethods = async (nextMethods: PaymentMethodConfig[], detailMsg: string) => {
    await setDoc(
      doc(db, 'settings', 'storefront'),
      {
        ...settings,
        paymentMethods: nextMethods,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    await logAdminAction(
      actorRole,
      'UPDATE_PAYMENT_SETTINGS',
      'settings',
      'storefront',
      detailMsg,
    );
    await onRefresh();
  };

  const handleSavePaymentConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHeadAdmin) {
      showToast('Only the Head Admin can modify payment gateway configurations.');
      return;
    }
    try {
      await persistPaymentMethods(methods, 'Updated payment gateway methods and instructions.');
      showToast('Payment gateway configurations saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/storefront');
    }
  };

  const handleAddPaymentOption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHeadAdmin) return;
    const cleanId = (newId.trim() || slugify(newLabel))
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .slice(0, 40);
    if (cleanId.length < 2 || !newLabel.trim()) {
      showToast('Enter a valid payment method label and ID slug.');
      return;
    }
    if (methods.some((m) => m.id === cleanId)) {
      showToast(`Payment method ID "${cleanId}" already exists.`);
      return;
    }
    if (methods.length >= 20) {
      showToast('Maximum 20 payment options reached.');
      return;
    }
    const created: PaymentMethodConfig = {
      id: cleanId,
      label: newLabel.trim(),
      enabled: true,
      mode: newMode,
      merchantAccount: newAccount.trim() || 'Merchant Account',
      instructions:
        newInstructions.trim() ||
        `Submit your ${newLabel.trim()} payment reference / TrxID for verification.`,
      logoUrl: newLogoUrl.trim() || undefined,
    };
    const nextMethods = [...methods, created];
    setMethods(nextMethods);
    try {
      await persistPaymentMethods(nextMethods, `Added new payment method: ${created.label} (${created.id})`);
      setNewLabel('');
      setNewId('');
      setNewAccount('');
      setNewInstructions('');
      setNewLogoUrl('');
      showToast(`Payment option "${created.label}" added and enabled at checkout & footer.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/storefront');
    }
  };

  const handleRemovePaymentOption = (target: PaymentMethodConfig) => {
    if (!isHeadAdmin) {
      showToast('Only the Head Admin can remove payment methods.');
      return;
    }
    if (target.id === 'cod') {
      showToast('Cash on Delivery (COD) can be disabled, but should not be deleted.');
      return;
    }
    onRequestDelete({
      title: 'Remove Payment Option',
      targetType: 'Payment Channel',
      targetLabel: `${target.label} (${target.id})`,
      details: 'Customers will no longer see this payment option during checkout.',
      onConfirm: async () => {
        await createDeletedBackup({
          entityType: 'paymentMethod',
          sourceCollection: 'settings',
          sourceId: target.id,
          label: `${target.label} (${target.id})`,
          details: `Payment gateway ${target.mode}`,
          payload: target,
        });
        const nextMethods = methods.filter((m) => m.id !== target.id);
        setMethods(nextMethods);
        await persistPaymentMethods(nextMethods, `Removed payment method: ${target.label} (backed up)`);
        showToast(`Payment option "${target.label}" removed & saved to Backup & Restore.`);
      },
    });
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-editorial text-3xl text-[#171717]">
          {isHeadAdmin ? 'Payments & Gateway Configuration' : 'Payment Transaction Verification'}
        </h2>
        <p className="text-xs text-[#736D63]">
          {isHeadAdmin
            ? 'Verify customer transactions, configure COD/bKash/Nagad/Upay, and add new custom payment methods.'
            : 'Order Manager Access: Verify incoming transaction IDs and mark order payment status.'}
        </p>
      </div>

      {/* Server Merchant API Credential Status (Head Admin only) */}
      {isHeadAdmin && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['bkash', 'nagad', 'upay'] as const).map((gw) => {
            const info = gatewayStatus[gw];
            return (
              <div key={gw} className="bg-white border border-[#E6E0D6] p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold uppercase text-[#171717]">{gw} API</span>
                  <span
                    className={`text-xs font-medium ${
                      info?.configured ? 'text-[#166534]' : 'text-[#8A6D32]'
                    }`}
                  >
                    {info?.configured ? `Active (${info.mode})` : 'Credentials Needed'}
                  </span>
                </div>
                <p className="text-[11px] text-[#736D63]">
                  Server Env: {info?.requiredEnv?.join(', ') || 'Configured via .env'}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Payment Verification Ledger */}
      <div className="bg-white border border-[#E6E0D6] overflow-x-auto">
        <div className="p-4 border-b border-[#E6E0D6] bg-[#FAF8F5]">
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#403D39]">
            Transaction Verification Ledger
          </h3>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E6E0D6] text-[#6B665E]">
              <th className="py-3 px-4 font-medium">Order #</th>
              <th className="py-3 px-4 font-medium">Method / Mode</th>
              <th className="py-3 px-4 font-medium">TrxID / Account</th>
              <th className="py-3 px-4 font-medium text-right">Amount</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium text-right">Verify</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE4]">
            {payments.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[#736D63]">
                  No payment records yet.
                </td>
              </tr>
            ) : (
              payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-mono font-medium">{p.orderNumber}</td>
                  <td className="py-3 px-4 uppercase">
                    {p.method} · {p.mode}
                  </td>
                  <td className="py-3 px-4 font-mono text-[#525252]">
                    {p.transactionRef || '—'} {p.senderAccount ? `(${p.senderAccount})` : ''}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums">{formatBDT(p.amount)}</td>
                  <td className="py-3 px-4 font-medium">{p.status}</td>
                  <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleVerifyPayment(p, 'verified')}
                      className="text-[#166534] hover:underline font-medium"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyPayment(p, 'failed')}
                      className="text-[#B91C1C] hover:underline"
                    >
                      Fail
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyPayment(p, 'refunded')}
                      className="text-[#736D63] hover:underline"
                    >
                      Refund
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add & Configure Payment Methods (Head Admin Only) */}
      {isHeadAdmin && (
        <>
          <form
            onSubmit={handleAddPaymentOption}
            className="bg-white border border-[#C6A25A] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#F0ECE4] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#171717]">
                  + Add New Payment Option
                </h3>
                <p className="text-xs text-[#736D63]">
                  Add Rocket, SSLCommerz, Card/Visa, CellFin, Pathao Pay, or any custom wallet for checkout.
                </p>
              </div>
              <span className="text-xs font-mono text-[#8A6D32]">{methods.length}/20 channels</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-medium mb-1">Display Name *</label>
                <input
                  type="text"
                  required
                  value={newLabel}
                  onChange={(e) => {
                    setNewLabel(e.target.value);
                    if (!newId) {
                      // Leave slug auto-generated unless user overrides
                    }
                  }}
                  placeholder="Rocket Merchant"
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Gateway ID Slug (Optional)</label>
                <input
                  type="text"
                  value={newId}
                  onChange={(e) => setNewId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '_'))}
                  placeholder={slugify(newLabel || 'rocket').replace(/-/g, '_')}
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Mode</label>
                <select
                  value={newMode}
                  onChange={(e) => setNewMode(e.target.value as 'sandbox' | 'production')}
                  className="w-full px-3 py-2 border border-[#D6CEC0] bg-white text-xs"
                >
                  <option value="production">Production</option>
                  <option value="sandbox">Sandbox</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Merchant / Wallet Number</label>
                <input
                  type="text"
                  value={newAccount}
                  onChange={(e) => setNewAccount(e.target.value)}
                  placeholder="017XXXXXXXX9"
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={newInstructions}
                onChange={(e) => setNewInstructions(e.target.value)}
                placeholder="Checkout instructions shown to customer"
                className="px-3 py-2 border border-[#D6CEC0] text-xs"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newLogoUrl}
                  onChange={(e) => setNewLogoUrl(e.target.value)}
                  placeholder="Footer/Badge Logo URL (optional)"
                  className="flex-1 px-3 py-2 border border-[#D6CEC0] text-xs"
                />
                <label className="inline-flex items-center gap-1 px-2.5 py-2 border border-[#D6CEC0] text-[11px] cursor-pointer whitespace-nowrap">
                  <Upload className="w-3 h-3" />
                  Logo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const optimized = await optimizeImageToWebP(file, 240);
                        const storageRef = ref(storage, `payments/logo-${Date.now()}.webp`);
                        await uploadBytes(storageRef, optimized, { contentType: 'image/webp' });
                        const url = await getDownloadURL(storageRef);
                        setNewLogoUrl(url);
                        showToast('Payment logo uploaded.');
                      } catch {
                        showToast('Upload unavailable; paste logo URL.');
                      }
                    }}
                  />
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 bg-[#171717] text-white text-xs font-medium hover:bg-[#8A6D32] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Payment Option
              </button>
            </div>
          </form>

          <form
            onSubmit={handleSavePaymentConfig}
            className="bg-white border border-[#E6E0D6] p-6 space-y-5"
          >
            <h3 className="text-base font-semibold text-[#171717]">
              Checkout &amp; Footer Payment Methods, Instructions &amp; Logos
            </h3>
            <div className="space-y-4">
              {methods.map((m, idx) => (
                <div key={m.id} className="border border-[#E6E0D6] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-sm font-semibold">
                      <input
                        type="checkbox"
                        checked={m.enabled}
                        onChange={(e) => {
                          const next = [...methods];
                          next[idx] = { ...m, enabled: e.target.checked };
                          setMethods(next);
                        }}
                      />
                      {m.logoUrl && (
                        <img
                          src={m.logoUrl}
                          alt={m.label}
                          className="h-5 max-w-[60px] object-contain border border-[#E6E0D6] bg-white px-1"
                        />
                      )}
                      {m.label}
                      <span className="text-[11px] font-mono font-normal text-[#736D63]">
                        ({m.id})
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={m.mode}
                        onChange={(e) => {
                          const next = [...methods];
                          next[idx] = { ...m, mode: e.target.value as 'sandbox' | 'production' };
                          setMethods(next);
                        }}
                        className="px-2.5 py-1 border border-[#D6CEC0] text-xs bg-white"
                      >
                        <option value="sandbox">Sandbox Mode</option>
                        <option value="production">Production Mode</option>
                      </select>
                      {m.id !== 'cod' && (
                        <button
                          type="button"
                          onClick={() => handleRemovePaymentOption(m)}
                          className="px-2.5 py-1 border border-red-200 text-[11px] text-[#B91C1C] hover:bg-red-50"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={m.merchantAccount}
                      onChange={(e) => {
                        const next = [...methods];
                        next[idx] = { ...m, merchantAccount: e.target.value };
                        setMethods(next);
                      }}
                      placeholder="Merchant Account Label"
                      className="px-3 py-2 border border-[#D6CEC0] text-xs"
                    />
                    <input
                      type="text"
                      value={m.instructions}
                      onChange={(e) => {
                        const next = [...methods];
                        next[idx] = { ...m, instructions: e.target.value };
                        setMethods(next);
                      }}
                      placeholder="Customer Instructions"
                      className="px-3 py-2 border border-[#D6CEC0] text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={m.logoUrl || ''}
                        onChange={(e) => {
                          const next = [...methods];
                          next[idx] = { ...m, logoUrl: e.target.value };
                          setMethods(next);
                        }}
                        placeholder="Payment Logo URL (120×40 px)"
                        className="flex-1 px-3 py-2 border border-[#D6CEC0] text-xs"
                      />
                      <label className="inline-flex items-center gap-1 px-2.5 py-2 border border-[#D6CEC0] text-[11px] cursor-pointer whitespace-nowrap">
                        <Upload className="w-3 h-3" />
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const optimized = await optimizeImageToWebP(file, 240);
                              const storageRef = ref(storage, `payments/${m.id}-${Date.now()}.webp`);
                              await uploadBytes(storageRef, optimized, { contentType: 'image/webp' });
                              const url = await getDownloadURL(storageRef);
                              const next = [...methods];
                              next[idx] = { ...m, logoUrl: url };
                              setMethods(next);
                              showToast(`Logo uploaded for ${m.label}.`);
                            } catch {
                              showToast('Upload unavailable; paste logo URL.');
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <button type="submit" className="px-6 py-2.5 bg-[#171717] text-white text-xs font-medium">
              Save Payment Methods
            </button>
          </form>
        </>
      )}
    </div>
  );
};

export const AdminCouponsView: React.FC<{
  coupons: Coupon[];
  categories: Category[];
  products: Product[];
  actorRole: string;
  isHeadAdmin: boolean;
  onRequestDelete: (req: DeletePermissionRequest) => void;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}> = ({ coupons, categories, products, actorRole, isHeadAdmin, onRequestDelete, onRefresh, showToast }) => {
  const [code, setCode] = useState('');
  const [type, setType] = useState<'percentage' | 'fixed'>('percentage');
  const [value, setValue] = useState(10);
  const [minPurchase, setMinPurchase] = useState(2000);
  const [maxDiscount, setMaxDiscount] = useState(3000);
  const [expiresAt, setExpiresAt] = useState('2027-12-31');
  const [usageLimit, setUsageLimit] = useState(100);
  const [firstOrderOnly, setFirstOrderOnly] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [productId, setProductId] = useState('');

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleanCode) return;
    try {
      await setDoc(doc(db, 'coupons', cleanCode), {
        code: cleanCode,
        type,
        value: Number(value),
        minPurchase: Number(minPurchase),
        maxDiscount: Number(maxDiscount),
        expiresAt,
        usageLimit: Number(usageLimit),
        usedCount: 0,
        firstOrderOnly,
        categoryId,
        productId,
        active: true,
        createdAt: serverTimestamp(),
      });
      await logAdminAction(actorRole, 'CREATE_COUPON', 'coupons', cleanCode, `Created ${cleanCode}`);
      setCode('');
      await onRefresh();
      showToast(`Coupon ${cleanCode} created.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `coupons/${cleanCode}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-editorial text-3xl text-[#171717]">Coupons & Discounts</h2>
        <p className="text-xs text-[#736D63]">
          All coupon discounts and usage limits are enforced server-side during checkout.
        </p>
      </div>

      <form
        onSubmit={handleCreateCoupon}
        className="bg-white border border-[#E6E0D6] p-6 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Code (e.g., EID20)"
            className="px-3 py-2 border border-[#D6CEC0] text-sm font-mono uppercase"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as 'percentage' | 'fixed')}
            className="px-3 py-2 border border-[#D6CEC0] bg-white text-sm"
          >
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed Amount (BDT)</option>
          </select>
          <input
            type="number"
            min={1}
            value={value}
            onChange={(e) => setValue(Number(e.target.value))}
            placeholder="Value"
            className="px-3 py-2 border border-[#D6CEC0] text-sm tabular-nums"
          />
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="px-3 py-2 border border-[#D6CEC0] text-sm"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-center">
          <div>
            <label className="block text-[11px] text-[#736D63]">Min Purchase</label>
            <input
              type="number"
              min={0}
              value={minPurchase}
              onChange={(e) => setMinPurchase(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#D6CEC0] text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#736D63]">Max Discount</label>
            <input
              type="number"
              min={0}
              value={maxDiscount}
              onChange={(e) => setMaxDiscount(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#D6CEC0] text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#736D63]">Usage Limit</label>
            <input
              type="number"
              min={1}
              value={usageLimit}
              onChange={(e) => setUsageLimit(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#D6CEC0] text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#736D63]">Category Scope</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 border border-[#D6CEC0] bg-white text-xs"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#736D63]">Product Scope</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full px-3 py-2 border border-[#D6CEC0] bg-white text-xs"
            >
              <option value="">All Products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <label className="inline-flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={firstOrderOnly}
              onChange={(e) => setFirstOrderOnly(e.target.checked)}
            />
            First-order customers only
          </label>
          <button type="submit" className="px-5 py-2.5 bg-[#171717] text-white text-xs font-medium">
            Create Coupon
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E6E0D6] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E6E0D6] bg-[#FAF8F5] text-[#6B665E]">
              <th className="py-3 px-4 font-medium">Code</th>
              <th className="py-3 px-4 font-medium">Discount</th>
              <th className="py-3 px-4 font-medium">Min Spend</th>
              <th className="py-3 px-4 font-medium">Used / Limit</th>
              <th className="py-3 px-4 font-medium">Expires</th>
              <th className="py-3 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE4]">
            {coupons.map((c) => (
              <tr key={c.code}>
                <td className="py-3 px-4 font-mono font-semibold">{c.code}</td>
                <td className="py-3 px-4 tabular-nums">
                  {c.type === 'percentage' ? `${c.value}%` : formatBDT(c.value)}
                </td>
                <td className="py-3 px-4 tabular-nums">{formatBDT(c.minPurchase)}</td>
                <td className="py-3 px-4 tabular-nums">
                  {c.usedCount} / {c.usageLimit}
                </td>
                <td className="py-3 px-4 font-mono">{c.expiresAt || '—'}</td>
                <td className="py-3 px-4 text-right space-x-3">
                  <button
                    type="button"
                    onClick={async () => {
                      await updateDoc(doc(db, 'coupons', c.code), { active: !c.active });
                      await onRefresh();
                    }}
                    className="text-[#171717]"
                  >
                    {c.active ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isHeadAdmin) {
                        showToast('Only the Head Admin can delete coupons.');
                        return;
                      }
                      onRequestDelete({
                        title: 'Delete Coupon Code',
                        targetType: 'Coupon',
                        targetLabel: c.code,
                        details: 'Customers will no longer be able to apply this promotional code.',
                        onConfirm: async () => {
                          await createDeletedBackup({
                            entityType: 'coupon',
                            sourceCollection: 'coupons',
                            sourceId: c.code,
                            label: c.code,
                            details: `${c.type} ${c.value}`,
                            payload: c,
                          });
                          await deleteDoc(doc(db, 'coupons', c.code));
                          await logAdminAction(actorRole, 'DELETE_COUPON', 'coupons', c.code, `Deleted ${c.code} (backed up)`);
                          await onRefresh();
                          showToast(`Coupon ${c.code} deleted & saved to Backup & Restore.`);
                        },
                      });
                    }}
                    className="text-[#B91C1C]"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AdminBannersAndAdsView: React.FC<{
  mode: 'banners' | 'ads';
  banners: Banner[];
  ads: Advertisement[];
  actorRole: string;
  isHeadAdmin: boolean;
  onRequestDelete: (req: DeletePermissionRequest) => void;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}> = ({ mode, banners, ads, actorRole, isHeadAdmin, onRequestDelete, onRefresh, showToast }) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [imageUrl, setImageUrl] = useState('/src/assets/images/hero_bisvant_atelier_1797099093129.jpg');
  const [destinationUrl, setDestinationUrl] = useState('/shop');
  const [placement, setPlacement] = useState<Banner['placement']>('hero');
  const [displayOrder, setDisplayOrder] = useState(1);

  const handleBannerUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const optimized = await optimizeImageToWebP(file, 1920);
      const storageRef = ref(storage, `banners/${Date.now()}-${slugify(file.name)}.webp`);
      await uploadBytes(storageRef, optimized, { contentType: 'image/webp' });
      const url = await getDownloadURL(storageRef);
      setImageUrl(url);
      showToast('Banner uploaded to Firebase Storage.');
    } catch {
      showToast('Storage bucket unavailable; paste an asset URL directly.');
    }
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `banner-${Date.now()}`;
    try {
      await setDoc(doc(db, 'banners', id), {
        title: title.trim(),
        subtitle: subtitle.trim(),
        ctaLabel: 'Explore',
        imageUrl: imageUrl.trim(),
        destinationUrl: destinationUrl.trim(),
        placement,
        active: true,
        displayOrder: Number(displayOrder),
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(actorRole, 'CREATE_BANNER', 'banners', id, title);
      setTitle('');
      setSubtitle('');
      await onRefresh();
      showToast('Banner published.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `banners/${id}`);
    }
  };

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `ad-${Date.now()}`;
    try {
      await setDoc(doc(db, 'advertisements', id), {
        title: title.trim(),
        kicker: 'BISVANT Spotlight',
        description: subtitle.trim(),
        imageUrl: imageUrl.trim(),
        linkUrl: destinationUrl.trim(),
        placement: 'homepage-editorial',
        active: true,
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(actorRole, 'CREATE_AD', 'advertisements', id, title);
      setTitle('');
      setSubtitle('');
      await onRefresh();
      showToast('Advertisement saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `advertisements/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-editorial text-3xl text-[#171717]">
          {mode === 'banners' ? 'Promotional Banners' : 'Editorial Advertisements'}
        </h2>
        <p className="text-xs text-[#736D63]">
          {mode === 'banners'
            ? 'Recommended Sizes — Hero Slider: 1920 × 900 px (21:9) · Middle/Bottom Campaign: 1400 × 900 px (3:2) · Footer: 1200 × 675 px (16:9).'
            : 'Recommended Size — Editorial & Spotlight Advertisements: 1200 × 675 px (16:9 landscape, WebP < 220 KB).'}
        </p>
      </div>

      <form
        onSubmit={mode === 'banners' ? handleCreateBanner : handleCreateAd}
        className="bg-white border border-[#E6E0D6] p-6 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            className="px-3 py-2 border border-[#D6CEC0] text-sm"
          />
          <input
            type="text"
            required
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Subtitle / Description"
            className="px-3 py-2 border border-[#D6CEC0] text-sm"
          />
          <input
            type="text"
            required
            value={destinationUrl}
            onChange={(e) => setDestinationUrl(e.target.value)}
            placeholder="Destination URL (/shop)"
            className="px-3 py-2 border border-[#D6CEC0] text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-4 items-center">
          <input
            type="text"
            required
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Image URL"
            className="flex-1 min-w-[220px] px-3 py-2 border border-[#D6CEC0] text-xs"
          />
          <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D6CEC0] text-xs cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Upload WebP
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleBannerUpload(e.target.files?.[0])}
            />
          </label>
          {mode === 'banners' && (
            <>
              <select
                value={placement}
                onChange={(e) => setPlacement(e.target.value as Banner['placement'])}
                className="px-3 py-2 border border-[#D6CEC0] bg-white text-xs"
              >
                <option value="hero">Homepage Hero</option>
                <option value="middle">Homepage Middle</option>
                <option value="bottom">Homepage Bottom</option>
                <option value="category">Category Pages</option>
                <option value="product">Product Pages</option>
                <option value="footer">Footer Advertising</option>
              </select>
              <input
                type="number"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(Number(e.target.value))}
                className="w-16 px-2 py-2 border border-[#D6CEC0] text-xs tabular-nums"
              />
            </>
          )}
          <button type="submit" className="px-5 py-2.5 bg-[#171717] text-white text-xs font-medium">
            Publish
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E6E0D6] divide-y divide-[#F0ECE4]">
        {(mode === 'banners' ? banners : ads).map((item) => (
          <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <p className="font-semibold text-[#171717]">{item.title}</p>
              <p className="text-[#736D63]">
                Placement: {item.placement} · {item.active ? 'Active' : 'Inactive'}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  if (!item.id) return;
                  await updateDoc(
                    doc(db, mode === 'banners' ? 'banners' : 'advertisements', item.id),
                    { active: !item.active, updatedAt: serverTimestamp() },
                  );
                  await onRefresh();
                }}
                className="px-3 py-1.5 border border-[#D6CEC0]"
              >
                {item.active ? 'Deactivate' : 'Activate'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!item.id) return;
                  if (!isHeadAdmin) {
                    showToast('Only the Head Admin can delete banners or advertisements.');
                    return;
                  }
                  const targetCollection = mode === 'banners' ? 'banners' : 'advertisements';
                  const targetId = item.id;
                  onRequestDelete({
                    title: mode === 'banners' ? 'Delete Promotional Banner' : 'Delete Advertisement',
                    targetType: mode === 'banners' ? 'Banner' : 'Advertisement',
                    targetLabel: item.title,
                    details: `Permanent removal from ${targetCollection} (${item.placement}).`,
                    onConfirm: async () => {
                      await createDeletedBackup({
                        entityType: mode === 'banners' ? 'banner' : 'advertisement',
                        sourceCollection: targetCollection,
                        sourceId: targetId,
                        label: item.title,
                        details: `Placement: ${item.placement}`,
                        payload: item,
                      });
                      await deleteDoc(doc(db, targetCollection, targetId));
                      await logAdminAction(
                        actorRole,
                        mode === 'banners' ? 'DELETE_BANNER' : 'DELETE_AD',
                        targetCollection,
                        targetId,
                        `Deleted ${item.title} (backed up)`,
                      );
                      await onRefresh();
                      showToast('Removed & saved to Backup & Restore.');
                    },
                  });
                }}
                className="text-[#B91C1C]"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AdminHomepageAndSettingsView: React.FC<{
  mode: 'homepage' | 'settings';
  settings: StoreSettings;
  actorRole: string;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}> = ({ mode, settings, actorRole, onRefresh, showToast }) => {
  const [form, setForm] = useState<StoreSettings>(settings);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(
        doc(db, 'settings', 'storefront'),
        { ...form, updatedAt: serverTimestamp() },
        { merge: true },
      );
      await logAdminAction(
        actorRole,
        mode === 'homepage' ? 'UPDATE_HOMEPAGE' : 'UPDATE_SETTINGS',
        'settings',
        'storefront',
        `Saved ${mode} configuration.`,
      );
      await onRefresh();
      showToast('Storefront configuration updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/storefront');
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div>
        <h2 className="font-editorial text-3xl text-[#171717]">
          {mode === 'homepage' ? 'Homepage Content Editor' : 'Website & Messaging Settings'}
        </h2>
        <p className="text-xs text-[#736D63]">
          Changes synchronize live to the BISVANT customer storefront.
        </p>
      </div>

      <div className="bg-white border border-[#E6E0D6] p-6 space-y-4">
        {mode === 'homepage' ? (
          <>
            <label className="inline-flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={form.announcementActive}
                onChange={(e) => setForm({ ...form, announcementActive: e.target.checked })}
              />
              Show Top Announcement Bar
            </label>
            <div>
              <label className="block text-xs font-medium mb-1">Announcement Text</label>
              <input
                type="text"
                value={form.announcementText}
                onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Hero Eyebrow</label>
              <input
                type="text"
                value={form.heroEyebrow || ''}
                onChange={(e) => setForm({ ...form, heroEyebrow: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Fallback Hero Title</label>
              <input
                type="text"
                value={form.heroTitle || ''}
                onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Fallback Hero Subtitle</label>
              <textarea
                rows={2}
                value={form.heroSubtitle || ''}
                onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
          </>
        ) : (
          <>
            {/* Brand Logo Setting */}
            <div className="border border-[#E6E0D6] bg-[#FAF8F5] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#171717]">
                    Storefront Header Brand Logo (Optional)
                  </label>
                  <p className="text-[11px] text-[#736D63]">
                    Recommended Size: <strong className="font-mono text-[#171717]">240 × 60 px</strong> (or 480 × 120 px Retina · 4:1 ratio · Transparent PNG / SVG / WebP · Max height 36–40 px). Leave empty to display the editorial BISVANT wordmark.
                  </p>
                </div>
                {form.logoUrl && (
                  <img
                    src={form.logoUrl}
                    alt="Brand Logo Preview"
                    className="h-9 max-w-[180px] object-contain border border-[#E6E0D6] bg-white px-2 py-1"
                  />
                )}
              </div>
              <div className="flex flex-wrap gap-3 items-center">
                <input
                  type="text"
                  value={form.logoUrl || ''}
                  onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                  placeholder="https://... or upload transparent PNG/WebP logo"
                  className="flex-1 min-w-[220px] px-3 py-2 bg-white border border-[#D6CEC0] text-xs"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#171717] text-xs cursor-pointer hover:bg-[#F2EEE7]">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Logo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const optimized = await optimizeImageToWebP(file, 480);
                        const storageRef = ref(storage, `branding/logo-${Date.now()}.webp`);
                        await uploadBytes(storageRef, optimized, { contentType: 'image/webp' });
                        const url = await getDownloadURL(storageRef);
                        setForm((prev) => ({ ...prev, logoUrl: url }));
                        showToast('Brand logo uploaded.');
                      } catch {
                        showToast('Upload failed; paste a hosted logo URL directly.');
                      }
                    }}
                  />
                </label>
                {form.logoUrl && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, logoUrl: '' })}
                    className="px-3 py-2 border border-[#D6CEC0] text-xs text-[#525252] hover:text-[#171717]"
                  >
                    Reset to Wordmark
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Dhaka Delivery Fee (BDT)</label>
                <input
                  type="number"
                  min={0}
                  value={form.dhakaDeliveryFee}
                  onChange={(e) => setForm({ ...form, dhakaDeliveryFee: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Outside Dhaka Fee (BDT)</label>
                <input
                  type="number"
                  min={0}
                  value={form.outsideDhakaDeliveryFee}
                  onChange={(e) =>
                    setForm({ ...form, outsideDhakaDeliveryFee: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Free Shipping Threshold</label>
                <input
                  type="number"
                  min={0}
                  value={form.freeShippingThreshold}
                  onChange={(e) =>
                    setForm({ ...form, freeShippingThreshold: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Primary WhatsApp Number</label>
                <input
                  type="text"
                  value={form.whatsappNumber}
                  onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Facebook Messenger Page URL</label>
                <input
                  type="text"
                  value={form.messengerPageUrl}
                  onChange={(e) => setForm({ ...form, messengerPageUrl: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">WhatsApp Inquiry Template</label>
              <input
                type="text"
                value={form.whatsappTemplate || ''}
                onChange={(e) => setForm({ ...form, whatsappTemplate: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Google Analytics Measurement ID</label>
                <input
                  type="text"
                  value={form.gaMeasurementId || ''}
                  onChange={(e) => setForm({ ...form, gaMeasurementId: e.target.value })}
                  placeholder="G-XXXXXXXXXX"
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Meta Pixel ID</label>
                <input
                  type="text"
                  value={form.metaPixelId || ''}
                  onChange={(e) => setForm({ ...form, metaPixelId: e.target.value })}
                  placeholder="1234567890"
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-sm font-mono"
                />
              </div>
            </div>
          </>
        )}

        <button type="submit" className="px-6 py-2.5 bg-[#171717] text-white text-xs font-medium">
          Save Changes
        </button>
      </div>
    </form>
  );
};

export const AdminUsersAndRolesView: React.FC<{
  admins: AdminUser[];
  roles: RoleDefinition[];
  actorRole: string;
  isHeadAdmin: boolean;
  onRequestDelete: (req: DeletePermissionRequest) => void;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}> = ({ admins, roles, actorRole, isHeadAdmin, onRequestDelete, onRefresh, showToast }) => {
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<AdminRole>('Order Manager');
  const [syncingRoles, setSyncingRoles] = useState(false);

  const displayedRoles: RoleDefinition[] = INITIAL_ROLES.map((baseRole) => {
    const existing = roles.find((r) => r.name === baseRole.name);
    return existing || baseRole;
  });

  const missingInDbCount = INITIAL_ROLES.filter(
    (base) => !roles.some((r) => r.name === base.name),
  ).length;

  const handleSyncSixRoles = async () => {
    if (!isHeadAdmin) return;
    setSyncingRoles(true);
    try {
      for (const baseRole of INITIAL_ROLES) {
        const rid = baseRole.id || slugify(baseRole.name);
        await setDoc(doc(db, 'roles', rid), {
          name: baseRole.name,
          description: baseRole.description,
          permissions: baseRole.permissions,
          updatedAt: serverTimestamp(),
        });
      }
      await logAdminAction(
        actorRole,
        'SYNC_ROLES_CATALOG',
        'roles',
        'all-6-roles',
        'Synchronized all 6 BISVANT RBAC roles to Firestore',
      );
      await onRefresh();
      showToast('All 6 team roles synced to database.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'roles');
    } finally {
      setSyncingRoles(false);
    }
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHeadAdmin) {
      showToast('Only the Head Admin or Super Admin can assign team access.');
      return;
    }
    if (!uid.trim() || !email.trim()) return;
    try {
      await setDoc(doc(db, 'admins', uid.trim()), {
        uid: uid.trim(),
        email: email.trim(),
        displayName: displayName.trim() || 'Team Member',
        role,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(
        actorRole,
        'ASSIGN_ADMIN_ROLE',
        'admins',
        uid.trim(),
        `Assigned ${role} to ${email}`,
      );
      setUid('');
      setEmail('');
      setDisplayName('');
      await onRefresh();
      showToast('Team member saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-editorial text-3xl text-[#171717]">Admin Users &amp; Roles</h2>
        <p className="text-xs text-[#736D63]">
          Assign staff by Firebase User UID and choose their role capabilities across catalog, orders, marketing, support, or full administration.
        </p>
      </div>

      <form
        onSubmit={handleSaveAdmin}
        className="bg-white border border-[#E6E0D6] p-6 grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
      >
        <input
          type="text"
          required
          value={uid}
          onChange={(e) => setUid(e.target.value)}
          placeholder="Firebase UID"
          className="px-3 py-2 border border-[#D6CEC0] text-xs font-mono"
        />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className="px-3 py-2 border border-[#D6CEC0] text-xs"
        />
        <input
          type="text"
          required
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Staff Name"
          className="px-3 py-2 border border-[#D6CEC0] text-xs"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as AdminRole)}
          className="px-3 py-2 border border-[#D6CEC0] bg-white text-xs"
        >
          <option value="Owner">Owner (Head Admin)</option>
          <option value="Super Admin">Super Admin</option>
          <option value="Product Manager">Product Manager</option>
          <option value="Order Manager">Order Manager</option>
          <option value="Marketing Manager">Marketing Manager</option>
          <option value="Support Staff">Support Staff</option>
        </select>
        <button type="submit" className="py-2.5 bg-[#171717] text-white text-xs font-medium">
          Authorize Staff
        </button>
      </form>

      <div className="bg-white border border-[#E6E0D6] divide-y divide-[#F0ECE4]">
        {admins.map((a) => (
          <div key={a.uid} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <p className="font-semibold text-[#171717]">
                {a.displayName} ·{' '}
                <span className="text-[#8A6D32]">
                  {a.role === 'Owner' ? 'Owner (Head Admin)' : a.role}
                </span>
              </p>
              <p className="text-[#736D63] font-mono">
                {a.email} ({a.uid})
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  if (!isHeadAdmin) return;
                  await updateDoc(doc(db, 'admins', a.uid), {
                    active: !a.active,
                    updatedAt: serverTimestamp(),
                  });
                  await logAdminAction(
                    actorRole,
                    'TOGGLE_ADMIN_STATUS',
                    'admins',
                    a.uid,
                    `Set active=${!a.active}`,
                  );
                  await onRefresh();
                }}
                className="px-3 py-1.5 border border-[#D6CEC0]"
              >
                {a.active ? 'Active' : 'Suspended'}
              </button>
              {a.uid !== auth.currentUser?.uid && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isHeadAdmin) {
                      showToast('Only the Head Admin can remove team members.');
                      return;
                    }
                    onRequestDelete({
                      title: 'Revoke & Remove Team Member',
                      targetType: 'Team Admin',
                      targetLabel: `${a.displayName} (${a.email})`,
                      details: 'This user will immediately lose all Admin Panel access.',
                      onConfirm: async () => {
                        await createDeletedBackup({
                          entityType: 'admin',
                          sourceCollection: 'admins',
                          sourceId: a.uid,
                          label: `${a.displayName} (${a.email})`,
                          details: `Role: ${a.role}`,
                          payload: a,
                        });
                        await deleteDoc(doc(db, 'admins', a.uid));
                        await logAdminAction(actorRole, 'REMOVE_ADMIN', 'admins', a.uid, `Removed ${a.email} (backed up)`);
                        await onRefresh();
                        showToast('Team member removed & saved to Backup & Restore.');
                      },
                    });
                  }}
                  className="text-[#B91C1C]"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Embedded Roles & Security Hierarchy (Full 6-Role Matrix) */}
      <div className="pt-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D6] pb-3">
          <div>
            <h3 className="font-editorial text-2xl text-[#171717]">
              Roles &amp; Security Hierarchy
            </h3>
            <p className="text-xs text-[#736D63]">
              Structured role-based access control across platform ownership, catalog, orders, marketing, and customer support.
            </p>
          </div>
          {missingInDbCount > 0 && (
            <button
              type="button"
              disabled={syncingRoles}
              onClick={handleSyncSixRoles}
              className="px-4 py-2 border border-[#171717] text-[#171717] text-xs font-medium hover:bg-[#F2EEE7]"
            >
              {syncingRoles ? 'Syncing Roles...' : `Sync All 6 Roles (${missingInDbCount} missing)`}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedRoles.map((r) => (
            <div key={r.name} className="bg-white border border-[#E6E0D6] p-5 space-y-2">
              <p className="text-sm font-semibold text-[#171717]">
                {r.name === 'Owner' ? 'Owner (Head Admin)' : r.name}
              </p>
              <p className="text-xs text-[#525252]">{r.description}</p>
              <p className="text-[11px] font-mono text-[#8A6D32]">
                Capabilities: {r.permissions.join(', ')}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const AdminCredentialsSettingsCard: React.FC<{
  currentUsername: string | null;
  envLocked: boolean;
  onChangeCredentials: (
    currentPassword: string,
    newUsername: string,
    newPassword: string,
  ) => Promise<void>;
  showToast: (m: string) => void;
}> = ({ currentUsername, envLocked, onChangeCredentials, showToast }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(currentUsername || 'admin');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (currentUsername) setNewUsername(currentUsername);
  }, [currentUsername]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      await onChangeCredentials(currentPassword, newUsername.trim(), newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update credentials.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-[#E6E0D6] p-6 space-y-4">
      <div className="border-b border-[#F0ECE4] pb-3">
        <h3 className="text-base font-semibold text-[#171717]">
          Admin Panel Username & Password
        </h3>
        <p className="text-xs text-[#736D63] mt-0.5">
          {envLocked
            ? 'Credentials are currently locked via server environment secrets (ADMIN_USERNAME / ADMIN_PASSCODE).'
            : 'Update the username and password required to unlock the BISVANT Admin Panel.'}
        </p>
      </div>

      {!envLocked && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#403D39] mb-1">
                Admin Username *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={48}
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="bisvant_admin"
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm font-mono outline-none focus:border-[#171717]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#403D39] mb-1">
                Current Password (if already set)
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#403D39] mb-1">
                New Password (min 8 chars) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New strong password"
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#403D39] mb-1">
                Confirm New Password *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.1em] hover:bg-[#8A6D32] transition-colors"
          >
            {saving ? 'Updating Credentials...' : 'Save New Username & Password'}
          </button>
        </form>
      )}
    </div>
  );
};

export const AdminReleasesAndLogsView: React.FC<{
  mode: 'releases' | 'logs';
  releases: SourceRelease[];
  logs: AuditLog[];
  actorRole: string;
  adminBearerToken?: string | null;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}> = ({ mode, releases, logs, actorRole, adminBearerToken, onRefresh, showToast }) => {
  const [version, setVersion] = useState('1.0.0');
  const [notes, setNotes] = useState(
    'Complete BISVANT storefront, RBAC admin panel, Firebase rules, and deployment templates.',
  );
  const [downloadingZip, setDownloadingZip] = useState(false);

  const handleDownloadLiveZip = async (targetVersion: string) => {
    setDownloadingZip(true);
    try {
      const token =
        adminBearerToken || (auth.currentUser ? await auth.currentUser.getIdToken() : '');
      if (!token) {
        showToast('Sign in to Admin to download source archives.');
        return;
      }
      const res = await fetch(
        `/api/releases/archive?version=${encodeURIComponent(targetVersion)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (!res.ok) {
        const err = await res.json();
        showToast(err.error || 'Unable to generate source archive.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bisvant-marketplace-v${targetVersion}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Downloaded bisvant-marketplace-v${targetVersion}.zip (secrets excluded).`);
    } finally {
      setDownloadingZip(false);
    }
  };

  const handlePublishRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `rel-${slugify(version)}-${Date.now().toString().slice(-4)}`;
    try {
      await setDoc(doc(db, 'releases', id), {
        version: version.trim(),
        notes: notes.trim(),
        fileName: `bisvant-marketplace-v${version.trim()}.zip`,
        sizeBytes: 0,
        isLatest: true,
        createdBy: auth.currentUser?.email || actorRole,
        createdAt: serverTimestamp(),
      });
      await logAdminAction(
        actorRole,
        'PUBLISH_SOURCE_RELEASE',
        'releases',
        id,
        `Published release v${version}`,
      );
      await onRefresh();
      showToast(`Release v${version} recorded.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `releases/${id}`);
    }
  };

  if (mode === 'logs') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-editorial text-3xl text-[#171717]">Activity Audit Logs</h2>
          <p className="text-xs text-[#736D63]">
            Immutable append-only ledger of privileged admin operations.
          </p>
        </div>
        <div className="bg-white border border-[#E6E0D6] divide-y divide-[#F0ECE4]">
          {logs.length === 0 ? (
            <p className="p-8 text-xs text-[#736D63]">No audit entries recorded yet.</p>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-medium text-[#171717]">
                    {l.action} · <span className="font-mono text-[#736D63]">{l.targetCollection}/{l.targetId}</span>
                  </p>
                  <p className="text-[#525252] mt-0.5">{l.details}</p>
                </div>
                <div className="text-right text-[#736D63]">
                  <p>{l.actorEmail}</p>
                  <p className="text-[11px]">{l.actorRole}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-3xl text-[#171717]">Source Code & Releases</h2>
          <p className="text-xs text-[#736D63]">
            Export clean, deployable ZIP source archives excluding .env files and private credentials.
          </p>
        </div>
        <button
          type="button"
          disabled={downloadingZip}
          onClick={() => handleDownloadLiveZip(version || '1.0.0')}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#171717] text-white text-xs font-medium hover:bg-[#8A6D32]"
        >
          <Download className="w-4 h-4" />
          {downloadingZip ? 'Building ZIP...' : 'Download Latest Source ZIP'}
        </button>
      </div>

      <form
        onSubmit={handlePublishRelease}
        className="bg-white border border-[#E6E0D6] p-6 space-y-4"
      >
        <h3 className="text-sm font-semibold text-[#171717]">Tag New Source Release</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <input
            type="text"
            required
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="1.0.1"
            className="px-3 py-2 border border-[#D6CEC0] text-sm font-mono"
          />
          <input
            type="text"
            required
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Release notes..."
            className="md:col-span-3 px-3 py-2 border border-[#D6CEC0] text-sm"
          />
        </div>
        <button type="submit" className="px-5 py-2.5 bg-[#171717] text-white text-xs font-medium">
          Publish Release Entry
        </button>
      </form>

      <div className="bg-white border border-[#E6E0D6] divide-y divide-[#F0ECE4]">
        {releases.map((r) => (
          <div key={r.id} className="p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <p className="font-mono font-semibold text-sm text-[#171717]">
                v{r.version} {r.isLatest ? '· Latest' : ''}
              </p>
              <p className="text-[#525252] mt-1">{r.notes}</p>
              <p className="text-[#736D63] mt-1">Published by {r.createdBy}</p>
            </div>
            <button
              type="button"
              onClick={() => handleDownloadLiveZip(r.version)}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#171717] font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              Download ZIP
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

const SITE_MEDIA_SPECS = [
  {
    slot: 'Storefront Header Brand Logo (Navbar)',
    dimensions: '240 × 60 px (Retina: 480 × 120 px)',
    ratio: '4:1 Horizontal',
    displaySize: 'Max Height 36–40 px · Max Width 180 px',
    format: 'Transparent PNG / SVG / WebP (< 80 KB)',
    notes: 'Used in top navigation bar & mobile drawer. Keep background transparent with horizontal wordmark/emblem padding.',
  },
  {
    slot: 'Favicon / Browser Tab Icon',
    dimensions: '512 × 512 px',
    ratio: '1:1 Square',
    displaySize: '32 × 32 px / 180 × 180 px Apple Touch',
    format: 'PNG / SVG (< 100 KB)',
    notes: 'Centered monogram mark (e.g., "B") with at least 12% safe margin around edges.',
  },
  {
    slot: 'Homepage Hero Slider Banner (Desktop)',
    dimensions: '1920 × 900 px',
    ratio: '21:9 Widescreen',
    displaySize: 'Full viewport width × 520–620 px height',
    format: 'WebP or JPG (< 400 KB)',
    notes: 'Avoid placing key subjects on far-left 35% where hero headline & CTA overlay sits.',
  },
  {
    slot: 'Homepage Hero Banner (Mobile Optional)',
    dimensions: '1080 × 1350 px',
    ratio: '4:5 Portrait',
    displaySize: 'Full mobile width',
    format: 'WebP or JPG (< 250 KB)',
    notes: 'Used on narrow viewports so models and products remain centered without clipping.',
  },
  {
    slot: 'Product Primary & Sample Gallery (Up to 10/item)',
    dimensions: '1200 × 900 px',
    ratio: '4:3 Landscape',
    displaySize: 'Card & Product Detail Gallery (aspect-[4/3])',
    format: 'WebP (< 250 KB, auto-converted on upload)',
    notes: 'Upload front, side, texture/detail, and lifestyle sample views in matching 4:3 framing.',
  },
  {
    slot: 'Category & Department Cover Cards',
    dimensions: '800 × 600 px',
    ratio: '4:3 Landscape',
    displaySize: 'Category Grid Cards',
    format: 'WebP (< 150 KB)',
    notes: 'Clean editorial lifestyle photography representing Women, Men, Baby, Electronics, Accessories, and Lifestyle.',
  },
  {
    slot: 'Homepage Middle & Bottom Campaign Banners',
    dimensions: '1400 × 900 px',
    ratio: '3:2 Editorial',
    displaySize: 'Split Editorial Feature Block',
    format: 'WebP (< 300 KB)',
    notes: 'Balanced composition without embedded small text; headlines render cleanly in HTML beside the visual.',
  },
  {
    slot: 'Editorial Spotlight & Footer Advertisements',
    dimensions: '1200 × 675 px',
    ratio: '16:9 Widescreen',
    displaySize: 'Concierge & Promotional Ad Cards',
    format: 'WebP (< 220 KB)',
    notes: 'Warm studio lighting matching Cream (#FAF8F5), Charcoal (#171717), and Champagne Gold (#C6A25A).',
  },
];

export const AdminMediaSizeGuideView: React.FC = () => {
  return (
    <div className="space-y-8">
      <div className="border-b border-[#E6E0D6] pb-4">
        <h2 className="font-editorial text-3xl text-[#171717]">
          Media, Image &amp; Brand Logo Size Guide
        </h2>
        <p className="text-xs text-[#736D63] mt-1">
          Complete dimension &amp; format specification for every section across the BISVANT website (সব সেকশনের ছবি ও লগোর সঠিক সাইজ নির্দেশনা).
        </p>
      </div>

      {/* Logo Highlight Card */}
      <div className="bg-white border border-[#C6A25A] p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-7 space-y-2">
          <p className="text-xs uppercase tracking-[0.14em] text-[#8A6D32] font-semibold">
            Brand Logo Specification · লগোর মাপ
          </p>
          <h3 className="font-editorial text-2xl text-[#171717]">
            Navbar Brand Logo: 240 × 60 px (4:1 Ratio) · Display Height 40–72 px
          </h3>
          <p className="text-xs text-[#525252] leading-relaxed">
            Upload your custom transparent logo and choose your header display size inside <strong>Site &amp; Content Editor → Header &amp; Logo</strong> (or Website Settings). For crisp Retina clarity, upload <strong>480 × 120 px</strong> (or <strong>240 × 60 px</strong>) in transparent PNG, SVG, or WebP under <strong>80 KB</strong>. Footer Payment Method logos look cleanest at <strong>120 × 40 px</strong> (3:1 transparent PNG/WebP).
          </p>
        </div>
        <div className="md:col-span-5 bg-[#FAF8F5] border border-dashed border-[#C6A25A] p-5 text-center space-y-2">
          <div className="h-14 mx-auto max-w-[230px] border border-[#E6E0D6] bg-white flex items-center justify-center font-editorial text-3xl tracking-[0.16em] text-[#171717]">
            BISVANT
          </div>
          <p className="text-[11px] font-mono text-[#736D63]">
            Safe Box: Max 260 × 64 px rendered · 4:1 transparent
          </p>
        </div>
      </div>

      {/* Full Site-Wide Size Table */}
      <div className="bg-white border border-[#E6E0D6] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E6E0D6] bg-[#FAF8F5] text-[#6B665E]">
              <th className="py-3.5 px-4 font-medium">Website Placement / Section</th>
              <th className="py-3.5 px-4 font-medium">Recommended Size (px)</th>
              <th className="py-3.5 px-4 font-medium">Aspect Ratio</th>
              <th className="py-3.5 px-4 font-medium">Format &amp; Max Weight</th>
              <th className="py-3.5 px-4 font-medium">Usage Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE4]">
            {SITE_MEDIA_SPECS.map((spec) => (
              <tr key={spec.slot} className="hover:bg-[#FAF8F5]">
                <td className="py-3.5 px-4 font-semibold text-[#171717]">{spec.slot}</td>
                <td className="py-3.5 px-4 font-mono text-[#8A6D32] font-medium whitespace-nowrap">
                  {spec.dimensions}
                </td>
                <td className="py-3.5 px-4 whitespace-nowrap text-[#403D39]">{spec.ratio}</td>
                <td className="py-3.5 px-4 text-[#525252]">{spec.format}</td>
                <td className="py-3.5 px-4 text-[#525252] max-w-md leading-relaxed">
                  <span className="block font-medium text-[#171717] text-[11px] mb-0.5">
                    Display: {spec.displaySize}
                  </span>
                  {spec.notes}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AdminSiteContentEditorView: React.FC<{
  settings: StoreSettings;
  actorRole: string;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}> = ({ settings, actorRole, onRefresh, showToast }) => {
  const [sectionTab, setSectionTab] = useState<'header' | 'homepage' | 'footer' | 'pages'>('header');
  const [form, setForm] = useState<StoreSettings>(settings);
  const [content, setContent] = useState<SiteContentConfig>(() =>
    parseSiteContent(settings.siteContentJson),
  );
  const [navLinks, setNavLinks] = useState<HeaderNavLink[]>(() =>
    settings.headerNavLinks && settings.headerNavLinks.length > 0
      ? settings.headerNavLinks
      : DEFAULT_HEADER_LINKS,
  );
  const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>(() =>
    settings.socialLinks && settings.socialLinks.length > 0
      ? settings.socialLinks
      : DEFAULT_SOCIAL_LINKS,
  );
  const [deliveryPartners, setDeliveryPartners] = useState<DeliveryPartnerConfig[]>(() =>
    settings.deliveryPartners && settings.deliveryPartners.length > 0
      ? settings.deliveryPartners
      : DEFAULT_DELIVERY_PARTNERS,
  );
  const [newNavLabel, setNewNavLabel] = useState('');
  const [newNavPath, setNewNavPath] = useState('/shop');

  const [newSocialPlatform, setNewSocialPlatform] = useState('facebook');
  const [newSocialLabel, setNewSocialLabel] = useState('');
  const [newSocialUrl, setNewSocialUrl] = useState('');

  const [newCourierName, setNewCourierName] = useState('');
  const [newCourierCoverage, setNewCourierCoverage] = useState('');
  const [newCourierEta, setNewCourierEta] = useState('');
  const [newCourierTracking, setNewCourierTracking] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
    setContent(parseSiteContent(settings.siteContentJson));
    setNavLinks(
      settings.headerNavLinks && settings.headerNavLinks.length > 0
        ? settings.headerNavLinks
        : DEFAULT_HEADER_LINKS,
    );
    setSocialLinks(
      settings.socialLinks && settings.socialLinks.length > 0
        ? settings.socialLinks
        : DEFAULT_SOCIAL_LINKS,
    );
    setDeliveryPartners(
      settings.deliveryPartners && settings.deliveryPartners.length > 0
        ? settings.deliveryPartners
        : DEFAULT_DELIVERY_PARTNERS,
    );
  }, [settings]);

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: StoreSettings = {
        ...form,
        brandName: (form.brandName || 'BISVANT').trim().slice(0, 40),
        brandTagline: (form.brandTagline || 'A World of Choices.').trim().slice(0, 100),
        logoHeightPx: Number(form.logoHeightPx || 52),
        logoTextSize: form.logoTextSize || 'large',
        headerNavLinks: navLinks.slice(0, 10),
        socialLinks: socialLinks.slice(0, 15),
        deliveryPartners: deliveryPartners.slice(0, 12),
        footerBio: (form.footerBio || '').slice(0, 600),
        footerCopyright: (form.footerCopyright || '').slice(0, 160),
        siteContentJson: JSON.stringify(content).slice(0, 19500),
      };
      await setDoc(
        doc(db, 'settings', 'storefront'),
        { ...payload, updatedAt: serverTimestamp() },
        { merge: true },
      );
      await logAdminAction(
        actorRole,
        'UPDATE_SITE_CUSTOMIZER',
        'settings',
        'storefront',
        `Updated ${sectionTab} layout, logo, homepage, social, courier & site content`,
      );
      await onRefresh();
      showToast('All homepage & site edits published live & synced to Source Releases.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/storefront');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSaveAll} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E0D6] pb-4">
        <div>
          <h2 className="font-editorial text-3xl text-[#171717]">
            Homepage &amp; Site Content Editor
          </h2>
          <p className="text-xs text-[#736D63]">
            Unified studio to edit your header logo &amp; size, navigation menu, homepage sections, footer social &amp; courier logos, and policy pages.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#8A6D32]"
        >
          {saving ? 'Publishing...' : 'Publish All Site Changes'}
        </button>
      </div>

      {/* Editor Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'header', label: '1. Header, Logo & Size' },
            { id: 'homepage', label: '2. Homepage & Announcement' },
            { id: 'footer', label: '3. Footer, Social & Delivery Couriers' },
            { id: 'pages', label: '4. About, Contact & Policies' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSectionTab(tab.id)}
            className={`px-4 py-2 text-xs font-medium border transition-colors ${
              sectionTab === tab.id
                ? 'bg-[#171717] text-white border-[#171717]'
                : 'bg-white text-[#403D39] border-[#D6CEC0] hover:border-[#171717]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SECTION 1: HEADER, LOGO & NAVIGATION */}
      {sectionTab === 'header' && (
        <div className="space-y-6 bg-white border border-[#E6E0D6] p-6">
          <h3 className="text-sm font-semibold text-[#171717] border-b border-[#F0ECE4] pb-2">
            Editable Brand Logo &amp; Header Bar
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Brand Wordmark Text *</label>
              <input
                type="text"
                maxLength={40}
                value={form.brandName || 'BISVANT'}
                onChange={(e) => setForm({ ...form, brandName: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Brand Tagline</label>
              <input
                type="text"
                maxLength={100}
                value={form.brandTagline || ''}
                onChange={(e) => setForm({ ...form, brandTagline: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
          </div>

          <div className="bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium mb-1">
                  Uploaded Logo Height ({form.logoHeightPx || 52} px)
                </label>
                <select
                  value={form.logoHeightPx || 52}
                  onChange={(e) => setForm({ ...form, logoHeightPx: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-white border border-[#D6CEC0] text-xs"
                >
                  <option value={36}>Compact (36 px)</option>
                  <option value={52}>Large Standard (52 px — Default)</option>
                  <option value={64}>Bold Prominent (64 px)</option>
                  <option value={72}>Extra Large Showcase (72 px)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Text Wordmark Scale</label>
                <select
                  value={form.logoTextSize || 'large'}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      logoTextSize: e.target.value as StoreSettings['logoTextSize'],
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-[#D6CEC0] text-xs"
                >
                  <option value="compact">Compact (2xl–3xl)</option>
                  <option value="large">Large Header (3xl–4xl)</option>
                  <option value="editorial">Editorial Extra Large (4xl+)</option>
                </select>
              </div>
              <div className="bg-white border border-[#E6E0D6] px-4 py-2 flex items-center justify-center min-h-[60px]">
                {form.logoUrl ? (
                  <img
                    src={form.logoUrl}
                    alt={form.brandName || 'BISVANT'}
                    className="h-12 max-w-[200px] object-contain"
                  />
                ) : (
                  <span className="font-editorial text-3xl tracking-[0.14em] text-[#171717]">
                    {form.brandName || 'BISVANT'}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 items-center">
              <input
                type="text"
                value={form.logoUrl || ''}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                placeholder="Logo Image URL (Recommended: 240×60 or 480×120 transparent PNG/WebP)"
                className="flex-1 min-w-[240px] px-3 py-2 bg-white border border-[#D6CEC0] text-xs"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#171717] text-xs cursor-pointer hover:bg-[#F2EEE7]">
                <Upload className="w-3.5 h-3.5" />
                Upload Logo Image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const optimized = await optimizeImageToWebP(file, 480);
                      const storageRef = ref(storage, `branding/logo-${Date.now()}.webp`);
                      await uploadBytes(storageRef, optimized, { contentType: 'image/webp' });
                      const url = await getDownloadURL(storageRef);
                      setForm((prev) => ({ ...prev, logoUrl: url }));
                      showToast('Header brand logo uploaded.');
                    } catch {
                      showToast('Upload unavailable; paste hosted logo URL.');
                    }
                  }}
                />
              </label>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, logoUrl: '' })}
                  className="px-3 py-2 border border-[#D6CEC0] text-xs"
                >
                  Use Wordmark Text
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#403D39]">
                Top Header Navigation Menu Links ({navLinks.length}/10)
              </h4>
              <button
                type="button"
                onClick={() => setNavLinks(DEFAULT_HEADER_LINKS)}
                className="text-xs text-[#8A6D32] hover:underline"
              >
                Reset Default Menu
              </button>
            </div>
            <div className="space-y-2">
              {navLinks.map((link, idx) => (
                <div key={`${idx}-${link.path}`} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={link.label}
                    onChange={(e) => {
                      const next = [...navLinks];
                      next[idx] = { ...link, label: e.target.value };
                      setNavLinks(next);
                    }}
                    placeholder="Menu Label"
                    className="col-span-5 px-3 py-2 border border-[#D6CEC0] text-xs"
                  />
                  <input
                    type="text"
                    value={link.path}
                    onChange={(e) => {
                      const next = [...navLinks];
                      next[idx] = { ...link, path: e.target.value };
                      setNavLinks(next);
                    }}
                    placeholder="/shop or /category/women"
                    className="col-span-6 px-3 py-2 border border-[#D6CEC0] text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setNavLinks(navLinks.filter((_, i) => i !== idx))}
                    className="col-span-1 py-2 text-xs text-[#B91C1C]"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            {navLinks.length < 10 && (
              <div className="flex flex-wrap gap-2 pt-1">
                <input
                  type="text"
                  value={newNavLabel}
                  onChange={(e) => setNewNavLabel(e.target.value)}
                  placeholder="New Link Label (e.g. New Arrivals)"
                  className="px-3 py-2 border border-[#D6CEC0] text-xs flex-1 min-w-[160px]"
                />
                <input
                  type="text"
                  value={newNavPath}
                  onChange={(e) => setNewNavPath(e.target.value)}
                  placeholder="Route (e.g. /shop)"
                  className="px-3 py-2 border border-[#D6CEC0] text-xs font-mono w-44"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newNavLabel.trim() || !newNavPath.trim()) return;
                    setNavLinks([...navLinks, { label: newNavLabel.trim(), path: newNavPath.trim() }]);
                    setNewNavLabel('');
                  }}
                  className="px-4 py-2 border border-[#171717] text-xs font-medium"
                >
                  + Add Link
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: HOMEPAGE SECTIONS */}
      {sectionTab === 'homepage' && (
        <div className="space-y-4 bg-white border border-[#E6E0D6] p-6">
          <h3 className="text-sm font-semibold text-[#171717] border-b border-[#F0ECE4] pb-2">
            Homepage Copy, Announcement &amp; Section Titles
          </h3>
          <label className="inline-flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={form.announcementActive}
              onChange={(e) => setForm({ ...form, announcementActive: e.target.checked })}
            />
            Display Top Announcement Bar
          </label>
          <div>
            <label className="block text-xs font-medium mb-1">Top Announcement Banner Text</label>
            <input
              type="text"
              value={form.announcementText}
              onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
              className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Hero Eyebrow</label>
              <input
                type="text"
                value={form.heroEyebrow || ''}
                onChange={(e) => setForm({ ...form, heroEyebrow: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Hero Primary Title</label>
              <input
                type="text"
                value={form.heroTitle || ''}
                onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Hero Subtitle</label>
            <textarea
              rows={2}
              value={form.heroSubtitle || ''}
              onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
              className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#F0ECE4]">
            <div>
              <label className="block text-xs font-medium mb-1">Departments Eyebrow</label>
              <input
                type="text"
                value={content.departmentsEyebrow}
                onChange={(e) => setContent({ ...content, departmentsEyebrow: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Departments Section Heading</label>
              <input
                type="text"
                value={content.departmentsTitle}
                onChange={(e) => setContent({ ...content, departmentsTitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Curated Grid Eyebrow</label>
              <input
                type="text"
                value={content.signatureEyebrow}
                onChange={(e) => setContent({ ...content, signatureEyebrow: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Curated Grid Heading</label>
              <input
                type="text"
                value={content.signatureTitle}
                onChange={(e) => setContent({ ...content, signatureTitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#F0ECE4]">
            <div>
              <label className="block text-xs font-medium mb-1">Concierge Section Kicker</label>
              <input
                type="text"
                value={content.conciergeKicker}
                onChange={(e) => setContent({ ...content, conciergeKicker: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Concierge Section Heading</label>
              <input
                type="text"
                value={content.conciergeTitle}
                onChange={(e) => setContent({ ...content, conciergeTitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Concierge Section Description</label>
            <textarea
              rows={2}
              value={content.conciergeDescription}
              onChange={(e) => setContent({ ...content, conciergeDescription: e.target.value })}
              className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
            />
          </div>
        </div>
      )}

      {/* SECTION 3: FOOTER & SOCIAL MEDIA LINKS */}
      {sectionTab === 'footer' && (
        <div className="space-y-6 bg-white border border-[#E6E0D6] p-6">
          <h3 className="text-sm font-semibold text-[#171717] border-b border-[#F0ECE4] pb-2">
            Footer Content, Left-Side Social Media &amp; Right-Side Payment Logos
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Footer Brand Summary</label>
              <textarea
                rows={3}
                value={form.footerBio || ''}
                onChange={(e) => setForm({ ...form, footerBio: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
              />
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Newsletter Heading</label>
                <input
                  type="text"
                  value={content.newsletterTitle}
                  onChange={(e) => setContent({ ...content, newsletterTitle: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Footer Copyright Line</label>
                <input
                  type="text"
                  value={form.footerCopyright || ''}
                  onChange={(e) => setForm({ ...form, footerCopyright: e.target.value })}
                  className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
                />
              </div>
            </div>
          </div>

          {/* Social Media Links Manager */}
          <div className="border-t border-[#E6E0D6] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#171717]">
                  Footer Bottom-Left: All Social Media Links ({socialLinks.length}/15)
                </h4>
                <p className="text-[11px] text-[#736D63]">
                  Add Facebook, Instagram, TikTok, YouTube, WhatsApp, Messenger, LinkedIn, X, or custom links. Payment options &amp; their logos appear automatically on the bottom-right side of the footer (editable inside Payments tab).
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {socialLinks.map((soc, idx) => (
                <div
                  key={soc.id}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center border border-[#E6E0D6] p-3 text-xs"
                >
                  <label className="md:col-span-2 inline-flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={soc.enabled}
                      onChange={(e) => {
                        const next = [...socialLinks];
                        next[idx] = { ...soc, enabled: e.target.checked };
                        setSocialLinks(next);
                      }}
                    />
                    {soc.label}
                  </label>
                  <input
                    type="text"
                    value={soc.label}
                    onChange={(e) => {
                      const next = [...socialLinks];
                      next[idx] = { ...soc, label: e.target.value };
                      setSocialLinks(next);
                    }}
                    placeholder="Display Name"
                    className="md:col-span-2 px-2.5 py-1.5 border border-[#D6CEC0]"
                  />
                  <input
                    type="text"
                    value={soc.url}
                    onChange={(e) => {
                      const next = [...socialLinks];
                      next[idx] = { ...soc, url: e.target.value };
                      setSocialLinks(next);
                    }}
                    placeholder="https://..."
                    className="md:col-span-3 px-2.5 py-1.5 border border-[#D6CEC0]"
                  />
                  <input
                    type="text"
                    value={soc.iconUrl || ''}
                    onChange={(e) => {
                      const next = [...socialLinks];
                      next[idx] = { ...soc, iconUrl: e.target.value };
                      setSocialLinks(next);
                    }}
                    placeholder="Custom Logo URL (optional)"
                    className="md:col-span-3 px-2.5 py-1.5 border border-[#D6CEC0]"
                  />
                  <label className="md:col-span-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 border border-[#D6CEC0] bg-[#FAF8F5] cursor-pointer hover:border-[#171717]">
                    <Upload className="w-3 h-3" />
                    Logo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const optimized = await optimizeImageToWebP(file, 200);
                          const storageRef = ref(
                            storage,
                            `branding/social-${soc.id}-${Date.now()}.webp`,
                          );
                          await uploadBytes(storageRef, optimized, { contentType: 'image/webp' });
                          const url = await getDownloadURL(storageRef);
                          const next = [...socialLinks];
                          next[idx] = { ...soc, iconUrl: url };
                          setSocialLinks(next);
                          showToast(`${soc.label} logo uploaded.`);
                        } catch {
                          showToast('Upload unavailable; paste logo URL directly.');
                        }
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setSocialLinks(socialLinks.filter((s) => s.id !== soc.id))}
                    className="md:col-span-1 text-[#B91C1C] font-medium text-right"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            {socialLinks.length < 15 && (
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] p-3 flex flex-wrap gap-2 items-center">
                <select
                  value={newSocialPlatform}
                  onChange={(e) => setNewSocialPlatform(e.target.value)}
                  className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs"
                >
                  <option value="facebook">Facebook</option>
                  <option value="instagram">Instagram</option>
                  <option value="tiktok">TikTok</option>
                  <option value="youtube">YouTube</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="messenger">Messenger</option>
                  <option value="linkedin">LinkedIn</option>
                  <option value="x">X / Twitter</option>
                  <option value="pinterest">Pinterest</option>
                  <option value="custom">Custom Link</option>
                </select>
                <input
                  type="text"
                  value={newSocialLabel}
                  onChange={(e) => setNewSocialLabel(e.target.value)}
                  placeholder="Label (e.g. LinkedIn)"
                  className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs w-40"
                />
                <input
                  type="text"
                  value={newSocialUrl}
                  onChange={(e) => setNewSocialUrl(e.target.value)}
                  placeholder="https://..."
                  className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs flex-1 min-w-[200px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newSocialUrl.trim()) return;
                    const label = newSocialLabel.trim() || newSocialPlatform.toUpperCase();
                    setSocialLinks([
                      ...socialLinks,
                      {
                        id: `soc-${Date.now()}`,
                        platform: newSocialPlatform,
                        label,
                        url: newSocialUrl.trim(),
                        enabled: true,
                      },
                    ]);
                    setNewSocialLabel('');
                    setNewSocialUrl('');
                  }}
                  className="px-4 py-2 bg-[#171717] text-white text-xs font-medium"
                >
                  + Add Social Media
                </button>
              </div>
            )}
          </div>

          {/* Delivery & Courier Partners Manager (Bangladesh: Pathao, Steadfast, Carrybee, RedX) */}
          <div className="border-t border-[#E6E0D6] pt-5 space-y-3">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#171717]">
                Footer Delivery &amp; Courier Partners (Pathao, Steadfast, Carrybee, RedX · {deliveryPartners.length}/12)
              </h4>
              <p className="text-[11px] text-[#736D63]">
                Displayed as large borderless logos in the storefront footer. Customers click any courier logo to view coverage, delivery window, and tracking info.
              </p>
            </div>

            <div className="space-y-3">
              {deliveryPartners.map((dp, idx) => (
                <div key={dp.id} className="border border-[#E6E0D6] p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 font-semibold text-[#171717]">
                      <input
                        type="checkbox"
                        checked={dp.enabled}
                        onChange={(e) => {
                          const next = [...deliveryPartners];
                          next[idx] = { ...dp, enabled: e.target.checked };
                          setDeliveryPartners(next);
                        }}
                      />
                      {dp.name}
                    </label>
                    <button
                      type="button"
                      onClick={() => setDeliveryPartners(deliveryPartners.filter((c) => c.id !== dp.id))}
                      className="text-[#B91C1C] font-medium"
                    >
                      Remove
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <input
                      type="text"
                      value={dp.name}
                      onChange={(e) => {
                        const next = [...deliveryPartners];
                        next[idx] = { ...dp, name: e.target.value };
                        setDeliveryPartners(next);
                      }}
                      placeholder="Courier Name (e.g. Pathao)"
                      className="px-2.5 py-1.5 border border-[#D6CEC0]"
                    />
                    <input
                      type="text"
                      value={dp.coverage}
                      onChange={(e) => {
                        const next = [...deliveryPartners];
                        next[idx] = { ...dp, coverage: e.target.value };
                        setDeliveryPartners(next);
                      }}
                      placeholder="Coverage (e.g. 64 Districts)"
                      className="px-2.5 py-1.5 border border-[#D6CEC0]"
                    />
                    <input
                      type="text"
                      value={dp.estimatedTime}
                      onChange={(e) => {
                        const next = [...deliveryPartners];
                        next[idx] = { ...dp, estimatedTime: e.target.value };
                        setDeliveryPartners(next);
                      }}
                      placeholder="Delivery Window (e.g. 24-48h Dhaka)"
                      className="px-2.5 py-1.5 border border-[#D6CEC0]"
                    />
                    <input
                      type="text"
                      value={dp.trackingUrl || ''}
                      onChange={(e) => {
                        const next = [...deliveryPartners];
                        next[idx] = { ...dp, trackingUrl: e.target.value };
                        setDeliveryPartners(next);
                      }}
                      placeholder="Tracking URL (https://...)"
                      className="px-2.5 py-1.5 border border-[#D6CEC0]"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                    <input
                      type="text"
                      value={dp.notes}
                      onChange={(e) => {
                        const next = [...deliveryPartners];
                        next[idx] = { ...dp, notes: e.target.value };
                        setDeliveryPartners(next);
                      }}
                      placeholder="Customer delivery details & inspection notes"
                      className="md:col-span-6 px-2.5 py-1.5 border border-[#D6CEC0]"
                    />
                    <input
                      type="text"
                      value={dp.logoUrl || ''}
                      onChange={(e) => {
                        const next = [...deliveryPartners];
                        next[idx] = { ...dp, logoUrl: e.target.value };
                        setDeliveryPartners(next);
                      }}
                      placeholder="Custom Courier Logo URL (160×50 transparent PNG/WebP)"
                      className="md:col-span-4 px-2.5 py-1.5 border border-[#D6CEC0]"
                    />
                    <label className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 border border-[#171717] bg-[#FAF8F5] cursor-pointer hover:bg-[#F2EEE7]">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Logo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const optimized = await optimizeImageToWebP(file, 320);
                            const storageRef = ref(
                              storage,
                              `branding/courier-${dp.id}-${Date.now()}.webp`,
                            );
                            await uploadBytes(storageRef, optimized, { contentType: 'image/webp' });
                            const url = await getDownloadURL(storageRef);
                            const next = [...deliveryPartners];
                            next[idx] = { ...dp, logoUrl: url };
                            setDeliveryPartners(next);
                            showToast(`${dp.name} logo uploaded.`);
                          } catch {
                            showToast('Upload unavailable; paste courier logo URL directly.');
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            {deliveryPartners.length < 12 && (
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] p-3 grid grid-cols-1 md:grid-cols-5 gap-2 items-center">
                <input
                  type="text"
                  value={newCourierName}
                  onChange={(e) => setNewCourierName(e.target.value)}
                  placeholder="New Courier (e.g. Paperfly)"
                  className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs"
                />
                <input
                  type="text"
                  value={newCourierCoverage}
                  onChange={(e) => setNewCourierCoverage(e.target.value)}
                  placeholder="Coverage (All 64 Districts)"
                  className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs"
                />
                <input
                  type="text"
                  value={newCourierEta}
                  onChange={(e) => setNewCourierEta(e.target.value)}
                  placeholder="ETA (24–72 hrs)"
                  className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs"
                />
                <input
                  type="text"
                  value={newCourierTracking}
                  onChange={(e) => setNewCourierTracking(e.target.value)}
                  placeholder="Tracking URL"
                  className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCourierName.trim()) return;
                    setDeliveryPartners([
                      ...deliveryPartners,
                      {
                        id: `courier-${slugify(newCourierName)}-${Date.now().toString().slice(-4)}`,
                        name: newCourierName.trim(),
                        coverage: newCourierCoverage.trim() || 'Nationwide Bangladesh',
                        estimatedTime: newCourierEta.trim() || '24–72 hrs Delivery',
                        trackingUrl: newCourierTracking.trim(),
                        notes: 'Verified doorstep parcel dispatch with live status updates.',
                        enabled: true,
                      },
                    ]);
                    setNewCourierName('');
                    setNewCourierCoverage('');
                    setNewCourierEta('');
                    setNewCourierTracking('');
                  }}
                  className="px-4 py-2 bg-[#171717] text-white text-xs font-medium"
                >
                  + Add Courier Partner
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: ABOUT, CONTACT & POLICY PAGES */}
      {sectionTab === 'pages' && (
        <div className="space-y-5 bg-white border border-[#E6E0D6] p-6">
          <h3 className="text-sm font-semibold text-[#171717] border-b border-[#F0ECE4] pb-2">
            Storefront Information &amp; Legal Pages Copy
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">About Page Title</label>
              <input
                type="text"
                value={content.aboutTitle}
                onChange={(e) => setContent({ ...content, aboutTitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Headquarters Address</label>
              <input
                type="text"
                value={content.footerAddress}
                onChange={(e) => setContent({ ...content, footerAddress: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">About Paragraph 1</label>
              <textarea
                rows={3}
                value={content.aboutParagraph1}
                onChange={(e) => setContent({ ...content, aboutParagraph1: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">About Paragraph 2</label>
              <textarea
                rows={3}
                value={content.aboutParagraph2}
                onChange={(e) => setContent({ ...content, aboutParagraph2: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Contact Page Title</label>
              <input
                type="text"
                value={content.contactTitle}
                onChange={(e) => setContent({ ...content, contactTitle: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Service Hours</label>
              <input
                type="text"
                value={content.contactHours}
                onChange={(e) => setContent({ ...content, contactHours: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Privacy Policy Text</label>
              <textarea
                rows={3}
                value={content.privacyBody}
                onChange={(e) => setContent({ ...content, privacyBody: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Terms &amp; Conditions Text</label>
              <textarea
                rows={3}
                value={content.termsBody}
                onChange={(e) => setContent({ ...content, termsBody: e.target.value })}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Return &amp; Refund Policy Text</label>
            <textarea
              rows={2}
              value={content.returnsBody}
              onChange={(e) => setContent({ ...content, returnsBody: e.target.value })}
              className="w-full px-3 py-2 border border-[#D6CEC0] text-xs"
            />
          </div>
        </div>
      )}
    </form>
  );
};

export const AdminBackupsView: React.FC<{
  backups: DeletedBackup[];
  products: Product[];
  categories: Category[];
  coupons: Coupon[];
  banners: Banner[];
  ads: Advertisement[];
  settings: StoreSettings;
  actorRole: string;
  isHeadAdmin: boolean;
  onRequestDelete: (req: DeletePermissionRequest) => void;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}> = ({
  backups,
  products,
  categories,
  coupons,
  banners,
  ads,
  settings,
  actorRole,
  isHeadAdmin,
  onRequestDelete,
  onRefresh,
  showToast,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creatingSnapshot, setCreatingSnapshot] = useState(false);

  const handleCreateFullSnapshot = async () => {
    if (!isHeadAdmin) return;
    setCreatingSnapshot(true);
    try {
      await createDeletedBackup({
        entityType: 'snapshot',
        sourceCollection: 'storefront',
        sourceId: `full-${Date.now()}`,
        label: `Full Store Backup (${products.length} products · ${categories.length} categories)`,
        details: `${coupons.length} coupons · ${banners.length} banners · ${ads.length} ads`,
        payload: {
          settings,
          categories,
          products,
        },
      });
      await logAdminAction(
        actorRole,
        'CREATE_FULL_BACKUP',
        'backups',
        'storefront',
        `Captured full backup snapshot (${products.length} products)`,
      );
      await onRefresh();
      showToast('Full store backup saved & recorded in Source Releases.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create backup snapshot.');
    } finally {
      setCreatingSnapshot(false);
    }
  };

  const handleRestore = async (bkp: DeletedBackup) => {
    if (!isHeadAdmin || !bkp.id) return;
    setBusyId(bkp.id);
    try {
      const parsed = JSON.parse(bkp.payloadJson) as Record<string, unknown>;

      if (bkp.entityType === 'product') {
        await setDoc(doc(db, 'products', bkp.sourceId), {
          ...parsed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (bkp.entityType === 'category') {
        await setDoc(doc(db, 'categories', bkp.sourceId), {
          ...parsed,
          updatedAt: serverTimestamp(),
        });
      } else if (bkp.entityType === 'subcategory') {
        const subName = String(parsed.subcategory || '').trim();
        const cat = categories.find((c) => c.id === bkp.sourceId);
        if (cat && subName) {
          const nextSubs = Array.from(new Set([...cat.subcategories, subName]));
          await updateDoc(doc(db, 'categories', cat.id), {
            subcategories: nextSubs,
            updatedAt: serverTimestamp(),
          });
        }
      } else if (bkp.entityType === 'coupon') {
        await setDoc(doc(db, 'coupons', bkp.sourceId), {
          ...parsed,
          createdAt: serverTimestamp(),
        });
      } else if (bkp.entityType === 'banner') {
        await setDoc(doc(db, 'banners', bkp.sourceId), {
          ...parsed,
          updatedAt: serverTimestamp(),
        });
      } else if (bkp.entityType === 'advertisement') {
        await setDoc(doc(db, 'advertisements', bkp.sourceId), {
          ...parsed,
          updatedAt: serverTimestamp(),
        });
      } else if (bkp.entityType === 'review') {
        await setDoc(doc(db, 'reviews', bkp.sourceId), {
          ...parsed,
          createdAt: serverTimestamp(),
        });
      } else if (bkp.entityType === 'admin') {
        await setDoc(doc(db, 'admins', bkp.sourceId), {
          ...parsed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (bkp.entityType === 'paymentMethod') {
        const pm = parsed as unknown as PaymentMethodConfig;
        const existsAlready = settings.paymentMethods.some((m) => m.id === pm.id);
        const nextMethods = existsAlready
          ? settings.paymentMethods
          : [...settings.paymentMethods, pm];
        await setDoc(
          doc(db, 'settings', 'storefront'),
          { ...settings, paymentMethods: nextMethods, updatedAt: serverTimestamp() },
          { merge: true },
        );
      } else if (bkp.entityType === 'snapshot') {
        if (parsed.settings && typeof parsed.settings === 'object') {
          await setDoc(
            doc(db, 'settings', 'storefront'),
            { ...(parsed.settings as Record<string, unknown>), updatedAt: serverTimestamp() },
            { merge: true },
          );
        }
        if (Array.isArray(parsed.categories)) {
          for (const c of parsed.categories as Category[]) {
            await setDoc(doc(db, 'categories', c.id), {
              ...c,
              updatedAt: serverTimestamp(),
            });
          }
        }
        if (Array.isArray(parsed.products)) {
          for (const p of parsed.products as Product[]) {
            await setDoc(doc(db, 'products', p.id), {
              ...p,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      await updateDoc(doc(db, 'backups', bkp.id), { restored: true });
      await logAdminAction(
        actorRole,
        'RESTORE_BACKUP',
        bkp.sourceCollection,
        bkp.sourceId,
        `Restored ${bkp.entityType}: ${bkp.label}`,
      );
      await onRefresh();
      showToast(`Restored "${bkp.label}" back to live store.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to restore item.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadJson = (bkp: DeletedBackup) => {
    const blob = new Blob([bkp.payloadJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bkp.entityType}-${bkp.sourceId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E0D6] pb-4">
        <div>
          <h2 className="font-editorial text-3xl text-[#171717]">
            Backup &amp; Deleted Item Restore
          </h2>
          <p className="text-xs text-[#736D63]">
            Every deleted product, category, coupon, banner, ad, review, or payment method is automatically backed up here so you can restore it anytime.
          </p>
        </div>
        <button
          type="button"
          disabled={creatingSnapshot}
          onClick={handleCreateFullSnapshot}
          className="px-5 py-2.5 bg-[#171717] text-white text-xs font-medium hover:bg-[#8A6D32]"
        >
          {creatingSnapshot ? 'Saving Snapshot...' : '+ Create Full Store Backup'}
        </button>
      </div>

      <div className="bg-white border border-[#E6E0D6] divide-y divide-[#F0ECE4]">
        {backups.length === 0 ? (
          <p className="p-8 text-xs text-[#736D63]">
            No deleted items or snapshots stored yet. Whenever anything is deleted or backed up, it appears here for instant recovery.
          </p>
        ) : (
          backups.map((b) => (
            <div key={b.id} className="p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1 max-w-2xl">
                <p className="font-semibold text-[#171717]">
                  <span className="uppercase font-mono text-[#8A6D32] mr-2">[{b.entityType}]</span>
                  {b.label}
                  {b.restored && (
                    <span className="ml-2 text-[#166534] font-mono">· Restored</span>
                  )}
                </p>
                <p className="text-[#525252]">{b.details}</p>
                <p className="text-[11px] text-[#736D63]">
                  Source: {b.sourceCollection}/{b.sourceId} · By {b.deletedBy}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === b.id}
                  onClick={() => handleRestore(b)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#171717] text-white font-medium hover:bg-[#166534]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {busyId === b.id ? 'Restoring...' : 'Restore Item'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadJson(b)}
                  className="px-3 py-2 border border-[#D6CEC0] font-medium"
                >
                  JSON
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!b.id) return;
                    const backupDocId = b.id;
                    onRequestDelete({
                      title: 'Purge Backup Permanently',
                      targetType: 'Backup Record',
                      targetLabel: b.label,
                      details: 'Purging a backup removes the recovery copy permanently.',
                      onConfirm: async () => {
                        await deleteDoc(doc(db, 'backups', backupDocId));
                        await onRefresh();
                        showToast('Backup entry purged.');
                      },
                    });
                  }}
                  className="px-2.5 py-2 text-[#B91C1C]"
                >
                  Purge
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// Suppress unused import lint if icons reserved for future enhancements
void Check;
void Trash2;
void X;



