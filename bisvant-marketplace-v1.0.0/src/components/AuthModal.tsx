import React, { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, signInWithGoogle } = useStore();

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!authModalOpen) return null;

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={() => setAuthModalOpen(false)}
      />

      <div className="relative w-full max-w-md bg-[#FAF8F5] border border-[#E6E0D6] p-8 shadow-2xl space-y-6">
        <button
          type="button"
          onClick={() => setAuthModalOpen(false)}
          aria-label="Close sign in dialog"
          className="absolute top-5 right-5 p-1 text-[#736D63] hover:text-[#171717]"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1.5">
          <p className="text-xs tracking-[0.16em] uppercase text-[#8A6D32]">BISVANT Account</p>
          <h2 className="font-editorial text-3xl text-[#171717]">Sign in with Google</h2>
          <p className="text-xs text-[#525252] leading-relaxed">
            Sync your saved addresses, wishlist, and order history across devices. No separate storefront password needed.
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogle}
          className="w-full py-3.5 px-4 bg-white border border-[#D6CEC0] hover:border-[#171717] text-sm font-medium text-[#171717] flex items-center justify-center gap-3 transition-colors disabled:opacity-60"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          {busy ? 'Connecting...' : 'Continue with Google'}
        </button>

        {error && (
          <p className="text-xs text-[#B91C1C] bg-red-50 p-2.5 border border-red-200">{error}</p>
        )}

        <div className="pt-4 border-t border-[#E6E0D6] flex items-start gap-2.5 text-xs text-[#525252]">
          <ShieldCheck className="w-4 h-4 text-[#8A6D32] shrink-0 mt-0.5" />
          <p>
            You can also place orders directly without signing in via Express Direct Checkout on any product or shopping bag page.
          </p>
        </div>
      </div>
    </div>
  );
};
