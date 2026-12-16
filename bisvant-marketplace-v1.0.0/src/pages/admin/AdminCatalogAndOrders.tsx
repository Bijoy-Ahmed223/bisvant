import React, { useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Printer,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import { SafeImage } from '../../components/SafeImage';
import { STUDIO_SAMPLE_LIBRARY } from '../../data/seedCatalog';
import { createDeletedBackup, downloadCsv, logAdminAction } from '../../lib/audit';
import { formatBDT, normalizeTrackingKey, optimizeImageToWebP, slugify } from '../../lib/currency';
import { auth, db, handleFirestoreError, OperationType, storage } from '../../lib/firebase';
import {
  Category,
  DeletePermissionRequest,
  Order,
  OrderStatus,
  Product,
  Review,
  UserProfile,
} from '../../types/marketplace';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
  'Refunded',
];

interface ProductsAdminProps {
  products: Product[];
  categories: Category[];
  actorRole: string;
  isHeadAdmin: boolean;
  onRequestDelete: (req: DeletePermissionRequest) => void;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}

export const AdminProductsView: React.FC<ProductsAdminProps> = ({
  products,
  categories,
  actorRole,
  isHeadAdmin,
  onRequestDelete,
  onRefresh,
  showToast,
}) => {
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'cat-women');
  const [subcategory, setSubcategory] = useState('');
  const [regularPrice, setRegularPrice] = useState(0);
  const [discountedPrice, setDiscountedPrice] = useState(0);
  const [stock, setStock] = useState(10);
  const [material, setMaterial] = useState('');
  const [sizesStr, setSizesStr] = useState('S, M, L');
  const [colorsStr, setColorsStr] = useState('Charcoal, Ivory');
  const [tagsStr, setTagsStr] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [featured, setFeatured] = useState(true);
  const [newArrival, setNewArrival] = useState(true);
  const [bestSeller, setBestSeller] = useState(false);
  const [freeDelivery, setFreeDelivery] = useState(false);
  const [visible, setVisible] = useState(true);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSku(`BSV-${Math.floor(1000 + Math.random() * 9000)}`);
    setDescription('');
    setCategoryId(categories[0]?.id || 'cat-women');
    setSubcategory(categories[0]?.subcategories[0] || '');
    setRegularPrice(5000);
    setDiscountedPrice(0);
    setStock(15);
    setMaterial('');
    setSizesStr('S, M, L');
    setColorsStr('Charcoal, Ivory');
    setTagsStr('');
    setImages([]);
    setVideoUrl('');
    setFeatured(true);
    setNewArrival(true);
    setBestSeller(false);
    setFreeDelivery(false);
    setVisible(true);
    setSeoTitle('');
    setSeoDescription('');
    setFormOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setSku(p.sku);
    setDescription(p.description);
    setCategoryId(p.categoryId);
    setSubcategory(p.subcategory || '');
    setRegularPrice(p.regularPrice);
    setDiscountedPrice(p.discountedPrice || 0);
    setStock(p.stock);
    setMaterial(p.material || '');
    setSizesStr((p.sizes || []).join(', '));
    setColorsStr((p.colors || []).join(', '));
    setTagsStr((p.tags || []).join(', '));
    setImages(p.images || []);
    setVideoUrl(p.videoUrl || '');
    setFeatured(Boolean(p.featured));
    setNewArrival(Boolean(p.newArrival));
    setBestSeller(Boolean(p.bestSeller));
    setFreeDelivery(Boolean(p.freeDelivery));
    setVisible(p.visible);
    setSeoTitle(p.seoTitle || '');
    setSeoDescription(p.seoDescription || '');
    setFormOpen(true);
  };

  const handleImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingImg(true);
    try {
      const addedUrls: string[] = [];
      for (const file of Array.from(files).slice(0, 6)) {
        const optimized = await optimizeImageToWebP(file);
        try {
          if (!auth.currentUser) throw new Error('use-webp-preview');
          const storageRef = ref(storage, `products/${Date.now()}-${slugify(file.name)}.webp`);
          await uploadBytes(storageRef, optimized, { contentType: 'image/webp' });
          const url = await getDownloadURL(storageRef);
          addedUrls.push(url);
        } catch {
          const readerUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.readAsDataURL(optimized);
          });
          if (readerUrl) addedUrls.push(readerUrl);
        }
      }
      setImages((prev) => [...prev, ...addedUrls].slice(0, 10));
      showToast(`Added ${addedUrls.length} WebP sample photo(s).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process image upload.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cat = categories.find((c) => c.id === categoryId);
    const id = editing ? editing.id : `prod-${slugify(name)}-${Date.now().toString().slice(-4)}`;
    const slug = editing ? editing.slug : slugify(name) || id;

    const payload: Record<string, unknown> = {
      id,
      name: name.trim(),
      slug,
      sku: sku.trim(),
      description: description.trim(),
      images: images.length > 0 ? images : ['/src/assets/images/product_women_silk_coat_1797099093870.jpg'],
      categoryId,
      categoryName: cat?.name || 'General',
      subcategory: subcategory.trim(),
      regularPrice: Number(regularPrice),
      discountedPrice: Number(discountedPrice) > 0 ? Number(discountedPrice) : 0,
      sizes: sizesStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20),
      colors: colorsStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20),
      material: material.trim(),
      stock: Math.max(0, Math.floor(Number(stock))),
      tags: tagsStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15),
      featured,
      newArrival,
      bestSeller,
      freeDelivery,
      visible,
      seoTitle: seoTitle.trim() || `${name.trim()} | BISVANT`,
      seoDescription: seoDescription.trim() || description.trim().slice(0, 160),
      createdAt: editing?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (videoUrl.trim()) payload.videoUrl = videoUrl.trim();

    try {
      await setDoc(doc(db, 'products', id), payload);
      await logAdminAction(
        actorRole,
        editing ? 'UPDATE_PRODUCT' : 'CREATE_PRODUCT',
        'products',
        id,
        `${editing ? 'Updated' : 'Created'} product ${name} (${sku}).`,
      );
      setFormOpen(false);
      await onRefresh();
      showToast('Product saved to Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
    }
  };

  const handleDuplicate = async (p: Product) => {
    const newId = `prod-${slugify(p.name)}-copy-${Date.now().toString().slice(-4)}`;
    try {
      await setDoc(doc(db, 'products', newId), {
        ...p,
        id: newId,
        name: `${p.name} (Copy)`,
        slug: `${p.slug}-copy-${Date.now().toString().slice(-3)}`,
        sku: `${p.sku}-CPY`,
        visible: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(actorRole, 'DUPLICATE_PRODUCT', 'products', newId, `Duplicated ${p.sku}`);
      await onRefresh();
      showToast('Product duplicated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `products/${newId}`);
    }
  };

  const handleToggleVisibility = async (p: Product) => {
    try {
      await updateDoc(doc(db, 'products', p.id), {
        visible: !p.visible,
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(
        actorRole,
        'TOGGLE_PRODUCT_VISIBILITY',
        'products',
        p.id,
        `Set ${p.sku} visible=${!p.visible}`,
      );
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${p.id}`);
    }
  };

  const handleToggleFreeDelivery = async (p: Product) => {
    const nextValue = !Boolean(p.freeDelivery);
    try {
      await updateDoc(doc(db, 'products', p.id), {
        freeDelivery: nextValue,
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(
        actorRole,
        'TOGGLE_PRODUCT_FREE_DELIVERY',
        'products',
        p.id,
        `Set ${p.sku} freeDelivery=${nextValue}`,
      );
      await onRefresh();
      showToast(
        nextValue
          ? `Free Delivery enabled for ${p.name}.`
          : `Standard delivery fee restored for ${p.name}.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${p.id}`);
    }
  };

  const handleDelete = (p: Product) => {
    if (!isHeadAdmin) {
      showToast('Only the Head Admin can approve and delete catalog items.');
      return;
    }
    onRequestDelete({
      title: 'Delete Product',
      targetType: 'Product',
      targetLabel: `${p.name} (${p.sku})`,
      details: 'This product and its gallery links will be permanently removed from Firestore.',
      onConfirm: async () => {
        try {
          await createDeletedBackup({
            entityType: 'product',
            sourceCollection: 'products',
            sourceId: p.id,
            label: `${p.name} (${p.sku})`,
            details: `Category: ${p.categoryName} · Price: ৳${p.regularPrice}`,
            payload: p,
          });
          await deleteDoc(doc(db, 'products', p.id));
          await logAdminAction(actorRole, 'DELETE_PRODUCT', 'products', p.id, `Deleted ${p.sku} (backed up)`);
          await onRefresh();
          showToast('Product deleted & saved to Backup & Restore.');
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `products/${p.id}`);
        }
      },
    });
  };

  const currentCat = categories.find((c) => c.id === categoryId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-3xl text-[#171717]">Product Catalog</h2>
          <p className="text-xs text-[#736D63]">
            Manage SKUs, pricing, stock, WebP images, variants, and SEO metadata.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#171717] text-white text-xs font-medium hover:bg-[#8A6D32]"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#E6E0D6] p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-[#F0ECE4] pb-3">
            <h3 className="text-base font-semibold text-[#171717]">
              {editing ? `Edit ${editing.name}` : 'New Product'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-xs text-[#736D63] hover:text-[#171717]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Product Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Unique SKU *</label>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Material</label>
              <input
                type="text"
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] bg-white text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Subcategory</label>
              <select
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] bg-white text-sm"
              >
                <option value="">None</option>
                {(currentCat?.subcategories || []).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Regular Price (BDT)</label>
              <input
                type="number"
                min={0}
                required
                value={regularPrice}
                onChange={(e) => setRegularPrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Discounted Price</label>
              <input
                type="number"
                min={0}
                value={discountedPrice}
                onChange={(e) => setDiscountedPrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Stock Qty</label>
              <input
                type="number"
                min={0}
                required
                value={stock}
                onChange={(e) => setStock(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Description *</label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Sizes (comma separated)</label>
              <input
                type="text"
                value={sizesStr}
                onChange={(e) => setSizesStr(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Colors (comma separated)</label>
              <input
                type="text"
                value={colorsStr}
                onChange={(e) => setColorsStr(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tags (comma separated)</label>
              <input
                type="text"
                value={tagsStr}
                onChange={(e) => setTagsStr(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
          </div>

          {/* Multi-Sample Photo Upload + Studio Library + URL Management */}
          <div className="space-y-3 border-t border-[#F0ECE4] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <label className="text-xs font-semibold text-[#171717] block">
                  Product Sample Photos & Gallery ({images.length}/10)
                </label>
                <p className="text-[11px] text-[#736D63]">
                  Recommended size: <strong className="font-mono text-[#171717]">1200 × 900 px</strong> (4:3 ratio, WebP &lt; 250 KB). Add multiple angles for customer inspection.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-[#171717] text-xs font-medium cursor-pointer hover:bg-[#F2EEE7]">
                <Upload className="w-3.5 h-3.5" />
                {uploadingImg ? 'Processing WebP...' : 'Upload Sample Photos'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleImageUpload(e.target.files)}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-[#6B665E]">Quick Studio Samples:</span>
              {STUDIO_SAMPLE_LIBRARY.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() =>
                    setImages((prev) =>
                      prev.includes(preset.url) ? prev : [...prev, preset.url].slice(0, 10),
                    )
                  }
                  className="px-2.5 py-1 border border-[#D6CEC0] bg-[#FAF8F5] text-[11px] text-[#171717] hover:border-[#171717]"
                >
                  + {preset.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Paste additional sample photo URL (/src/assets/images/... or https://...)"
                className="flex-1 px-3 py-2 border border-[#D6CEC0] text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!imageUrlInput.trim()) return;
                  setImages((prev) => [...prev, imageUrlInput.trim()].slice(0, 10));
                  setImageUrlInput('');
                }}
                className="px-4 py-2 border border-[#D6CEC0] text-xs font-medium"
              >
                Add Sample URL
              </button>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {images.map((img, idx) => (
                  <div key={`${img}-${idx}`} className="border border-[#E6E0D6] p-2 space-y-2">
                    <div className="aspect-[4/3] bg-[#F2EEE7] overflow-hidden">
                      <SafeImage src={img} alt={`Preview ${idx + 1}`} />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...images];
                          const [picked] = next.splice(idx, 1);
                          next.unshift(picked);
                          setImages(next);
                        }}
                        className={idx === 0 ? 'font-semibold text-[#8A6D32]' : 'text-[#525252]'}
                      >
                        {idx === 0 ? 'Primary' : 'Make Primary'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setImages(images.filter((_, i) => i !== idx))}
                        className="text-[#B91C1C]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Optional Video URL</label>
              <input
                type="text"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">SEO Title</label>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">SEO Description</label>
              <input
                type="text"
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
              Published on Storefront
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
              Featured
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={newArrival} onChange={(e) => setNewArrival(e.target.checked)} />
              New Arrival
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={bestSeller} onChange={(e) => setBestSeller(e.target.checked)} />
              Best Seller
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-[#166534]">
              <input type="checkbox" checked={freeDelivery} onChange={(e) => setFreeDelivery(e.target.checked)} />
              Free Delivery (Show next to price)
            </label>
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.12em]"
          >
            Save Product
          </button>
        </form>
      )}

      {/* Products Data Table */}
      <div className="bg-white border border-[#E6E0D6] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E6E0D6] bg-[#FAF8F5] text-[#6B665E]">
              <th className="py-3 px-4 font-medium">Product</th>
              <th className="py-3 px-4 font-medium">SKU</th>
              <th className="py-3 px-4 font-medium">Category</th>
              <th className="py-3 px-4 font-medium text-right">Price</th>
              <th className="py-3 px-4 font-medium">Delivery</th>
              <th className="py-3 px-4 font-medium text-right">Stock</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE4]">
            {products.map((p) => (
              <tr key={p.id} className="hover:bg-[#FAF8F5]">
                <td className="py-3 px-4 font-medium text-[#171717]">{p.name}</td>
                <td className="py-3 px-4 font-mono text-[#6B665E]">{p.sku}</td>
                <td className="py-3 px-4 text-[#525252]">
                  {p.categoryName}
                  {p.subcategory ? ` · ${p.subcategory}` : ''}
                </td>
                <td className="py-3 px-4 text-right tabular-nums">
                  {formatBDT(p.discountedPrice && p.discountedPrice < p.regularPrice ? p.discountedPrice : p.regularPrice)}
                </td>
                <td className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleToggleFreeDelivery(p)}
                    title="Toggle Free Delivery visibility next to product price"
                    className={`inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                      p.freeDelivery
                        ? 'text-[#166534] hover:text-[#171717]'
                        : 'text-[#8C857B] hover:text-[#171717]'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    {p.freeDelivery ? 'Free Delivery' : 'Standard Fee'}
                  </button>
                </td>
                <td className="py-3 px-4 text-right tabular-nums">
                  <span className={p.stock <= 5 ? 'text-[#B91C1C] font-semibold' : ''}>
                    {p.stock}
                  </span>
                </td>
                <td className="py-3 px-4">{p.visible ? 'Published' : 'Draft'}</td>
                <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                  <button type="button" onClick={() => openEdit(p)} title="Edit" className="p-1 text-[#403D39] hover:text-[#171717]">
                    <Edit3 className="w-3.5 h-3.5 inline" />
                  </button>
                  <button type="button" onClick={() => handleDuplicate(p)} title="Duplicate" className="p-1 text-[#403D39] hover:text-[#171717]">
                    <Copy className="w-3.5 h-3.5 inline" />
                  </button>
                  <button type="button" onClick={() => handleToggleVisibility(p)} title="Publish/Unpublish" className="p-1 text-[#403D39] hover:text-[#171717]">
                    {p.visible ? <Eye className="w-3.5 h-3.5 inline" /> : <EyeOff className="w-3.5 h-3.5 inline" />}
                  </button>
                  <button type="button" onClick={() => handleDelete(p)} title="Delete" className="p-1 text-[#B91C1C]">
                    <Trash2 className="w-3.5 h-3.5 inline" />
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

interface CategoriesAdminProps {
  mode: 'categories' | 'subcategories';
  categories: Category[];
  actorRole: string;
  isHeadAdmin: boolean;
  onRequestDelete: (req: DeletePermissionRequest) => void;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}

export const AdminCategoriesView: React.FC<CategoriesAdminProps> = ({
  mode,
  categories,
  actorRole,
  isHeadAdmin,
  onRequestDelete,
  onRefresh,
  showToast,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [displayOrder, setDisplayOrder] = useState(categories.length + 1);

  const [selectedCatId, setSelectedCatId] = useState(categories[0]?.id || '');
  const [newSubName, setNewSubName] = useState('');

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = slugify(name);
    const id = `cat-${slug}`;
    try {
      await setDoc(doc(db, 'categories', id), {
        id,
        name: name.trim(),
        slug,
        description: description.trim(),
        imageUrl: imageUrl.trim() || '/src/assets/images/hero_bisvant_atelier_1797099093129.jpg',
        subcategories: [],
        displayOrder: Number(displayOrder),
        active: true,
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(actorRole, 'CREATE_CATEGORY', 'categories', id, `Created ${name}`);
      setName('');
      setDescription('');
      setImageUrl('');
      await onRefresh();
      showToast('Category created.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `categories/${id}`);
    }
  };

  const handleDeleteCategory = (cat: Category) => {
    if (!isHeadAdmin) {
      showToast('Only the Head Admin can approve category deletion.');
      return;
    }
    onRequestDelete({
      title: 'Delete Category',
      targetType: 'Category',
      targetLabel: `${cat.name} (/${cat.slug})`,
      details: 'Deleting a department removes it from storefronts and category navigation.',
      onConfirm: async () => {
        try {
          await createDeletedBackup({
            entityType: 'category',
            sourceCollection: 'categories',
            sourceId: cat.id,
            label: `${cat.name} (/${cat.slug})`,
            details: `${cat.subcategories.length} subcategories`,
            payload: cat,
          });
          await deleteDoc(doc(db, 'categories', cat.id));
          await logAdminAction(actorRole, 'DELETE_CATEGORY', 'categories', cat.id, `Deleted ${cat.name} (backed up)`);
          await onRefresh();
          showToast('Category deleted & saved to Backup & Restore.');
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `categories/${cat.id}`);
        }
      },
    });
  };

  const handleAddSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = categories.find((c) => c.id === selectedCatId);
    if (!target || !newSubName.trim()) return;
    const nextSubs = Array.from(new Set([...target.subcategories, newSubName.trim()])).slice(0, 30);
    try {
      await updateDoc(doc(db, 'categories', target.id), {
        subcategories: nextSubs,
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(
        actorRole,
        'ADD_SUBCATEGORY',
        'categories',
        target.id,
        `Added subcategory ${newSubName}`,
      );
      setNewSubName('');
      await onRefresh();
      showToast('Subcategory added.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `categories/${target.id}`);
    }
  };

  const handleRemoveSubcategory = (cat: Category, sub: string) => {
    if (!isHeadAdmin) {
      showToast('Only the Head Admin can remove subcategories.');
      return;
    }
    onRequestDelete({
      title: 'Remove Subcategory',
      targetType: 'Subcategory',
      targetLabel: `${cat.name} -> ${sub}`,
      details: 'Customers will no longer filter by this subcategory.',
      onConfirm: async () => {
        const nextSubs = cat.subcategories.filter((s) => s !== sub);
        try {
          await createDeletedBackup({
            entityType: 'subcategory',
            sourceCollection: 'categories',
            sourceId: cat.id,
            label: `${cat.name} -> ${sub}`,
            details: `Subcategory removed from ${cat.name}`,
            payload: { categoryId: cat.id, categoryName: cat.name, subcategory: sub },
          });
          await updateDoc(doc(db, 'categories', cat.id), {
            subcategories: nextSubs,
            updatedAt: serverTimestamp(),
          });
          await logAdminAction(
            actorRole,
            'REMOVE_SUBCATEGORY',
            'categories',
            cat.id,
            `Removed subcategory ${sub} (backed up)`,
          );
          await onRefresh();
          showToast('Subcategory removed & saved to Backup & Restore.');
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `categories/${cat.id}`);
        }
      },
    });
  };

  if (mode === 'subcategories') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-editorial text-3xl text-[#171717]">Subcategories</h2>
          <p className="text-xs text-[#736D63]">
            Organize dynamic subcategories under each parent department.
          </p>
        </div>

        <form
          onSubmit={handleAddSubcategory}
          className="bg-white border border-[#E6E0D6] p-6 flex flex-wrap gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Parent Category</label>
            <select
              value={selectedCatId}
              onChange={(e) => setSelectedCatId(e.target.value)}
              className="px-3 py-2 border border-[#D6CEC0] bg-white text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium mb-1">Subcategory Name</label>
            <input
              type="text"
              required
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="e.g., Cashmere Knitwear"
              className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 bg-[#171717] text-white text-xs font-medium"
          >
            Add Subcategory
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {categories.map((cat) => (
            <div key={cat.id} className="bg-white border border-[#E6E0D6] p-5 space-y-3">
              <p className="text-sm font-semibold text-[#171717]">{cat.name}</p>
              <div className="divide-y divide-[#F0ECE4] text-xs">
                {cat.subcategories.length === 0 ? (
                  <p className="text-[#736D63]">No subcategories defined.</p>
                ) : (
                  cat.subcategories.map((sub) => (
                    <div key={sub} className="py-2 flex items-center justify-between">
                      <span>{sub}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSubcategory(cat, sub)}
                        className="text-[#B91C1C]"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-editorial text-3xl text-[#171717]">Categories</h2>
        <p className="text-xs text-[#736D63]">Dynamically manage storefront departments.</p>
      </div>

      <form
        onSubmit={handleCreateCategory}
        className="bg-white border border-[#E6E0D6] p-6 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
      >
        <div>
          <label className="block text-xs font-medium mb-1">Name *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Fragrance"
            className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">
            Image URL <span className="text-[11px] font-normal text-[#736D63]">(800×600 px)</span>
          </label>
          <input
            type="text"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
          />
        </div>
        <div className="flex gap-2">
          <input
            type="number"
            value={displayOrder}
            onChange={(e) => setDisplayOrder(Number(e.target.value))}
            className="w-16 px-2 py-2 border border-[#D6CEC0] text-sm tabular-nums"
          />
          <button
            type="submit"
            className="flex-1 py-2.5 bg-[#171717] text-white text-xs font-medium"
          >
            Create
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E6E0D6] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E6E0D6] bg-[#FAF8F5] text-[#6B665E]">
              <th className="py-3 px-4 font-medium">Order</th>
              <th className="py-3 px-4 font-medium">Category</th>
              <th className="py-3 px-4 font-medium">Slug</th>
              <th className="py-3 px-4 font-medium">Subcategories</th>
              <th className="py-3 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE4]">
            {categories.map((cat) => (
              <tr key={cat.id}>
                <td className="py-3 px-4 tabular-nums">{cat.displayOrder}</td>
                <td className="py-3 px-4 font-medium text-[#171717]">{cat.name}</td>
                <td className="py-3 px-4 font-mono text-[#6B665E]">/{cat.slug}</td>
                <td className="py-3 px-4 text-[#525252]">
                  {cat.subcategories.join(' · ') || '—'}
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat)}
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

interface OrdersAdminProps {
  orders: Order[];
  actorRole: string;
  adminBearerToken?: string | null;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}

export const AdminOrdersView: React.FC<OrdersAdminProps> = ({
  orders,
  actorRole,
  adminBearerToken,
  onRefresh,
  showToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('Confirmed');
  const [trackingInput, setTrackingInput] = useState('');
  const [notesInput, setNotesInput] = useState('');

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'All' && o.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerPhone.toLowerCase().includes(q)
    );
  });

  const openManage = (o: Order) => {
    setSelectedOrder(o);
    setNextStatus(o.status);
    setTrackingInput(o.trackingNumber || '');
    setNotesInput(o.internalNotes || '');
  };

  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder?.id) return;

    if (selectedOrder.id.startsWith('express-')) {
      try {
        const token =
          adminBearerToken || (auth.currentUser ? await auth.currentUser.getIdToken() : '');
        const res = await fetch(
          `/api/admin/express-orders/${encodeURIComponent(selectedOrder.orderNumber)}`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              status: nextStatus,
              trackingNumber: trackingInput.trim(),
            }),
          },
        );
        if (!res.ok) {
          const err = (await res.json()) as { error?: string };
          showToast(err.error || 'Unable to update express order.');
          return;
        }
        setSelectedOrder(null);
        await onRefresh();
        showToast('Express order status and tracking updated.');
      } catch {
        showToast('Network error updating express order.');
      }
      return;
    }

    const nowIso = new Date().toISOString();
    const updatedHistory =
      nextStatus !== selectedOrder.status
        ? [
            ...selectedOrder.statusHistory,
            {
              status: nextStatus,
              timestamp: nowIso,
              note: trackingInput.trim()
                ? `Status updated to ${nextStatus}. Tracking: ${trackingInput.trim()}`
                : `Status updated to ${nextStatus} by ${actorRole}.`,
            },
          ].slice(0, 20)
        : selectedOrder.statusHistory;

    try {
      await updateDoc(doc(db, 'orders', selectedOrder.id), {
        status: nextStatus,
        trackingNumber: trackingInput.trim(),
        internalNotes: notesInput.trim(),
        statusHistory: updatedHistory,
        updatedAt: serverTimestamp(),
      });

      const trackKey = normalizeTrackingKey(selectedOrder.orderNumber, selectedOrder.customerPhone);
      await setDoc(
        doc(db, 'order_tracking', trackKey),
        {
          orderNumber: selectedOrder.orderNumber,
          status: nextStatus,
          paymentMethod: selectedOrder.paymentMethod,
          paymentStatus: selectedOrder.paymentStatus,
          city: selectedOrder.city,
          grandTotal: selectedOrder.grandTotal,
          trackingNumber: trackingInput.trim(),
          statusHistory: updatedHistory,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      await logAdminAction(
        actorRole,
        'UPDATE_ORDER_STATUS',
        'orders',
        selectedOrder.id,
        `Order ${selectedOrder.orderNumber} -> ${nextStatus}`,
      );
      setSelectedOrder(null);
      await onRefresh();
      showToast('Order updated and tracking synced.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${selectedOrder.id}`);
    }
  };

  const handlePrintInvoice = (o: Order) => {
    const win = window.open('', '_blank', 'width=800,height=900');
    if (!win) {
      showToast('Pop-up blocked; allow pop-ups or print directly via browser print.');
      return;
    }
    const itemsHtml = o.items
      .map(
        (i) =>
          `<tr><td style="padding:8px;border-bottom:1px solid #eee">${i.name} (${i.sku})</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${i.quantity}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">BDT ${i.lineTotal}</td></tr>`,
      )
      .join('');
    win.document.write(`
      <html><head><title>Invoice ${o.orderNumber}</title></head>
      <body style="font-family:sans-serif;padding:40px;color:#171717">
        <h1 style="letter-spacing:4px">BISVANT</h1>
        <p>Invoice: <strong>${o.orderNumber}</strong> | Status: ${o.status}</p>
        <p>Customer: ${o.customerName} (${o.customerPhone})<br/>${o.address}, ${o.city}, ${o.district}</p>
        <table style="width:100%;border-collapse:collapse;margin:24px 0">${itemsHtml}</table>
        <p>Delivery: BDT ${o.deliveryCharge} | Discount: -BDT ${o.discountAmount}</p>
        <h3>Grand Total: BDT ${o.grandTotal}</h3>
        <script>window.print();</script>
      </body></html>
    `);
    win.document.close();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-3xl text-[#171717]">Order Management</h2>
          <p className="text-xs text-[#736D63]">
            Update fulfillment statuses, courier tracking numbers, and print invoices.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'bisvant-orders-report.csv',
              ['Order Number', 'Customer', 'Phone', 'District', 'Total BDT', 'Payment', 'Status'],
              filtered.map((o) => [
                o.orderNumber,
                o.customerName,
                o.customerPhone,
                o.district,
                o.grandTotal,
                `${o.paymentMethod}:${o.paymentStatus}`,
                o.status,
              ]),
            )
          }
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#171717] text-xs font-medium"
        >
          <Download className="w-3.5 h-3.5" />
          Export Orders CSV
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order #, customer, phone..."
          className="px-3.5 py-2 bg-white border border-[#D6CEC0] text-xs w-64"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 bg-white border border-[#D6CEC0] text-xs"
        >
          <option value="All">All Statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {selectedOrder && (
        <form
          onSubmit={handleUpdateOrder}
          className="bg-white border border-[#171717] p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#F0ECE4] pb-3">
            <h3 className="font-mono text-sm font-semibold">
              Manage {selectedOrder.orderNumber} — {selectedOrder.customerName}
            </h3>
            <button type="button" onClick={() => setSelectedOrder(null)} className="text-xs text-[#736D63]">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Order Status</label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                className="w-full px-3 py-2 border border-[#D6CEC0] bg-white text-sm"
              >
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Courier Tracking Number</label>
              <input
                type="text"
                value={trackingInput}
                onChange={(e) => setTrackingInput(e.target.value)}
                placeholder="BDX-990123"
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Internal Notes</label>
              <input
                type="text"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                className="w-full px-3 py-2 border border-[#D6CEC0] text-sm"
              />
            </div>
          </div>
          <div className="text-xs text-[#525252]">
            Address: {selectedOrder.address}, {selectedOrder.city}, {selectedOrder.district} · Phone:{' '}
            {selectedOrder.customerPhone}
          </div>
          <button type="submit" className="px-5 py-2.5 bg-[#171717] text-white text-xs font-medium">
            Save Order Update
          </button>
        </form>
      )}

      <div className="bg-white border border-[#E6E0D6] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E6E0D6] bg-[#FAF8F5] text-[#6B665E]">
              <th className="py-3 px-4 font-medium">Order #</th>
              <th className="py-3 px-4 font-medium">Customer</th>
              <th className="py-3 px-4 font-medium">District</th>
              <th className="py-3 px-4 font-medium">Payment</th>
              <th className="py-3 px-4 font-medium text-right">Total</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE4]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[#736D63]">
                  No orders found matching filters.
                </td>
              </tr>
            ) : (
              filtered.map((o) => (
                <tr key={o.id} className="hover:bg-[#FAF8F5]">
                  <td className="py-3 px-4 font-mono font-medium">{o.orderNumber}</td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#171717]">{o.customerName}</p>
                    <p className="text-[#736D63] font-mono">{o.customerPhone}</p>
                  </td>
                  <td className="py-3 px-4">{o.district}</td>
                  <td className="py-3 px-4 uppercase">
                    {o.paymentMethod} · {o.paymentStatus}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums font-medium">
                    {formatBDT(o.grandTotal)}
                  </td>
                  <td className="py-3 px-4 font-medium text-[#8A6D32]">{o.status}</td>
                  <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openManage(o)}
                      className="text-[#171717] hover:text-[#8A6D32] font-medium"
                    >
                      Manage
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintInvoice(o)}
                      title="Print Invoice"
                      className="text-[#525252] hover:text-[#171717]"
                    >
                      <Printer className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AdminCustomersView: React.FC<{ customers: UserProfile[]; orders: Order[] }> = ({
  customers,
  orders,
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-editorial text-3xl text-[#171717]">Customers</h2>
        <p className="text-xs text-[#736D63]">Registered BISVANT client directory and order spend.</p>
      </div>
      <div className="bg-white border border-[#E6E0D6] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E6E0D6] bg-[#FAF8F5] text-[#6B665E]">
              <th className="py-3 px-4 font-medium">Name</th>
              <th className="py-3 px-4 font-medium">Email</th>
              <th className="py-3 px-4 font-medium">Phone</th>
              <th className="py-3 px-4 font-medium">District</th>
              <th className="py-3 px-4 font-medium text-right">Orders</th>
              <th className="py-3 px-4 font-medium text-right">Total Spend</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE4]">
            {customers.map((c) => {
              const userOrders = orders.filter((o) => o.userId === c.uid);
              const spend = userOrders.reduce((s, o) => s + o.grandTotal, 0);
              return (
                <tr key={c.uid}>
                  <td className="py-3 px-4 font-medium text-[#171717]">{c.fullName}</td>
                  <td className="py-3 px-4">{c.email}</td>
                  <td className="py-3 px-4 font-mono">{c.phone || '—'}</td>
                  <td className="py-3 px-4">{c.defaultDistrict || '—'}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{userOrders.length}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{formatBDT(spend)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AdminReviewsView: React.FC<{
  reviews: Review[];
  actorRole: string;
  isHeadAdmin: boolean;
  onRequestDelete: (req: DeletePermissionRequest) => void;
  onRefresh: () => Promise<void>;
  showToast: (m: string) => void;
}> = ({ reviews, actorRole, isHeadAdmin, onRequestDelete, onRefresh, showToast }) => {
  const toggleApprove = async (r: Review) => {
    if (!r.id) return;
    await updateDoc(doc(db, 'reviews', r.id), { approved: !r.approved });
    await logAdminAction(actorRole, 'MODERATE_REVIEW', 'reviews', r.id, `approved=${!r.approved}`);
    await onRefresh();
  };

  const removeReview = (r: Review) => {
    if (!r.id) return;
    if (!isHeadAdmin) {
      showToast('Only the Head Admin can delete customer reviews.');
      return;
    }
    const reviewId = r.id;
    onRequestDelete({
      title: 'Delete Customer Review',
      targetType: 'Review',
      targetLabel: `${r.userName} (${r.rating}/5)`,
      details: r.comment,
      onConfirm: async () => {
        await createDeletedBackup({
          entityType: 'review',
          sourceCollection: 'reviews',
          sourceId: reviewId,
          label: `${r.userName} (${r.rating}/5)`,
          details: `Product ${r.productId}`,
          payload: r,
        });
        await deleteDoc(doc(db, 'reviews', reviewId));
        await logAdminAction(actorRole, 'DELETE_REVIEW', 'reviews', reviewId, 'Removed review (backed up)');
        await onRefresh();
        showToast('Review deleted & saved to Backup & Restore.');
      },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-editorial text-3xl text-[#171717]">Customer Reviews</h2>
        <p className="text-xs text-[#736D63]">Approve or moderate client product reviews.</p>
      </div>
      <div className="bg-white border border-[#E6E0D6] divide-y divide-[#F0ECE4]">
        {reviews.length === 0 ? (
          <p className="p-8 text-xs text-[#736D63]">No reviews submitted yet.</p>
        ) : (
          reviews.map((r) => (
            <div key={r.id} className="p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1 max-w-2xl">
                <p className="font-semibold text-[#171717]">
                  {r.userName} · {r.rating}/5 · Product {r.productId}
                </p>
                <p className="text-[#525252]">{r.comment}</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggleApprove(r)}
                  className="px-3 py-1.5 border border-[#D6CEC0] font-medium"
                >
                  {r.approved ? 'Unpublish' : 'Approve'}
                </button>
                <button
                  type="button"
                  onClick={() => removeReview(r)}
                  className="text-[#B91C1C]"
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
