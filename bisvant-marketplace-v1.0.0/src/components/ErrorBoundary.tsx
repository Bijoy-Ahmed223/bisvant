import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#E6E0D6] p-8 space-y-4">
            <p className="text-xs tracking-widest uppercase text-[#8A7548]">BISVANT</p>
            <h1 className="font-editorial text-3xl text-[#171717]">We encountered an interruption</h1>
            <p className="text-sm text-[#525252] leading-relaxed">
              The interface paused to protect your session data. Reload the page to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#171717] text-white text-sm font-medium hover:bg-[#2E2E2E] transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
