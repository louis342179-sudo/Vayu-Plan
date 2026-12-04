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
  getCpcbTier,
  getGrapInfo,
  runSentenceProximityAnalysis,
  calculateAnalysis,
  compute24HourSimulation,
} from '../logic/engine';
import { maskPii } from '../logic/pii';
import { PRESETS } from '../logic/presets';
import { Navbar } from '../components/Navbar';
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
});
