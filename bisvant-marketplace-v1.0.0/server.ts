import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') return null;
    return parsed;
  } catch {
    return null;
  }
}

const firebaseConfig = loadFirebaseConfig();
const adminApp = firebaseConfig
  ? getApps().length > 0
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId })
  : null;

const SESSION_SIGNING_SECRET =
  process.env.CHECKOUT_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

interface ClaimedAdminRecord {
  username: string;
  salt: string;
  passwordHash: string;
  updatedAt: string;
}

// Held securely in server memory (salted scrypt hash only; never plaintext).
// Configured process.env.ADMIN_PASSCODE always overrides this fallback.
let claimedAdmin: ClaimedAdminRecord | null = null;

interface ExpressOrderRecord {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  customerGender?: 'Female' | 'Male' | 'Unspecified';
  address: string;
  district: string;
  city: string;
  postalCode?: string;
  deliveryInstructions?: string;
  items: Array<{
    productId: string;
    name: string;
    sku: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    categoryId?: string;
    categoryName?: string;
    size?: string;
    color?: string;
  }>;
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  deliveryCharge: number;
  grandTotal: number;
  paymentMethod: string;
  paymentStatus: string;
  paymentReference?: string;
  status: string;
  trackingNumber?: string;
  statusHistory: Array<{ status: string; timestamp: string; note: string }>;
  createdAt: string;
}

const expressOrders = new Map<string, ExpressOrderRecord>();

const STARTER_CATALOG_FALLBACK: Record<
  string,
  { name: string; sku: string; regularPrice: number; discountedPrice?: number; stock: number; categoryId: string; image: string }
> = {
  'prod-camel-cashmere-coat': {
    name: 'Atelier Double-Faced Cashmere Coat',
    sku: 'BSV-WM-0101',
    regularPrice: 28500,
    discountedPrice: 24900,
    stock: 14,
    categoryId: 'cat-women',
    image: '/src/assets/images/product_women_silk_coat_1797099093870.jpg',
  },
  'prod-ivory-mulberry-blouse': {
    name: 'Draped Mulberry Silk Tie Blouse',
    sku: 'BSV-WM-0108',
    regularPrice: 11800,
    discountedPrice: 9900,
    stock: 22,
    categoryId: 'cat-women',
    image: '/src/assets/images/product_women_silk_coat_1797099093870.jpg',
  },
  'prod-charcoal-merino-blazer': {
    name: 'Savile Charcoal Merino Tailored Blazer',
    sku: 'BSV-MN-0204',
    regularPrice: 24500,
    discountedPrice: 21500,
    stock: 18,
    categoryId: 'cat-men',
    image: '/src/assets/images/product_men_merino_tailoring_1797099093677.jpg',
  },
  'prod-espresso-leather-belt': {
    name: 'Full-Grain Espresso Brass Buckle Belt',
    sku: 'BSV-MN-0219',
    regularPrice: 4800,
    stock: 35,
    categoryId: 'cat-men',
    image: '/src/assets/images/product_men_merino_tailoring_1797099093677.jpg',
  },
  'prod-baby-organic-romper': {
    name: 'Organic Cashmere Cable-Knit Baby Set',
    sku: 'BSV-BB-0302',
    regularPrice: 6400,
    discountedPrice: 5600,
    stock: 28,
    categoryId: 'cat-baby',
    image: '/src/assets/images/product_baby_organic_knit_1797099094089.jpg',
  },
  'prod-studio-anc-headphones': {
    name: 'Bisvant Acoustic Studio Wireless ANC',
    sku: 'BSV-EL-0401',
    regularPrice: 32000,
    discountedPrice: 28900,
    stock: 11,
    categoryId: 'cat-electronics',
    image: '/src/assets/images/product_electronics_studio_audio_1797099094835.jpg',
  },
  'prod-nocturne-parfum-set': {
    name: 'Atelier Eau de Parfum & Leather Carry Set',
    sku: 'BSV-AC-0505',
    regularPrice: 14200,
    discountedPrice: 12500,
    stock: 19,
    categoryId: 'cat-accessories',
    image: '/src/assets/images/product_accessories_atelier_1797099095571.jpg',
  },
  'prod-cognac-atelier-tote': {
    name: 'Structured Cognac Calfskin Atelier Bag',
    sku: 'BSV-LS-0603',
    regularPrice: 36000,
    discountedPrice: 32500,
    stock: 8,
    categoryId: 'cat-lifestyle',
    image: '/src/assets/images/hero_bisvant_atelier_1797099093129.jpg',
  },
};

const STARTER_COUPON_FALLBACK: Record<
  string,
  { type: 'percentage' | 'fixed'; value: number; minPurchase: number; maxDiscount: number }
> = {
  WELCOME10: { type: 'percentage', value: 10, minPurchase: 3000, maxDiscount: 3500 },
  BISVANT500: { type: 'fixed', value: 500, minPurchase: 5000, maxDiscount: 500 },
};

function hashPasswordScrypt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueAdminBearerToken(username: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ sub: username, role: 'Owner', exp: expiresAt })).toString(
    'base64url',
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return { token: `bsv.${payload}.${sig}`, expiresAt };
}

