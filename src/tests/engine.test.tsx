// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import {
  convertAqiToPm25,
  convertPm25ToAqi,
  convertUsEpaAqiToPm25,
  getCpcbTier,
  getGrapInfo,
  runSentenceProximityAnalysis,
  calculateAnalysis,
  compute24HourSimulation,
  generateRoutineSlots,
  formatWhatsAppCard,
  formatSpokenSummary,
} from '../logic/engine';
import { maskPii } from '../logic/pii';
import { PRESETS } from '../logic/presets';
import { detectRegionGroupFromCoords, fetchLiveCitySearch, fetchLiveAirQuality } from '../logic/liveAqi';
import { Navbar } from '../components/Navbar';
import { ZoneSimulator } from '../components/ZoneSimulator';
import App from '../App';
import analyzeHandler from '../../api/analyze';

describe('VayuPlan Deterministic, Security, API & UI Tests', () => {
  it('converts AQI and PM2.5 accurately across CPCB breakpoints including fractional values', () => {
    const pm25 = convertAqiToPm25(420);
    expect(pm25).toBe(300);

    const aqiFrom150 = convertPm25ToAqi(150);
    expect(aqiFrom150).toBe(324);

    // Fractional edge case should interpolate smoothly instead of falling through
    expect(convertAqiToPm25(50.5)).toBe(30);
    expect(convertPm25ToAqi(30.5)).toBe(52);
  });

  it('converts US EPA AQI to PM2.5 accurately using official May 2024 breakpoints', () => {
    const pm = convertUsEpaAqiToPm25(150);
    expect(pm).toBeGreaterThan(35);
    expect(pm).toBeLessThan(56);
  });

  it('classifies PM2.5 input mode using effective CPCB AQI for tiers & GRAP rules', () => {
    const res = calculateAnalysis(
      {
        cityName: 'New Delhi',
        regionGroup: 'delhi_ncr',
        vulnerability: 'healthy_adult',
        aqiValue: 150,
        inputMode: 'pm25',
        monthlyBudgetInr: 500,
        routineText: 'Normal day.',
      },
      {
        shiftAiringWindow: true,
        maskGrade: 'certified_n95',
        indoorControl: 'wet_mop_sealed',
        removeSmokeAndSweep: true,
      }
    );

    expect(res.effectiveAqi).toBe(324);
    expect(res.cpcbTier).toBe('Very Poor');
    expect(res.grapStage).toContain('GRAP Stage II');
  });

  it('enforces CAQM GRAP regional isolation outside Delhi-NCR', () => {
    const ncr = getGrapInfo(420, 'delhi_ncr');
    expect(ncr.stage).toContain('GRAP Stage III');

    const nonNcr = getGrapInfo(420, 'other_north_india');
    expect(nonNcr.stage).toBe('National Health Advisory');
    expect(nonNcr.details).toContain('do not apply outside NCR');
  });

  it('masks spaced, hyphenated, and 0-prefixed Indian phones BEFORE Aadhaar IDs and emails', () => {
    const sample =
      'Call +91 98451 22334, or 09876543210, Aadhaar 1234 5678 9012, email parent@example.com';
    const res = maskPii(sample);

    expect(res.counts.phones).toBe(2);
    expect(res.counts.ids).toBe(1);
    expect(res.counts.emails).toBe(1);
    expect(res.maskedText).not.toContain('98451');
    expect(res.maskedText).not.toContain('09876543210');
    expect(res.maskedText).not.toContain('1234 5678 9012');
    expect(res.maskedText).not.toContain('parent@example.com');
  });

  it('respects closed-window negation while still catching indoor smoke in same clause', () => {
    const preset1Text = PRESETS[0].input.routineText;
    const hazardsPreset1 = runSentenceProximityAnalysis(preset1Text);
    expect(hazardsPreset1.earlyMorningVentilation).toBe(true);
    expect(hazardsPreset1.indoorSmokeSource).toBe(true);

    const closedKitchenOnly = 'Cook makes tadka with closed kitchen windows. We do not use dry sweeping.';
    const hazardsClosed = runSentenceProximityAnalysis(closedKitchenOnly);
    expect(hazardsClosed.earlyMorningVentilation).toBe(false);
    expect(hazardsClosed.indoorSmokeSource).toBe(true);
    expect(hazardsClosed.drySweeping).toBe(false);
  });

  it('keeps Bengaluru Low-Risk Baseline free of severe-smog alarms and ₹0 cost', () => {
    const safeRes = calculateAnalysis(PRESETS[2].input, {
      shiftAiringWindow: false,
      maskGrade: 'certified_n95',
      indoorControl: 'wet_mop_sealed',
      removeSmokeAndSweep: true,
    });

    expect(safeRes.cpcbTier).toBe('Satisfactory');
    expect(safeRes.monthlyCostInr).toBe(0);
    expect(safeRes.safeguards[0].id).toBe('safe_control');
    expect(safeRes.extracted.hindiActionSummary[0]).toContain('संतोषजनक');
  });

  it('validates 24-hour simulation drops lung dose when protections are active', () => {
    const sim = compute24HourSimulation(
      250,
      {
        shiftAiringWindow: true,
        maskGrade: 'certified_n95',
        indoorControl: 'diy_box_hepa',
        removeSmokeAndSweep: true,
      },
      {
        earlyMorningVentilation: true,
        plantMythReliance: false,
        clothOrNoMask: true,
        drySweeping: true,
        indoorSmokeSource: true,
        boardExamStudent: false,
      },
      'outdoor_worker'
    );

    expect(sim.baselineDailyDoseUg).toBeGreaterThan(sim.optimizedDailyDoseUg);
    expect(sim.hourlyCurve).toHaveLength(24);
  });

  it('handles api/analyze method/payload checks and graceful fallback when API key missing', async () => {
    const origKeys = process.env.GEMINI_API_KEYS;
    const origKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEYS = '';
    process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';

    const createMockRes = () => {
      const headers: Record<string, string> = {};
      let statusCode = 200;
      let body: unknown = null;
      return {
        setHeader: (k: string, v: string) => {
          headers[k] = v;
        },
        status: (code: number) => {
          statusCode = code;
          return {
            json: (payload: unknown) => {
              body = payload;
            },
          };
        },
        json: (payload: unknown) => {
          body = payload;
        },
        getResult: () => ({ statusCode, headers, body }),
      };
    };

    try {
      const getRes = createMockRes();
      await analyzeHandler({ method: 'GET', body: {} } as any, getRes as any);
      expect(getRes.getResult().statusCode).toBe(405);

      const badRes = createMockRes();
      await analyzeHandler({ method: 'POST', body: { aqiValue: -5 } } as any, badRes as any);
      expect(badRes.getResult().statusCode).toBe(400);

      const fallbackRes = createMockRes();
      await analyzeHandler(
        {
          method: 'POST',
          body: {
            cityName: 'Delhi',
            regionGroup: 'delhi_ncr',
            vulnerability: 'elderly_asthmatic',
            aqiValue: 380,
            inputMode: 'aqi',
            monthlyBudgetInr: 500,
            routineText: 'Morning walk',
          },
        } as any,
        fallbackRes as any
      );
      const out = fallbackRes.getResult();
      expect(out.statusCode).toBe(200);
      expect(out.headers['Cache-Control']).toBe('private, no-store');
      expect((out.body as any).fallback).toBe(true);
    } finally {
      process.env.GEMINI_API_KEYS = origKeys;
      process.env.GEMINI_API_KEY = origKey;
    }
  });

  it('has zero UTF-8 BOM or NUL bytes in src/ files', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : [full];
      });
    for (const file of walk(srcRoot)) {
      if (!file.endsWith('.ts') && !file.endsWith('.tsx') && !file.endsWith('.css')) continue;
      const buf = fs.readFileSync(file);
      expect(buf.includes(0)).toBe(false);
      expect(buf.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(false);
    }
  });

  it('renders Navbar and interactive What-If controls updating cost in DOM', () => {
    render(<Navbar onReset={() => {}} lastModelUsed="gemini-3.5-flash-lite" apiStatus="live" />);
    expect(screen.getByText('VayuPlan')).toBeInTheDocument();

    localStorage.clear();
    render(<App />);
    const diyButton = screen.getByRole('button', { name: 'DIY HEPA' });
    fireEvent.click(diyButton);
    expect(screen.getByText('₹550')).toBeInTheDocument();
  });

  it('auto-detects Delhi-NCR geo-fence and parses Open-Meteo live city + 24h PM2.5 feed', async () => {
    expect(detectRegionGroupFromCoords(28.6139, 77.209)).toBe('delhi_ncr');
    expect(detectRegionGroupFromCoords(26.8467, 80.9462)).toBe('other_north_india');
    expect(detectRegionGroupFromCoords(12.9716, 77.5946)).toBe('rest_of_india');

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      if (url.includes('geocoding-api.open-meteo.com')) {
        return {
          ok: true,
          json: async () => ({
            results: [{ id: 1, name: 'Gurugram', admin1: 'Haryana', country: 'India', latitude: 28.46, longitude: 77.03 }],
          }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({
          current: { pm2_5: 150, us_aqi: 200 },
          hourly: { pm2_5: Array.from({ length: 24 }, (_, h) => 100 + h * 5) },
        }),
      } as Response;
    }) as unknown as typeof fetch;

    try {
      const cities = await fetchLiveCitySearch('Gurugram');
      expect(cities).toHaveLength(1);
      expect(cities[0].name).toBe('Gurugram');

      const live = await fetchLiveAirQuality(28.46, 77.03);
      expect(live.regionGroup).toBe('delhi_ncr');
      expect(live.cpcbAqi).toBe(324);
      expect(live.hourlyPm25).toHaveLength(24);

      const sim = compute24HourSimulation(
        live.pm25,
        {
          shiftAiringWindow: true,
          maskGrade: 'certified_n95',
          indoorControl: 'wet_mop_sealed',
          removeSmokeAndSweep: true,
        },
        {
          earlyMorningVentilation: false,
          plantMythReliance: false,
          clothOrNoMask: false,
          drySweeping: false,
          indoorSmokeSource: false,
          boardExamStudent: false,
        },
        'healthy_adult',
        live.hourlyPm25
      );
      expect(sim.hourlyCurve[0].outdoorPm25).toBe(100);
      expect(sim.hourlyCurve[23].outdoorPm25).toBe(215);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('throws error when fetchLiveAirQuality receives null pm2_5', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      ({
        ok: true,
        json: async () => ({
          current: { pm2_5: null, us_aqi: 200 },
          hourly: { pm2_5: [] },
        }),
      } as Response)) as unknown as typeof fetch;

    try {
      await expect(fetchLiveAirQuality(28.46, 77.03)).rejects.toThrow('Live station PM2.5 unavailable');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('converts US EPA AQI 153 accurately using US EPA breakpoints', () => {
    const pm = convertUsEpaAqiToPm25(153);
    expect(pm).toBeGreaterThan(55);
    expect(pm).toBeLessThan(126);
  });

  it('enforces per-IP rate limiting (429 + Retry-After: 60) after 25 requests from a dedicated IP', async () => {
    const origKeys = process.env.GEMINI_API_KEYS;
    const origKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEYS = '';
    process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';

    const createMockRes = () => {
      const headers: Record<string, string> = {};
      let statusCode = 200;
      let body: unknown = null;
      return {
        setHeader: (k: string, v: string) => {
          headers[k] = v;
        },
        status: (code: number) => {
          statusCode = code;
          return {
            json: (payload: unknown) => {
              body = payload;
            },
          };
        },
        json: (payload: unknown) => {
          body = payload;
        },
        getResult: () => ({ statusCode, headers, body }),
      };
    };

    const validBody = {
      cityName: 'Delhi',
      regionGroup: 'delhi_ncr',
      vulnerability: 'healthy_adult',
      aqiValue: 350,
      inputMode: 'aqi',
      monthlyBudgetInr: 500,
      routineText: 'Commute at 9am',
    };

    try {
      for (let i = 0; i < 25; i++) {
        const res = createMockRes();
        await analyzeHandler(
          { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.42' }, body: validBody } as any,
          res as any
        );
        expect(res.getResult().statusCode).toBe(200);
      }

      const blockedRes = createMockRes();
      await analyzeHandler(
        { method: 'POST', headers: { 'x-forwarded-for': '198.51.100.42' }, body: validBody } as any,
        blockedRes as any
      );
      const out = blockedRes.getResult();
      expect(out.statusCode).toBe(429);
      expect(out.headers['Retry-After']).toBe('60');
    } finally {
      process.env.GEMINI_API_KEYS = origKeys;
      process.env.GEMINI_API_KEY = origKey;
    }
  });

  it('tailors routine slots by vulnerability (outdoor_worker vs elderly_asthmatic)', () => {
    const workerSlots = generateRoutineSlots(380, 'outdoor_worker');
    const elderlySlots = generateRoutineSlots(380, 'elderly_asthmatic');

    expect(workerSlots[0].safeAction.toLowerCase()).toContain('helmet visor');
    expect(workerSlots[2].safeAction.toLowerCase()).toContain('9 pm');
    expect(elderlySlots[0].safeAction.toLowerCase()).toContain('inhaler');
    expect(elderlySlots[0].safeAction.toLowerCase()).toContain('wet cloth');
  });

  it('formats Hindi Devanagari WhatsApp card when lang="hi"', () => {
    const res = calculateAnalysis(PRESETS[0].input, {
      shiftAiringWindow: true,
      maskGrade: 'certified_n95',
      indoorControl: 'wet_mop_sealed',
      removeSmokeAndSweep: true,
    });
    const hindiCard = formatWhatsAppCard(res, 'hi');
    expect(hindiCard).toContain('वायुप्लान');
    expect(hindiCard).toContain('आज के मुख्य निर्देश');
  });

  it('displays over-budget warning in ZoneSimulator when monthlyCostInr exceeds monthlyBudgetInr', () => {
    const res = calculateAnalysis(
      { ...PRESETS[0].input, monthlyBudgetInr: 400 },
      {
        shiftAiringWindow: true,
        maskGrade: 'certified_n95',
        indoorControl: 'diy_box_hepa',
        removeSmokeAndSweep: true,
      }
    );
    expect(res.monthlyCostInr).toBe(550);
    render(<ZoneSimulator result={res} onChangeWhatIf={() => {}} />);
    expect(screen.getByText(/150 over budget/i)).toBeInTheDocument();
  });

  it('formatSpokenSummary returns Devanagari when Hindi voice exists and ASCII English/Hinglish otherwise', () => {
    const pollutedRes = calculateAnalysis(PRESETS[0].input, {
      shiftAiringWindow: true,
      maskGrade: 'certified_n95',
      indoorControl: 'wet_mop_sealed',
      removeSmokeAndSweep: true,
    });
    const hindiText = formatSpokenSummary(pollutedRes, true);
    expect(hindiText).toMatch(/[\u0900-\u097F]/);

    const englishFallback = formatSpokenSummary(pollutedRes, false);
    expect(englishFallback).toMatch(/^[\x00-\x7F]+$/);
    expect(englishFallback).not.toMatch(/[\u0900-\u097F]/);
    expect(englishFallback).toContain('N95');

    const safeRes = calculateAnalysis(
      { ...PRESETS[0].input, aqiValue: 65, cityName: 'Mysuru' },
      {
        shiftAiringWindow: true,
        maskGrade: 'none',
        indoorControl: 'wet_mop_sealed',
        removeSmokeAndSweep: true,
      }
    );
    const safeFallback = formatSpokenSummary(safeRes, false);
    expect(safeFallback).toMatch(/^[\x00-\x7F]+$/);
    expect(safeFallback).toContain('Mysuru');
    expect(safeFallback.toLowerCase()).toContain('safe');
  });
});
