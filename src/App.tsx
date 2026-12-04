import React, { useState, useEffect, useMemo, useRef } from 'react';
import { UserInput, WhatIfControls, ExtractedContext, TelemetryInfo, SavedHouseholdProfile } from './types/vayu';
import { calculateAnalysis, convertUsEpaAqiToPm25, convertPm25ToAqi } from './logic/engine';
import { PRESETS } from './logic/presets';
import { maskPii } from './logic/pii';
import { Navbar } from './components/Navbar';
import { ZoneInput } from './components/ZoneInput';
import { ZoneSimulator } from './components/ZoneSimulator';
import { ZoneActionPlan } from './components/ZoneActionPlan';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AlertTriangle, Wind, BookmarkPlus, Home, X, Check } from 'lucide-react';

const STORAGE_KEY = 'vayuplan_saved_state_v1';
const PROFILES_STORAGE_KEY = 'vayuplan_saved_profiles_v1';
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
      if (saved) {
        const parsed = JSON.parse(saved);
        delete parsed.liveHourlyPm25;
        delete parsed.liveSourceLabel;
        return parsed;
      }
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

  const [savedProfiles, setSavedProfiles] = useState<SavedHouseholdProfile[]>(() => {
    try {
      const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore invalid storage
    }
    return [];
  });
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [isNamingProfile, setIsNamingProfile] = useState<boolean>(false);
  const [newProfileName, setNewProfileName] = useState<string>('');

  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const persistCopy = { ...input };
      delete (persistCopy as any).liveHourlyPm25;
      delete (persistCopy as any).liveSourceLabel;
      localStorage.setItem(STORAGE_KEY + '_input', JSON.stringify(persistCopy));
    } catch {
      // ignore storage quota errors
    }
  }, [input]);

  useEffect(() => {
    try {
      localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(savedProfiles));
    } catch {
      // ignore storage quota errors
    }
  }, [savedProfiles]);

  const handleChangeInput = (nextInput: UserInput) => {
    setInput(nextInput);
    setActiveProfileId(null);
    // Clear stale AI extracted state when input materially changes
    setAiExtracted(null);
    setAiTelemetry(undefined);
    setApiStatus('local');
    setFallbackMessage('');
  };

  const isEmptyState =
    input.cityName.trim() === '' &&
    input.routineText.trim() === '' &&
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
        if (input.screenshotDataUrl && extractedCtx.detectedAqiValue > 0) {
          let resolvedAqi = extractedCtx.detectedAqiValue;
          let resolvedMode: 'aqi' | 'pm25' = input.inputMode;
          if (extractedCtx.detectedScale === 'us_epa') {
            const pm25Val = convertUsEpaAqiToPm25(extractedCtx.detectedAqiValue);
            resolvedAqi = convertPm25ToAqi(pm25Val);
            resolvedMode = 'aqi';
          } else if (extractedCtx.detectedScale === 'pm25_ugm3') {
            resolvedAqi = convertPm25ToAqi(extractedCtx.detectedAqiValue);
            resolvedMode = 'pm25';
          }
          setInput((prev) => ({
            ...prev,
            aqiValue: resolvedAqi,
            inputMode: resolvedMode,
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
        const safeErr =
          typeof data?.errorDetails === 'string' && data.errorDetails.trim()
            ? data.errorDetails.trim().slice(0, 120)
            : '';
        const baseMsg = data?.message || 'API Key Missing or Busy — Demo Fallback Active';
        setAiExtracted(null);
        setApiStatus('fallback');
        setFallbackMessage(safeErr ? `${baseMsg} (${safeErr})` : baseMsg);
        setAiTelemetry({
          modelUsed: safeErr ? `Local Deterministic Fallback (${safeErr})` : 'Local Deterministic Fallback',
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

  const handleSaveCurrentProfile = () => {
    const trimmedName = newProfileName.trim() || input.cityName.trim() || 'My Household';
    const cleanInput: UserInput = {
      ...input,
      liveHourlyPm25: undefined,
      liveSourceLabel: undefined,
    };
    const id = `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setSavedProfiles((prev) => [...prev, { id, name: trimmedName, input: cleanInput }]);
    setActiveProfileId(id);
    setNewProfileName('');
    setIsNamingProfile(false);
  };

  const handleLoadProfile = (profile: SavedHouseholdProfile) => {
    handleChangeInput({ ...profile.input });
    setActiveProfileId(profile.id);
  };

  const handleDeleteProfile = (id: string) => {
    setSavedProfiles((prev) => prev.filter((p) => p.id !== id));
    if (activeProfileId === id) {
      setActiveProfileId(null);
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

        <main className="flex-1 max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
          {/* Saved Household Profiles Bar */}
          <section
            aria-label="Saved Household Profiles"
            className="no-print bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center space-x-1.5 text-xs font-bold text-slate-800 shrink-0">
                <Home className="w-3.5 h-3.5 text-teal-700" />
                <span>Saved Household Profiles</span>
              </span>

              {savedProfiles.length === 0 && !isNamingProfile && (
                <span className="text-[11px] text-slate-500">
                  Save multiple homes (e.g. Dwarka Parents, Noida PG) for 1-click switching
                </span>
              )}

              {savedProfiles.map((profile) => (
                <div
                  key={profile.id}
                  className={`inline-flex items-center rounded-lg border text-xs transition-colors ${
                    activeProfileId === profile.id
                      ? 'border-teal-700 bg-teal-50 text-teal-900 font-semibold'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleLoadProfile(profile)}
                    className="px-2.5 py-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-700"
                  >
                    {profile.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProfile(profile.id)}
                    aria-label={`Delete profile ${profile.name}`}
                    className="pr-2 pl-1 py-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Delete profile"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {isNamingProfile ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveCurrentProfile();
                  }}
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <input
                    type="text"
                    aria-label="Household profile name"
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    placeholder="e.g. Dwarka Parents"
                    className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-white w-36 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNamingProfile(false);
                      setNewProfileName('');
                    }}
                    className="px-2 py-1 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNewProfileName(input.cityName.trim() ? `${input.cityName.split('(')[0].trim()} Home` : '');
                    setIsNamingProfile(true);
                  }}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>+ Save Current</span>
                </button>
              )}
            </div>
          </section>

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
                    <h2 className="text-lg font-bold text-slate-900">
                      {input.screenshotDataUrl ? 'Screenshot ready — click Audit Routine to extract AQI' : 'Ready for Your 24-Hour Smog Shield'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {input.screenshotDataUrl
                        ? 'Your weather/AQI screenshot is loaded. Click the Audit button on the left to extract AQI via Gemini AI Vision and simulate your 24-hour smog shield.'
                        : 'Pick one of the 3 instant scenario presets on the left, enter your city AQI or PM2.5 reading, or drop a weather app screenshot to begin.'}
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