function verifyAdminBearerToken(token: string): { sub: string; role: string; exp: number } | null {
  if (!token.startsWith('bsv.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  if (!safeEqualHex(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      sub: string;
      role: string;
      exp: number;
    };
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
  adminSession?: { sub: string; role: string };
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (!adminApp) {
    res.status(503).json({ error: 'Firebase project is not configured.' });
    return;
  }
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer authorization token.' });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Email verification is required for this action.' });
      return;
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authorization token.' });
  }
}

async function requireAnyAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer authorization token.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const customSession = verifyAdminBearerToken(token);
  if (customSession) {
    req.adminSession = customSession;
    next();
    return;
  }
  if (!adminApp) {
    res.status(401).json({ error: 'Unauthorized admin session.' });
    return;
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    req.user = decoded;
    const adminOk = await isCallerAdmin(req);
    if (!adminOk) {
      res.status(403).json({ error: 'Administrator privileges are required.' });
      return;
    }
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authorization token.' });
  }
}

function parseFirestoreValue(val: Record<string, unknown>): unknown {
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const arr = val.arrayValue as { values?: Record<string, unknown>[] };
    return (arr.values || []).map(parseFirestoreValue);
  }
  if ('mapValue' in val) {
    const map = val.mapValue as { fields?: Record<string, Record<string, unknown>> };
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(map.fields || {})) {
      out[k] = parseFirestoreValue(v);
    }
    return out;
  }
  return null;
}

