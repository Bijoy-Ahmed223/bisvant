import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatBDT } from '../lib/currency';
import { SafeImage } from './SafeImage';

export const CartDrawer: React.FC = () => {
  const {
    cart,
    products,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    removeFromCart,
    navigate,
    settings,
  } = useStore();

  if (!cartDrawerOpen) return null;

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const hasFreeDeliveryProduct = cart.some(
    (item) => products.find((p) => p.id === item.productId)?.freeDelivery === true,
  );
  const globalFreeDelivery =
    settings.dhakaDeliveryFee === 0 && settings.outsideDhakaDeliveryFee === 0;
  const remainingForFree =
    hasFreeDeliveryProduct || globalFreeDelivery
      ? 0
      : Math.max(0, settings.freeShippingThreshold - subtotal);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={() => setCartDrawerOpen(false)}
      />

      <aside className="relative w-full max-w-md bg-[#FAF8F5] h-full flex flex-col border-l border-[#E6E0D6] shadow-2xl">
        <div className="px-6 py-5 border-b border-[#E6E0D6] flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#8A6D32]" />
            <h2 className="font-editorial text-2xl text-[#171717]">Shopping Bag</h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close bag"
            className="p-2 text-[#525252] hover:text-[#171717]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {cart.length > 0 && (
          <div className="px-6 py-3 bg-[#F2EEE7] border-b border-[#E6E0D6] text-xs text-[#403D39]">
            {remainingForFree === 0
              ? 'Your order qualifies for complimentary Bangladesh delivery.'
              : `Add ${formatBDT(remainingForFree)} more for complimentary nationwide delivery.`}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-4">
              <ShoppingBag className="w-9 h-9 text-[#A8A29E] stroke-[1.25]" />
              <div className="space-y-1">
                <p className="font-editorial text-2xl text-[#171717]">Your bag is empty</p>
                <p className="text-sm text-[#736D63]">
                  Explore our curated collections across fashion, acoustics, and lifestyle.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/shop');
                }}
                className="px-6 py-2.5 bg-[#171717] text-white text-xs font-medium hover:bg-[#8A6D32] transition-colors"
              >
                Explore Catalog
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={`${item.productId}-${item.size || ''}-${item.color || ''}`}
                className="flex gap-4 pb-5 border-b border-[#E6E0D6]"
              >
                <div className="w-24 h-20 bg-[#F2EEE7] shrink-0 overflow-hidden border border-[#E6E0D6]">
                  <SafeImage src={item.image} alt={item.name} />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCartDrawerOpen(false);
                          navigate(`/product/${item.slug}`);
                        }}
                        className="text-sm font-medium text-[#171717] text-left hover:text-[#8A6D32] line-clamp-1"
                      >
                        {item.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId, item.size, item.color)}
                        aria-label={`Remove ${item.name}`}
                        className="text-[#8C857B] hover:text-[#B91C1C] p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-[#736D63] mt-0.5">
                      {[item.size, item.color].filter(Boolean).join(' · ') || item.sku}
                    </p>
                  </div>

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-[#D6CEC0] bg-white">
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
                        aria-label="Decrease quantity"
                        className="w-8 h-8 flex items-center justify-center text-[#171717] hover:bg-[#F2EEE7]"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-8 text-center text-xs font-medium tabular-nums">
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
                        aria-label="Increase quantity"
                        className="w-8 h-8 flex items-center justify-center text-[#171717] hover:bg-[#F2EEE7]"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="text-sm font-semibold tabular-nums text-[#171717]">
                      {formatBDT(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-6 bg-white border-t border-[#E6E0D6] space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#525252]">Estimated Subtotal</span>
              <span className="text-base font-semibold tabular-nums text-[#171717]">
                {formatBDT(subtotal)}
              </span>
            </div>
            <p className="text-xs text-[#736D63]">
              Final prices, coupons, and Bangladesh delivery charges are verified server-side at checkout.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/cart');
                }}
                className="py-3 border border-[#171717] text-[#171717] text-xs font-medium hover:bg-[#F2EEE7] transition-colors"
              >
                View Bag
              </button>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/checkout');
                }}
                className="py-3 bg-[#171717] text-white text-xs font-medium hover:bg-[#8A6D32] transition-colors"
              >
                Checkout
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
