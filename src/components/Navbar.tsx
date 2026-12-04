import React from 'react';
import { Wind, Sparkles, RefreshCw, AlertTriangle } from 'lucide-react';

interface NavbarProps {
  onReset: () => void;
  lastModelUsed?: string;
  apiStatus: 'local' | 'live' | 'fallback';
}

export const Navbar: React.FC<NavbarProps> = ({ onReset, lastModelUsed, apiStatus }) => {
  const statusLabel =
    apiStatus === 'live'
      ? `Live Gemini AI (${lastModelUsed || 'gemini-3.5-flash-lite'})`
      : apiStatus === 'fallback'
      ? 'Demo Fallback Active'
      : 'Local Rules Ready';

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shadow-xs shrink-0">
            <Wind className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <span className="font-extrabold text-lg sm:text-xl text-slate-900 tracking-tight leading-tight">
                VayuPlan
              </span>
              <span className="hidden sm:inline-block text-xs font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                Delhi-NCR & Bharat Smog Shield
              </span>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">
              24-Hour Air Action Planner, Exposure Simulator & Hindi Family Card
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <div
            className={`flex items-center space-x-1.5 text-[11px] sm:text-xs px-2.5 py-1.5 rounded-lg border ${
              apiStatus === 'fallback'
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : apiStatus === 'live'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
          >
            {apiStatus === 'fallback' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            )}
            <span className="font-medium truncate max-w-[140px] sm:max-w-none">{statusLabel}</span>
          </div>

          <button
            type="button"
            onClick={onReset}
            aria-label="Clear all inputs and reset workspace"
            className="inline-flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors shadow-xs focus-visible:outline-2 focus-visible:outline-teal-700"
            title="Clear all inputs and reset to empty state"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear / Reset</span>
            <span className="sm:hidden">Clear</span>
          </button>
        </div>
      </div>
    </header>
  );
};
