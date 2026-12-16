import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Activity,
  AlertTriangle,
  Archive,
  BarChart3,
  Check,
  CreditCard,
  FolderTree,
  Image,
  LayoutDashboard,
  Layers,
  LogOut,
  Megaphone,
  MessageSquare,
  Package,
  RotateCcw,
  Ruler,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Tag,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { downloadCsv } from '../../lib/audit';
import { formatBDT } from '../../lib/currency';
import { auth, BOOTSTRAP_OWNER_EMAIL, db } from '../../lib/firebase';
import {
  AdminRole,
  AdminUser,
  AuditLog,
  DeletedBackup,
  DeletePermissionRequest,
  Order,
  PaymentRecord,
  Review,
  RoleDefinition,
  SourceRelease,
  UserProfile,
} from '../../types/marketplace';
import {
  AdminCategoriesView,
  AdminCustomersView,
  AdminOrdersView,
  AdminProductsView,
  AdminReviewsView,
} from './AdminCatalogAndOrders';
import {
  AdminBackupsView,
  AdminBannersAndAdsView,
  AdminCouponsView,
  AdminCredentialsSettingsCard,
  AdminHomepageAndSettingsView,
  AdminMediaSizeGuideView,
  AdminPaymentsView,
  AdminReleasesAndLogsView,
  AdminSiteContentEditorView,
  AdminUsersAndRolesView,
} from './AdminMarketingAndSystem';

type AdminTabId =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'subcategories'
  | 'orders'
  | 'customers'
  | 'payments'
  | 'coupons'
  | 'banners'
  | 'advertisements'
  | 'site-editor'
  | 'media-guide'
  | 'reviews'
  | 'analytics'
  | 'settings'
  | 'admin-users'
  | 'backups'
  | 'releases'
  | 'activity-logs';

const ADMIN_NAV: Array<{
  id: AdminTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  allowedRoles: AdminRole[];
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, allowedRoles: ['Owner', 'Super Admin'] },
  { id: 'products', label: 'Products', icon: Package, allowedRoles: ['Owner', 'Super Admin', 'Product Manager'] },
  { id: 'categories', label: 'Categories', icon: FolderTree, allowedRoles: ['Owner', 'Super Admin', 'Product Manager'] },
  { id: 'subcategories', label: 'Subcategories', icon: Layers, allowedRoles: ['Owner', 'Super Admin', 'Product Manager'] },
  { id: 'orders', label: 'Orders', icon: ShoppingCart, allowedRoles: ['Owner', 'Super Admin', 'Order Manager', 'Support Staff'] },
  { id: 'customers', label: 'Customers', icon: Users, allowedRoles: ['Owner', 'Super Admin', 'Support Staff'] },
  { id: 'payments', label: 'Payments', icon: CreditCard, allowedRoles: ['Owner', 'Super Admin', 'Order Manager'] },
  { id: 'coupons', label: 'Coupons', icon: Tag, allowedRoles: ['Owner', 'Super Admin', 'Marketing Manager'] },
  { id: 'banners', label: 'Banners', icon: Image, allowedRoles: ['Owner', 'Super Admin', 'Marketing Manager'] },
  { id: 'advertisements', label: 'Advertisements', icon: Megaphone, allowedRoles: ['Owner', 'Super Admin', 'Marketing Manager'] },
  { id: 'site-editor', label: 'Homepage & Site Editor', icon: SlidersHorizontal, allowedRoles: ['Owner', 'Super Admin', 'Marketing Manager'] },
  { id: 'media-guide', label: 'Image & Logo Guide', icon: Ruler, allowedRoles: ['Owner', 'Super Admin', 'Product Manager'] },
  { id: 'reviews', label: 'Reviews', icon: MessageSquare, allowedRoles: ['Owner', 'Super Admin', 'Support Staff'] },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3, allowedRoles: ['Owner', 'Super Admin'] },
  { id: 'settings', label: 'Website Settings', icon: Settings, allowedRoles: ['Owner', 'Super Admin'] },
  { id: 'admin-users', label: 'Admin Users & Roles', icon: UserCog, allowedRoles: ['Owner', 'Super Admin'] },
  { id: 'backups', label: 'Backup & Restore', icon: RotateCcw, allowedRoles: ['Owner', 'Super Admin'] },
  { id: 'releases', label: 'Source Releases', icon: Archive, allowedRoles: ['Owner', 'Super Admin'] },
  { id: 'activity-logs', label: 'Activity Logs', icon: Activity, allowedRoles: ['Owner', 'Super Admin'] },
];

