// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { convertAqiToPm25, convertPm25ToAqi, getCpcbTier, runSentenceProximityAnalysis } from '../logic/engine';
import { maskPii } from '../logic/pii';
import { Navbar } from '../components/Navbar';

describe('VayuPlan Deterministic & PII Unit Tests', () => {
  it('converts AQI and PM2.5 accurately according to CPCB breakpoints', () => {
    const pm25 = convertAqiToPm25(420);
    expect(pm25).toBeGreaterThan(250);

    const aqi = convertPm25ToAqi(150);
    expect(aqi).toBeGreaterThan(100);
  });

  it('correctly maps CPCB tiers', () => {
    const good = getCpcbTier(45);
    expect(good.tier).toBe('Good');

    const severe = getCpcbTier(420);
    expect(severe.tier).toBe('Severe+');
  });

  it('masks Indian PII in correct precedence (Phone -> Aadhaar -> Email)', () => {
    const sample = 'Contact me at +91 9876543210 or Aadhaar 1234 5678 9012 or email test@example.com';
    const res = maskPii(sample);

    expect(res.counts.phones).toBe(1);
    expect(res.counts.ids).toBe(1);
    expect(res.counts.emails).toBe(1);
    expect(res.maskedText).toContain('[PHONE_MASKED]');
    expect(res.maskedText).toContain('[ID_MASKED]');
    expect(res.maskedText).toContain('[EMAIL_MASKED]');
  });

  it('detects sentence proximity hazards and respects local negation', () => {
    const textWithHazards = 'We open windows every morning at 6 AM for fresh air. But we do not use dry sweeping anymore.';
    const hazards = runSentenceProximityAnalysis(textWithHazards);

    expect(hazards.earlyMorningVentilation).toBe(true);
    expect(hazards.drySweeping).toBe(false);
  });

  it('renders Navbar correctly in DOM test', () => {
    render(<Navbar onReset={() => {}} lastModelUsed="gemini-3.5-flash-lite" isAiActive={true} />);
    expect(screen.getByText('VayuPlan')).toBeInTheDocument();
  });
});
