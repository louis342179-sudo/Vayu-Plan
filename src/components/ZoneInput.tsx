import React, { useState } from 'react';
import { UserInput } from '../types/vayu';
import { PRESETS } from '../logic/presets';
import { maskPii } from '../logic/pii';
import { Sparkles, Upload, ShieldCheck, MapPin, Activity, DollarSign, FileText, X } from 'lucide-react';

interface ZoneInputProps {
  input: UserInput;
  onChangeInput: (input: UserInput) => void;
  onGenerate: () => void;
  isGenerating: boolean;
}

export const ZoneInput: React.FC<ZoneInputProps> = ({ input, onChangeInput, onGenerate, isGenerating }) => {
  const [activePreset, setActivePreset] = useState<string>(input.presetId || '');

  const piiResult = maskPii(input.routineText);

  const handlePresetSelect = (presetId: string) => {
    const found = PRESETS.find((p) => p.id === presetId);
    if (found) {
      setActivePreset(presetId);
      onChangeInput(found.input);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        onChangeInput({
          ...input,
          screenshotDataUrl: reader.result as string,
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleClearScreenshot = () => {
    onChangeInput({
      ...input,
      screenshotDataUrl: '',
    });
  };

  const handleClearAll = () => {
    setActivePreset('');
    onChangeInput({
      cityName: '',
      regionGroup: 'delhi_ncr',
      vulnerability: 'elderly_asthmatic',
      aqiValue: 350,
      inputMode: 'aqi',
      monthlyBudgetInr: 1000,
      routineText: '',
      screenshotDataUrl: '',
    });
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center font-bold text-xs">
            1
          </div>
          <h2 className="font-bold text-slate-900 text-base">Audit & Environment Setup</h2>
        </div>
        <button
          onClick={handleClearAll}
          className="text-xs text-slate-500 hover:text-rose-600 transition-colors font-medium underline"
        >
          Reset Empty State
        </button>
      </div>

      {/* Preset Buttons */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-2">Instant Scenario Presets:</label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => handlePresetSelect(p.id)}
              className={`text-left p-2.5 rounded-lg border text-xs transition-all ${
                activePreset === p.id
                  ? 'border-teal-700 bg-teal-50/60 ring-1 ring-teal-700 font-semibold'
                  : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
              }`}
            >
              <div className="font-bold truncate text-slate-900">{p.title}</div>
              <div className="text-[11px] text-slate-500 truncate">{p.badge}</div>
            </button>
          ))}
        </div>
      </div>

      {/* City & Region Group */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1">
            <MapPin className="w-3.5 h-3.5 text-teal-700" />
            <span>City / Area Name</span>
          </label>
          <input
            type="text"
            value={input.cityName}
            onChange={(e) => {
              setActivePreset('');
              onChangeInput({ ...input, cityName: e.target.value });
            }}
            placeholder="e.g. New Delhi (Dwarka)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Region Group</label>
          <select
            value={input.regionGroup}
            onChange={(e) => {
              setActivePreset('');
              onChangeInput({ ...input, regionGroup: e.target.value as any });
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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Household Vulnerability</label>
          <select
            value={input.vulnerability}
            onChange={(e) => {
              setActivePreset('');
              onChangeInput({ ...input, vulnerability: e.target.value as any });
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
          <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
            <span className="flex items-center space-x-1">
              <Activity className="w-3.5 h-3.5 text-teal-700" />
              <span>AQI or PM2.5 Value</span>
            </span>
            <span className="text-[10px] text-slate-500 font-mono">
              {input.inputMode === 'aqi' ? 'CPCB AQI' : 'µg/m³'}
            </span>
          </label>
          <div className="flex space-x-2">
            <input
              type="number"
              min="0"
              max="1000"
              value={input.aqiValue}
              onChange={(e) => {
                setActivePreset('');
                onChangeInput({ ...input, aqiValue: Number(e.target.value) });
              }}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
            <button
              onClick={() => {
                setActivePreset('');
                onChangeInput({
                  ...input,
                  inputMode: input.inputMode === 'aqi' ? 'pm25' : 'aqi',
                });
              }}
              className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-300 whitespace-nowrap"
            >
              Switch: {input.inputMode.toUpperCase()}
            </button>
          </div>
        </div>
      </div>

      {/* Monthly Protection Budget */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1">
          <DollarSign className="w-3.5 h-3.5 text-teal-700" />
          <span>Monthly Protection Budget (₹)</span>
        </label>
        <input
          type="number"
          min="0"
          step="100"
          value={input.monthlyBudgetInr}
          onChange={(e) => {
            setActivePreset('');
            onChangeInput({ ...input, monthlyBudgetInr: Number(e.target.value) });
          }}
          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
        />
        <p className="text-[10px] text-slate-500 mt-1">
          Target low-cost items (weather stripping, wet mopping, N95 packs, DIY box-fan HEPA).
        </p>
      </div>

      {/* Screenshot Dropzone / Upload */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center space-x-1">
          <Upload className="w-3.5 h-3.5 text-teal-700" />
          <span>Weather App / AQI Screenshot (Optional)</span>
        </label>
        {input.screenshotDataUrl ? (
          <div className="relative rounded-lg border border-slate-300 p-2 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <img
                src={input.screenshotDataUrl}
                alt="Uploaded AQI screenshot"
                className="w-12 h-12 object-cover rounded-md border border-slate-200"
              />
              <span className="text-xs text-slate-700 font-medium truncate max-w-[180px]">
                Screenshot Attached
              </span>
            </div>
            <button
              onClick={handleClearScreenshot}
              className="p-1 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 transition-colors"
              title="Remove screenshot"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <label className="border-2 border-dashed border-slate-300 hover:border-teal-700 rounded-lg p-4 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 hover:bg-teal-50/20 transition-colors">
            <Upload className="w-5 h-5 text-slate-400 mb-1" />
            <span className="text-xs text-slate-600 font-medium">Click to drop weather screenshot</span>
            <span className="text-[10px] text-slate-400">PNG, JPG up to 5MB</span>
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </label>
        )}
      </div>

      {/* Daily Routine Textarea */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-semibold text-slate-700 flex items-center space-x-1">
            <FileText className="w-3.5 h-3.5 text-teal-700" />
            <span>Daily Routine & Habits (English / Hinglish)</span>
          </label>
          <div className="flex items-center space-x-1 text-[11px] text-emerald-700 font-medium bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            <ShieldCheck className="w-3 h-3" />
            <span>{piiResult.counts.total > 0 ? `${piiResult.counts.total} PII items scrubbed` : 'PII Local Safe'}</span>
          </div>
        </div>
        <textarea
          rows={3}
          value={input.routineText}
          onChange={(e) => {
            setActivePreset('');
            onChangeInput({ ...input, routineText: e.target.value });
          }}
          placeholder="e.g. Subah 6 baje khidki kholte hain, dry jhadu lagate hain, snake plants rakhe hain..."
          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
        />
      </div>

      {/* Generate Action Button */}
      <button
        onClick={onGenerate}
        disabled={isGenerating}
        className="w-full py-3 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white rounded-xl text-sm font-bold shadow-sm transition-all flex items-center justify-center space-x-2 cursor-pointer"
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
    </div>
  );
};
