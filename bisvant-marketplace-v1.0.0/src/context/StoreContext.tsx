import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_ADVERTISEMENTS,
  INITIAL_BANNERS,
  INITIAL_CATEGORIES,
  INITIAL_COUPONS,
  INITIAL_PRODUCTS,
  INITIAL_ROLES,
} from '../data/seedCatalog';
import {
  auth,
  BOOTSTRAP_OWNER_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import {
  AdminUser,
  Advertisement,
  Banner,
  CartItem,
  Category,
  Coupon,
  Product,
  StoreSettings,
  UserProfile,
} from '../types/marketplace';

export interface AdminAuthStatus {
  configured: boolean;
  envLocked: boolean;
  usernameHint: string | null;
  loading: boolean;
}

interface StoreContextValue {
  currentPath: string;
  navigate: (path: string) => void;
  user: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  adminRecord: AdminUser | null;
  isAdmin: boolean;
  adminBearerToken: string | null;
  adminUsername: string | null;
  adminAuthStatus: AdminAuthStatus;
  refreshAdminAuthStatus: () => Promise<void>;
  claimAdminAccount: (username: string, password: string) => Promise<void>;
  loginAdminAccount: (username: string, password: string) => Promise<void>;
  changeAdminAccount: (
    currentPassword: string,
    newUsername: string,
    newPassword: string,
  ) => Promise<void>;
  logoutAdminAccount: () => void;
  categories: Category[];
  products: Product[];
  banners: Banner[];
  advertisements: Advertisement[];
  coupons: Coupon[];
  settings: StoreSettings;
  catalogLoadedFromFirestore: boolean;
  loadingCatalog: boolean;
  cart: CartItem[];
  wishlist: string[];
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  addToCart: (product: Product, quantity?: number, size?: string, color?: string) => void;
  buyNow: (product: Product, quantity?: number, size?: string, color?: string) => void;
  updateCartQuantity: (productId: string, size: string | undefined, color: string | undefined, qty: number) => void;
  removeFromCart: (productId: string, size?: string, color?: string) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string) => void;
  signInWithGoogle: () => Promise<void>;
  resendVerification: () => Promise<void>;
  logout: () => Promise<void>;
  refreshCatalog: () => Promise<void>;
  seedStarterCatalog: () => Promise<void>;
  saveUserProfile: (partial: Partial<UserProfile>) => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

const GUEST_CART_KEY = 'bisvant_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'bisvant_guest_wishlist_v1';

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window === 'undefined') return '/';
    return window.location.pathname + window.location.search;
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [adminRecord, setAdminRecord] = useState<AdminUser | null>(null);
  // Kept strictly in React JS memory — never persisted to localStorage/sessionStorage
  const [adminBearerToken, setAdminBearerToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [adminAuthStatus, setAdminAuthStatus] = useState<AdminAuthStatus>({
    configured: false,
    envLocked: false,
    usernameHint: null,
    loading: true,
  });

  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [banners, setBanners] = useState<Banner[]>(INITIAL_BANNERS);
  const [advertisements, setAdvertisements] = useState<Advertisement[]>(INITIAL_ADVERTISEMENTS);
  const [coupons, setCoupons] = useState<Coupon[]>(INITIAL_COUPONS);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [catalogLoadedFromFirestore, setCatalogLoadedFromFirestore] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(GUEST_CART_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(GUEST_WISHLIST_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const navigate = useCallback((path: string) => {
    if (typeof window === 'undefined') return;
    window.history.pushState({}, '', path);
    setCurrentPath(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [catSnap, prodSnap, bannerSnap, adSnap, couponSnap, settingsSnap] = await Promise.all([
        getDocs(query(collection(db, 'categories'), where('active', '==', true), limit(30))).catch(
          () => null,
        ),
        getDocs(
          query(
            collection(db, 'products'),
            where('visible', '==', true),
            orderBy('createdAt', 'desc'),
            limit(60),
          ),
        ).catch(() => null),
        getDocs(
          query(
            collection(db, 'banners'),
            where('active', '==', true),
            orderBy('displayOrder', 'asc'),
            limit(20),
          ),
        ).catch(() => null),
        getDocs(query(collection(db, 'advertisements'), where('active', '==', true), limit(10))).catch(
          () => null,
        ),
        getDocs(query(collection(db, 'coupons'), where('active', '==', true), limit(20))).catch(
          () => null,
        ),
        getDoc(doc(db, 'settings', 'storefront')).catch(() => null),
      ]);

      let hasRemoteData = false;

      if (catSnap && !catSnap.empty) {
        hasRemoteData = true;
        const cats = catSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
          .sort((a, b) => a.displayOrder - b.displayOrder);
        setCategories(cats);
      }

      if (prodSnap && !prodSnap.empty) {
        hasRemoteData = true;
        setProducts(prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
      }

      if (bannerSnap && !bannerSnap.empty) {
        hasRemoteData = true;
        setBanners(bannerSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Banner, 'id'>) })));
      }

      if (adSnap && !adSnap.empty) {
        setAdvertisements(
          adSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Advertisement, 'id'>) })),
        );
      }

      if (couponSnap && !couponSnap.empty) {
        setCoupons(couponSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) })));
      }

      if (settingsSnap && settingsSnap.exists()) {
        hasRemoteData = true;
        setSettings(settingsSnap.data() as StoreSettings);
      }

      setCatalogLoadedFromFirestore(hasRemoteData);
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const refreshAdminAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/auth/status');
      if (!res.ok) throw new Error('status error');
      const data = (await res.json()) as {
        configured: boolean;
        envLocked: boolean;
        usernameHint: string | null;
      };
      setAdminAuthStatus({
        configured: Boolean(data.configured),
        envLocked: Boolean(data.envLocked),
        usernameHint: data.usernameHint || null,
        loading: false,
      });
    } catch {
      setAdminAuthStatus((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    testConnection();
    refreshCatalog();
    refreshAdminAuthStatus();
  }, [refreshCatalog, refreshAdminAuthStatus]);

  const seedStarterCatalog = useCallback(async () => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) {
      showToast('Please sign in with a verified admin account first.');
      return;
    }
    const batch = writeBatch(db);
    for (const role of INITIAL_ROLES) {
      const roleId = role.id || role.name.toLowerCase().replace(/\s+/g, '-');
      batch.set(doc(db, 'roles', roleId), {
        name: role.name,
        description: role.description,
        permissions: role.permissions,
        updatedAt: serverTimestamp(),
      });
    }
    for (const cat of INITIAL_CATEGORIES) {
      batch.set(doc(db, 'categories', cat.id), {
        ...cat,
        updatedAt: serverTimestamp(),
      });
    }
    for (const prod of INITIAL_PRODUCTS) {
      batch.set(doc(db, 'products', prod.id), {
        ...prod,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const banner of INITIAL_BANNERS) {
      const bid = banner.id || `banner-${Date.now()}`;
      batch.set(doc(db, 'banners', bid), {
        title: banner.title,
        subtitle: banner.subtitle,
        ctaLabel: banner.ctaLabel || 'Explore',
        imageUrl: banner.imageUrl,
        destinationUrl: banner.destinationUrl,
        placement: banner.placement,
        active: banner.active,
        displayOrder: banner.displayOrder,
        updatedAt: serverTimestamp(),
      });
    }
    for (const ad of INITIAL_ADVERTISEMENTS) {
      const aid = ad.id || `ad-${Date.now()}`;
      batch.set(doc(db, 'advertisements', aid), {
        title: ad.title,
        kicker: ad.kicker || 'BISVANT',
        description: ad.description,
        imageUrl: ad.imageUrl,
        linkUrl: ad.linkUrl,
        placement: ad.placement,
        active: ad.active,
        updatedAt: serverTimestamp(),
      });
    }
    for (const coupon of INITIAL_COUPONS) {
      batch.set(doc(db, 'coupons', coupon.code), {
        code: coupon.code,
        type: coupon.type,
        value: coupon.value,
        minPurchase: coupon.minPurchase,
        maxDiscount: coupon.maxDiscount,
        expiresAt: coupon.expiresAt || '2027-12-31',
        usageLimit: coupon.usageLimit,
        usedCount: coupon.usedCount,
        firstOrderOnly: coupon.firstOrderOnly,
        active: coupon.active,
        createdAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'settings', 'storefront'), {
      ...DEFAULT_STORE_SETTINGS,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'auditLogs', `seed-${Date.now()}`), {
      actorUid: auth.currentUser.uid,
      actorEmail: auth.currentUser.email || BOOTSTRAP_OWNER_EMAIL,
      actorRole: 'Owner',
      action: 'INITIALIZE_CATALOG',
      targetCollection: 'products',
      targetId: 'starter-catalog',
      details: 'Synchronized initial BISVANT categories, products, banners, coupons, and settings.',
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      await refreshCatalog();
      showToast('Starter catalog synchronized to Cloud Firestore.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products');
    }
  }, [refreshCatalog, showToast]);

  // Auth listener, user profile sync, cart/wishlist merge, and admin bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setUserProfile(null);
        setAdminRecord(null);
        setAuthReady(true);
        return;
      }

      if (currentUser.emailVerified) {
        try {
          const userRef = doc(db, 'users', currentUser.uid);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            setUserProfile(userSnap.data() as UserProfile);
          } else {
            const newProfile: UserProfile = {
              uid: currentUser.uid,
              fullName: currentUser.displayName || 'BISVANT Client',
              email: currentUser.email || '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(userRef, newProfile);
            setUserProfile(newProfile);
          }

          // Check admin membership (or bootstrap Owner on first verified sign-in)
          const adminRef = doc(db, 'admins', currentUser.uid);
          const adminSnap = await getDoc(adminRef);
          if (adminSnap.exists()) {
            const data = adminSnap.data() as AdminUser;
            setAdminRecord(data.active ? data : null);
          } else if (currentUser.email === BOOTSTRAP_OWNER_EMAIL) {
            const ownerData: AdminUser = {
              uid: currentUser.uid,
              email: currentUser.email,
              displayName: currentUser.displayName || 'BISVANT Owner',
              role: 'Owner',
              active: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(adminRef, ownerData);
            setAdminRecord(ownerData);
          } else {
            setAdminRecord(null);
          }

          // Merge guest cart into persistent Firestore cart
          const cartRef = doc(db, 'carts', currentUser.uid);
          const cartSnap = await getDoc(cartRef);
          if (cartSnap.exists()) {
            const remoteItems = (cartSnap.data().items || []) as CartItem[];
            setCart((localItems) => {
              const merged = [...remoteItems];
              for (const local of localItems) {
                const idx = merged.findIndex(
                  (m) =>
                    m.productId === local.productId &&
                    m.size === local.size &&
                    m.color === local.color,
                );
                if (idx >= 0) {
                  merged[idx] = {
                    ...merged[idx],
                    quantity: Math.min(merged[idx].maxStock || 50, merged[idx].quantity + local.quantity),
                  };
                } else {
                  merged.push(local);
                }
              }
              return merged;
            });
          }

          // Merge guest wishlist
          const wishRef = doc(db, 'wishlists', currentUser.uid);
          const wishSnap = await getDoc(wishRef);
          if (wishSnap.exists()) {
            const remoteIds = (wishSnap.data().productIds || []) as string[];
            setWishlist((localIds) => Array.from(new Set([...remoteIds, ...localIds])).slice(0, 100));
          }
        } catch (err) {
          console.warn('Account sync notice:', err);
        }
      }
      setAuthReady(true);
    });

    return () => unsub();
  }, []);

  // Persist cart locally and sync to Firestore when verified
  useEffect(() => {
    try {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
    if (authReady && user && user.emailVerified) {
      const timer = setTimeout(() => {
        setDoc(doc(db, 'carts', user.uid), {
          userId: user.uid,
          items: cart.slice(0, 50),
          updatedAt: serverTimestamp(),
        }).catch(() => null);
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [cart, authReady, user]);

  // Persist wishlist locally and sync to Firestore when verified
  useEffect(() => {
    try {
      localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore
    }
    if (authReady && user && user.emailVerified) {
      const timer = setTimeout(() => {
        setDoc(doc(db, 'wishlists', user.uid), {
          userId: user.uid,
          productIds: wishlist.slice(0, 100),
          updatedAt: serverTimestamp(),
        }).catch(() => null);
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [wishlist, authReady, user]);

  const addToCart = useCallback(
    (product: Product, quantity = 1, size?: string, color?: string) => {
      if (product.stock <= 0) {
        showToast('This item is currently out of stock.');
        return;
      }
      const chosenSize = size || product.sizes?.[0];
      const chosenColor = color || product.colors?.[0];
      const unitPrice =
        product.discountedPrice && product.discountedPrice < product.regularPrice
          ? product.discountedPrice
          : product.regularPrice;

      setCart((prev) => {
        const idx = prev.findIndex(
          (i) =>
            i.productId === product.id && i.size === chosenSize && i.color === chosenColor,
        );
        if (idx >= 0) {
          const updated = [...prev];
          const nextQty = Math.min(product.stock, updated[idx].quantity + quantity);
          updated[idx] = { ...updated[idx], quantity: nextQty, price: unitPrice, maxStock: product.stock };
          return updated;
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            slug: product.slug,
            sku: product.sku,
            price: unitPrice,
            regularPrice: product.regularPrice,
            image: product.images[0] || '',
            quantity: Math.min(product.stock, quantity),
            size: chosenSize,
            color: chosenColor,
            categoryId: product.categoryId,
            maxStock: product.stock,
          },
        ];
      });
      setCartDrawerOpen(true);
      showToast(`Added "${product.name}" to your shopping bag.`);
    },
    [showToast],
  );

  const buyNow = useCallback(
    (product: Product, quantity = 1, size?: string, color?: string) => {
      if (product.stock <= 0) {
        showToast('This item is currently out of stock.');
        return;
      }
      const chosenSize = size || product.sizes?.[0];
      const chosenColor = color || product.colors?.[0];
      const unitPrice =
        product.discountedPrice && product.discountedPrice < product.regularPrice
          ? product.discountedPrice
          : product.regularPrice;

      setCart((prev) => {
        const idx = prev.findIndex(
          (i) =>
            i.productId === product.id && i.size === chosenSize && i.color === chosenColor,
        );
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            quantity: Math.min(product.stock, Math.max(1, quantity)),
            price: unitPrice,
            maxStock: product.stock,
          };
          return updated;
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            slug: product.slug,
            sku: product.sku,
            price: unitPrice,
            regularPrice: product.regularPrice,
            image: product.images[0] || '',
            quantity: Math.min(product.stock, Math.max(1, quantity)),
            size: chosenSize,
            color: chosenColor,
            categoryId: product.categoryId,
            maxStock: product.stock,
          },
        ];
      });
      setCartDrawerOpen(false);
      navigate('/checkout');
    },
    [navigate, showToast],
  );

  const updateCartQuantity = useCallback(
    (productId: string, size: string | undefined, color: string | undefined, qty: number) => {
      setCart((prev) =>
        prev
          .map((item) => {
            if (item.productId === productId && item.size === size && item.color === color) {
              const clamped = Math.max(0, Math.min(item.maxStock || 50, qty));
              return { ...item, quantity: clamped };
            }
            return item;
          })
          .filter((item) => item.quantity > 0),
      );
    },
    [],
  );

  const removeFromCart = useCallback((productId: string, size?: string, color?: string) => {
    setCart((prev) =>
      prev.filter(
        (item) => !(item.productId === productId && item.size === size && item.color === color),
      ),
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleWishlist = useCallback(
    (productId: string) => {
      setWishlist((prev) => {
        if (prev.includes(productId)) {
          showToast('Removed from wishlist.');
          return prev.filter((id) => id !== productId);
        }
        showToast('Saved to wishlist.');
        return [...prev, productId];
      });
    },
    [showToast],
  );

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
    setAuthModalOpen(false);
    showToast('Signed in to BISVANT.');
  }, [showToast]);

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    showToast('Verification link dispatched.');
  }, [showToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setAdminRecord(null);
    setUserProfile(null);
    setAdminBearerToken(null);
    setAdminUsername(null);
    showToast('Signed out.');
  }, [showToast]);

  const claimAdminAccount = useCallback(
    async (username: string, password: string) => {
      const res = await fetch('/api/admin/auth/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Unable to create admin credentials.');
      }
      setAdminBearerToken(data.token);
      setAdminUsername(data.username || username);
      await refreshAdminAuthStatus();
      showToast(`Admin access configured for "${data.username || username}".`);
    },
    [refreshAdminAuthStatus, showToast],
  );

  const loginAdminAccount = useCallback(
    async (username: string, password: string) => {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Invalid admin username or password.');
      }
      setAdminBearerToken(data.token);
      setAdminUsername(data.username || username);
      showToast(`Signed in to BISVANT Admin as ${data.username || username}.`);
    },
    [showToast],
  );

  const changeAdminAccount = useCallback(
    async (currentPassword: string, newUsername: string, newPassword: string) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (adminBearerToken) {
        headers.Authorization = `Bearer ${adminBearerToken}`;
      } else if (auth.currentUser) {
        headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
      }
      const res = await fetch('/api/admin/auth/change-password', {
        method: 'POST',
        headers,
        body: JSON.stringify({ currentPassword, newUsername, newPassword }),
      });
      const data = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Unable to update admin username or password.');
      }
      setAdminBearerToken(data.token);
      setAdminUsername(data.username || newUsername);
      await refreshAdminAuthStatus();
      showToast('Admin username and password updated.');
    },
    [adminBearerToken, refreshAdminAuthStatus, showToast],
  );

  const logoutAdminAccount = useCallback(() => {
    setAdminBearerToken(null);
    setAdminUsername(null);
    showToast('Signed out of Admin session.');
  }, [showToast]);

  const saveUserProfile = useCallback(
    async (partial: Partial<UserProfile>) => {
      if (!user || !user.emailVerified) {
        throw new Error('Verified account required.');
      }
      const ref = doc(db, 'users', user.uid);
      const nextData = {
        uid: user.uid,
        fullName: partial.fullName ?? userProfile?.fullName ?? user.displayName ?? 'BISVANT Client',
        email: user.email || userProfile?.email || '',
        phone: partial.phone ?? userProfile?.phone ?? '',
        defaultDistrict: partial.defaultDistrict ?? userProfile?.defaultDistrict ?? 'Dhaka',
        defaultCity: partial.defaultCity ?? userProfile?.defaultCity ?? 'Dhaka',
        defaultAddress: partial.defaultAddress ?? userProfile?.defaultAddress ?? '',
        defaultPostalCode: partial.defaultPostalCode ?? userProfile?.defaultPostalCode ?? '',
        createdAt: userProfile?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(ref, nextData, { merge: true });
        setUserProfile(nextData);
        showToast('Profile saved.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }
    },
    [user, userProfile, showToast],
  );

  const isAdmin = Boolean(
    adminBearerToken ||
      (user?.emailVerified &&
        (user.email === BOOTSTRAP_OWNER_EMAIL || (adminRecord && adminRecord.active))),
  );

  return (
    <StoreContext.Provider
      value={{
        currentPath,
        navigate,
        user,
        authReady,
        userProfile,
        adminRecord,
        isAdmin,
        adminBearerToken,
        adminUsername,
        adminAuthStatus,
        refreshAdminAuthStatus,
        claimAdminAccount,
        loginAdminAccount,
        changeAdminAccount,
        logoutAdminAccount,
        categories,
        products,
        banners,
        advertisements,
        coupons,
        settings,
        catalogLoadedFromFirestore,
        loadingCatalog,
        cart,
        wishlist,
        cartDrawerOpen,
        setCartDrawerOpen,
        authModalOpen,
        setAuthModalOpen,
        toastMessage,
        showToast,
        addToCart,
        buyNow,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        toggleWishlist,
        signInWithGoogle,
        resendVerification,
        logout,
        refreshCatalog,
        seedStarterCatalog,
        saveUserProfile,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
