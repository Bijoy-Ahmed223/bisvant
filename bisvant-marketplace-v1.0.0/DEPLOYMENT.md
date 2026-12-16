# BISVANT Deployment Guide

## 1. Environment Variables
Set the following environment variables in your hosting platform (Cloud Run, Railway, Render, or Node VPS):
- `NODE_ENV=production`
- `PORT=3000`
- `APP_URL=https://your-domain.com`
- `GEMINI_API_KEY=...` (if AI features are enabled)
- `BKASH_MODE=production` + `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, `BKASH_PASSWORD`
- `NAGAD_MODE=production` + `NAGAD_MERCHANT_ID`, `NAGAD_PUBLIC_KEY`, `NAGAD_PRIVATE_KEY`
- `UPAY_MODE=production` + `UPAY_MERCHANT_ID`, `UPAY_MERCHANT_KEY`
- `WHATSAPP_CLOUD_API_TOKEN` & `WHATSAPP_PHONE_NUMBER_ID`
- `META_MESSENGER_PAGE_ACCESS_TOKEN` & `META_MESSENGER_VERIFY_TOKEN`

## 2. Production Build & Start
```bash
npm run build
NODE_ENV=production npm start
```
*(Ensure `tsx` is available or transpile `server.ts` if deploying without `tsx`)*

## 3. Firebase Production Checklist
- Deploy `firestore.rules`, `firestore.indexes.json`, and `storage.rules` via Firebase CLI.
- Configure Firebase App Check (reCAPTCHA v3 / Enterprise) and add `VITE_FIREBASE_APP_CHECK_SITE_KEY`.
- Verify authorized domains in Firebase Authentication settings.
- Review `/admin` -> Roles and Permissions and assign team roles (`Super Admin`, `Product Manager`, `Order Manager`, `Marketing Manager`, `Support Staff`).
