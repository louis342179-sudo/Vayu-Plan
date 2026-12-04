import React from 'react';
import { Wind, ShieldAlert, Sparkles, RefreshCw } from 'lucide-react';

interface NavbarProps {
  onReset: () => void;
  lastModelUsed?: string;
  isAiActive?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({ onReset, lastModelUsed, isAiActive }) => {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shadow-xs">
            <Wind className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-extrabold text-xl text-slate-900 tracking-tight">VayuPlan</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                Delhi-NCR & Bharat Smog Shield
              </span>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">
              24-Hour Air Action Planner, Exposure Simulator & Hindi Family Card
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <div className="hidden md:flex items-center space-x-2 text-xs bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700">
            <Sparkles className="w-3.5 h-3.5 text-teal-700" />
            <span>{isAiActive ? `Live Gemini AI (${lastModelUsed || 'gemini-3.5-flash-lite'})` : 'Deterministic Local Mode'}</span>
          </div>

          <button
            onClick={onReset}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors shadow-xs"
            title="Clear all inputs and reset to empty state"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Clear / Reset</span>
          </button>
        </div>
      </div>
    </header>
  );
};
