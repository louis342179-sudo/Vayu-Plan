import React, { useState, useEffect } from 'react';
import { UserInput } from '../types/vayu';
import { PRESETS } from '../logic/presets';
import { maskPii } from '../logic/pii';
import { Sparkles, Upload, ShieldCheck, MapPin, Activity, DollarSign, FileText, X } from 'lucide-react';

interface ZoneInputProps {
  input: UserInput;
  onChangeInput: (input: UserInput) => void;
  onGenerate: () => void;
  onClear: () => void;
  isGenerating: boolean;
}

const MAX_UPLOAD_BYTES = 1_800_000;

async function compressImageToDataUrl(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  if (rawDataUrl.length <= MAX_UPLOAD_BYTES) {
    return rawDataUrl;
  }

  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export const ZoneInput: React.FC<ZoneInputProps> = ({
  input,
  onChangeInput,
  onGenerate,
  onClear,
  isGenerating,
}) => {
  const [activePreset, setActivePreset] = useState<string>(input.presetId || '');
  const [uploadError, setUploadError] = useState<string>('');

  useEffect(() => {
    setActivePreset(input.presetId || '');
  }, [input.presetId]);

  const piiResult = maskPii(input.routineText);

  const handlePresetSelect = (presetId: string) => {
    const found = PRESETS.find((p) => p.id === presetId);
    if (found) {
      setActivePreset(presetId);
      setUploadError('');
      onChangeInput({ ...found.input });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');

    if (!file.type.startsWith('image/')) {
      setUploadError('Please upload a PNG, JPG, or WebP screenshot.');
      return;
    }

    if (file.size > 12_000_000) {
      setUploadError('Image exceeds 12MB. Please pick a smaller cropped screenshot.');
      return;
    }

    try {
      const compressed = await compressImageToDataUrl(file);
      if (compressed.length > 2_600_000) {
        setUploadError('Compressed image is still above 2MB. Please crop to the AQI card.');
        return;
      }
      onChangeInput({
        ...input,
        presetId: undefined,
        screenshotDataUrl: compressed,
      });
    } catch {
      setUploadError('Failed to process screenshot file.');
    }
  };

  const handleClearScreenshot = () => {
    setUploadError('');
    onChangeInput({
      ...input,
      screenshotDataUrl: '',
    });
  };

  return (
    <section
      aria-label="Audit and Environment Setup"
      className="no-print bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center font-bold text-xs">
            1
          </div>
          <h2 className="font-bold text-slate-900 text-base">Audit & Environment Setup</h2>
        </div>
        <button
          type="button"
          onClick={() => {
            setActivePreset('');
            setUploadError('');
            onClear();
          }}
          className="text-xs text-slate-600 hover:text-rose-700 transition-colors font-medium underline focus-visible:outline-2 focus-visible:outline-teal-700"
        >
          Clear Inputs
        </button>
      </div>

      {/* Preset Buttons — 1 column in left rail so zero titles truncate */}
      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-2">Instant Scenario Presets:</span>
        <div className="grid grid-cols-1 gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handlePresetSelect(p.id)}
              aria-pressed={activePreset === p.id}
              className={`text-left p-2.5 rounded-lg border text-xs transition-all flex items-center justify-between gap-2 focus-visible:outline-2 focus-visible:outline-teal-700 ${
                activePreset === p.id
                  ? 'border-teal-700 bg-teal-50/70 ring-1 ring-teal-700 font-semibold'
                  : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
              }`}
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-900">{p.title}</div>
                <div className="text-[11px] text-slate-600">{p.subtitle}</div>
              </div>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 shrink-0">
                {p.badge}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* City & Region Group — 1 column in left rail so selects never truncate */}
      <div className="grid grid-cols-1 gap-3">
        <div>
          <label htmlFor="vayu-city" className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1">
            <MapPin className="w-3.5 h-3.5 text-teal-700" />
            <span>City / Area Name</span>
          </label>
          <input
            id="vayu-city"
            type="text"
            value={input.cityName}
            onChange={(e) => {
              setActivePreset('');
              onChangeInput({ ...input, presetId: undefined, cityName: e.target.value });
            }}
            placeholder="e.g. New Delhi (Dwarka)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <div>
          <label htmlFor="vayu-region" className="block text-xs font-semibold text-slate-700 mb-1">
            Region Group
          </label>
          <select
            id="vayu-region"
            value={input.regionGroup}
            onChange={(e) => {
              setActivePreset('');
              onChangeInput({
                ...input,
                presetId: undefined,
                regionGroup: e.target.value as UserInput['regionGroup'],
              });
            }}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 bg-white"
          >
            <option value="delhi_ncr">Delhi-NCR (CAQM GRAP rules active)</option>
            <option value="other_north_india">Other North India (CPCB Advisory)</option>
            <option value="rest_of_india">Rest of India (Satisfactory / Baseline)</option>
          </select>
        </div>
      </div>

      {/* Vulnerability & AQI Scale */}
      <div className="grid grid-cols-1 gap-3">
        <div>
          <label htmlFor="vayu-vulnerability" className="block text-xs font-semibold text-slate-700 mb-1">
            Household Vulnerability
          </label>
          <select
            id="vayu-vulnerability"
            value={input.vulnerability}
            onChange={(e) => {
              setActivePreset('');
              onChangeInput({
                ...input,
                presetId: undefined,
                vulnerability: e.target.value as UserInput['vulnerability'],
              });
            }}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 bg-white"
          >
            <option value="elderly_asthmatic">Elderly / Asthmatic / Cardiac</option>
            <option value="school_student">School Student / Child</option>
            <option value="outdoor_worker">Outdoor Commuter / Delivery Rider</option>
            <option value="healthy_adult">Healthy Adult</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="vayu-aqi-value"
            className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between"
          >
            <span className="flex items-center space-x-1">
              <Activity className="w-3.5 h-3.5 text-teal-700" />
              <span>{input.inputMode === 'aqi' ? 'CPCB AQI Value' : 'PM2.5 Concentration (µg/m³)'}</span>
            </span>
            <span className="text-[10px] text-slate-600 font-mono">
              {input.inputMode === 'aqi' ? 'Scale: CPCB AQI' : 'Scale: µg/m³'}
            </span>
          </label>
          <div className="flex space-x-2">
            <input
              id="vayu-aqi-value"
              type="number"
              min="0"
              max="1000"
              value={input.aqiValue}
              onChange={(e) => {
                setActivePreset('');
                const parsed = Number(e.target.value);
                const clamped = Number.isFinite(parsed) ? Math.max(0, Math.min(1000, parsed)) : 0;
                onChangeInput({ ...input, presetId: undefined, aqiValue: clamped });
              }}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
            <button
              type="button"
              onClick={() => {
                setActivePreset('');
                onChangeInput({
                  ...input,
                  presetId: undefined,
                  inputMode: input.inputMode === 'aqi' ? 'pm25' : 'aqi',
                });
              }}
              className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-300 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-teal-700"
            >
              {input.inputMode === 'aqi' ? 'Switch to PM2.5' : 'Switch to AQI'}
            </button>
          </div>
        </div>
      </div>

      {/* Monthly Protection Budget */}
      <div>
        <label htmlFor="vayu-budget" className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1">
          <DollarSign className="w-3.5 h-3.5 text-teal-700" />
          <span>Monthly Protection Budget (₹)</span>
        </label>
        <input
          id="vayu-budget"
          type="number"
          min="0"
          step="100"
          value={input.monthlyBudgetInr}
          onChange={(e) => {
            setActivePreset('');
            const parsed = Number(e.target.value);
            onChangeInput({
              ...input,
              presetId: undefined,
              monthlyBudgetInr: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
            });
          }}
          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
        />
        <p className="text-[10px] text-slate-500 mt-1">
          Target low-cost items (weather stripping, wet mopping, N95 packs, DIY box-fan HEPA).
        </p>
      </div>

      {/* Screenshot Dropzone / Upload */}
      <div>
        <label htmlFor="vayu-screenshot" className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1">
          <Upload className="w-3.5 h-3.5 text-teal-700" />
          <span>Weather App / AQI Screenshot (Optional)</span>
        </label>
        {input.screenshotDataUrl ? (
          <div className="relative rounded-lg border border-slate-300 p-2 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center space-x-2 min-w-0">
              <img
                src={input.screenshotDataUrl}
                alt="Uploaded AQI screenshot"
                className="w-12 h-12 object-cover rounded-md border border-slate-200 shrink-0"
              />
              <span className="text-xs text-slate-700 font-medium truncate">
                Screenshot Ready for AI Vision
              </span>
            </div>
            <button
              type="button"
              onClick={handleClearScreenshot}
              aria-label="Remove uploaded screenshot"
              className="p-1.5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 transition-colors shrink-0"
              title="Remove screenshot"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <label
            htmlFor="vayu-screenshot"
            className="border-2 border-dashed border-slate-300 hover:border-teal-700 rounded-lg p-3.5 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 hover:bg-teal-50/20 transition-colors"
          >
            <Upload className="w-5 h-5 text-slate-500 mb-1" />
            <span className="text-xs text-slate-700 font-medium text-center">Click to drop weather screenshot</span>
            <span className="text-[10px] text-slate-500">PNG, JPG, WebP up to 2MB</span>
            <input
              id="vayu-screenshot"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        )}
        {uploadError && (
          <p role="alert" className="text-[11px] text-rose-700 font-medium mt-1">
            {uploadError}
          </p>
        )}
      </div>

      {/* Daily Routine Textarea */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-1">
          <label htmlFor="vayu-routine" className="block text-xs font-semibold text-slate-700 flex items-center space-x-1">
            <FileText className="w-3.5 h-3.5 text-teal-700" />
            <span>Daily Routine & Habits (English / Hinglish)</span>
          </label>
          <div className="flex items-center space-x-1 text-[11px] text-emerald-800 font-medium bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0">
            <ShieldCheck className="w-3 h-3" />
            <span>{piiResult.counts.total > 0 ? `${piiResult.counts.total} PII scrubbed` : 'PII Local Safe'}</span>
          </div>
        </div>
        <textarea
          id="vayu-routine"
          rows={3}
          value={input.routineText}
          onChange={(e) => {
            setActivePreset('');
            onChangeInput({ ...input, presetId: undefined, routineText: e.target.value });
          }}
          placeholder="e.g. Subah 6 baje khidki kholte hain, dry jhadu lagate hain, snake plants rakhe hain..."
          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
        />
      </div>

      {/* Generate Action Button */}
      <button
        type="button"
        onClick={onGenerate}
        disabled={isGenerating}
        className="w-full py-3 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-400 text-white rounded-xl text-sm font-bold shadow-sm transition-all flex items-center justify-center space-x-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        {isGenerating ? (
          <>
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            <span>Analyzing Pollution & Simulating Exposure...</span>
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4" />
            <span>Audit Routine & Simulate 24-Hr Smog Shield</span>
          </>
        )}
      </button>
    </section>
  );
};
