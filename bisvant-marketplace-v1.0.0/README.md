# BISVANT — A World of Choices

Production-oriented luxury e-commerce marketplace engineered for Bangladesh and international expansion.

## Architecture
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Motion (Framer Motion), Lucide Icons
- **Backend**: Express (`server.ts`) with rate limiting, Firebase ID token verification, server-side checkout & coupon validation, official bKash/Nagad/Upay/WhatsApp/Messenger gateway bridges, SEO sitemap/robots, and credential-free Source Release ZIP export
- **Database & Auth**: Firebase Authentication (Google Sign-In + Email/Password with verification), Cloud Firestore (`ai-studio-...` database), Firebase Storage, and hardened RBAC Firestore Security Rules

## Installation
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment variables template:
   ```bash
   cp .env.example .env
   ```
3. Configure `firebase-applet-config.json` (automatically provisioned in AI Studio; replace with your Firebase Web SDK config when self-hosting).
4. Enable Authentication providers in Firebase Console:
   - **Google** (enabled automatically)
   - **Email/Password** (enable under Firebase Console -> Authentication -> Sign-in method)
5. Deploy Firestore & Storage rules:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
6. Run locally on port 3000:
   ```bash
   npm run dev
   ```

## Security & Credentials
- Never commit `.env`, `.env.local`, or service account keys.
- All payment gateway secrets (`BKASH_*`, `NAGAD_*`, `UPAY_*`) and messaging tokens (`WHATSAPP_*`, `META_MESSENGER_*`) are read strictly on the server via `process.env`.
- Manual payment transaction references remain in `pending_verification` until verified by an authorized Order Manager or Owner.
