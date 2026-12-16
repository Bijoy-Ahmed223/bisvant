export function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-BD')}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 120);
}

export function buildWhatsAppUrl(phoneIntl: string, message: string): string {
  const digits = phoneIntl.replace(/[^0-9]/g, '') || '8801790478606';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function normalizeTrackingKey(orderNumber: string, phone: string): string {
  const cleanOrder = orderNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanPhone = phone.replace(/[^0-9]/g, '');
  return `${cleanOrder}__${cleanPhone}`;
}

/**
 * Optimizes an uploaded image file to WebP (max 1600px) in browser before Firebase Storage upload.
 */
export async function optimizeImageToWebP(file: File, maxWidth = 1600): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          resolve(blob || file);
        },
        'image/webp',
        0.86,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function safeExternalUrl(url?: string): string {
  if (!url) return '#';
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '#';
  }
  return '#';
}
