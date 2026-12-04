import React, { useState, useEffect, useRef } from 'react';
import { AnalysisResult } from '../types/vayu';
import { formatWhatsAppCard, formatTextExport, formatSpokenSummary } from '../logic/engine';
import {
  ShieldCheck,
  Volume2,
  VolumeX,
  Copy,
  Download,
  Printer,
  Check,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Sparkles,
  CalendarPlus,
} from 'lucide-react';

interface ZoneActionPlanProps {
  result: AnalysisResult;
}

export const ZoneActionPlan: React.FC<ZoneActionPlanProps> = ({ result }) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string>('');
  const [copiedToast, setCopiedToast] = useState(false);
  const [copyLang, setCopyLang] = useState<'en' | 'hi'>('hi');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startGuardRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearSpeechTimers = () => {
    if (speakTimerRef.current) {
      clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (startGuardRef.current) {
      clearTimeout(startGuardRef.current);
      startGuardRef.current = null;
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const syncVoices = () => {
      try {
        setVoices(synth.getVoices());
      } catch {
        // ignore environments without getVoices
      }
    };
    syncVoices();

    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', syncVoices);
    } else {
      synth.onvoiceschanged = syncVoices;
    }

    return () => {
      clearSpeechTimers();
      utteranceRef.current = null;
      if (typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', syncVoices);
      } else if (synth.onvoiceschanged === syncVoices) {
        synth.onvoiceschanged = null;
      }
      try {
        if (synth.speaking || synth.pending) {
          synth.cancel();
        }
      } catch {
        // ignore cleanup cancel errors
      }
    };
  }, []);

  const handleSpeakHindi = () => {
    setVoiceStatus('');
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceStatus('Voice playback is not supported in this browser.');
      return;
    }

    const synth = window.speechSynthesis;

    if (isSpeaking) {
      clearSpeechTimers();
      utteranceRef.current = null;
      synth.cancel();
      setIsSpeaking(false);
      return;
    }

    try {
      clearSpeechTimers();
      const liveVoices = voices.length > 0 ? voices : synth.getVoices();
      const hindiVoice = liveVoices.find((v) => v.lang.toLowerCase().startsWith('hi'));
      const indianEnglishVoice = liveVoices.find((v) => v.lang.toLowerCase() === 'en-in');
      const englishVoice = liveVoices.find((v) => v.lang.toLowerCase().startsWith('en'));

      const hasHindiVoice = Boolean(hindiVoice);
      const spokenText = formatSpokenSummary(result, hasHindiVoice);

      if (!hasHindiVoice) {
        setVoiceStatus('Hindi system voice unavailable in this browser — playing English/Hinglish audio guide.');
      }

      const utterance = new SpeechSynthesisUtterance(spokenText);
      if (hindiVoice) {
        utterance.voice = hindiVoice;
        utterance.lang = hindiVoice.lang;
      } else if (indianEnglishVoice) {
        utterance.voice = indianEnglishVoice;
        utterance.lang = indianEnglishVoice.lang;
      } else if (englishVoice) {
        utterance.voice = englishVoice;
        utterance.lang = englishVoice.lang;
      } else {
        utterance.lang = 'en-IN';
      }
      utterance.rate = 0.95;

      let didStart = false;
      utterance.onstart = () => {
        didStart = true;
        if (startGuardRef.current) {
          clearTimeout(startGuardRef.current);
          startGuardRef.current = null;
        }
      };
      utterance.onend = () => {
        didStart = true;
        clearSpeechTimers();
        utteranceRef.current = null;
        setIsSpeaking(false);
      };
      utterance.onerror = () => {
        didStart = true;
        clearSpeechTimers();
        utteranceRef.current = null;
        setIsSpeaking(false);
        setVoiceStatus('Audio device unavailable in headless/muted browser.');
      };

      utteranceRef.current = utterance;
      setIsSpeaking(true);

      const startSpeak = () => {
        synth.speak(utterance);
        if (synth.paused) {
          synth.resume();
        }
        startGuardRef.current = setTimeout(() => {
          if (!didStart && !synth.speaking) {
            utteranceRef.current = null;
            setIsSpeaking(false);
            setVoiceStatus('Audio playback could not start (browser muted or no active speech engine).');
          }
        }, 1500);
      };

      if (synth.speaking || synth.pending) {
        synth.cancel();
        speakTimerRef.current = setTimeout(startSpeak, 80);
      } else {
        startSpeak();
      }
    } catch {
      clearSpeechTimers();
      utteranceRef.current = null;
      setIsSpeaking(false);
      setVoiceStatus('Could not start voice playback.');
    }
  };

  const handleCopyWhatsApp = async () => {
    const text = formatWhatsAppCard(result, copyLang);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopiedToast(true);
      setTimeout(() => setCopiedToast(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedToast(true);
        setTimeout(() => setCopiedToast(false), 2500);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const handleDownloadIcs = () => {
    const cityLabel = result.inputs.cityName.trim() || 'Home';
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const ymd = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const stamp = `${ymd}T${pad(now.getHours())}${pad(now.getMinutes())}00Z`;
    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//VayuPlan//Air Action Reminder//EN',
      'BEGIN:VEVENT',
      `UID:vayuplan-airing-${ymd}@vayuplan.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Asia/Kolkata:${ymd}T130000`,
      `DTEND;TZID=Asia/Kolkata:${ymd}T170000`,
      'RRULE:FREQ=DAILY',
      `SUMMARY:VayuPlan Safe Airing Window (1-5 PM) — ${cityLabel}`,
      'DESCRIPTION:Open windows briefly during solar mixing (1-5 PM) for air exchange, then lock before evening smog surge.',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'VayuPlan_1to5PM_Airing_Reminder.ics';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadTxt = () => {
    const text = formatTextExport(result);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const citySlug = (result.inputs.cityName.trim() || 'Home').replace(/\s+/g, '_');
    link.download = `VayuPlan_Action_Report_${citySlug}.txt`;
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
      <div className="bg-gradient-to-br from-teal-900 to-teal-950 text-white p-4 sm:p-5 rounded-2xl shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-800 pb-3">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-teal-300 shrink-0" />
            <h3 className="font-bold text-sm sm:text-base text-white">1-Click Hindi Action Card (परिवार के लिए)</h3>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="WhatsApp copy language"
              className="inline-flex items-center bg-teal-950/70 border border-teal-700 rounded-lg p-0.5 text-[11px] font-bold"
            >
              <button
                type="button"
                onClick={() => setCopyLang('en')}
                aria-pressed={copyLang === 'en'}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  copyLang === 'en' ? 'bg-teal-600 text-white' : 'text-teal-200 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setCopyLang('hi')}
                aria-pressed={copyLang === 'hi'}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  copyLang === 'hi' ? 'bg-teal-600 text-white' : 'text-teal-200 hover:text-white'
                }`}
              >
                हिंदी
              </button>
            </div>
            <button
              type="button"
              onClick={handleSpeakHindi}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                isSpeaking
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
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
        </div>

        {voiceStatus && (
          <p role="status" className="text-xs text-amber-200 bg-teal-900/80 px-3 py-1.5 rounded-lg border border-teal-700">
            {voiceStatus}
          </p>
        )}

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

        <div className="no-print pt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="py-2 px-2.5 bg-teal-800 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 shadow-xs cursor-pointer"
          >
            {copiedToast ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
            <span>{copiedToast ? 'Copied!' : `Copy WhatsApp (${copyLang === 'hi' ? 'हिंदी' : 'EN'})`}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadIcs}
            className="py-2 px-2.5 bg-teal-800/80 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
            title="Add daily 1-5 PM safe airing reminder to calendar"
          >
            <CalendarPlus className="w-4 h-4 shrink-0" />
            <span>1–5 PM Reminder (.ics)</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="py-2 px-2.5 bg-teal-800/70 hover:bg-teal-800 text-white rounded-xl text-xs font-medium transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
            title="Download Report .txt"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Download .txt</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="py-2 px-2.5 bg-teal-800/70 hover:bg-teal-800 text-white rounded-xl text-xs font-medium transition-all flex items-center justify-center space-x-1.5 cursor-pointer"
            title="Print Report"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Print Routine</span>
          </button>
        </div>
      </div>

      {/* Hidden Pollution Traps in Your Routine */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center font-bold text-xs shrink-0">
              3
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Hidden Pollution Traps in Your Routine</h3>
              <p className="text-xs text-slate-600">Actionable fixes spotted from your daily routine</p>
            </div>
          </div>
          <span className="text-[10px] font-mono font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
            Verified CPCB Rules
          </span>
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
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <AlertCircle
                    className={`w-4 h-4 shrink-0 ${
                      s.severity === 'high' ? 'text-rose-600' : s.severity === 'medium' ? 'text-amber-600' : 'text-teal-700'
                    }`}
                  />
                  <span className="font-bold text-xs text-slate-900">{s.title}</span>
                </div>
                {s.costInr > 0 && (
                  <span className="text-[10px] font-mono px-2 py-0.5 bg-white border border-slate-200 rounded-md text-slate-700 font-semibold shrink-0">
                    Est. ₹{s.costInr}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">{s.description}</p>
              <div className="mt-2 text-xs font-semibold text-teal-900 bg-white/90 p-2 rounded-lg border border-teal-100">
                Correction: {s.correctedAction}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 24-Hr Time-Blocked Routine Timeline */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-3">
          24-Hour Time-Blocked Family Routine
        </h3>

        <div className="space-y-3">
          {result.routineSlots.map((slot, idx) => (
            <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-teal-800 bg-teal-50 px-2.5 py-1 rounded-md border border-teal-200">
                  {slot.timeWindow}
                </span>
                <span className="text-xs font-bold text-slate-900">{slot.phaseName}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-rose-50/60 border border-rose-100 text-slate-800">
                  <div className="font-bold text-[11px] text-rose-800 mb-0.5">Baseline Habit:</div>
                  {slot.baselineAction}
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-100 text-slate-800">
                  <div className="font-bold text-[11px] text-emerald-800 mb-0.5">VayuPlan Safe Action:</div>
                  {slot.safeAction}
                </div>
              </div>
              <p className="text-[11px] text-slate-600 italic">Rationale: {slot.rationale}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Collapsible "How AI Decided & Safety Check" Drawer */}
      <div className="no-print bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(!drawerOpen)}
          aria-expanded={drawerOpen}
          className="w-full px-5 py-3.5 flex items-center justify-between bg-slate-50 hover:bg-slate-100 transition-colors text-xs font-bold text-slate-700 cursor-pointer"
        >
          <div className="flex items-center space-x-2">
            <Sparkles className="w-4 h-4 text-teal-700" />
            <span>How AI Decided & Safety Check (Telemetry & PII Log)</span>
          </div>
          {drawerOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {drawerOpen && (
          <div className="p-5 border-t border-slate-200 space-y-3 text-xs text-slate-700 bg-slate-50/50">
            <div className="flex flex-wrap justify-between gap-1">
              <span>Model Used:</span>
              <span className="font-mono font-bold text-slate-900">{result.telemetry.modelUsed}</span>
            </div>
            <div className="flex flex-wrap justify-between gap-1">
              <span>Latency / Round-Trip:</span>
              <span className="font-mono font-bold text-slate-900">{result.telemetry.latencyMs} ms</span>
            </div>
            <div className="flex flex-wrap justify-between gap-1">
              <span>Cache Status:</span>
              <span className="font-mono font-bold text-emerald-700">{result.telemetry.cacheStatus}</span>
            </div>
            <div className="flex flex-wrap justify-between gap-1">
              <span>PII Masked Locally:</span>
              <span className="font-mono font-bold text-teal-800">
                {result.telemetry.piiCounts.total} items ({result.telemetry.piiCounts.phones} phones,{' '}
                {result.telemetry.piiCounts.ids} IDs, {result.telemetry.piiCounts.emails} emails)
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700">
              <span className="font-semibold">AI Extraction Note (Guidance Only):</span> {result.extracted.extractionNote}
            </div>
            <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-600 leading-relaxed">
              * Note: CPCB AQI ↔ PM2.5 conversions, CAQM GRAP stage rules, and 24-hour diurnal lung dose curves are computed 100% deterministically in TypeScript. Gemini structured schema is used solely for unstructured Hinglish routine and screenshot extraction.
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
