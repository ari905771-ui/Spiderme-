import React from 'react';
import { reportCrashEvent } from '../game/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error) {
    reportCrashEvent('react_error_boundary', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#080C16] p-6 text-center text-slate-100">
          <div className="max-w-md rounded-2xl border border-rose-500/30 bg-slate-900 p-6 shadow-xl">
            <h2 className="font-display text-xl font-bold text-rose-400">Terjadi Gangguan Sistem</h2>
            <p className="mt-2 text-xs text-slate-300">
              Sebagian layanan cloud atau render mengalami kendala ({this.state.message || 'Unknown'}). Muat ulang aplikasi untuk melanjutkan.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 min-h-[44px] whitespace-nowrap rounded-xl bg-sky-400 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-sky-300"
            >
              Muat Ulang Runner Dash 3D
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
