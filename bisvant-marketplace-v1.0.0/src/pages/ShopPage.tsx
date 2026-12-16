import React, { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { useStore } from '../context/StoreContext';

interface ShopPageProps {
  mode: 'shop' | 'category' | 'categories' | 'search' | 'wishlist';
  categorySlug?: string;
  initialQuery?: string;
}

export const ShopPage: React.FC<ShopPageProps> = ({ mode, categorySlug, initialQuery = '' }) => {
  const { products, categories, wishlist, navigate } = useStore();
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'newest'>('featured');
  const [page, setPage] = useState(1);
  const [localSearch, setLocalSearch] = useState(initialQuery);
  const pageSize = 9;

  const activeCategory = useMemo(
    () => categories.find((c) => c.slug === categorySlug),
    [categories, categorySlug],
  );

  const filteredProducts = useMemo(() => {
    let list = [...products];

    if (mode === 'wishlist') {
      list = list.filter((p) => wishlist.includes(p.id));
    }

    if (mode === 'category' && activeCategory) {
      list = list.filter(
        (p) =>
          p.categoryId === activeCategory.id ||
          p.categoryName.toLowerCase() === activeCategory.name.toLowerCase(),
      );
      if (selectedSubcategory !== 'All') {
        list = list.filter((p) => p.subcategory === selectedSubcategory);
      }
    }

    const q = (mode === 'search' ? initialQuery || localSearch : localSearch).trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.tags || []).some((t) => t.toLowerCase().includes(q)),
      );
    }

    const priceOf = (p: (typeof products)[number]) =>
      p.discountedPrice && p.discountedPrice < p.regularPrice ? p.discountedPrice : p.regularPrice;

    if (sortBy === 'price-asc') list.sort((a, b) => priceOf(a) - priceOf(b));
    if (sortBy === 'price-desc') list.sort((a, b) => priceOf(b) - priceOf(a));
    if (sortBy === 'featured') list.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));

    return list;
  }, [products, mode, activeCategory, selectedSubcategory, wishlist, initialQuery, localSearch, sortBy]);

  if (mode === 'categories') {
    return (
      <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-12 space-y-10">
        <div className="border-b border-[#E6E0D6] pb-6 space-y-2">
          <p className="text-xs uppercase tracking-[0.18em] text-[#8A6D32]">BISVANT Directory</p>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#171717]">All Categories</h1>
          <p className="text-sm text-[#525252] max-w-2xl">
            Browse dynamically managed BISVANT departments and curated subcategories.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {categories.map((cat) => {
            const count = products.filter(
              (p) => p.categoryId === cat.id || p.categoryName === cat.name,
            ).length;
            return (
              <div
                key={cat.id}
                className="bg-white border border-[#E6E0D6] flex flex-col justify-between overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/category/${cat.slug}`)}
                  className="aspect-[4/3] bg-[#F2EEE7] overflow-hidden block text-left"
                >
                  <SafeImage
                    src={cat.imageUrl}
                    alt={cat.name}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                  />
                </button>
                <div className="p-6 space-y-4">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-editorial text-2xl text-[#171717]">{cat.name}</h2>
                    <span className="text-xs text-[#736D63] tabular-nums">{count} items</span>
                  </div>
                  <p className="text-sm text-[#525252] leading-relaxed">{cat.description}</p>
                  <p className="text-xs text-[#736D63]">
                    {cat.subcategories.join(' · ')}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/category/${cat.slug}`)}
                    className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#171717] hover:text-[#8A6D32]"
                  >
                    Explore {cat.name}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filteredProducts.slice((safePage - 1) * pageSize, safePage * pageSize);

  const heading =
    mode === 'wishlist'
      ? 'Saved Wishlist'
      : mode === 'search'
        ? `Search Results${initialQuery ? `: “${initialQuery}”` : ''}`
        : activeCategory
          ? activeCategory.name
          : 'Complete Collection';

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-12 space-y-10">
      <div className="border-b border-[#E6E0D6] pb-6 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-[#736D63]">
            <button type="button" onClick={() => navigate('/')} className="hover:text-[#171717]">
              Home
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-[#8A6D32]">{heading}</span>
          </div>
          <h1 className="font-editorial text-4xl sm:text-5xl text-[#171717]">{heading}</h1>
          {activeCategory?.description && (
            <p className="text-sm text-[#525252] max-w-2xl">{activeCategory.description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2 bg-white border border-[#D6CEC0]">
            <Search className="w-4 h-4 text-[#736D63]" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter items..."
              className="text-xs bg-transparent outline-none w-40 text-[#171717]"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort products"
            className="px-3 py-2 bg-white border border-[#D6CEC0] text-xs text-[#171717] outline-none"
          >
            <option value="featured">Featured</option>
            <option value="newest">Newest Arrivals</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Category & Subcategory Filter Strip */}
      {mode === 'shop' && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-4 py-2 text-xs font-medium bg-[#171717] text-white"
          >
            All ({products.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(`/category/${cat.slug}`)}
              className="px-4 py-2 text-xs font-medium bg-white border border-[#E6E0D6] text-[#403D39] hover:border-[#171717] transition-colors"
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {mode === 'category' && activeCategory && activeCategory.subcategories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {['All', ...activeCategory.subcategories].map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => {
                setSelectedSubcategory(sub);
                setPage(1);
              }}
              className={`px-4 py-2 text-xs font-medium transition-colors border ${
                selectedSubcategory === sub
                  ? 'bg-[#171717] text-white border-[#171717]'
                  : 'bg-white text-[#403D39] border-[#E6E0D6] hover:border-[#171717]'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>
      )}

      {paginated.length === 0 ? (
        <div className="bg-white border border-[#E6E0D6] p-14 text-center space-y-4">
          <h2 className="font-editorial text-3xl text-[#171717]">No items match this view</h2>
          <p className="text-sm text-[#736D63]">
            {mode === 'wishlist'
              ? 'Save pieces you admire to revisit them anytime.'
              : 'Try adjusting your search keywords or explore all BISVANT collections.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-6 py-3 bg-[#171717] text-white text-xs font-medium"
          >
            Browse All Products
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {paginated.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-6">
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPage(num)}
                  className={`w-10 h-10 text-xs font-medium tabular-nums border ${
                    num === safePage
                      ? 'bg-[#171717] text-white border-[#171717]'
                      : 'bg-white text-[#171717] border-[#E6E0D6] hover:border-[#171717]'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
