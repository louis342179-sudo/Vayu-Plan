import React from 'react';
import { AnalysisResult, WhatIfControls, MaskGrade, IndoorControl } from '../types/vayu';
import { ShieldAlert, TrendingDown, DollarSign, Activity, Sliders, Zap } from 'lucide-react';

interface ZoneSimulatorProps {
  result: AnalysisResult;
  onChangeWhatIf: (whatIf: WhatIfControls) => void;
}

export const ZoneSimulator: React.FC<ZoneSimulatorProps> = ({ result, onChangeWhatIf }) => {
  const {
    whatIf,
    effectiveAqi,
    basePm25,
    whoLimitRatioBaseline,
    whoLimitRatioOptimized,
    baselineDailyDoseUg,
    optimizedDailyDoseUg,
    doseReductionPercent,
    monthlyCostInr,
    hourlyCurve,
  } = result;

  const handleToggleAiring = () => {
    onChangeWhatIf({ ...whatIf, shiftAiringWindow: !whatIf.shiftAiringWindow });
  };

  const handleChangeMask = (grade: MaskGrade) => {
    onChangeWhatIf({ ...whatIf, maskGrade: grade });
  };

  const handleChangeIndoor = (tier: IndoorControl) => {
    onChangeWhatIf({ ...whatIf, indoorControl: tier });
  };

  const handleToggleSmokeSweep = () => {
    onChangeWhatIf({ ...whatIf, removeSmokeAndSweep: !whatIf.removeSmokeAndSweep });
  };

  const handleApplyRecommendedFix = () => {
    onChangeWhatIf({
      shiftAiringWindow: true,
      maskGrade: 'certified_n95',
      indoorControl: 'wet_mop_sealed',
      removeSmokeAndSweep: true,
    });
  };

  const isRecommendedApplied =
    whatIf.shiftAiringWindow &&
    whatIf.maskGrade === 'certified_n95' &&
    (whatIf.indoorControl === 'wet_mop_sealed' ||
      whatIf.indoorControl === 'diy_box_hepa' ||
      whatIf.indoorControl === 'branded_hepa') &&
    whatIf.removeSmokeAndSweep;

  // SVG chart geometry with generous left/top/bottom margins so 00:00 and Y-axis ticks never clip or overlap
  const svgWidth = 740;
  const svgHeight = 215;
  const padLeft = 54;
  const padRight = 20;
  const padTop = 28;
  const padBottom = 26;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;

  const maxPm = Math.max(...hourlyCurve.map((h) => Math.max(h.outdoorPm25, h.baselineIndoorPm25)), 120);
  const getX = (index: number) => padLeft + (index / 23) * plotWidth;
  const getY = (val: number) => padTop + plotHeight - (val / maxPm) * plotHeight;

  const airingStartX = getX(13);
  const airingEndX = getX(17);

  return (
    <div className="space-y-6">
      {/* KPI Top Grid */}
      <div aria-live="polite" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* AQI & Tier */}
        <div className="bg-white px-2.5 py-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-600 text-xs mb-1">
            <span>CPCB AQI</span>
            <Activity className="w-4 h-4 text-teal-700 shrink-0" />
          </div>
          <div>
            <div className="text-lg sm:text-2xl font-black font-mono text-slate-900 tabular-nums whitespace-nowrap">
              {effectiveAqi}
            </div>
            <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mt-1 ${result.cpcbColorClass}`}>
              {result.cpcbTier}
            </span>
            {result.inputs.inputMode === 'pm25' && (
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">From {basePm25} µg/m³</div>
            )}
          </div>
        </div>

        {/* Daily Lung Dose + WHO Limit Anchor */}
        <div className="bg-white px-2.5 py-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-600 text-xs mb-1">
            <span>Inhaled Dose</span>
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold font-mono text-rose-600/80 tabular-nums whitespace-nowrap line-through">
              {baselineDailyDoseUg.toLocaleString()} µg
            </div>
            <div className="text-base sm:text-xl font-black font-mono text-teal-700 tabular-nums whitespace-nowrap">
              {optimizedDailyDoseUg.toLocaleString()} µg
            </div>
            <div className="text-[10px] font-medium text-slate-600 mt-0.5">
              ~{whoLimitRatioOptimized}× WHO 24h safe limit
              {whoLimitRatioBaseline > whoLimitRatioOptimized ? ` (was ~${whoLimitRatioBaseline}×)` : ''}
            </div>
          </div>
        </div>

        {/* Exposure Reduction */}
        <div className="bg-white px-2.5 py-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-600 text-xs mb-1">
            <span>Reduction</span>
            <TrendingDown className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div>
            <div className="text-lg sm:text-2xl font-black font-mono text-emerald-700 tabular-nums whitespace-nowrap">
              {doseReductionPercent}%
            </div>
            <div className="text-[10px] text-slate-600">24-hr net drop</div>
            <div className="text-[10px] font-medium text-emerald-800 mt-0.5">
              ~{result.monthlyDoseAvoidedMg} mg PM2.5 avoided / 30 days
            </div>
          </div>
        </div>

        {/* Monthly Cost */}
        <div className="bg-white px-2.5 py-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-600 text-xs mb-1">
            <span>Monthly Cost</span>
            <DollarSign className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div>
            <div className="text-lg sm:text-2xl font-black font-mono text-slate-900 tabular-nums whitespace-nowrap">
              ₹{monthlyCostInr}
            </div>
            <span className="text-[10px] text-slate-600">Budget: ₹{result.inputs.monthlyBudgetInr}</span>
            {monthlyCostInr > result.inputs.monthlyBudgetInr && (
              <div className="text-[10px] font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded-md mt-1 border border-amber-200 leading-snug">
                ₹{monthlyCostInr - result.inputs.monthlyBudgetInr} over budget — try DIY HEPA/Seal+Wet
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Win 1-Click Budget Fix Banner when polluted & unmitigated */}
      {effectiveAqi > 100 && !isRecommendedApplied && (
        <div className="no-print bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs text-amber-950">
            <span className="font-bold">Quick Protection Fix Available:</span> Apply 1–5 PM airing, wet mop seal, and BIS N95 mask for ₹250/mo.
          </div>
          <button
            type="button"
            onClick={handleApplyRecommendedFix}
            className="inline-flex items-center justify-center space-x-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Apply ≤ ₹500 Fix (₹250/mo)</span>
          </button>
        </div>
      )}

      {/* CAQM GRAP Status Banner */}
      <div className="bg-teal-900 text-white p-4 rounded-xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-teal-800 text-teal-100 text-xs font-mono font-bold">
              {result.grapStage}
            </span>
            <span className="text-xs text-teal-200 font-medium">Regional Regulation (Sept 2026 CAQM)</span>
          </div>
          <p className="text-xs text-teal-50 mt-1.5 leading-relaxed">{result.grapDetails}</p>
        </div>
      </div>

      {effectiveAqi >= 301 && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center space-x-2 text-rose-900 font-bold text-xs uppercase tracking-wider">
            <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
            <span>Right-Now 10-Min Relief Protocol</span>
          </div>
          <ul className="text-xs text-rose-950 space-y-1.5 list-disc list-inside">
            <li>Seal bedroom and balcony door bottom gaps immediately with a damp rolled towel.</li>
            <li>Stop all outdoor exertion and keep windows locked until the 1–5 PM mixing window.</li>
            <li>Keep prescribed reliever inhalers accessible if asthmatic, elderly, or breathless.</li>
          </ul>
        </div>
      )}

      {/* Interactive 24-Hr Diurnal Smog & Lung-Dose SVG Chart */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center font-bold text-xs shrink-0">
              2
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-slate-900 text-sm">24-Hour Diurnal Smog & Inhalation Curve</h3>
                {result.inputs.liveHourlyPm25?.length === 24 && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Live Open-Meteo Feed
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600">
                {result.inputs.liveHourlyPm25?.length === 24
                  ? "Today's live 24-hour Open-Meteo PM2.5 curve vs optimized shield (µg/m³)"
                  : 'Comparing baseline indoor PM2.5 vs optimized shield (µg/m³)'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-700">
            <span className="flex items-center space-x-1">
              <span className="w-3 h-1 bg-rose-500 inline-block rounded-full" />
              <span>Baseline Indoor</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="w-3 h-1 bg-teal-700 inline-block rounded-full" />
              <span>Optimized Shield</span>
            </span>
            <span className="flex items-center space-x-1">
              <span className="w-2.5 h-2.5 bg-amber-200 border border-amber-400 inline-block rounded-xs" />
              <span>1–5 PM Safe Airing</span>
            </span>
          </div>
        </div>

        {/* SVG Chart */}
        <div className="relative w-full">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            role="img"
            aria-label="24-hour diurnal PM2.5 indoor concentration comparison chart"
            className="w-full h-48 sm:h-56"
          >
            {/* Shaded Safe Airing Window (13:00 to 17:00) */}
            <rect
              x={airingStartX}
              y={padTop}
              width={airingEndX - airingStartX}
              height={plotHeight}
              fill="#FEF3C7"
              fillOpacity={0.65}
            />

            {/* Y-axis unit cleanly separated above top tick */}
            <text x={padLeft - 8} y={12} fill="#475569" fontSize="9" textAnchor="end" fontFamily="monospace">
              µg/m³
            </text>

            {/* Horizontal Grid lines + Y-axis labels */}
            {[0, 0.5, 1].map((ratio, idx) => {
              const val = Math.round(maxPm * ratio);
              const y = getY(val);
              return (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray={ratio === 0 ? undefined : '4 4'}
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3}
                    fill="#64748B"
                    fontSize="9"
                    textAnchor="end"
                    fontFamily="monospace"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Baseline Polyline */}
            <polyline
              fill="none"
              stroke="#F43F5E"
              strokeWidth={2}
              strokeDasharray="4 3"
              points={hourlyCurve
                .map((h, i) => `${getX(i).toFixed(1)},${getY(h.baselineIndoorPm25).toFixed(1)}`)
                .join(' ')}
            />

            {/* Optimized Polyline */}
            <polyline
              fill="none"
              stroke="#0F766E"
              strokeWidth={3}
              points={hourlyCurve
                .map((h, i) => `${getX(i).toFixed(1)},${getY(h.optimizedIndoorPm25).toFixed(1)}`)
                .join(' ')}
            />

            {/* X-axis Hour Labels (00:00, 03:00, ..., 21:00) */}
            {hourlyCurve
              .filter((_, i) => i % 3 === 0)
              .map((h, idx) => {
                const hourIndex = idx * 3;
                return (
                  <text
                    key={hourIndex}
                    x={getX(hourIndex)}
                    y={svgHeight - 6}
                    fill="#475569"
                    fontSize="10"
                    textAnchor="middle"
                    fontFamily="monospace"
                  >
                    {h.label}
                  </text>
                );
              })}
          </svg>
        </div>
      </div>

      {/* 4 Live What-If Controls */}
      <div className="no-print bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <Sliders className="w-4 h-4 text-teal-700" />
            <h3 className="font-bold text-slate-900 text-sm">Live What-If Protection Controls (Instant Recalc)</h3>
          </div>
          <span className="text-[10px] font-mono font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
            Instant Physics Calc
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Toggle 1: Shift Airing Window */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-3">
            <div>
              <div className="font-bold text-xs text-slate-900">Shift Ventilation to 1–5 PM</div>
              <p className="text-[11px] text-slate-600">Lock morning windows; open only during solar mixing.</p>
            </div>
            <button
              type="button"
              onClick={handleToggleAiring}
              aria-pressed={whatIf.shiftAiringWindow}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                whatIf.shiftAiringWindow
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {whatIf.shiftAiringWindow ? 'Active (1–5 PM)' : 'Disabled'}
            </button>
          </div>

          {/* Toggle 2: Remove Dry Sweep & Smoke */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-3">
            <div>
              <div className="font-bold text-xs text-slate-900">Ban Dry Sweeping & Smoke</div>
              <p className="text-[11px] text-slate-600">Stop dry jhadu & indoor incense/coil combustion.</p>
            </div>
            <button
              type="button"
              onClick={handleToggleSmokeSweep}
              aria-pressed={whatIf.removeSmokeAndSweep}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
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
              <span className="text-[10px] font-mono text-teal-800 font-bold">
                {whatIf.maskGrade === 'certified_n95' ? '₹250/mo' : '₹0'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['none', 'cloth_surgical', 'certified_n95'] as const).map((grade) => (
                <button
                  key={grade}
                  type="button"
                  onClick={() => handleChangeMask(grade)}
                  aria-pressed={whatIf.maskGrade === grade}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-all truncate cursor-pointer ${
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

          {/* Selector 4: Indoor Protection Tier — 2 cols on 320px mobile, 4 cols on >=640px */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-xs text-slate-900">Indoor Filtration Tier</span>
              <span className="text-[10px] font-mono text-teal-800 font-bold">
                {whatIf.indoorControl === 'branded_hepa'
                  ? '₹900/mo'
                  : whatIf.indoorControl === 'diy_box_hepa'
                  ? '₹300/mo'
                  : '₹0'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(['none', 'wet_mop_sealed', 'diy_box_hepa', 'branded_hepa'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleChangeIndoor(tier)}
                  aria-pressed={whatIf.indoorControl === tier}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-medium transition-all truncate cursor-pointer ${
                    whatIf.indoorControl === tier
                      ? 'bg-teal-700 text-white font-bold'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {tier === 'wet_mop_sealed'
                    ? 'Seal+Wet'
                    : tier === 'diy_box_hepa'
                    ? 'DIY HEPA'
                    : tier === 'branded_hepa'
                    ? 'Branded'
                    : 'None'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
