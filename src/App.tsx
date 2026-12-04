import React, { useState, useEffect, useMemo, useRef } from 'react';
import { UserInput, WhatIfControls, ExtractedContext, TelemetryInfo } from './types/vayu';
import { calculateAnalysis } from './logic/engine';
import { PRESETS } from './logic/presets';
import { maskPii } from './logic/pii';
import { Navbar } from './components/Navbar';
import { ZoneInput } from './components/ZoneInput';
import { ZoneSimulator } from './components/ZoneSimulator';
import { ZoneActionPlan } from './components/ZoneActionPlan';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AlertTriangle, Wind } from 'lucide-react';

const STORAGE_KEY = 'vayuplan_saved_state_v1';
const SESSION_CACHE_PREFIX = 'vayuplan_ai_cache_v1_';

async function computeSha256Hex(value: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(value);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return String(hash >>> 0);
}

const EMPTY_INPUT: UserInput = {
  cityName: '',
  regionGroup: 'delhi_ncr',
  vulnerability: 'elderly_asthmatic',
  aqiValue: 0,
  inputMode: 'aqi',
  monthlyBudgetInr: 500,
  routineText: '',
  screenshotDataUrl: '',
};

const DEFAULT_WHAT_IF: WhatIfControls = {
  shiftAiringWindow: true,
  maskGrade: 'certified_n95',
  indoorControl: 'wet_mop_sealed',
  removeSmokeAndSweep: true,
};

