import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary caught an error]:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-8 bg-[#061311] text-white select-none">
          <div className="max-w-md w-full bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-6 text-center shadow-2xl backdrop-blur-xl">
            <h2 className="text-xl font-bold text-emerald-400 mb-2">AKB Studio Recovery Mode</h2>
            <p className="text-sm text-slate-300 mb-4">
              An unexpected startup issue was intercepted safely.
            </p>
            <pre className="text-xs text-rose-300 bg-black/50 p-3 rounded-lg overflow-auto max-h-32 mb-4 text-left font-mono">
              {this.state.error?.message || 'Unknown error'}
            </pre>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-xl transition-all shadow-lg active:scale-95"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