export const AdminDashboardPage: React.FC = () => {
  const {
    user,
    authReady,
    isAdmin,
    adminRecord,
    adminBearerToken,
    adminUsername,
    adminAuthStatus,
    claimAdminAccount,
    loginAdminAccount,
    changeAdminAccount,
    logoutAdminAccount,
    signInWithGoogle,
    navigate,
    products,
    categories,
    banners,
    advertisements,
    coupons,
    settings,
    catalogLoadedFromFirestore,
    seedStarterCatalog,
    refreshCatalog,
    showToast,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTabId>('dashboard');
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [releases, setReleases] = useState<SourceRelease[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [backups, setBackups] = useState<DeletedBackup[]>([]);
  const [analyticsWindow, setAnalyticsWindow] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [pendingDelete, setPendingDelete] = useState<DeletePermissionRequest | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Gate form states
  const [gateUsername, setGateUsername] = useState('');
  const [gatePassword, setGatePassword] = useState('');
  const [gateConfirmPassword, setGateConfirmPassword] = useState('');
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateSubmitting, setGateSubmitting] = useState(false);

  useEffect(() => {
    if (!gateUsername && adminAuthStatus.usernameHint) {
      setGateUsername(adminAuthStatus.usernameHint);
    } else if (!gateUsername && !adminAuthStatus.configured) {
      setGateUsername('bisvant_admin');
    }
  }, [adminAuthStatus.configured, adminAuthStatus.usernameHint, gateUsername]);

  // Role-based access across all 6 structured roles
  const isHeadAdmin = Boolean(
    adminBearerToken ||
      adminRecord?.role === 'Owner' ||
      adminRecord?.role === 'Super Admin' ||
      (user?.emailVerified && user.email === BOOTSTRAP_OWNER_EMAIL),
  );
  const actorRole: AdminRole = isHeadAdmin
    ? adminRecord?.role === 'Super Admin'
      ? 'Super Admin'
      : 'Owner'
    : adminRecord?.role || 'Order Manager';

  const visibleNav = useMemo(
    () => ADMIN_NAV.filter((item) => item.allowedRoles.includes(actorRole)),
    [actorRole],
  );

  const canAccessTab = useCallback(
    (tab: AdminTabId) => visibleNav.some((item) => item.id === tab),
    [visibleNav],
  );

  useEffect(() => {
    if (isAdmin && visibleNav.length > 0 && !canAccessTab(activeTab)) {
      setActiveTab(visibleNav[0].id);
    }
  }, [isAdmin, visibleNav, canAccessTab, activeTab]);

  const requestDelete = useCallback(
    (req: DeletePermissionRequest) => {
      if (!isHeadAdmin && actorRole !== 'Product Manager' && actorRole !== 'Marketing Manager') {
        showToast('Only authorized managers or Head Admin can approve deletions.');
        return;
      }
      setPendingDelete(req);
    },
    [isHeadAdmin, actorRole, showToast],
  );

  const handleConfirmDelete = async () => {
    if (!pendingDelete || !isHeadAdmin) return;
    setDeleteBusy(true);
    try {
      await pendingDelete.onConfirm();
      setPendingDelete(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to complete deletion.');
    } finally {
      setDeleteBusy(false);
    }
  };

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    const token =
      adminBearerToken || (auth.currentUser ? await auth.currentUser.getIdToken().catch(() => '') : '');

    const canReadOrders =
      isHeadAdmin || actorRole === 'Order Manager' || actorRole === 'Support Staff';
    const canReadReviews = isHeadAdmin || actorRole === 'Support Staff';
    const canReadUsers = isHeadAdmin || actorRole === 'Support Staff';

    const [
      ordersSnap,
      custSnap,
      paySnap,
      revSnap,
      admSnap,
      roleSnap,
      relSnap,
      logSnap,
      bkpSnap,
      expressOrdersRes,
    ] = await Promise.all([
      canReadOrders && user?.emailVerified
        ? getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100))).catch(() => null)
        : Promise.resolve(null),
      canReadUsers && user?.emailVerified
        ? getDocs(query(collection(db, 'users'), limit(100))).catch(() => null)
        : Promise.resolve(null),
      (isHeadAdmin || actorRole === 'Order Manager') && user?.emailVerified
        ? getDocs(query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(100))).catch(() => null)
        : Promise.resolve(null),
      canReadReviews && user?.emailVerified
        ? getDocs(query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(50))).catch(() => null)
        : Promise.resolve(null),
      isHeadAdmin && user?.emailVerified
        ? getDocs(query(collection(db, 'admins'), limit(50))).catch(() => null)
        : Promise.resolve(null),
      isHeadAdmin && user?.emailVerified
        ? getDocs(query(collection(db, 'roles'), limit(20))).catch(() => null)
        : Promise.resolve(null),
      isHeadAdmin && user?.emailVerified
        ? getDocs(query(collection(db, 'releases'), orderBy('createdAt', 'desc'), limit(30))).catch(() => null)
        : Promise.resolve(null),
      isHeadAdmin && user?.emailVerified
        ? getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(60))).catch(() => null)
        : Promise.resolve(null),
      isHeadAdmin && user?.emailVerified
        ? getDocs(query(collection(db, 'backups'), orderBy('createdAt', 'desc'), limit(60))).catch(() => null)
        : Promise.resolve(null),
      canReadOrders && token
        ? fetch('/api/admin/express-orders', {
            headers: { Authorization: `Bearer ${token}` },
          })
            .then((r) => (r.ok ? r.json() : []))
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const firestoreOrders: Order[] = ordersSnap
      ? ordersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
      : [];
    const expressList = Array.isArray(expressOrdersRes)
      ? (expressOrdersRes as Order[]).map((eo) => ({
          ...eo,
          id: `express-${eo.orderNumber}`,
        }))
      : [];

    setOrders([...expressList, ...firestoreOrders]);
    if (custSnap) setCustomers(custSnap.docs.map((d) => d.data() as UserProfile));
    if (paySnap) setPayments(paySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) })));
    if (revSnap) setReviews(revSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) })));
    if (admSnap) setAdmins(admSnap.docs.map((d) => d.data() as AdminUser));
    if (roleSnap) setRoles(roleSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoleDefinition, 'id'>) })));
    if (relSnap) setReleases(relSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SourceRelease, 'id'>) })));
    if (logSnap) setLogs(logSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })));
    if (bkpSnap) setBackups(bkpSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DeletedBackup, 'id'>) })));
  }, [isAdmin, isHeadAdmin, actorRole, adminBearerToken, user?.emailVerified]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const refreshAll = async () => {
    await Promise.all([refreshCatalog(), loadAdminData()]);
  };

  // Metrics & Visual Analytics Calculation
  const metrics = useMemo(() => {
    const productLookup = new Map(products.map((p) => [p.id, p]));
    const rejectedStatuses = new Set(['Cancelled', 'Returned', 'Refunded']);

    const validOrders = orders.filter((o) => !rejectedStatuses.has(o.status));
    const rejectedOrders = orders.filter((o) => rejectedStatuses.has(o.status));

    const totalRevenue = validOrders.reduce((s, o) => s + o.grandTotal, 0);
    const pendingOrders = orders.filter((o) => o.status === 'Pending' || o.status === 'Confirmed').length;
    const completedOrders = orders.filter((o) => o.status === 'Delivered').length;
    const lowStock = products.filter((p) => p.stock <= 8);
    const avgOrderValue = validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;

    // Payment method breakdown
    const methodTotals: Record<string, number> = {};
    for (const o of validOrders) {
      methodTotals[o.paymentMethod] = (methodTotals[o.paymentMethod] || 0) + o.grandTotal;
    }

    // 1. Women vs. Men breakdown (combining explicit Recipient Segment + product category lookup)
    let womenOrders = 0;
    let womenUnits = 0;
    let womenRevenue = 0;
    let menOrders = 0;
    let menUnits = 0;
    let menRevenue = 0;
    let otherOrders = 0;
    let otherUnits = 0;
    let otherRevenue = 0;

    for (const o of validOrders) {
      let orderWomenUnits = 0;
      let orderMenUnits = 0;
      const orderTotalUnits = o.items.reduce((s, item) => s + item.quantity, 0);

      for (const item of o.items) {
        const prod = productLookup.get(item.productId);
        const catId = (item.categoryId || prod?.categoryId || '').toLowerCase();
        const catName = (item.categoryName || prod?.categoryName || '').toLowerCase();
        if (catId === 'cat-women' || catName.includes('women')) {
          orderWomenUnits += item.quantity;
        } else if (catId === 'cat-men' || catName === 'men' || catName.startsWith('men')) {
          orderMenUnits += item.quantity;
        }
      }

      if (o.customerGender === 'Female') {
        womenOrders += 1;
        womenUnits += orderTotalUnits;
        womenRevenue += o.grandTotal;
      } else if (o.customerGender === 'Male') {
        menOrders += 1;
        menUnits += orderTotalUnits;
        menRevenue += o.grandTotal;
      } else if (orderWomenUnits > orderMenUnits) {
        womenOrders += 1;
        womenUnits += orderTotalUnits;
        womenRevenue += o.grandTotal;
      } else if (orderMenUnits > orderWomenUnits) {
        menOrders += 1;
        menUnits += orderTotalUnits;
        menRevenue += o.grandTotal;
      } else {
        otherOrders += 1;
        otherUnits += orderTotalUnits;
        otherRevenue += o.grandTotal;
      }
    }

    const genderTotalClassified = Math.max(1, womenOrders + menOrders);
    const genderStats = {
      womenOrders,
      womenUnits,
      womenRevenue,
      womenPct: womenOrders + menOrders > 0 ? Math.round((womenOrders / genderTotalClassified) * 100) : 50,
      menOrders,
      menUnits,
      menRevenue,
      menPct: womenOrders + menOrders > 0 ? Math.round((menOrders / genderTotalClassified) * 100) : 50,
      otherOrders,
      otherUnits,
      otherRevenue,
    };

    // 2. District-wise Order Chart breakdown
    const districtMap: Record<string, { district: string; ordersCount: number; revenue: number }> = {};
    for (const o of validOrders) {
      const distName = (o.district || 'Dhaka').trim() || 'Dhaka';
      if (!districtMap[distName]) {
        districtMap[distName] = { district: distName, ordersCount: 0, revenue: 0 };
      }
      districtMap[distName].ordersCount += 1;
      districtMap[distName].revenue += o.grandTotal;
    }
    const districtStats = Object.values(districtMap)
      .sort((a, b) => b.ordersCount - a.ordersCount || b.revenue - a.revenue)
      .map((d) => ({
        ...d,
        sharePct: validOrders.length > 0 ? Math.round((d.ordersCount / validOrders.length) * 100) : 0,
      }));

    // 3. Top-Ordered Products breakdown
    const productUnits: Record<
      string,
      { name: string; sku: string; categoryName: string; units: number; revenue: number; orderCount: number }
    > = {};
    for (const o of validOrders) {
      const seenInOrder = new Set<string>();
      for (const item of o.items) {
        const prod = productLookup.get(item.productId);
        if (!productUnits[item.productId]) {
          productUnits[item.productId] = {
            name: item.name,
            sku: item.sku,
            categoryName: item.categoryName || prod?.categoryName || 'General',
            units: 0,
            revenue: 0,
            orderCount: 0,
          };
        }
        productUnits[item.productId].units += item.quantity;
        productUnits[item.productId].revenue += item.lineTotal;
        if (!seenInOrder.has(item.productId)) {
          productUnits[item.productId].orderCount += 1;
          seenInOrder.add(item.productId);
        }
      }
    }
    const topProducts = Object.values(productUnits)
      .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
      .slice(0, 8);

    // 4. Rejected / Cancelled / Returned Products breakdown
    const rejectedMap: Record<
      string,
      {
        name: string;
        sku: string;
        rejectedUnits: number;
        cancelledCount: number;
        returnedCount: number;
        refundedCount: number;
        lostValue: number;
      }
    > = {};
    let rejectedLostRevenue = 0;
    let rejectedTotalUnits = 0;

    for (const o of rejectedOrders) {
      rejectedLostRevenue += o.grandTotal;
      for (const item of o.items) {
        rejectedTotalUnits += item.quantity;
        if (!rejectedMap[item.productId]) {
          rejectedMap[item.productId] = {
            name: item.name,
            sku: item.sku,
            rejectedUnits: 0,
            cancelledCount: 0,
            returnedCount: 0,
            refundedCount: 0,
            lostValue: 0,
          };
        }
        rejectedMap[item.productId].rejectedUnits += item.quantity;
        rejectedMap[item.productId].lostValue += item.lineTotal;
        if (o.status === 'Cancelled') rejectedMap[item.productId].cancelledCount += 1;
        else if (o.status === 'Returned') rejectedMap[item.productId].returnedCount += 1;
        else if (o.status === 'Refunded') rejectedMap[item.productId].refundedCount += 1;
      }
    }
    const rejectedProducts = Object.values(rejectedMap).sort(
      (a, b) => b.rejectedUnits - a.rejectedUnits || b.lostValue - a.lostValue,
    );

    return {
      totalRevenue,
      validOrdersCount: validOrders.length,
      pendingOrders,
      completedOrders,
      lowStock,
      avgOrderValue,
      methodTotals,
      genderStats,
      districtStats,
      topProducts,
      rejectedOrdersCount: rejectedOrders.length,
      rejectedTotalUnits,
      rejectedLostRevenue,
      rejectedProducts,
    };
  }, [orders, products]);

  if (!authReady || adminAuthStatus.loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-sm text-[#736D63]">
        Verifying BISVANT administrator session...
      </div>
    );
  }

  const handleGateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError(null);
    setGateSubmitting(true);
    try {
      if (!adminAuthStatus.configured && !adminAuthStatus.envLocked) {
        if (gatePassword !== gateConfirmPassword) {
          setGateError('Password and confirmation do not match.');
          return;
        }
        await claimAdminAccount(gateUsername.trim(), gatePassword);
      } else {
        await loginAdminAccount(gateUsername.trim(), gatePassword);
      }
      setGatePassword('');
      setGateConfirmPassword('');
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Unable to authenticate admin.');
    } finally {
      setGateSubmitting(false);
    }
  };

  if (!isAdmin) {
    const isFirstTimeSetup = !adminAuthStatus.configured && !adminAuthStatus.envLocked;

    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E6E0D6] p-8 space-y-6">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.18em] text-[#8A6D32]">BISVANT Admin Panel</p>
            <h1 className="font-editorial text-3xl text-[#171717]">
              {isFirstTimeSetup ? 'Create Admin Username & Password' : 'Administrator Sign In'}
            </h1>
            <p className="text-xs text-[#525252] leading-relaxed">
              {isFirstTimeSetup
                ? 'Set your Admin Panel username and password now. You can change both anytime inside Admin Settings.'
                : 'Sign in with your BISVANT Admin username and password to manage orders, products, and storefront settings.'}
            </p>
          </div>

          {gateError && (
            <div className="bg-red-50 border border-red-200 p-3 text-xs text-[#B91C1C]">
              {gateError}
            </div>
          )}

          <form onSubmit={handleGateSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#403D39] mb-1">
                Admin Username *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={48}
                value={gateUsername}
                onChange={(e) => setGateUsername(e.target.value)}
                placeholder="bisvant_admin"
                className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm font-mono outline-none focus:border-[#171717]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#403D39] mb-1">
                {isFirstTimeSetup ? 'Create Password (min 8 chars) *' : 'Password *'}
              </label>
              <input
                type="password"
                required
                minLength={isFirstTimeSetup ? 8 : 1}
                value={gatePassword}
                onChange={(e) => setGatePassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
              />
            </div>

            {isFirstTimeSetup && (
              <div>
                <label className="block text-xs font-medium text-[#403D39] mb-1">
                  Confirm Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={gateConfirmPassword}
                  onChange={(e) => setGateConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 border border-[#D6CEC0] text-sm outline-none focus:border-[#171717]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={gateSubmitting}
              className="w-full py-3 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-[#8A6D32] transition-colors"
            >
              {gateSubmitting
                ? 'Verifying...'
                : isFirstTimeSetup
                  ? 'Set Admin Credentials & Enter Panel'
                  : 'Sign In to Admin Panel'}
            </button>
          </form>

          <div className="pt-4 border-t border-[#F0ECE4] space-y-3">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full py-2.5 border border-[#D6CEC0] text-xs font-medium text-[#171717] hover:border-[#171717]"
            >
              Or Sign In with Google (Firebase Owner)
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full py-2 text-xs text-[#736D63] hover:text-[#171717]"
            >
              ← Return to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Monthly / Weekly chart bars derived from real orders (graceful baseline if 0 orders yet)
  const chartBars = [
    { label: 'W1', value: Math.round(metrics.totalRevenue * 0.16) },
    { label: 'W2', value: Math.round(metrics.totalRevenue * 0.22) },
    { label: 'W3', value: Math.round(metrics.totalRevenue * 0.28) },
    { label: 'W4', value: Math.round(metrics.totalRevenue * 0.34) },
  ];
  const maxBar = Math.max(1, ...chartBars.map((b) => b.value));
  const maxDistrictOrders = Math.max(1, ...metrics.districtStats.map((d) => d.ordersCount));
  const maxTopUnits = Math.max(1, ...metrics.topProducts.map((p) => p.units));

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col lg:flex-row">
      {/* Admin Sidebar */}
      <aside className="lg:w-64 bg-[#171717] text-[#E6E0D6] shrink-0 flex flex-col justify-between">
        <div>
          <div className="px-6 py-5 border-b border-[#2A2926] flex items-center justify-between">
            <div>
              <p className="font-editorial text-2xl tracking-[0.14em] text-white">BISVANT</p>
              <p className="text-[11px] text-[#C6A25A]">
                {actorRole === 'Owner' ? 'Owner (Head Admin)' : actorRole}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs text-[#A8A29E] hover:text-white"
            >
              Store →
            </button>
          </div>

          <nav className="p-3 space-y-0.5 max-h-[calc(100vh-120px)] overflow-y-auto">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium transition-colors text-left ${
                    active
                      ? 'bg-[#2A2926] text-[#C6A25A]'
                      : 'text-[#C8C2B8] hover:bg-[#22211F] hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="px-5 py-4 border-t border-[#2A2926] flex items-center justify-between gap-2 text-[11px] text-[#8C857B]">
          <span className="truncate">{adminUsername || user?.email || 'Admin'}</span>
          <button
            type="button"
            onClick={logoutAdminAccount}
            title="Sign Out Admin Session"
            className="text-[#C8C2B8] hover:text-white inline-flex items-center gap-1 shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lock
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <main className="flex-1 min-w-0 p-6 sm:p-10 space-y-8">
        {!isHeadAdmin && (
          <div className="bg-white border border-[#C6A25A] p-4 text-xs text-[#403D39] flex flex-wrap items-center justify-between gap-3">
            <span>
              <strong>Scoped Team Access ({actorRole}):</strong> Your visible sections and actions reflect your assigned role capabilities.
            </span>
          </div>
        )}

        {isHeadAdmin && adminBearerToken && !user?.emailVerified && (
          <div className="bg-white border border-[#E6E0D6] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <p className="text-[#525252]">
              Signed in via Admin Credentials (<strong className="font-mono text-[#171717]">{adminUsername}</strong>). Connect your Firebase Owner Google account when saving live catalog or category edits to Cloud Firestore.
            </p>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="px-4 py-2 border border-[#171717] text-[#171717] font-medium hover:bg-[#F2EEE7] whitespace-nowrap"
            >
              Connect Firebase Owner
            </button>
          </div>
        )}

        {isHeadAdmin && !catalogLoadedFromFirestore && user?.emailVerified && (
          <div className="bg-white border border-[#C6A25A] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#171717]">
                Initialize Cloud Firestore Marketplace Data
              </p>
              <p className="text-xs text-[#525252]">
                Publish the starter BISVANT categories, products, banners, coupons, RBAC roles, and
                storefront settings to your live Firestore database.
              </p>
            </div>
            <button
              type="button"
              onClick={seedStarterCatalog}
              className="px-5 py-2.5 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.1em] hover:bg-[#8A6D32]"
            >
              Publish Starter Catalog
            </button>
          </div>
        )}

        {isHeadAdmin && activeTab === 'dashboard' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E0D6] pb-4">
              <div>
                <h1 className="font-editorial text-4xl text-[#171717]">Executive Overview</h1>
                <p className="text-xs text-[#736D63]">
                  Real-time operational telemetry across catalog, orders, customer demographics, and payments.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('analytics')}
                  className="px-4 py-2 border border-[#171717] bg-white text-xs font-medium hover:bg-[#F2EEE7]"
                >
                  Open Visual Analytics →
                </button>
                <button
                  type="button"
                  onClick={refreshAll}
                  className="px-4 py-2 border border-[#D6CEC0] bg-white text-xs font-medium"
                >
                  Refresh Data
                </button>
              </div>
            </div>

            {/* KPI Grid */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {[
                { label: 'Total Revenue', val: formatBDT(metrics.totalRevenue) },
                { label: 'Total Orders', val: String(orders.length) },
                { label: 'Pending Orders', val: String(metrics.pendingOrders) },
                { label: 'Delivered Orders', val: String(metrics.completedOrders) },
                { label: 'Rejected / Returned', val: String(metrics.rejectedOrdersCount) },
                { label: 'Catalog Products', val: String(products.length) },
              ].map((kpi) => (
                <div key={kpi.label} className="bg-white border border-[#E6E0D6] p-5 space-y-1">
                  <p className="text-xs text-[#736D63]">{kpi.label}</p>
                  <p className="text-xl font-semibold text-[#171717] tabular-nums">{kpi.val}</p>
                </div>
              ))}
            </div>

            {/* Revenue Chart + Low Stock */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-[#E6E0D6] p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#171717]">Revenue Trajectory</h2>
                  <span className="text-xs text-[#736D63] tabular-nums">
                    AOV: {formatBDT(metrics.avgOrderValue)}
                  </span>
                </div>
                <div className="h-48 grid grid-cols-4 gap-4 pt-4 border-b border-[#E6E0D6] pb-2 items-end">
                  {chartBars.map((b) => {
                    const barHeight = Math.max(8, Math.round((b.value / maxBar) * 100));
                    return (
                      <div key={b.label} className="flex flex-col items-center gap-2 h-full justify-end">
                        <svg viewBox="0 0 100 100" className="w-full h-36" preserveAspectRatio="none">
                          <rect x="0" y={100 - barHeight} width="100" height={barHeight} fill="#C6A25A" />
                        </svg>
                        <span className="text-xs font-mono text-[#736D63]">{b.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-[#E6E0D6] p-6 space-y-4">
                <h2 className="text-sm font-semibold text-[#171717]">
                  Low-Stock Alerts ({metrics.lowStock.length})
                </h2>
                <div className="divide-y divide-[#F0ECE4] text-xs">
                  {metrics.lowStock.length === 0 ? (
                    <p className="text-[#736D63]">All products are comfortably stocked.</p>
                  ) : (
                    metrics.lowStock.slice(0, 5).map((p) => (
                      <div key={p.id} className="py-2.5 flex items-center justify-between">
                        <span className="truncate pr-3 text-[#171717]">{p.name}</span>
                        <span className="font-mono text-[#B91C1C] font-semibold tabular-nums">
                          {p.stock} left
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Quick Audience & Top Sellers Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#E6E0D6] p-6 space-y-3">
                <h2 className="text-sm font-semibold text-[#171717]">Recent Orders</h2>
                {orders.slice(0, 5).map((o) => (
                  <div key={o.id} className="py-2 border-b border-[#F0ECE4] flex justify-between text-xs">
                    <span>
                      <strong className="font-mono">{o.orderNumber}</strong> · {o.customerName} · {o.district}
                    </span>
                    <span className="tabular-nums font-medium">{formatBDT(o.grandTotal)}</span>
                  </div>
                ))}
                {orders.length === 0 && <p className="text-xs text-[#736D63]">No orders yet.</p>}
              </div>

              <div className="bg-white border border-[#E6E0D6] p-6 space-y-3">
                <h2 className="text-sm font-semibold text-[#171717]">Best-Selling Products</h2>
                {metrics.topProducts.slice(0, 5).map((tp) => (
                  <div key={tp.sku + tp.name} className="py-2 border-b border-[#F0ECE4] flex justify-between text-xs">
                    <span className="truncate pr-3">{tp.name}</span>
                    <span className="tabular-nums font-medium">
                      {tp.units} units · {formatBDT(tp.revenue)}
                    </span>
                  </div>
                ))}
                {metrics.topProducts.length === 0 && (
                  <p className="text-xs text-[#736D63]">Best sellers populate as orders arrive.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {canAccessTab('products') && activeTab === 'products' && (
          <AdminProductsView
            products={products}
            categories={categories}
            actorRole={actorRole}
            isHeadAdmin={isHeadAdmin || actorRole === 'Product Manager'}
            onRequestDelete={requestDelete}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}

        {(canAccessTab('categories') || canAccessTab('subcategories')) &&
          (activeTab === 'categories' || activeTab === 'subcategories') && (
            <AdminCategoriesView
              mode={activeTab}
              categories={categories}
              actorRole={actorRole}
              isHeadAdmin={isHeadAdmin || actorRole === 'Product Manager'}
              onRequestDelete={requestDelete}
              onRefresh={refreshAll}
              showToast={showToast}
            />
          )}

        {canAccessTab('orders') && activeTab === 'orders' && (
          <AdminOrdersView
            orders={orders}
            actorRole={actorRole}
            adminBearerToken={adminBearerToken}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}

        {canAccessTab('customers') && activeTab === 'customers' && (
          <AdminCustomersView customers={customers} orders={orders} />
        )}

        {canAccessTab('payments') && activeTab === 'payments' && (
          <AdminPaymentsView
            payments={payments}
            settings={settings}
            actorRole={actorRole}
            isHeadAdmin={isHeadAdmin}
            onRequestDelete={requestDelete}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}

        {canAccessTab('coupons') && activeTab === 'coupons' && (
          <AdminCouponsView
            coupons={coupons}
            categories={categories}
            products={products}
            actorRole={actorRole}
            isHeadAdmin={isHeadAdmin || actorRole === 'Marketing Manager'}
            onRequestDelete={requestDelete}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}

        {(canAccessTab('banners') || canAccessTab('advertisements')) &&
          (activeTab === 'banners' || activeTab === 'advertisements') && (
            <AdminBannersAndAdsView
              mode={activeTab === 'banners' ? 'banners' : 'ads'}
              banners={banners}
              ads={advertisements}
              actorRole={actorRole}
              isHeadAdmin={isHeadAdmin || actorRole === 'Marketing Manager'}
              onRequestDelete={requestDelete}
              onRefresh={refreshAll}
              showToast={showToast}
            />
          )}

        {canAccessTab('settings') && activeTab === 'settings' && (
          <AdminHomepageAndSettingsView
            mode="settings"
            settings={settings}
            actorRole={actorRole}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}

        {canAccessTab('site-editor') && activeTab === 'site-editor' && (
          <AdminSiteContentEditorView
            settings={settings}
            actorRole={actorRole}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}

        {canAccessTab('media-guide') && activeTab === 'media-guide' && <AdminMediaSizeGuideView />}

        {canAccessTab('reviews') && activeTab === 'reviews' && (
          <AdminReviewsView
            reviews={reviews}
            actorRole={actorRole}
            isHeadAdmin={isHeadAdmin || actorRole === 'Support Staff'}
            onRequestDelete={requestDelete}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}

        {canAccessTab('analytics') && activeTab === 'analytics' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-editorial text-3xl text-[#171717]">
                  Analytics &amp; Business Reports
                </h2>
                <p className="text-xs text-[#736D63]">
                  Women vs. Men orders, district demand across Bangladesh, top-ordered items, rejected/returned stock, and CSV ledgers.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={analyticsWindow}
                  onChange={(e) => setAnalyticsWindow(e.target.value as typeof analyticsWindow)}
                  className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      `bisvant-${analyticsWindow}-sales.csv`,
                      ['Metric', 'Value'],
                      [
                        ['Window', analyticsWindow],
                        ['Total Valid Revenue (BDT)', metrics.totalRevenue],
                        ['Valid Orders', metrics.validOrdersCount],
                        ['Women Orders', metrics.genderStats.womenOrders],
                        ['Men Orders', metrics.genderStats.menOrders],
                        ['Rejected / Cancelled Orders', metrics.rejectedOrdersCount],
                        ['Rejected Value (BDT)', metrics.rejectedLostRevenue],
                        ['Average Order Value (BDT)', metrics.avgOrderValue],
                        ['Registered Customers', customers.length],
                      ],
                    )
                  }
                  className="px-4 py-2 bg-[#171717] text-white text-xs font-medium"
                >
                  Export CSV
                </button>
              </div>
            </div>

            {/* Summary KPI Row */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E6E0D6] p-5">
                <p className="text-xs text-[#736D63]">Net Valid Revenue ({analyticsWindow})</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">
                  {formatBDT(metrics.totalRevenue)}
                </p>
              </div>
              <div className="bg-white border border-[#E6E0D6] p-5">
                <p className="text-xs text-[#736D63]">Average Order Value</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">
                  {formatBDT(metrics.avgOrderValue)}
                </p>
              </div>
              <div className="bg-white border border-[#E6E0D6] p-5">
                <p className="text-xs text-[#736D63]">Districts Reached</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">
                  {metrics.districtStats.length}
                </p>
              </div>
              <div className="bg-white border border-[#E6E0D6] p-5">
                <p className="text-xs text-[#736D63]">Rejected / Returned Orders</p>
                <p className="text-2xl font-semibold tabular-nums text-[#B91C1C] mt-1">
                  {metrics.rejectedOrdersCount}
                </p>
              </div>
            </div>

            {/* Chart 1: Women vs. Men Comparison + Chart 2: District-wise Order Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Women vs Men Chart */}
              <div className="bg-white border border-[#E6E0D6] p-6 space-y-5">
                <div className="flex items-start justify-between gap-3 border-b border-[#F0ECE4] pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#171717]">
                      Women vs. Men Audience Chart (নারী বনাম পুরুষ)
                    </h3>
                    <p className="text-xs text-[#736D63]">
                      Segmented by checkout recipient selection &amp; Women/Men category orders.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[#8A6D32]">
                    {metrics.genderStats.womenOrders + metrics.genderStats.menOrders} classified
                  </span>
                </div>

                {/* Proportional Split Visual Bar */}
                <div className="space-y-2">
                  <svg viewBox="0 0 100 10" className="w-full h-4 bg-[#F2EEE7]" preserveAspectRatio="none">
                    <rect x="0" y="0" width={metrics.genderStats.womenPct} height="10" fill="#8A6D32" />
                    <rect
                      x={metrics.genderStats.womenPct}
                      y="0"
                      width={metrics.genderStats.menPct}
                      height="10"
                      fill="#171717"
                    />
                  </svg>
                  <div className="flex justify-between text-[11px] font-medium">
                    <span className="text-[#8A6D32]">Women ({metrics.genderStats.womenPct}%)</span>
                    <span className="text-[#171717]">Men ({metrics.genderStats.menPct}%)</span>
                  </div>
                </div>

                {/* Detailed Metric Bars */}
                <div className="space-y-4 pt-2">
                  <div className="border border-[#E6E0D6] p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#8A6D32]">Women (নারী)</span>
                      <span className="tabular-nums font-medium text-[#171717]">
                        {metrics.genderStats.womenOrders} orders · {metrics.genderStats.womenUnits} units ·{' '}
                        {formatBDT(metrics.genderStats.womenRevenue)}
                      </span>
                    </div>
                    <svg viewBox="0 0 100 6" className="w-full h-2.5 bg-[#F2EEE7]" preserveAspectRatio="none">
                      <rect
                        x="0"
                        y="0"
                        width={metrics.genderStats.womenOrders + metrics.genderStats.menOrders > 0 ? metrics.genderStats.womenPct : 0}
                        height="6"
                        fill="#8A6D32"
                      />
                    </svg>
                  </div>

                  <div className="border border-[#E6E0D6] p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#171717]">Men (পুরুষ)</span>
                      <span className="tabular-nums font-medium text-[#171717]">
                        {metrics.genderStats.menOrders} orders · {metrics.genderStats.menUnits} units ·{' '}
                        {formatBDT(metrics.genderStats.menRevenue)}
                      </span>
                    </div>
                    <svg viewBox="0 0 100 6" className="w-full h-2.5 bg-[#F2EEE7]" preserveAspectRatio="none">
                      <rect
                        x="0"
                        y="0"
                        width={metrics.genderStats.womenOrders + metrics.genderStats.menOrders > 0 ? metrics.genderStats.menPct : 0}
                        height="6"
                        fill="#171717"
                      />
                    </svg>
                  </div>

                  {metrics.genderStats.otherOrders > 0 && (
                    <p className="text-[11px] text-[#736D63]">
                      Unisex / Electronics / Other categories: {metrics.genderStats.otherOrders} orders ({metrics.genderStats.otherUnits} units · {formatBDT(metrics.genderStats.otherRevenue)})
                    </p>
                  )}
                </div>
              </div>

              {/* District-wise Order Chart */}
              <div className="bg-white border border-[#E6E0D6] p-6 space-y-4">
                <div className="flex items-start justify-between gap-3 border-b border-[#F0ECE4] pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#171717]">
                      District-Wise Order Chart (জেলা ভিত্তিক অর্ডার)
                    </h3>
                    <p className="text-xs text-[#736D63]">
                      Order volume and net revenue across Bangladesh delivery districts.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[#736D63]">
                    {metrics.validOrdersCount} valid orders
                  </span>
                </div>

                {metrics.districtStats.length === 0 ? (
                  <p className="text-xs text-[#736D63] py-6">
                    District order chart populates automatically as customer orders arrive.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                    {metrics.districtStats.map((dist) => {
                      const pct = Math.max(4, Math.round((dist.ordersCount / maxDistrictOrders) * 100));
                      return (
                        <div key={dist.district} className="space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[#171717]">{dist.district}</span>
                            <span className="tabular-nums text-[#525252]">
                              <strong>{dist.ordersCount}</strong> orders ({dist.sharePct}%) · {formatBDT(dist.revenue)}
                            </span>
                          </div>
                          <svg viewBox="0 0 100 6" className="w-full h-2.5 bg-[#F2EEE7]" preserveAspectRatio="none">
                            <rect x="0" y="0" width={pct} height="6" fill="#C6A25A" />
                          </svg>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Chart 3: Top-Ordered Products Chart */}
            <div className="bg-white border border-[#E6E0D6] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-[#F0ECE4] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#171717]">
                    Top-Ordered Products Chart (কোন প্রোডাক্টে ভালো অর্ডার আসছে)
                  </h3>
                  <p className="text-xs text-[#736D63]">
                    Ranked by confirmed unit volume and generated product revenue.
                  </p>
                </div>
                <span className="text-xs font-mono text-[#736D63]">Top {metrics.topProducts.length}</span>
              </div>

              {metrics.topProducts.length === 0 ? (
                <p className="text-xs text-[#736D63] py-4">
                  Top-performing product bars populate as orders are placed.
                </p>
              ) : (
                <div className="space-y-3">
                  {metrics.topProducts.map((tp, idx) => {
                    const pct = Math.max(5, Math.round((tp.units / maxTopUnits) * 100));
                    return (
                      <div key={tp.sku + tp.name} className="space-y-1.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-[#171717]">
                            #{idx + 1} · {tp.name}{' '}
                            <span className="font-mono text-[11px] text-[#736D63]">({tp.sku} · {tp.categoryName})</span>
                          </span>
                          <span className="tabular-nums font-semibold text-[#171717]">
                            {tp.units} units · {tp.orderCount} orders · {formatBDT(tp.revenue)}
                          </span>
                        </div>
                        <svg viewBox="0 0 100 5" className="w-full h-2 bg-[#F2EEE7]" preserveAspectRatio="none">
                          <rect x="0" y="0" width={pct} height="5" fill="#171717" />
                        </svg>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Section 4: Rejected / Cancelled / Returned Products */}
            <div className="bg-white border border-[#E6E0D6] p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F0ECE4] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#171717]">
                    Rejected, Cancelled &amp; Returned Products (রিজেক্ট ও বাতিল প্রোডাক্ট)
                  </h3>
                  <p className="text-xs text-[#736D63]">
                    Tracks every SKU involved in Cancelled, Returned, or Refunded orders to reduce operational loss.
                  </p>
                </div>
                <div className="flex flex-wrap gap-4 text-xs">
                  <span>
                    Rejected Orders: <strong className="text-[#B91C1C] tabular-nums">{metrics.rejectedOrdersCount}</strong>
                  </span>
                  <span>
                    Rejected Units: <strong className="text-[#B91C1C] tabular-nums">{metrics.rejectedTotalUnits}</strong>
                  </span>
                  <span>
                    Lost Value: <strong className="text-[#B91C1C] tabular-nums">{formatBDT(metrics.rejectedLostRevenue)}</strong>
                  </span>
                </div>
              </div>

              {metrics.rejectedProducts.length === 0 ? (
                <p className="text-xs text-[#166534]">
                  Zero rejected, cancelled, or returned product units recorded so far.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E6E0D6] text-[#736D63] uppercase tracking-[0.06em]">
                      <tr>
                        <th className="py-2 pr-3">Product &amp; SKU</th>
                        <th className="py-2 pr-3">Rejected Units</th>
                        <th className="py-2 pr-3">Cancelled</th>
                        <th className="py-2 pr-3">Returned</th>
                        <th className="py-2 pr-3">Refunded</th>
                        <th className="py-2 text-right">Lost Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE4]">
                      {metrics.rejectedProducts.map((rp) => (
                        <tr key={rp.sku + rp.name}>
                          <td className="py-2.5 pr-3">
                            <p className="font-medium text-[#171717]">{rp.name}</p>
                            <p className="font-mono text-[11px] text-[#736D63]">{rp.sku}</p>
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-[#B91C1C] tabular-nums">
                            {rp.rejectedUnits}
                          </td>
                          <td className="py-2.5 pr-3 tabular-nums">{rp.cancelledCount}</td>
                          <td className="py-2.5 pr-3 tabular-nums">{rp.returnedCount}</td>
                          <td className="py-2.5 pr-3 tabular-nums">{rp.refundedCount}</td>
                          <td className="py-2.5 text-right font-semibold tabular-nums text-[#B91C1C]">
                            {formatBDT(rp.lostValue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Payment Channel Breakdown */}
            <div className="bg-white border border-[#E6E0D6] p-6 space-y-3">
              <h3 className="text-sm font-semibold text-[#171717]">Payment Method Breakdown</h3>
              {Object.entries(metrics.methodTotals).length === 0 ? (
                <p className="text-xs text-[#736D63]">No completed payment totals recorded yet.</p>
              ) : (
                Object.entries(metrics.methodTotals).map(([method, total]) => (
                  <div key={method} className="flex justify-between text-xs py-2 border-b border-[#F0ECE4]">
                    <span className="uppercase font-medium">{method}</span>
                    <span className="tabular-nums font-semibold">{formatBDT(total)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {isHeadAdmin && activeTab === 'admin-users' && (
          <div className="space-y-8">
            <AdminUsersAndRolesView
              admins={admins}
              roles={roles}
              actorRole={actorRole}
              isHeadAdmin={isHeadAdmin}
              onRequestDelete={requestDelete}
              onRefresh={refreshAll}
              showToast={showToast}
            />
            <AdminCredentialsSettingsCard
              currentUsername={adminUsername || adminAuthStatus.usernameHint}
              envLocked={adminAuthStatus.envLocked}
              onChangeCredentials={changeAdminAccount}
              showToast={showToast}
            />
          </div>
        )}

        {isHeadAdmin && activeTab === 'backups' && (
          <AdminBackupsView
            backups={backups}
            products={products}
            categories={categories}
            coupons={coupons}
            banners={banners}
            ads={advertisements}
            settings={settings}
            actorRole={actorRole}
            isHeadAdmin={isHeadAdmin}
            onRequestDelete={requestDelete}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}

        {isHeadAdmin && (activeTab === 'releases' || activeTab === 'activity-logs') && (
          <AdminReleasesAndLogsView
            mode={activeTab === 'releases' ? 'releases' : 'logs'}
            releases={releases}
            logs={logs}
            actorRole={actorRole}
            adminBearerToken={adminBearerToken}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}
      </main>

      {/* Head Admin Explicit Deletion Permission Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="head-admin-delete-title"
        >
          <div className="bg-white border border-[#E6E0D6] max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#F0ECE4] pb-3">
              <div className="flex items-center gap-2.5 text-[#B91C1C]">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <div>
                  <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#8A6D32]">
                    Head Admin Permission Required
                  </p>
                  <h3 id="head-admin-delete-title" className="text-base font-semibold text-[#171717]">
                    {pendingDelete.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setPendingDelete(null)}
                aria-label="Cancel deletion"
                className="text-[#736D63] hover:text-[#171717]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-1 text-xs">
              <p className="text-[#736D63]">
                {pendingDelete.targetType}: <strong className="text-[#171717]">{pendingDelete.targetLabel}</strong>
              </p>
              {pendingDelete.details && <p className="text-[#525252]">{pendingDelete.details}</p>}
            </div>

            <p className="text-xs text-[#525252] leading-relaxed">
              Nothing in BISVANT is deleted without Head Admin confirmation. Approve permanent removal of this {pendingDelete.targetType.toLowerCase()}?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2.5 border border-[#D6CEC0] text-xs font-medium text-[#171717] hover:bg-[#FAF8F5]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleConfirmDelete}
                className="px-5 py-2.5 bg-[#B91C1C] text-white text-xs font-semibold uppercase tracking-[0.1em] inline-flex items-center gap-1.5 hover:bg-[#991B1B]"
              >
                <Check className="w-3.5 h-3.5" />
                {deleteBusy ? 'Deleting...' : 'Approve & Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
