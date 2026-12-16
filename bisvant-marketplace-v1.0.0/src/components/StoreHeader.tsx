import React, { useMemo, useState } from 'react';
import {
  Heart,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { DEFAULT_HEADER_LINKS } from '../data/seedCatalog';
import { formatBDT } from '../lib/currency';
import { SafeImage } from './SafeImage';

export const StoreHeader: React.FC = () => {
  const {
    navigate,
    currentPath,
    categories,
    products,
    settings,
    cart,
    wishlist,
    user,
    isAdmin,
    adminRecord,
    adminBearerToken,
    adminUsername,
    adminAuthStatus,
    claimAdminAccount,
    loginAdminAccount,
    logoutAdminAccount,
    setCartDrawerOpen,
    setAuthModalOpen,
  } = useStore();

  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Admin-only header login popover state
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [headerAdminUser, setHeaderAdminUser] = useState(
    adminAuthStatus.usernameHint || 'bisvant_admin',
  );
  const [headerAdminPass, setHeaderAdminPass] = useState('');
  const [headerAdminError, setHeaderAdminError] = useState<string | null>(null);
  const [headerAdminBusy, setHeaderAdminBusy] = useState(false);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const brandName = (settings.brandName || 'BISVANT').trim() || 'BISVANT';
  const navLinks =
    settings.headerNavLinks && settings.headerNavLinks.length > 0
      ? settings.headerNavLinks
      : DEFAULT_HEADER_LINKS;

  // Editable Brand Logo & Wordmark Sizing (Tailwind classes, no inline CSS)
  const logoHeightPx = settings.logoHeightPx ?? 52;
  const logoImgHeightClass =
    logoHeightPx <= 40
      ? 'h-10 max-w-[190px]'
      : logoHeightPx <= 52
        ? 'h-12 sm:h-13 max-w-[230px]'
        : logoHeightPx <= 64
          ? 'h-14 sm:h-16 max-w-[260px]'
          : 'h-16 sm:h-[72px] max-w-[290px]';

  const logoTextSizeClass =
    settings.logoTextSize === 'compact'
      ? 'text-2xl sm:text-3xl'
      : settings.logoTextSize === 'editorial'
        ? 'text-4xl sm:text-[2.65rem]'
        : 'text-3xl sm:text-4xl';

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.tags || []).some((t) => t.toLowerCase().includes(q)),
      )
      .slice(0, 5);
  }, [products, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  const handleHeaderAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setHeaderAdminError(null);
    setHeaderAdminBusy(true);
    try {
      if (!adminAuthStatus.configured && !adminAuthStatus.envLocked) {
        await claimAdminAccount(headerAdminUser.trim(), headerAdminPass);
      } else {
        await loginAdminAccount(headerAdminUser.trim(), headerAdminPass);
      }
      setHeaderAdminPass('');
      setAdminMenuOpen(false);
      navigate('/admin');
    } catch (err) {
      setHeaderAdminError(err instanceof Error ? err.message : 'Invalid admin credentials.');
    } finally {
      setHeaderAdminBusy(false);
    }
  };

  return (
    <div className="sticky top-0 z-40">
      {settings.announcementActive && !announcementDismissed && settings.announcementText && (
        <div className="h-9 bg-[#171717] text-[#FAF8F5] px-4 flex items-center justify-center relative text-xs tracking-wide">
          <p className="truncate max-w-[85vw]">{settings.announcementText}</p>
          <button
            type="button"
            onClick={() => setAnnouncementDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-3 p-1 text-[#A8A29E] hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="bg-[#FAF8F5]/95 backdrop-blur-md border-b border-[#E6E0D6]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 h-20 flex items-center justify-between gap-6">
          {/* Zone 1: Larger Editable Brand Wordmark or Uploaded Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-2 text-[#171717]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className={`font-editorial ${logoTextSizeClass} font-semibold tracking-[0.14em] text-[#171717] whitespace-nowrap shrink-0 flex items-center leading-none`}
            >
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={brandName}
                  className={`${logoImgHeightClass} w-auto object-contain`}
                />
              ) : (
                brandName
              )}
            </button>
          </div>

          {/* Zone 2: Dynamic Editable Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#403D39]">
            {navLinks.map((item) => {
              const active = currentPath === item.path;
              return (
                <button
                  key={`${item.path}-${item.label}`}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors ${
                    active
                      ? 'text-[#171717] border-[#B08B45]'
                      : 'border-transparent hover:text-[#171717] hover:border-[#D6CEC0]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Action Cluster */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0 relative">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search catalog"
              className="w-10 h-10 flex items-center justify-center text-[#171717] hover:text-[#8A6D32] transition-colors"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/wishlist')}
              aria-label="Wishlist"
              className="hidden sm:flex items-center gap-1 px-2 h-10 text-xs font-medium text-[#171717] hover:text-[#8A6D32] transition-colors tabular-nums"
            >
              <Heart className="w-[18px] h-[18px]" />
              {wishlist.length > 0 && <span>{wishlist.length}</span>}
            </button>

            <button
              type="button"
              onClick={() => (user ? navigate('/account') : setAuthModalOpen(true))}
              aria-label={user ? 'Customer account' : 'Sign in'}
              className="w-10 h-10 flex items-center justify-center text-[#171717] hover:text-[#8A6D32] transition-colors"
            >
              <User className="w-[18px] h-[18px]" />
            </button>

            {isAdmin && (
              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setAdminMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#D6CEC0] bg-white text-[#171717] hover:border-[#171717] transition-colors whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#8A6D32]" />
                  {adminBearerToken ? 'Admin' : 'Admin Login'}
                </button>

                {adminMenuOpen && (
                  <div className="absolute right-0 mt-2 w-72 bg-white border border-[#E6E0D6] shadow-2xl p-4 space-y-3 z-50">
                    <div className="flex items-center justify-between border-b border-[#F0ECE4] pb-2">
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.14em] text-[#8A6D32] font-semibold">
                          Admin Access Only
                        </p>
                        <p className="text-xs font-medium text-[#171717]">
                          {adminRecord?.role === 'Order Manager' ? 'Order Manager' : 'Head Admin (Owner)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdminMenuOpen(false)}
                        className="text-[#736D63] hover:text-[#171717]"
                        aria-label="Close admin menu"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {!adminBearerToken ? (
                      <form onSubmit={handleHeaderAdminLogin} className="space-y-2.5">
                        <p className="text-[11px] text-[#525252]">
                          {adminAuthStatus.configured
                            ? 'Sign in with your Admin Username & Password:'
                            : 'Create your Admin Username & Password to unlock:'}
                        </p>
                        {headerAdminError && (
                          <p className="text-[11px] text-[#B91C1C] bg-red-50 border border-red-200 p-2">
                            {headerAdminError}
                          </p>
                        )}
                        <input
                          type="text"
                          required
                          value={headerAdminUser}
                          onChange={(e) => setHeaderAdminUser(e.target.value)}
                          placeholder="Admin Username"
                          className="w-full px-2.5 py-2 border border-[#D6CEC0] text-xs font-mono outline-none focus:border-[#171717]"
                        />
                        <input
                          type="password"
                          required
                          minLength={adminAuthStatus.configured ? 1 : 8}
                          value={headerAdminPass}
                          onChange={(e) => setHeaderAdminPass(e.target.value)}
                          placeholder="Admin Password"
                          className="w-full px-2.5 py-2 border border-[#D6CEC0] text-xs outline-none focus:border-[#171717]"
                        />
                        <button
                          type="submit"
                          disabled={headerAdminBusy}
                          className="w-full py-2 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.1em] hover:bg-[#8A6D32]"
                        >
                          {headerAdminBusy ? 'Verifying...' : 'Admin Login →'}
                        </button>
                      </form>
                    ) : (
                      <div className="text-xs text-[#525252] bg-[#FAF8F5] border border-[#E6E0D6] p-2.5">
                        Unlocked as <strong className="font-mono text-[#171717]">{adminUsername}</strong>
                      </div>
                    )}

                    <div className="pt-1 border-t border-[#F0ECE4] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAdminMenuOpen(false);
                          navigate('/admin');
                        }}
                        className="flex-1 py-2 border border-[#171717] text-xs font-medium text-[#171717] hover:bg-[#FAF8F5]"
                      >
                        Open Admin Console
                      </button>
                      {adminBearerToken && (
                        <button
                          type="button"
                          onClick={() => {
                            logoutAdminAccount();
                            setAdminMenuOpen(false);
                          }}
                          className="px-3 py-2 border border-[#D6CEC0] text-xs text-[#736D63] hover:text-[#171717]"
                        >
                          Lock
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#171717] text-white text-xs font-medium hover:bg-[#8A6D32] transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Bag ({cartCount})</span>
            </button>
          </div>
        </div>

        {/* Live Search Dropdown Bar */}
        {searchOpen && (
          <div className="border-t border-[#E6E0D6] bg-white px-4 sm:px-8 py-4 shadow-sm">
            <form onSubmit={handleSearchSubmit} className="max-w-[900px] mx-auto relative">
              <div className="flex items-center gap-3 border-b border-[#171717] pb-2">
                <Search className="w-4 h-4 text-[#736D63]" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search coats, mulberry silk, electronics, SKU..."
                  className="w-full text-sm bg-transparent outline-none text-[#171717] placeholder:text-[#9A948A]"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#171717] text-white text-xs font-medium whitespace-nowrap shrink-0"
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search"
                  className="p-1 text-[#736D63] hover:text-[#171717]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {searchSuggestions.length > 0 && (
                <div className="mt-3 divide-y divide-[#F2EEE7]">
                  {searchSuggestions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        navigate(`/product/${item.slug}`);
                      }}
                      className="w-full py-2.5 flex items-center justify-between gap-4 text-left hover:bg-[#FAF8F5] px-2 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-9 bg-[#F2EEE7] shrink-0 overflow-hidden">
                          <SafeImage src={item.images[0]} alt={item.name} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#171717] truncate">{item.name}</p>
                          <p className="text-xs text-[#736D63]">
                            {item.categoryName} · {item.sku}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-medium tabular-nums text-[#171717] shrink-0">
                        {formatBDT(
                          item.discountedPrice && item.discountedPrice < item.regularPrice
                            ? item.discountedPrice
                            : item.regularPrice,
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </form>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] bg-[#FAF8F5] h-full flex flex-col justify-between p-6 overflow-y-auto border-r border-[#E6E0D6]">
            <div>
              <div className="flex items-center justify-between pb-6 border-b border-[#E6E0D6]">
                {settings.logoUrl ? (
                  <img
                    src={settings.logoUrl}
                    alt={brandName}
                    className="h-11 max-w-[180px] w-auto object-contain"
                  />
                ) : (
                  <span className="font-editorial text-3xl font-semibold tracking-[0.14em]">
                    {brandName}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation"
                  className="p-2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="py-5 space-y-1">
                {navLinks.map((item) => (
                  <button
                    key={`${item.path}-${item.label}`}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate(item.path);
                    }}
                    className="w-full text-left py-2.5 text-sm font-medium text-[#171717]"
                  >
                    {item.label}
                  </button>
                ))}
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate(`/category/${cat.slug}`);
                    }}
                    className="w-full text-left py-2 text-xs text-[#403D39] hover:text-[#171717]"
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="pt-4 border-t border-[#E6E0D6] space-y-2 text-sm text-[#525252]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/track-order');
                  }}
                  className="block py-2"
                >
                  Track Order
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate('/wishlist');
                  }}
                  className="block py-2"
                >
                  Wishlist ({wishlist.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (user) navigate('/account');
                    else setAuthModalOpen(true);
                  }}
                  className="block py-2"
                >
                  {user ? 'My Account' : 'Continue with Google'}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate('/admin');
                    }}
                    className="block py-2 font-medium text-[#8A6D32]"
                  >
                    Admin Dashboard
                  </button>
                )}
              </div>
            </div>

            <p className="text-xs text-[#736D63] pt-6">
              {brandName} — {settings.brandTagline || 'A World of Choices.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