async function fetchPublicFirestoreDoc(
  collectionPath: string,
  docId: string,
  bearerToken?: string,
): Promise<Record<string, unknown> | null> {
  if (!firebaseConfig) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(docId)) return null;
  const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId,
  )}/databases/${dbId}/documents/${collectionPath}/${encodeURIComponent(docId)}`;
  const headers: Record<string, string> = {};
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
  const resp = await fetch(url, { headers });
  if (!resp.ok) return null;
  const json = (await resp.json()) as { fields?: Record<string, Record<string, unknown>> };
  if (!json.fields) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(json.fields)) {
    out[k] = parseFirestoreValue(v);
  }
  return out;
}

async function isCallerAdmin(req: AuthenticatedRequest): Promise<boolean> {
  if (!req.user?.email_verified) return false;
  if (req.user.email === 'bijoyhossainbillal223@gmail.com') return true;
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const adminDoc = await fetchPublicFirestoreDoc('admins', req.user.uid, token);
  return Boolean(adminDoc && adminDoc.active === true);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers (iframe-compatible: never set X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again shortly.' },
  });
  app.use('/api', apiLimiter);

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'bisvant-marketplace',
      firebaseConfigured: Boolean(firebaseConfig),
      timestamp: new Date().toISOString(),
    });
  });

  // Authoritative Server-Side Checkout Calculation & Stock Verification
  app.post('/api/checkout/validate', async (req, res) => {
    try {
      const body = req.body as {
        items?: Array<{ productId?: string; quantity?: number; size?: string; color?: string }>;
        district?: string;
        couponCode?: string;
      };

      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
        res.status(400).json({ error: 'Cart must contain between 1 and 50 items.' });
        return;
      }

      const settingsDoc = await fetchPublicFirestoreDoc('settings', 'storefront');
      const dhakaFee = Number(settingsDoc?.dhakaDeliveryFee ?? 80);
      const outsideFee = Number(settingsDoc?.outsideDhakaDeliveryFee ?? 150);
      const freeThreshold = Number(settingsDoc?.freeShippingThreshold ?? 5000);

      let subtotal = 0;
      let hasFreeDeliveryProduct = false;
      const validatedItems: Array<{
        productId: string;
        name: string;
        sku: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
        categoryId: string;
        categoryName: string;
        size?: string;
        color?: string;
        image?: string;
      }> = [];

      const CATEGORY_NAMES: Record<string, string> = {
        'cat-women': 'Women',
        'cat-men': 'Men',
        'cat-baby': 'Baby',
        'cat-electronics': 'Electronics',
        'cat-accessories': 'Accessories',
        'cat-lifestyle': 'Lifestyle',
      };

      for (const rawItem of body.items) {
        const productId = typeof rawItem.productId === 'string' ? rawItem.productId.trim() : '';
        const qty = Number(rawItem.quantity);
        if (!productId || !Number.isInteger(qty) || qty < 1 || qty > 50) {
          res.status(400).json({ error: 'Invalid cart item or quantity.' });
          return;
        }
        const firestoreProd = await fetchPublicFirestoreDoc('products', productId);
        const product =
          firestoreProd && firestoreProd.visible === true
            ? firestoreProd
            : STARTER_CATALOG_FALLBACK[productId]
              ? { ...STARTER_CATALOG_FALLBACK[productId], visible: true, images: [STARTER_CATALOG_FALLBACK[productId].image] }
              : null;

        if (!product || product.visible !== true) {
          res.status(404).json({ error: `Product ${productId} is unavailable.` });
          return;
        }
        const stock = Number(product.stock ?? 0);
        if (stock < qty) {
          res.status(409).json({
            error: `Insufficient stock for ${String(product.name)}. Available: ${stock}.`,
          });
          return;
        }
        const regularPrice = Number(product.regularPrice ?? 0);
        const discountedPrice = Number(product.discountedPrice ?? 0);
        const unitPrice =
          discountedPrice > 0 && discountedPrice < regularPrice ? discountedPrice : regularPrice;
        const lineTotal = Math.round(unitPrice * qty);
        subtotal += lineTotal;
        if ((product as { freeDelivery?: unknown }).freeDelivery === true) {
          hasFreeDeliveryProduct = true;
        }
        const images = Array.isArray(product.images) ? product.images : [];
        const resolvedCatId = String(product.categoryId || '');
        const resolvedCatName = String(
          (product as { categoryName?: unknown }).categoryName || CATEGORY_NAMES[resolvedCatId] || 'General',
        );
        validatedItems.push({
          productId,
          name: String(product.name),
          sku: String(product.sku || ''),
          unitPrice,
          quantity: qty,
          lineTotal,
          categoryId: resolvedCatId,
          categoryName: resolvedCatName,
          size: typeof rawItem.size === 'string' ? rawItem.size.slice(0, 32) : undefined,
          color: typeof rawItem.color === 'string' ? rawItem.color.slice(0, 32) : undefined,
          image: typeof images[0] === 'string' ? images[0] : undefined,
        });
      }

      let discountAmount = 0;
      let appliedCoupon: string | null = null;
      const rawCoupon = typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : '';
      if (rawCoupon) {
        const firestoreCoupon = await fetchPublicFirestoreDoc('coupons', rawCoupon);
        const coupon =
          firestoreCoupon && firestoreCoupon.active === true
            ? firestoreCoupon
            : STARTER_COUPON_FALLBACK[rawCoupon]
              ? { ...STARTER_COUPON_FALLBACK[rawCoupon], active: true, usageLimit: 500, usedCount: 0 }
              : null;
        if (!coupon || coupon.active !== true) {
          res.status(400).json({ error: `Coupon "${rawCoupon}" is invalid or inactive.` });
          return;
        }
        const minPurchase = Number(coupon.minPurchase ?? 0);
        const usageLimit = Number(coupon.usageLimit ?? 0);
        const usedCount = Number(coupon.usedCount ?? 0);
        const expiresAt = typeof coupon.expiresAt === 'string' ? coupon.expiresAt : '';

        if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
          res.status(400).json({ error: `Coupon "${rawCoupon}" has expired.` });
          return;
        }
        if (usageLimit > 0 && usedCount >= usageLimit) {
          res.status(400).json({ error: `Coupon "${rawCoupon}" usage limit has been reached.` });
          return;
        }
        if (subtotal < minPurchase) {
          res.status(400).json({
            error: `Minimum purchase of BDT ${minPurchase} required for "${rawCoupon}".`,
          });
          return;
        }
        const catFilter = typeof coupon.categoryId === 'string' ? coupon.categoryId : '';
        const prodFilter = typeof coupon.productId === 'string' ? coupon.productId : '';
        const eligibleSubtotal = validatedItems
          .filter((item) => {
            if (prodFilter && item.productId !== prodFilter) return false;
            if (catFilter && item.categoryId !== catFilter) return false;
            return true;
          })
          .reduce((sum, item) => sum + item.lineTotal, 0);

        if (eligibleSubtotal <= 0) {
          res.status(400).json({ error: `Coupon "${rawCoupon}" does not apply to your cart items.` });
          return;
        }

        const value = Number(coupon.value ?? 0);
        const maxDiscount = Number(coupon.maxDiscount ?? 0);
        if (coupon.type === 'percentage') {
          discountAmount = Math.round((eligibleSubtotal * value) / 100);
          if (maxDiscount > 0) discountAmount = Math.min(discountAmount, maxDiscount);
        } else {
          discountAmount = Math.min(value, eligibleSubtotal);
        }
        appliedCoupon = rawCoupon;
      }

      const netSubtotal = Math.max(0, subtotal - discountAmount);
      const districtNorm = (typeof body.district === 'string' ? body.district : '').trim().toLowerCase();
      const baseFee = districtNorm === 'dhaka' ? dhakaFee : outsideFee;
      const deliveryCharge = hasFreeDeliveryProduct || netSubtotal >= freeThreshold ? 0 : baseFee;
      const grandTotal = netSubtotal + deliveryCharge;

      const quoteSignature = crypto
        .createHmac('sha256', SESSION_SIGNING_SECRET)
        .update(JSON.stringify({ validatedItems, subtotal, discountAmount, deliveryCharge, grandTotal }))
        .digest('hex');

      res.json({
        validated: true,
        items: validatedItems,
        subtotal,
        discountAmount,
        couponCode: appliedCoupon,
        deliveryCharge,
        grandTotal,
        currency: 'BDT',
        quoteSignature,
      });
    } catch (error) {
      console.error('Checkout validation error:', error);
      res.status(500).json({ error: 'Unable to validate checkout totals.' });
    }
  });

  // Payment Gateway Configuration Status (Never leaks secrets)
  app.get('/api/payments/gateway-status', (_req, res) => {
    res.json({
      bkash: {
        configured: Boolean(
          process.env.BKASH_APP_KEY &&
            process.env.BKASH_APP_SECRET &&
            process.env.BKASH_USERNAME &&
            process.env.BKASH_PASSWORD,
        ),
        mode: process.env.BKASH_MODE === 'production' ? 'production' : 'sandbox',
        requiredEnv: ['BKASH_APP_KEY', 'BKASH_APP_SECRET', 'BKASH_USERNAME', 'BKASH_PASSWORD'],
      },
      nagad: {
        configured: Boolean(
          process.env.NAGAD_MERCHANT_ID &&
            process.env.NAGAD_PUBLIC_KEY &&
            process.env.NAGAD_PRIVATE_KEY,
        ),
        mode: process.env.NAGAD_MODE === 'production' ? 'production' : 'sandbox',
        requiredEnv: ['NAGAD_MERCHANT_ID', 'NAGAD_PUBLIC_KEY', 'NAGAD_PRIVATE_KEY'],
      },
      upay: {
        configured: Boolean(process.env.UPAY_MERCHANT_ID && process.env.UPAY_MERCHANT_KEY),
        mode: process.env.UPAY_MODE === 'production' ? 'production' : 'sandbox',
        requiredEnv: ['UPAY_MERCHANT_ID', 'UPAY_MERCHANT_KEY'],
      },
      whatsappCloudApi: {
        configured: Boolean(
          process.env.WHATSAPP_CLOUD_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID,
        ),
        requiredEnv: ['WHATSAPP_CLOUD_API_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
      },
      messengerPlatformApi: {
        configured: Boolean(
          process.env.META_MESSENGER_PAGE_ACCESS_TOKEN && process.env.META_MESSENGER_VERIFY_TOKEN,
        ),
        requiredEnv: ['META_MESSENGER_PAGE_ACCESS_TOKEN', 'META_MESSENGER_VERIFY_TOKEN'],
      },
    });
  });

  // Official bKash Tokenized Checkout API Integration
  app.post('/api/payments/bkash/create', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const { BKASH_APP_KEY, BKASH_APP_SECRET, BKASH_USERNAME, BKASH_PASSWORD, BKASH_MODE } =
      process.env;

    if (!BKASH_APP_KEY || !BKASH_APP_SECRET || !BKASH_USERNAME || !BKASH_PASSWORD) {
      res.status(503).json({
        configured: false,
        gateway: 'bkash',
        requiredEnv: ['BKASH_APP_KEY', 'BKASH_APP_SECRET', 'BKASH_USERNAME', 'BKASH_PASSWORD'],
        message:
          'bKash merchant API credentials are not configured on the server. Manual TrxID submissions remain pending verification until approved by an Order Manager.',
      });
      return;
    }

    const { orderNumber, amount } = req.body as { orderNumber?: string; amount?: number };
    if (!orderNumber || typeof amount !== 'number' || amount <= 0) {
      res.status(400).json({ error: 'Valid orderNumber and positive amount are required.' });
      return;
    }

    const baseUrl =
      BKASH_MODE === 'production'
        ? 'https://tokenized.pay.bka.sh/v1.2.0-beta'
        : 'https://tokenized.sandbox.bka.sh/v1.2.0-beta';

    try {
      const tokenRes = await fetch(`${baseUrl}/tokenized/checkout/token/grant`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          username: BKASH_USERNAME,
          password: BKASH_PASSWORD,
        },
        body: JSON.stringify({ app_key: BKASH_APP_KEY, app_secret: BKASH_APP_SECRET }),
      });
      const tokenData = (await tokenRes.json()) as { id_token?: string; statusMessage?: string };
      if (!tokenRes.ok || !tokenData.id_token) {
        res.status(502).json({ error: tokenData.statusMessage || 'bKash token grant failed.' });
        return;
      }

      const appBaseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const createRes = await fetch(`${baseUrl}/tokenized/checkout/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          authorization: tokenData.id_token,
          'x-app-key': BKASH_APP_KEY,
        },
        body: JSON.stringify({
          mode: '0011',
          payerReference: req.user?.uid || 'customer',
          callbackURL: `${appBaseUrl}/api/payments/bkash/callback`,
          amount: String(amount),
          currency: 'BDT',
          intent: 'sale',
          merchantInvoiceNumber: orderNumber,
        }),
      });
      const createData = await createRes.json();
      res.json(createData);
    } catch (error) {
      console.error('bKash API error:', error);
      res.status(502).json({ error: 'Unable to communicate with bKash merchant gateway.' });
    }
  });

  app.get('/api/payments/bkash/callback', async (req, res) => {
    const paymentID = typeof req.query.paymentID === 'string' ? req.query.paymentID : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    res.json({
      received: true,
      paymentID,
      status,
      note: 'Server-side bKash execute/query verification required before marking payment verified.',
    });
  });

  // Official Nagad Merchant Checkout Initiation
  app.post('/api/payments/nagad/create', requireFirebaseAuth, async (req, res) => {
    const { NAGAD_MERCHANT_ID, NAGAD_PUBLIC_KEY, NAGAD_PRIVATE_KEY } = process.env;
    if (!NAGAD_MERCHANT_ID || !NAGAD_PUBLIC_KEY || !NAGAD_PRIVATE_KEY) {
      res.status(503).json({
        configured: false,
        gateway: 'nagad',
        requiredEnv: ['NAGAD_MERCHANT_ID', 'NAGAD_PUBLIC_KEY', 'NAGAD_PRIVATE_KEY'],
        message:
          'Nagad merchant API credentials are not configured on the server. Manual TrxID submissions remain pending verification.',
      });
      return;
    }
    res.status(501).json({
      configured: true,
      gateway: 'nagad',
      orderNumber: req.body?.orderNumber,
      message: 'Nagad RSA payload signing endpoint ready for merchant key handshaking.',
    });
  });

  // Official Upay Merchant Checkout Initiation
  app.post('/api/payments/upay/create', requireFirebaseAuth, async (req, res) => {
    const { UPAY_MERCHANT_ID, UPAY_MERCHANT_KEY } = process.env;
    if (!UPAY_MERCHANT_ID || !UPAY_MERCHANT_KEY) {
      res.status(503).json({
        configured: false,
        gateway: 'upay',
        requiredEnv: ['UPAY_MERCHANT_ID', 'UPAY_MERCHANT_KEY'],
        message:
          'Upay merchant API credentials are not configured on the server. Manual TrxID submissions remain pending verification.',
      });
      return;
    }
    res.status(501).json({
      configured: true,
      gateway: 'upay',
      orderNumber: req.body?.orderNumber,
      message: 'Upay merchant session endpoint ready for production credentials.',
    });
  });

  // Official WhatsApp Business Cloud API Notification Endpoint
  app.post('/api/notifications/whatsapp', requireFirebaseAuth, async (req, res) => {
    const { WHATSAPP_CLOUD_API_TOKEN, WHATSAPP_PHONE_NUMBER_ID } = process.env;
    const { recipientPhone, orderNumber, grandTotal } = req.body as {
      recipientPhone?: string;
      orderNumber?: string;
      grandTotal?: number;
    };

    const messageText = `BISVANT Order ${orderNumber || ''} — Total: BDT ${grandTotal || 0}. Inquiries: +8801790478606`;
    const fallbackUrl = `https://wa.me/8801790478606?text=${encodeURIComponent(messageText)}`;

    if (!WHATSAPP_CLOUD_API_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
      res.status(200).json({
        sent: false,
        configured: false,
        fallbackUrl,
        message:
          'WhatsApp Business Cloud API token is not set; use the encoded wa.me link for direct customer support.',
      });
      return;
    }

    try {
      const apiRes = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(
          WHATSAPP_PHONE_NUMBER_ID,
        )}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${WHATSAPP_CLOUD_API_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: String(recipientPhone || '').replace(/[^0-9]/g, ''),
            type: 'text',
            text: { body: messageText },
          }),
        },
      );
      const data = await apiRes.json();
      res.status(apiRes.ok ? 200 : 502).json({ sent: apiRes.ok, configured: true, data, fallbackUrl });
    } catch (error) {
      console.error('WhatsApp Cloud API error:', error);
      res.status(502).json({ sent: false, configured: true, fallbackUrl });
    }
  });

  // Official Meta Messenger Platform Webhook Verification
  app.get('/api/webhooks/messenger', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const verifyToken = process.env.META_MESSENGER_VERIFY_TOKEN;
    if (mode === 'subscribe' && verifyToken && token === verifyToken) {
      res.status(200).send(String(challenge || ''));
      return;
    }
    res.sendStatus(403);
  });

  app.post('/api/webhooks/messenger', (req, res) => {
    if (!process.env.META_MESSENGER_PAGE_ACCESS_TOKEN) {
      res.status(503).json({ error: 'META_MESSENGER_PAGE_ACCESS_TOKEN not configured.' });
      return;
    }
    res.status(200).json({ received: true, object: req.body?.object || 'page' });
  });

  // --- Direct Express Order Intake & Tracking (No Account Required) ---
  app.post('/api/orders/express', async (req, res) => {
    try {
      const body = req.body as {
        customerName?: string;
        customerPhone?: string;
        customerEmail?: string;
        customerGender?: string;
        address?: string;
        district?: string;
        city?: string;
        postalCode?: string;
        deliveryInstructions?: string;
        paymentMethod?: string;
        paymentReference?: string;
        couponCode?: string;
        items?: Array<{ productId?: string; quantity?: number; size?: string; color?: string }>;
      };

      const customerName = String(body.customerName || '').trim();
      const customerPhone = String(body.customerPhone || '').trim();
      const customerEmail = String(body.customerEmail || '').trim();
      const rawGender = String(body.customerGender || 'Unspecified').trim();
      const customerGender: ExpressOrderRecord['customerGender'] =
        rawGender === 'Female' || rawGender === 'Male' ? rawGender : 'Unspecified';
      const address = String(body.address || '').trim();
      const district = String(body.district || 'Dhaka').trim();
      const city = String(body.city || district).trim();
      const paymentMethod = String(body.paymentMethod || 'cod').trim().toLowerCase();
      const paymentReference = String(body.paymentReference || '').trim();

      if (customerName.length < 2 || customerPhone.length < 6 || address.length < 4) {
        res.status(400).json({ error: 'Valid name, phone number, and delivery address are required.' });
        return;
      }
      if (!/^[a-z0-9_-]{2,40}$/.test(paymentMethod)) {
        res.status(400).json({ error: 'Invalid payment method selected.' });
        return;
      }
      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
        res.status(400).json({ error: 'Order must contain 1 to 50 items.' });
        return;
      }
      if (paymentMethod !== 'cod' && !paymentReference) {
        res.status(400).json({ error: 'Transaction reference (TrxID) is required for non-COD payments.' });
        return;
      }

      const settingsDoc = await fetchPublicFirestoreDoc('settings', 'storefront');
      const dhakaFee = Number(settingsDoc?.dhakaDeliveryFee ?? 80);
      const outsideFee = Number(settingsDoc?.outsideDhakaDeliveryFee ?? 150);
      const freeThreshold = Number(settingsDoc?.freeShippingThreshold ?? 5000);

      let subtotal = 0;
      let hasFreeDeliveryProduct = false;
      const validatedItems: ExpressOrderRecord['items'] = [];
      const EXPRESS_CATEGORY_NAMES: Record<string, string> = {
        'cat-women': 'Women',
        'cat-men': 'Men',
        'cat-baby': 'Baby',
        'cat-electronics': 'Electronics',
        'cat-accessories': 'Accessories',
        'cat-lifestyle': 'Lifestyle',
      };

      for (const rawItem of body.items) {
        const productId = typeof rawItem.productId === 'string' ? rawItem.productId.trim() : '';
        const qty = Number(rawItem.quantity);
        if (!productId || !Number.isInteger(qty) || qty < 1 || qty > 50) {
          res.status(400).json({ error: 'Invalid item or quantity.' });
          return;
        }
        const firestoreProd = await fetchPublicFirestoreDoc('products', productId);
        const product =
          firestoreProd && firestoreProd.visible === true
            ? firestoreProd
            : STARTER_CATALOG_FALLBACK[productId]
              ? { ...STARTER_CATALOG_FALLBACK[productId], visible: true }
              : null;

        if (!product || product.visible !== true) {
          res.status(404).json({ error: `Product ${productId} is unavailable.` });
          return;
        }
        const stock = Number(product.stock ?? 0);
        if (stock < qty) {
          res.status(409).json({ error: `Insufficient stock for ${String(product.name)}.` });
          return;
        }
        const regularPrice = Number(product.regularPrice ?? 0);
        const discountedPrice = Number(product.discountedPrice ?? 0);
        const unitPrice =
          discountedPrice > 0 && discountedPrice < regularPrice ? discountedPrice : regularPrice;
        const lineTotal = Math.round(unitPrice * qty);
        subtotal += lineTotal;
        if ((product as { freeDelivery?: unknown }).freeDelivery === true) {
          hasFreeDeliveryProduct = true;
        }
        const resolvedCatId = String(product.categoryId || '');
        const resolvedCatName = String(
          (product as { categoryName?: unknown }).categoryName || EXPRESS_CATEGORY_NAMES[resolvedCatId] || 'General',
        );
        validatedItems.push({
          productId,
          name: String(product.name),
          sku: String(product.sku || ''),
          unitPrice,
          quantity: qty,
          lineTotal,
          categoryId: resolvedCatId,
          categoryName: resolvedCatName,
          size: typeof rawItem.size === 'string' ? rawItem.size.slice(0, 32) : undefined,
          color: typeof rawItem.color === 'string' ? rawItem.color.slice(0, 32) : undefined,
        });
      }

      let discountAmount = 0;
      let appliedCoupon = '';
      const rawCoupon = typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : '';
      if (rawCoupon) {
        const firestoreCoupon = await fetchPublicFirestoreDoc('coupons', rawCoupon);
        const coupon =
          firestoreCoupon && firestoreCoupon.active === true
            ? firestoreCoupon
            : STARTER_COUPON_FALLBACK[rawCoupon]
              ? { ...STARTER_COUPON_FALLBACK[rawCoupon], active: true }
              : null;
        if (coupon && subtotal >= Number(coupon.minPurchase ?? 0)) {
          const val = Number(coupon.value ?? 0);
          const maxD = Number(coupon.maxDiscount ?? 0);
          discountAmount =
            coupon.type === 'percentage'
              ? Math.min(Math.round((subtotal * val) / 100), maxD || subtotal)
              : Math.min(val, subtotal);
          appliedCoupon = rawCoupon;
        }
      }

      const netSubtotal = Math.max(0, subtotal - discountAmount);
      const baseFee = district.toLowerCase() === 'dhaka' ? dhakaFee : outsideFee;
      const deliveryCharge = hasFreeDeliveryProduct || netSubtotal >= freeThreshold ? 0 : baseFee;
      const grandTotal = netSubtotal + deliveryCharge;

      const orderNumber = `BSV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
      const nowIso = new Date().toISOString();
      const paymentStatus = paymentMethod === 'cod' ? 'unpaid' : 'pending_verification';

      const record: ExpressOrderRecord = {
        orderNumber,
        customerName: customerName.slice(0, 120),
        customerPhone: customerPhone.slice(0, 32),
        customerEmail: customerEmail.slice(0, 180) || 'guest@bisvant.com',
        customerGender,
        address: address.slice(0, 400),
        district: district.slice(0, 80),
        city: city.slice(0, 80),
        postalCode: String(body.postalCode || '').slice(0, 24),
        deliveryInstructions: String(body.deliveryInstructions || '').slice(0, 400),
        items: validatedItems,
        subtotal,
        discountAmount,
        couponCode: appliedCoupon,
        deliveryCharge,
        grandTotal,
        paymentMethod,
        paymentStatus,
        paymentReference,
        status: 'Pending',
        statusHistory: [
          {
            status: 'Pending',
            timestamp: nowIso,
            note:
              paymentMethod === 'cod'
                ? 'Express order placed with Cash on Delivery.'
                : `Express order placed with ${paymentMethod.toUpperCase()} reference (${paymentReference}) awaiting verification.`,
          },
        ],
        createdAt: nowIso,
      };

      const key = `${orderNumber}__${customerPhone.replace(/[^0-9]/g, '')}`;
      expressOrders.set(key, record);
      res.status(201).json(record);
    } catch (error) {
      console.error('Express order error:', error);
      res.status(500).json({ error: 'Unable to submit express order.' });
    }
  });

  app.get('/api/orders/express/track', (req, res) => {
    const orderNumber = String(req.query.orderNumber || '').trim().toUpperCase();
    const phoneDigits = String(req.query.phone || '').replace(/[^0-9]/g, '');
    if (!orderNumber || !phoneDigits) {
      res.status(400).json({ error: 'Order number and phone number are required.' });
      return;
    }
    const found = expressOrders.get(`${orderNumber}__${phoneDigits}`);
    if (!found) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({
      orderNumber: found.orderNumber,
      status: found.status,
      paymentMethod: found.paymentMethod,
      paymentStatus: found.paymentStatus,
      city: found.city,
      grandTotal: found.grandTotal,
      trackingNumber: found.trackingNumber || '',
      statusHistory: found.statusHistory,
    });
  });

  // --- Admin Panel Username & Password Authentication (scrypt + HMAC Bearer in memory) ---
  app.get('/api/admin/auth/status', (_req, res) => {
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    const envUsername = (process.env.ADMIN_USERNAME || 'admin').trim();
    res.json({
      configured: envPasscodeSet || Boolean(claimedAdmin),
      envLocked: envPasscodeSet,
      usernameHint: envPasscodeSet ? envUsername : claimedAdmin?.username || null,
    });
  });

  app.post('/api/admin/auth/claim', (req, res) => {
    if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()) {
      res.status(409).json({
        error: 'Admin credentials are already managed via server environment variables.',
      });
      return;
    }
    if (claimedAdmin) {
      res.status(409).json({
        error: 'Admin credentials have already been claimed. Please sign in instead.',
      });
      return;
    }
    const { username, password } = req.body as { username?: string; password?: string };
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');
    if (cleanUser.length < 3 || cleanUser.length > 48 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUser)) {
      res.status(400).json({
        error: 'Username must be 3–48 characters using letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (cleanPass.length < 8 || cleanPass.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    claimedAdmin = {
      username: cleanUser,
      salt,
      passwordHash: hashPasswordScrypt(cleanPass, salt),
      updatedAt: new Date().toISOString(),
    };
    const session = issueAdminBearerToken(cleanUser);
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      username: cleanUser,
      role: 'Owner',
    });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const { username, password } = req.body as { username?: string; password?: string };
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    const envUser = (process.env.ADMIN_USERNAME || 'admin').trim();

    if (envPass) {
      if (safeEqualHex(cleanUser, envUser) && safeEqualHex(cleanPass, envPass)) {
        const session = issueAdminBearerToken(envUser);
        res.json({
          token: session.token,
          expiresAt: session.expiresAt,
          username: envUser,
          role: 'Owner',
        });
        return;
      }
      res.status(401).json({ error: 'Invalid admin username or password.' });
      return;
    }

    if (!claimedAdmin) {
      res.status(400).json({ error: 'Admin account has not been set up yet.' });
      return;
    }

    const candidateHash = hashPasswordScrypt(cleanPass, claimedAdmin.salt);
    if (
      safeEqualHex(cleanUser, claimedAdmin.username) &&
      safeEqualHex(candidateHash, claimedAdmin.passwordHash)
    ) {
      const session = issueAdminBearerToken(claimedAdmin.username);
      res.json({
        token: session.token,
        expiresAt: session.expiresAt,
        username: claimedAdmin.username,
        role: 'Owner',
      });
      return;
    }

    res.status(401).json({ error: 'Invalid admin username or password.' });
  });

  app.post('/api/admin/auth/change-password', requireAnyAdminAuth, (req: AuthenticatedRequest, res) => {
    if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim()) {
      res.status(409).json({
        error: 'ADMIN_PASSCODE is locked by server environment secrets; update it in Settings -> Secrets.',
      });
      return;
    }
    const { currentPassword, newUsername, newPassword } = req.body as {
      currentPassword?: string;
      newUsername?: string;
      newPassword?: string;
    };

    if (claimedAdmin && req.adminSession) {
      const checkHash = hashPasswordScrypt(String(currentPassword || ''), claimedAdmin.salt);
      if (!safeEqualHex(checkHash, claimedAdmin.passwordHash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    const cleanUser = String(newUsername || claimedAdmin?.username || 'admin').trim();
    const cleanPass = String(newPassword || '');
    if (cleanUser.length < 3 || cleanUser.length > 48 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUser)) {
      res.status(400).json({ error: 'Invalid new username format.' });
      return;
    }
    if (cleanPass.length < 8 || cleanPass.length > 128) {
      res.status(400).json({ error: 'New password must be 8–128 characters.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    claimedAdmin = {
      username: cleanUser,
      salt,
      passwordHash: hashPasswordScrypt(cleanPass, salt),
      updatedAt: new Date().toISOString(),
    };
    const session = issueAdminBearerToken(cleanUser);
    res.json({
      updated: true,
      token: session.token,
      expiresAt: session.expiresAt,
      username: cleanUser,
      role: 'Owner',
    });
  });

  app.get('/api/admin/express-orders', requireAnyAdminAuth, (_req, res) => {
    res.json(Array.from(expressOrders.values()).reverse());
  });

  app.patch('/api/admin/express-orders/:orderNumber', requireAnyAdminAuth, (req, res) => {
    const orderNum = String(req.params.orderNumber || '').trim().toUpperCase();
    const { status, trackingNumber } = req.body as { status?: string; trackingNumber?: string };
    for (const [k, order] of expressOrders.entries()) {
      if (order.orderNumber === orderNum) {
        const nextStatus = status || order.status;
        const updated: ExpressOrderRecord = {
          ...order,
          status: nextStatus,
          trackingNumber: trackingNumber ?? order.trackingNumber,
          statusHistory:
            nextStatus !== order.status
              ? [
                  ...order.statusHistory,
                  {
                    status: nextStatus,
                    timestamp: new Date().toISOString(),
                    note: `Updated to ${nextStatus} by Admin.`,
                  },
                ]
              : order.statusHistory,
        };
        expressOrders.set(k, updated);
        res.json(updated);
        return;
      }
    }
    res.status(404).json({ error: 'Express order not found.' });
  });

  // Downloadable Source Release ZIP Archive (Admin-only, excludes secrets/env/node_modules)
  app.get('/api/releases/archive', requireAnyAdminAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const zip = new JSZip();
      const rootDir = path.resolve(__dirname);
      const excludedDirs = new Set(['node_modules', 'dist', '.git', '.aistudio']);
      const excludedFiles = new Set([
        '.env',
        '.env.local',
        '.env.production',
        'firebase-service-account.json',
        'service-account.json',
      ]);

      function addDirToZip(currentDir: string, zipFolder: JSZip) {
        const entries = fs.readdirSync(currentDir, { withFileTypes: true });
        for (const entry of entries) {
          if (excludedDirs.has(entry.name) || excludedFiles.has(entry.name)) continue;
          if (entry.name.endsWith('.pem') || entry.name.endsWith('.key')) continue;
          const fullPath = path.join(currentDir, entry.name);
          if (!fullPath.startsWith(rootDir + path.sep) && fullPath !== rootDir) continue;
          if (entry.isDirectory()) {
            const sub = zipFolder.folder(entry.name);
            if (sub) addDirToZip(fullPath, sub);
          } else if (entry.isFile()) {
            zipFolder.file(entry.name, fs.readFileSync(fullPath));
          }
        }
      }

      addDirToZip(rootDir, zip);
      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      const version = typeof req.query.version === 'string' ? req.query.version.replace(/[^a-zA-Z0-9._-]/g, '') : '1.0.0';
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="bisvant-marketplace-v${version}.zip"`);
      res.send(buffer);
    } catch (error) {
      console.error('Release archive generation error:', error);
      res.status(500).json({ error: 'Failed to generate source release archive.' });
    }
  });

  // SEO Sitemap & Robots.txt
  app.get('/robots.txt', (req, res) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${baseUrl}/sitemap.xml\n`,
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const staticRoutes = [
      '/',
      '/shop',
      '/category/women',
      '/category/men',
      '/category/baby',
      '/category/electronics',
      '/category/accessories',
      '/category/lifestyle',
      '/categories',
      '/track-order',
      '/about',
      '/contact',
      '/faq',
      '/privacy',
      '/terms',
      '/returns',
    ];
    const urls = staticRoutes
      .map(
        (route) =>
          `<url><loc>${baseUrl}${route}</loc><changefreq>daily</changefreq><priority>${
            route === '/' ? '1.0' : '0.8'
          }</priority></url>`,
      )
      .join('');
    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
      );
  });

  // Vite Middleware (Dev) or Static Dist Serving (Prod)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BISVANT marketplace server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
