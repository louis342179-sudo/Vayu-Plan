import React, { useState, useEffect } from 'react';
import { UserInput, WhatIfControls, AnalysisResult } from './types/vayu';
import { calculateAnalysis } from './logic/engine';
import { PRESETS } from './logic/presets';
import { Navbar } from './components/Navbar';
import { ZoneInput } from './components/ZoneInput';
import { ZoneSimulator } from './components/ZoneSimulator';
import { ZoneActionPlan } from './components/ZoneActionPlan';
import { ErrorBoundary } from './components/ErrorBoundary';

const STORAGE_KEY = 'vayuplan_saved_state_v1';

export default function App() {
  const [input, setInput] = useState<UserInput>(() => {
    const saved = localStorage.getItem(STORAGE_KEY + '_input');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // fallback
      }
    }
    // Default to Preset 1 (Dwarka Severe AQI 420)
    return PRESETS[0].input;
  });

  const [whatIf, setWhatIf] = useState<WhatIfControls>({
    shiftAiringWindow: true,
    maskGrade: 'certified_n95',
    indoorControl: 'wet_mop_sealed',
    removeSmokeAndSweep: true,
  });

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult>(() => {
    return calculateAnalysis(input, whatIf);
  });
  const [lastModelUsed, setLastModelUsed] = useState<string>('gemini-3.5-flash-lite');
  const [isAiActive, setIsAiActive] = useState<boolean>(true);

  // Auto-save input
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY + '_input', JSON.stringify(input));
  }, [input]);

  // Recalculate deterministic what-if instantly
  useEffect(() => {
    const res = calculateAnalysis(input, whatIf);
    setAnalysisResult(res);
  }, [input, whatIf]);

  const handleGenerate = async () => {
    setIsGenerating(true);
    const startTime = performance.now();

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });

      const data = await response.json();
      const endTime = performance.now();
      const latency = Math.round(endTime - startTime);

      if (data && !data.fallback) {
        setLastModelUsed(data.modelUsed || 'gemini-3.5-flash-lite');
        setIsAiActive(true);
      } else {
        setIsAiActive(false);
      }

      // Re-run local calculation with updated extracted context
      const res = calculateAnalysis(input, whatIf);
      res.telemetry.latencyMs = latency;
      res.telemetry.cacheStatus = data.fallback ? 'FALLBACK' : 'HIT';
      setAnalysisResult(res);
    } catch (err) {
      console.error('API call failed, falling back to local deterministic engine:', err);
      setIsAiActive(false);
      const res = calculateAnalysis(input, whatIf);
      res.telemetry.cacheStatus = 'FALLBACK';
      setAnalysisResult(res);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleReset = () => {
    const defaultInput = PRESETS[2].input; // Safe negative control / clean state
    setInput(defaultInput);
    setWhatIf({
      shiftAiringWindow: false,
      maskGrade: 'none',
      indoorControl: 'wet_mop_sealed',
      removeSmokeAndSweep: true,
    });
    setAnalysisResult(calculateAnalysis(defaultInput, whatIf));
    localStorage.removeItem(STORAGE_KEY + '_input');
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
        <Navbar onReset={handleReset} lastModelUsed={lastModelUsed} isAiActive={isAiActive} />

        <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
          {/* 3-Zone Responsive Grid Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Zone 1: Audit & Input Panel (4 cols) */}
            <div className="lg:col-span-4">
              <ZoneInput
                input={input}
                onChangeInput={setInput}
                onGenerate={handleGenerate}
                isGenerating={isGenerating}
              />
            </div>

            {/* Zone 2 & 3: Simulator & Action Plan (8 cols) */}
            <div className="lg:col-span-8 space-y-6">
              <ZoneSimulator result={analysisResult} onChangeWhatIf={setWhatIf} />
              <ZoneActionPlan result={analysisResult} />
            </div>
          </div>
        </main>
      </div>
    </ErrorBoundary>
  );
}
