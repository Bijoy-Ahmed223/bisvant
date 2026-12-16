/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StoreFooter } from './components/StoreFooter';
import { StoreHeader } from './components/StoreHeader';
import { StoreProvider, useStore } from './context/StoreContext';
import { AccountAndTrackingPage } from './pages/AccountAndTrackingPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { CartAndCheckoutPage } from './pages/CartAndCheckoutPage';
import { HomePage } from './pages/HomePage';
import { InfoPages } from './pages/InfoPages';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ShopPage } from './pages/ShopPage';

const AppRouter: React.FC = () => {
  const { currentPath, toastMessage } = useStore();
  const [pathname, searchStr] = currentPath.split('?');
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const searchParams = new URLSearchParams(searchStr || '');

  const isAdminRoute = cleanPath === '/admin' || cleanPath.startsWith('/admin/');

  const renderPage = () => {
    if (isAdminRoute) return <AdminDashboardPage />;
    if (cleanPath === '/') return <HomePage />;
    if (cleanPath === '/shop') return <ShopPage mode="shop" />;
    if (cleanPath === '/categories') return <ShopPage mode="categories" />;
    if (cleanPath.startsWith('/category/')) {
      const slug = cleanPath.replace('/category/', '');
      return <ShopPage mode="category" categorySlug={slug} />;
    }
    if (cleanPath === '/search') {
      return <ShopPage mode="search" initialQuery={searchParams.get('q') || ''} />;
    }
    if (cleanPath === '/wishlist') return <ShopPage mode="wishlist" />;
    if (cleanPath.startsWith('/product/')) {
      const slug = cleanPath.replace('/product/', '');
      return <ProductDetailPage slug={slug} />;
    }
    if (cleanPath === '/cart') return <CartAndCheckoutPage mode="cart" />;
    if (cleanPath === '/checkout') return <CartAndCheckoutPage mode="checkout" />;
    if (cleanPath === '/account') return <AccountAndTrackingPage mode="account" />;
    if (cleanPath === '/orders') return <AccountAndTrackingPage mode="orders" />;
    if (cleanPath === '/track-order') return <AccountAndTrackingPage mode="track" />;
    if (cleanPath === '/about') return <InfoPages page="about" />;
    if (cleanPath === '/contact') return <InfoPages page="contact" />;
    if (cleanPath === '/faq') return <InfoPages page="faq" />;
    if (cleanPath === '/privacy') return <InfoPages page="privacy" />;
    if (cleanPath === '/terms') return <InfoPages page="terms" />;
    if (cleanPath === '/returns') return <InfoPages page="returns" />;

    return <HomePage />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#171717]">
      {!isAdminRoute && <StoreHeader />}
      <main className="flex-1">{renderPage()}</main>
      {!isAdminRoute && <StoreFooter />}

      <CartDrawer />
      <AuthModal />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-[#171717] text-[#FAF8F5] border border-[#3A3834] px-5 py-3 text-xs font-medium shadow-xl max-w-sm"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <AppRouter />
      </StoreProvider>
    </ErrorBoundary>
  );
}
