import React from 'react';
import { AnalysisResult, WhatIfControls } from '../types/vayu';
import { ShieldAlert, TrendingDown, DollarSign, Activity, Sun, Sliders, CheckCircle2 } from 'lucide-react';

interface ZoneSimulatorProps {
  result: AnalysisResult;
  onChangeWhatIf: (whatIf: WhatIfControls) => void;
}

export const ZoneSimulator: React.FC<ZoneSimulatorProps> = ({ result, onChangeWhatIf }) => {
  const { whatIf, baselineDailyDoseUg, optimizedDailyDoseUg, doseReductionPercent, monthlyCostInr, hourlyCurve } = result;

  const handleToggleAiring = () => {
    onChangeWhatIf({ ...whatIf, shiftAiringWindow: !whatIf.shiftAiringWindow });
  };

  const handleChangeMask = (grade: any) => {
    onChangeWhatIf({ ...whatIf, maskGrade: grade });
  };

  const handleChangeIndoor = (tier: any) => {
    onChangeWhatIf({ ...whatIf, indoorControl: tier });
  };

  const handleToggleSmokeSweep = () => {
    onChangeWhatIf({ ...whatIf, removeSmokeAndSweep: !whatIf.removeSmokeAndSweep });
  };

  // SVG chart dimensions
  const chartHeight = 180;
  const maxPm = Math.max(...hourlyCurve.map((h) => Math.max(h.outdoorPm25, h.baselineIndoorPm25)), 150);

  return (
    <div className="space-y-6">
      {/* KPI Top Grid (Mobile 320px safe with tabular-nums & whitespace-nowrap) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* AQI & Tier */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
            <span>Air Quality</span>
            <Activity className="w-4 h-4 text-teal-700" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black font-mono text-slate-900 tabular-nums whitespace-nowrap">
              {result.inputs.aqiValue}
            </div>
            <span
              className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mt-1 ${result.cpcbColorClass}`}
            >
              {result.cpcbTier}
            </span>
          </div>
        </div>

        {/* Daily Lung Dose */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
            <span>Inhaled Dose</span>
            <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <div>
            <div className="text-base sm:text-lg font-bold font-mono text-slate-900 tabular-nums whitespace-nowrap line-through text-rose-600/70">
              {baselineDailyDoseUg.toLocaleString()} µg
            </div>
            <div className="text-lg sm:text-xl font-black font-mono text-teal-700 tabular-nums whitespace-nowrap">
              {optimizedDailyDoseUg.toLocaleString()} µg
            </div>
          </div>
        </div>

        {/* Exposure Reduction */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
            <span>Reduction</span>
            <TrendingDown className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black font-mono text-emerald-600 tabular-nums whitespace-nowrap">
              {doseReductionPercent}%
            </div>
            <span className="text-[10px] text-slate-500">24-hr net drop</span>
          </div>
        </div>

        {/* Monthly Cost */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-1">
            <span>Monthly Cost</span>
            <DollarSign className="w-4 h-4 text-amber-600" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black font-mono text-slate-900 tabular-nums whitespace-nowrap">
              ₹{monthlyCostInr}
            </div>
            <span className="text-[10px] text-slate-500">Budget: ₹{result.inputs.monthlyBudgetInr}</span>
          </div>
        </div>
      </div>

      {/* CAQM GRAP Status Banner */}
      <div className="bg-teal-900 text-white p-4 rounded-xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2 py-0.5 rounded-md bg-teal-800 text-teal-200 text-xs font-mono font-bold">
              {result.grapStage}
            </span>
            <span className="text-xs text-teal-300 font-medium">Regional Regulation (Sept 2026 CAQM)</span>
          </div>
          <p className="text-xs text-teal-100 mt-1 leading-relaxed">{result.grapDetails}</p>
        </div>
      </div>

      {/* Interactive 24-Hr Diurnal Smog & Lung-Dose SVG Chart */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center font-bold text-xs">
              2
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">24-Hour Diurnal Smog & Inhalation Curve</h3>
              <p className="text-xs text-slate-500">Comparing baseline routine vs optimized simulation</p>
            </div>
          </div>
          <div className="flex items-center space-x-3 text-[11px] font-medium text-slate-600">
            <span className="flex items-center space-x-1">
              <span className="w-3 h-1 bg-rose-400 inline-block rounded-full border border-rose-500" />
              <span>Baseline Indoor</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="w-3 h-1 bg-teal-600 inline-block rounded-full" />
              <span>Optimized Shield</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="w-2.5 h-2.5 bg-amber-200 border border-amber-400 inline-block rounded-xs" />
              <span>1–5 PM Safe Airing</span>
            </span>
          </div>
        </div>

        {/* SVG Chart */}
        <div className="relative w-full overflow-x-auto">
          <svg viewBox={`0 0 720 ${chartHeight}`} className="w-full h-48 sm:h-56">
            {/* Shaded Safe Airing Window (13:00 to 17:00 => index 13 to 17) */}
            <rect
              x={(13 / 24) * 720}
              y={0}
              width={(4 / 24) * 720}
              height={chartHeight}
              fill="#FEF3C7"
              fillOpacity={0.6}
            />

            {/* Grid lines */}
            {[0.25, 0.5, 0.75].map((ratio, idx) => (
              <line
                key={idx}
                x1={0}
                y1={chartHeight * ratio}
                x2={720}
                y2={chartHeight * ratio}
                stroke="#E2E8F0"
                strokeDasharray="4 4"
                strokeWidth={1}
              />
            ))}

            {/* Baseline Polyline */}
            <polyline
              fill="none"
              stroke="#F43F5E"
              strokeWidth={2}
              strokeDasharray="3 3"
              points={hourlyCurve
                .map((h, i) => {
                  const x = (i / 23) * 700 + 10;
                  const y = chartHeight - (h.baselineIndoorPm25 / maxPm) * (chartHeight - 30) - 15;
                  return `${x},${y}`;
                })
                .join(' ')}
            />

            {/* Optimized Polyline */}
            <polyline
              fill="none"
              stroke="#0F766E"
              strokeWidth={3}
              points={hourlyCurve
                .map((h, i) => {
                  const x = (i / 23) * 700 + 10;
                  const y = chartHeight - (h.optimizedIndoorPm25 / maxPm) * (chartHeight - 30) - 15;
                  return `${x},${y}`;
                })
                .join(' ')}
            />

            {/* Hour Labels */}
            {hourlyCurve
              .filter((_, i) => i % 3 === 0)
              .map((h, i) => {
                const idx = i * 3;
                const x = (idx / 23) * 700 + 10;
                return (
                  <text key={idx} x={x} y={chartHeight - 2} fill="#64748B" fontSize="9" textAnchor="middle" fontFamily="monospace">
                    {h.label}
                  </text>
                );
              })}
          </svg>
        </div>
      </div>

      {/* 4 Live What-If Controls */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
          <Sliders className="w-4 h-4 text-teal-700" />
          <h3 className="font-bold text-slate-900 text-sm">Live What-If Protection Controls (Instant Recalc)</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Toggle 1: Shift Airing Window */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between">
            <div>
              <div className="font-bold text-xs text-slate-900">Shift Ventilation to 1–5 PM</div>
              <p className="text-[11px] text-slate-500">Lock morning windows; open only during solar mixing.</p>
            </div>
            <button
              onClick={handleToggleAiring}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                whatIf.shiftAiringWindow
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {whatIf.shiftAiringWindow ? 'Active (1–5 PM)' : 'Disabled'}
            </button>
          </div>

          {/* Toggle 2: Remove Dry Sweep & Smoke */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between">
            <div>
              <div className="font-bold text-xs text-slate-900">Ban Dry Sweeping & Smoke</div>
              <p className="text-[11px] text-slate-500">Stop dry jhadu & indoor incense/coil combustion.</p>
            </div>
            <button
              onClick={handleToggleSmokeSweep}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                whatIf.removeSmokeAndSweep
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {whatIf.removeSmokeAndSweep ? 'Banned (Clean)' : 'Not Banned'}
            </button>
          </div>

          {/* Selector 3: Mask Grade */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900">Outdoor Respirator Grade</span>
              <span className="text-[10px] font-mono text-teal-700 font-bold">
                {whatIf.maskGrade === 'certified_n95' ? '₹250/mo' : '₹0'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['none', 'cloth_surgical', 'certified_n95'] as const).map((grade) => (
                <button
                  key={grade}
                  onClick={() => handleChangeMask(grade)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-medium capitalize transition-all truncate ${
                    whatIf.maskGrade === grade
                      ? 'bg-teal-700 text-white font-bold'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {grade === 'certified_n95' ? 'N95' : grade === 'cloth_surgical' ? 'Cloth/Surg' : 'None'}
                </button>
              ))}
            </div>
          </div>

          {/* Selector 4: Indoor Protection Tier */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900">Indoor Filtration Tier</span>
              <span className="text-[10px] font-mono text-teal-700 font-bold">
                {whatIf.indoorControl === 'branded_hepa' ? '₹900/mo' : whatIf.indoorControl === 'diy_box_hepa' ? '₹300/mo' : '₹0'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(['none', 'wet_mop_sealed', 'diy_box_hepa', 'branded_hepa'] as const).map((tier) => (
                <button
                  key={tier}
                  onClick={() => handleChangeIndoor(tier)}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-medium transition-all truncate ${
                    whatIf.indoorControl === tier
                      ? 'bg-teal-700 text-white font-bold'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {tier === 'wet_mop_sealed' ? 'Seal+Wet' : tier === 'diy_box_hepa' ? 'DIY HEPA' : tier === 'branded_hepa' ? 'Branded' : 'None'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
