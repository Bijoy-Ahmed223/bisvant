import React from 'react';
import { Heart, ShoppingBag, Zap } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatBDT } from '../lib/currency';
import { Product } from '../types/marketplace';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { navigate, addToCart, buyNow, toggleWishlist, wishlist, settings } = useStore();
  const isWishlisted = wishlist.includes(product.id);
  const isFreeDelivery = Boolean(
    product.freeDelivery ||
      (settings.dhakaDeliveryFee === 0 && settings.outsideDhakaDeliveryFee === 0),
  );
  const effectivePrice =
    product.discountedPrice && product.discountedPrice < product.regularPrice
      ? product.discountedPrice
      : product.regularPrice;
  const hasDiscount = Boolean(
    product.discountedPrice && product.discountedPrice < product.regularPrice,
  );
  const sampleCount = Math.max(1, product.images?.length || 0);
  const hasSecondarySample = product.images && product.images.length > 1;

  const statusTag =
    product.stock <= 0
      ? 'Out of Stock'
      : product.newArrival
        ? 'New Arrival'
        : product.bestSeller
          ? 'Best Seller'
          : null;

  return (
    <article className="group flex flex-col bg-white border border-[#E6E0D6] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(23,23,23,0.06)]">
      <div className="relative aspect-[4/3] bg-[#F2EEE7] overflow-hidden">
        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="w-full h-full block text-left focus-visible:outline-2 focus-visible:outline-[#B08B45] relative"
          aria-label={`View ${product.name}`}
        >
          <SafeImage
            src={product.images[0]}
            alt={product.name}
            className={`w-full h-full object-cover transition-all duration-500 ${
              hasSecondarySample ? 'group-hover:opacity-0' : 'group-hover:scale-[1.03]'
            }`}
          />
          {hasSecondarySample && (
            <SafeImage
              src={product.images[1]}
              alt={`${product.name} alternate sample`}
              className="absolute inset-0 w-full h-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
          className="absolute top-3 right-3 w-10 h-10 flex items-center justify-center bg-white/90 backdrop-blur-sm border border-[#E6E0D6] text-[#171717] hover:bg-[#171717] hover:text-white transition-colors"
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#B08B45] text-[#B08B45]' : ''}`} />
        </button>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B665E]">
            <span>{product.categoryName}</span>
            {product.subcategory && (
              <>
                <span aria-hidden="true">·</span>
                <span>{product.subcategory}</span>
              </>
            )}
            {statusTag && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#8A6D32] font-medium">{statusTag}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{sampleCount} photos</span>
          </div>

          <button
            type="button"
            onClick={() => navigate(`/product/${product.slug}`)}
            className="text-left block w-full"
          >
            <h3 className="text-base font-semibold text-[#171717] leading-snug group-hover:text-[#8A6D32] transition-colors line-clamp-2">
              {product.name}
            </h3>
          </button>
        </div>

        <div className="pt-3 border-t border-[#F0ECE4] space-y-3">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
            <span className="text-[15px] font-semibold text-[#171717]">
              {formatBDT(effectivePrice)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-[#8C857B] line-through">
                {formatBDT(product.regularPrice)}
              </span>
            )}
            {isFreeDelivery && (
              <>
                <span aria-hidden="true" className="text-xs text-[#8C857B]">
                  ·
                </span>
                <span className="text-xs font-medium text-[#166534] whitespace-nowrap">
                  Free Delivery
                </span>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => addToCart(product, 1)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#171717] text-[#171717] hover:bg-[#F2EEE7] disabled:border-[#D6D0C4] disabled:text-[#8C857B] transition-colors whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              {product.stock > 0 ? 'Add to Bag' : 'Sold Out'}
            </button>
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => buyNow(product, 1)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#171717] text-white hover:bg-[#8A6D32] disabled:bg-[#D6D0C4] disabled:text-[#736D63] transition-colors whitespace-nowrap shrink-0"
            >
              <Zap className="w-3.5 h-3.5" />
              Order Now
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