export default function App() {
  const [input, setInput] = useState<UserInput>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY + '_input');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore invalid storage
    }
    return PRESETS[0].input;
  });

  const [whatIf, setWhatIf] = useState<WhatIfControls>(DEFAULT_WHAT_IF);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [aiExtracted, setAiExtracted] = useState<ExtractedContext | null>(null);
  const [aiTelemetry, setAiTelemetry] = useState<Partial<TelemetryInfo> | undefined>(undefined);
  const [apiStatus, setApiStatus] = useState<'local' | 'live' | 'fallback'>('local');
  const [fallbackMessage, setFallbackMessage] = useState<string>('');
  const [lastModelUsed, setLastModelUsed] = useState<string>('gemini-3.5-flash-lite');

  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY + '_input', JSON.stringify(input));
    } catch {
      // ignore storage quota errors
    }
  }, [input]);

  const handleChangeInput = (nextInput: UserInput) => {
    setInput(nextInput);
    // Clear stale AI extracted state when input materially changes
    setAiExtracted(null);
    setAiTelemetry(undefined);
    setApiStatus('local');
    setFallbackMessage('');
  };

  const isEmptyState =
    input.cityName.trim() === '' &&
    input.routineText.trim() === '' &&
    !input.screenshotDataUrl &&
    input.aqiValue === 0;

  const analysisResult = useMemo(() => {
    return calculateAnalysis(input, whatIf, aiExtracted, aiTelemetry);
  }, [input, whatIf, aiExtracted, aiTelemetry]);

  const handleGenerate = async () => {
    setIsGenerating(true);
    setFallbackMessage('');
    const startTime = performance.now();

    // Scrub PII BEFORE sending anything over the network
    const scrubbed = maskPii(input.routineText);
    const sanitizedPayload = {
      cityName: input.cityName,
      regionGroup: input.regionGroup,
      vulnerability: input.vulnerability,
      aqiValue: input.aqiValue,
      inputMode: input.inputMode,
      monthlyBudgetInr: input.monthlyBudgetInr,
      routineText: scrubbed.maskedText,
      ...(input.screenshotDataUrl ? { screenshotDataUrl: input.screenshotDataUrl } : {}),
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20_000);

    try {
      const cacheKey = SESSION_CACHE_PREFIX + (await computeSha256Hex(JSON.stringify(sanitizedPayload)));
      const cachedRaw = sessionStorage.getItem(cacheKey);
      if (cachedRaw) {
        try {
          const cachedData = JSON.parse(cachedRaw);
          clearTimeout(timeoutId);
          setAiExtracted(cachedData);
          setLastModelUsed(cachedData.modelUsed || 'gemini-3.5-flash-lite');
          setApiStatus('live');
          setAiTelemetry({
            modelUsed: `${cachedData.modelUsed || 'gemini-3.5-flash-lite'} (Session Cache)`,
            latencyMs: Math.max(1, Math.round(performance.now() - startTime)),
            cacheStatus: 'HIT',
          });
          setIsGenerating(false);
          if (window.innerWidth < 1024) {
            resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          return;
        } catch {
          // proceed to network fetch
        }
      }

      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sanitizedPayload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const data = await response.json();
      const latency = Math.round(performance.now() - startTime);

      if (data && !data.fallback) {
        const extractedCtx: ExtractedContext = {
          detectedAqiValue: typeof data.detectedAqiValue === 'number' ? data.detectedAqiValue : input.aqiValue,
          detectedScale: data.detectedScale || (input.inputMode === 'pm25' ? 'pm25_ugm3' : 'cpcb_india'),
          detectedRegionGroup: data.detectedRegionGroup || input.regionGroup,
          detectedMaskGrade: data.detectedMaskGrade || 'unknown',
          detectedIndoorControl: data.detectedIndoorControl || 'unknown',
          commuteTiming: data.commuteTiming || 'unknown',
          detectedHazards: data.detectedHazards,
          hindiActionSummary: Array.isArray(data.hindiActionSummary) ? data.hindiActionSummary : [],
          extractionNote: data.extractionNote || 'Extracted via Gemini AI.',
          modelUsed: data.modelUsed || 'gemini-3.5-flash-lite',
        };

        // If user attached a screenshot and AI extracted an AQI value, sync it cleanly
        if (input.screenshotDataUrl && extractedCtx.detectedAqiValue > 0 && extractedCtx.detectedAqiValue !== input.aqiValue) {
          setInput((prev) => ({
            ...prev,
            aqiValue: extractedCtx.detectedAqiValue,
            inputMode: extractedCtx.detectedScale === 'pm25_ugm3' ? 'pm25' : 'aqi',
          }));
        }

        setAiExtracted(extractedCtx);
        setLastModelUsed(extractedCtx.modelUsed || 'gemini-3.5-flash-lite');
        setApiStatus('live');
        setAiTelemetry({
          modelUsed: extractedCtx.modelUsed || 'gemini-3.5-flash-lite',
          latencyMs: latency,
          cacheStatus: data.cacheStatus === 'HIT' ? 'HIT' : 'MISS',
        });

        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(extractedCtx));
        } catch {
          // ignore session storage limits
        }
      } else {
        setAiExtracted(null);
        setApiStatus('fallback');
        setFallbackMessage(data?.message || 'API Key Missing or Busy — Demo Fallback Active');
        setAiTelemetry({
          modelUsed: 'Local Deterministic Fallback',
          latencyMs: latency,
          cacheStatus: 'FALLBACK',
        });
      }
    } catch {
      clearTimeout(timeoutId);
      const latency = Math.round(performance.now() - startTime);
      setAiExtracted(null);
      setApiStatus('fallback');
      setFallbackMessage('API Key Missing or Busy — Demo Fallback Active');
      setAiTelemetry({
        modelUsed: 'Local Deterministic Fallback',
        latencyMs: latency,
        cacheStatus: 'FALLBACK',
      });
    } finally {
      setIsGenerating(false);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const handleResetDemo = () => {
    setInput(PRESETS[0].input);
    setWhatIf(DEFAULT_WHAT_IF);
    setAiExtracted(null);
    setAiTelemetry(undefined);
    setApiStatus('local');
    setFallbackMessage('');
  };

  const handleClearEmpty = () => {
    setInput(EMPTY_INPUT);
    setWhatIf(DEFAULT_WHAT_IF);
    setAiExtracted(null);
    setAiTelemetry(undefined);
    setApiStatus('local');
    setFallbackMessage('');
    try {
      localStorage.removeItem(STORAGE_KEY + '_input');
    } catch {
      // ignore
    }
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
        <Navbar onReset={handleResetDemo} lastModelUsed={lastModelUsed} apiStatus={apiStatus} />

        {apiStatus === 'fallback' && fallbackMessage && (
          <div role="status" className="no-print bg-amber-50 border-b border-amber-200 px-4 py-2.5">
            <div className="max-w-7xl mx-auto flex items-center space-x-2 text-xs text-amber-900 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{fallbackMessage} — All CPCB math, GRAP rules & 24-hr exposure curves continue running locally.</span>
            </div>
          </div>
        )}

        <main className="flex-1 max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 py-5 sm:py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Zone 1: Audit & Input Panel (4 cols) */}
            <div className="lg:col-span-4">
              <ZoneInput
                input={input}
                onChangeInput={handleChangeInput}
                onGenerate={handleGenerate}
                onClear={handleClearEmpty}
                isGenerating={isGenerating}
              />
            </div>

            {/* Zone 2 & 3: Simulator & Action Plan (8 cols) */}
            <div ref={resultsRef} className="lg:col-span-8 space-y-6 print-full">
              {isEmptyState ? (
                <div className="bg-white rounded-xl border border-slate-200 p-8 text-center shadow-xs space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
                    <Wind className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <h2 className="text-lg font-bold text-slate-900">Ready for Your 24-Hour Smog Shield</h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      Pick one of the 3 instant scenario presets on the left, enter your city AQI or PM2.5 reading, or drop a weather app screenshot to begin.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    {PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleChangeInput({ ...p.input })}
                        className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                      >
                        Load: {p.title}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <ZoneSimulator result={analysisResult} onChangeWhatIf={setWhatIf} />
                  <ZoneActionPlan result={analysisResult} />
                </>
              )}
            </div>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  );
}
