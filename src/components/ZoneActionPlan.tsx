import React, { useState } from 'react';
import { AnalysisResult } from '../types/vayu';
import { formatWhatsAppCard, formatTextExport } from '../logic/engine';
import { ShieldCheck, Volume2, VolumeX, Copy, Download, Printer, Check, ChevronDown, ChevronUp, AlertCircle, Sparkles } from 'lucide-react';

interface ZoneActionPlanProps {
  result: AnalysisResult;
}

export const ZoneActionPlan: React.FC<ZoneActionPlanProps> = ({ result }) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const hindiSummaryText = result.extracted.hindiActionSummary.join(' ');

  const handleSpeakHindi = () => {
    if (!('speechSynthesis' in window)) {
      alert('Speech synthesis is not supported in this browser.');
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(hindiSummaryText);
    utterance.lang = 'hi-IN';
    utterance.rate = 0.95;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
  };

  const handleCopyWhatsApp = () => {
    const text = formatWhatsAppCard(result);
    navigator.clipboard.writeText(text);
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2500);
  };

  const handleDownloadTxt = () => {
    const text = formatTextExport(result);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `VayuPlan_Action_Report_${result.inputs.cityName.replace(/\s+/g, '_')}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* 1-Click Hindi Action Card & Voice */}
      <div className="bg-gradient-to-br from-teal-900 to-teal-950 text-white p-5 rounded-2xl shadow-md space-y-4">
        <div className="flex items-center justify-between border-b border-teal-800 pb-3">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-teal-300" />
            <h3 className="font-bold text-sm sm:text-base text-white">1-Click Hindi Action Card (परिवार के लिए)</h3>
          </div>
          <button
            onClick={handleSpeakHindi}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              isSpeaking
                ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                : 'bg-teal-700 hover:bg-teal-600 text-white'
            }`}
          >
            {isSpeaking ? (
              <>
                <VolumeX className="w-4 h-4" />
                <span>Stop Voice</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                <span>सुनिए (Read Aloud)</span>
              </>
            )}
          </button>
        </div>

        <ul className="space-y-2 text-xs sm:text-sm text-teal-100 leading-relaxed">
          {result.extracted.hindiActionSummary.map((item, idx) => (
            <li key={idx} className="flex items-start space-x-2">
              <span className="w-5 h-5 rounded-full bg-teal-800 text-teal-300 flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="pt-2 flex flex-wrap gap-2">
          <button
            onClick={handleCopyWhatsApp}
            className="flex-1 py-2 px-3 bg-teal-800 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 shadow-xs"
          >
            {copiedToast ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copiedToast ? 'Copied to Clipboard!' : 'Copy WhatsApp Family Card'}</span>
          </button>
          <button
            onClick={handleDownloadTxt}
            className="py-2 px-3 bg-teal-800/60 hover:bg-teal-800 text-white rounded-xl text-xs font-medium transition-all flex items-center space-x-1.5"
            title="Download Report .txt"
          >
            <Download className="w-4 h-4" />
            <span>Download .txt</span>
          </button>
          <button
            onClick={handlePrint}
            className="py-2 px-3 bg-teal-800/60 hover:bg-teal-800 text-white rounded-xl text-xs font-medium transition-all flex items-center space-x-1.5"
            title="Print Report"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Deterministic Missing Safeguards Radar */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
          <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center font-bold text-xs">
            3
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Deterministic Missing Safeguards Radar</h3>
            <p className="text-xs text-slate-500">Sentence-proximity habit audit & myth corrections</p>
          </div>
        </div>

        <div className="space-y-3">
          {result.safeguards.map((s) => (
            <div
              key={s.id}
              className={`p-3.5 rounded-xl border transition-all ${
                s.severity === 'high'
                  ? 'border-rose-200 bg-rose-50/40'
                  : s.severity === 'medium'
                  ? 'border-amber-200 bg-amber-50/40'
                  : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-2">
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 ${
                      s.severity === 'high' ? 'text-rose-600' : s.severity === 'medium' ? 'text-amber-600' : 'text-teal-700'
                    }`}
                  />
                  <span className="font-bold text-xs text-slate-900">{s.title}</span>
                </div>
                {s.costInr > 0 && (
                  <span className="text-[10px] font-mono px-2 py-0.5 bg-white border border-slate-200 rounded-md text-slate-700 font-semibold">
                    Est. ₹{s.costInr}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{s.description}</p>
              <div className="mt-2 text-xs font-semibold text-teal-800 bg-white/80 p-2 rounded-lg border border-teal-100">
                👉 Correction: {s.correctedAction}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 24-Hr Time-Blocked Routine Timeline */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-3">
          24-Hour Time-Blocked Family Routine
        </h3>

        <div className="space-y-3">
          {result.routineSlots.map((slot, idx) => (
            <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-teal-800 bg-teal-50 px-2.5 py-1 rounded-md border border-teal-200">
                  {slot.timeWindow}
                </span>
                <span className="text-xs font-bold text-slate-900">{slot.phaseName}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-rose-50/60 border border-rose-100 text-slate-700">
                  <div className="font-bold text-[11px] text-rose-800 mb-0.5">❌ Baseline Habit:</div>
                  {slot.baselineAction}
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-100 text-slate-700">
                  <div className="font-bold text-[11px] text-emerald-800 mb-0.5">✅ VayuPlan Safe Action:</div>
                  {slot.safeAction}
                </div>
              </div>
              <p className="text-[11px] text-slate-500 italic">Rationale: {slot.rationale}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Collapsible "How AI Decided & Safety Check" Drawer */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <button
          onClick={() => setDrawerOpen(!drawerOpen)}
          className="w-full px-5 py-3.5 flex items-center justify-between bg-slate-50 hover:bg-slate-100 transition-colors text-xs font-bold text-slate-700"
        >
          <div className="flex items-center space-x-2">
            <Sparkles className="w-4 h-4 text-teal-700" />
            <span>How AI Decided & Safety Check (Telemetry & PII Log)</span>
          </div>
          {drawerOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {drawerOpen && (
          <div className="p-5 border-t border-slate-200 space-y-3 text-xs text-slate-600 bg-slate-50/50">
            <div className="flex justify-between">
              <span>Model Used:</span>
              <span className="font-mono font-bold text-slate-900">{result.telemetry.modelUsed}</span>
            </div>
            <div className="flex justify-between">
              <span>Latency / Round-Trip:</span>
              <span className="font-mono font-bold text-slate-900">{result.telemetry.latencyMs} ms</span>
            </div>
            <div className="flex justify-between">
              <span>Cache Status:</span>
              <span className="font-mono font-bold text-emerald-600">{result.telemetry.cacheStatus}</span>
            </div>
            <div className="flex justify-between">
              <span>PII Masked locally:</span>
              <span className="font-mono font-bold text-teal-700">
                {result.telemetry.piiCounts.total} items ({result.telemetry.piiCounts.phones} phones,{' '}
                {result.telemetry.piiCounts.ids} IDs, {result.telemetry.piiCounts.emails} emails)
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed">
              * Note: CPCB AQI $\leftrightarrow$ PM2.5 conversions, CAQM GRAP stage rules, and 24-hour diurnal lung dose curves are computed 100% deterministically in TypeScript. Gemini structured schema was used solely for unstructured Hinglish routine extraction.
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
