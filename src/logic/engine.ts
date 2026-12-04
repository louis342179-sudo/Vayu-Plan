import {
  UserInput,
  ExtractedContext,
  WhatIfControls,
  AnalysisResult,
  HourlyExposurePoint,
  SafeguardAlert,
  RoutineSlot,
  TelemetryInfo,
  DetectedHazards,
} from '../types/vayu';
import { maskPii } from './pii';

// CPCB 24h PM2.5 linear interpolation segments: [ugLow, ugHigh, aqiLow, aqiHigh]
const CPCB_BREAKPOINTS = [
  { ugLow: 0, ugHigh: 30, aqiLow: 0, aqiHigh: 50 },
  { ugLow: 30, ugHigh: 60, aqiLow: 50, aqiHigh: 100 },
  { ugLow: 60, ugHigh: 90, aqiLow: 100, aqiHigh: 200 },
  { ugLow: 90, ugHigh: 120, aqiLow: 200, aqiHigh: 300 },
  { ugLow: 120, ugHigh: 250, aqiLow: 300, aqiHigh: 400 },
  { ugLow: 250, ugHigh: 500, aqiLow: 400, aqiHigh: 500 },
];

export function convertPm25ToAqi(pm25: number): number {
  if (!Number.isFinite(pm25) || pm25 <= 0) return 0;
  if (pm25 > 500) return Math.round(500 + (pm25 - 500) * 0.5);
  for (const bp of CPCB_BREAKPOINTS) {
    if (pm25 <= bp.ugHigh) {
      const aqiStart = bp.aqiLow === 0 ? 0 : bp.aqiLow + 1;
      return Math.round(
        ((bp.aqiHigh - aqiStart) / (bp.ugHigh - bp.ugLow)) * (pm25 - bp.ugLow) + aqiStart
      );
    }
  }
  return 500;
}

export function convertAqiToPm25(aqi: number): number {
  if (!Number.isFinite(aqi) || aqi <= 0) return 0;
  if (aqi > 500) return Math.round(500 + (aqi - 500) * 2);
  for (const bp of CPCB_BREAKPOINTS) {
    if (aqi <= bp.aqiHigh) {
      return Math.round(
        ((bp.ugHigh - bp.ugLow) / (bp.aqiHigh - bp.aqiLow)) * (aqi - bp.aqiLow) + bp.ugLow
      );
    }
  }
  return 500;
}

const US_EPA_BREAKPOINTS = [
  { aqiLow: 0, aqiHigh: 50, pmLow: 0, pmHigh: 9.0 },
  { aqiLow: 51, aqiHigh: 100, pmLow: 9.1, pmHigh: 35.4 },
  { aqiLow: 101, aqiHigh: 150, pmLow: 35.5, pmHigh: 55.4 },
  { aqiLow: 151, aqiHigh: 200, pmLow: 55.5, pmHigh: 125.4 },
  { aqiLow: 201, aqiHigh: 300, pmLow: 125.5, pmHigh: 225.4 },
  { aqiLow: 301, aqiHigh: 500, pmLow: 225.5, pmHigh: 325.4 },
];

export function convertUsEpaAqiToPm25(usAqi: number): number {
  if (!Number.isFinite(usAqi) || usAqi <= 0) return 0;
  if (usAqi > 500) return Math.round((325.5 + (usAqi - 500) * 0.5) * 10) / 10;
  for (const bp of US_EPA_BREAKPOINTS) {
    if (usAqi <= bp.aqiHigh) {
      return Math.round(
        (((bp.pmHigh - bp.pmLow) / (bp.aqiHigh - bp.aqiLow)) * (usAqi - bp.aqiLow) + bp.pmLow) * 10
      ) / 10;
    }
  }
  return 325.5;
}

export function getCpcbTier(aqi: number): { tier: string; colorClass: string; urgency: string } {
  if (aqi <= 50) return { tier: 'Good', colorClass: 'bg-emerald-600 text-white', urgency: 'Low / Safe' };
  if (aqi <= 100) return { tier: 'Satisfactory', colorClass: 'bg-teal-600 text-white', urgency: 'Low / Safe' };
  if (aqi <= 200) return { tier: 'Moderate', colorClass: 'bg-amber-500 text-slate-900', urgency: 'Moderate' };
  if (aqi <= 300) return { tier: 'Poor', colorClass: 'bg-orange-600 text-white', urgency: 'High Caution' };
  if (aqi <= 400) return { tier: 'Very Poor', colorClass: 'bg-rose-600 text-white', urgency: 'Severe Warning' };
  return { tier: 'Severe+', colorClass: 'bg-red-800 text-white', urgency: 'Emergency Hazard' };
}

export function getGrapInfo(aqi: number, regionGroup: string): { stage: string; details: string } {
  if (regionGroup !== 'delhi_ncr') {
    return {
      stage: 'National Health Advisory',
      details: 'Delhi-NCR CAQM GRAP legal mandates do not apply outside NCR. Follow local CPCB health advisories for particulate reduction.',
    };
  }
  if (aqi <= 200) {
    return { stage: 'GRAP Normal', details: 'Air quality within acceptable winter norms. Standard municipal sweeping and dust control.' };
  }
  if (aqi <= 300) {
    return { stage: 'GRAP Stage I (Poor)', details: 'Strict ban on open garbage burning, diesel generator curbs, and mechanised road sweeping.' };
  }
  if (aqi <= 400) {
    return { stage: 'GRAP Stage II (Very Poor)', details: 'Increased parking fees, additional electric/CNG bus fleets, and staggered office hours.' };
  }
  if (aqi <= 450) {
    return { stage: 'GRAP Stage III (Severe)', details: 'Ban on construction & demolition, BS-IV diesel LCV restrictions, and hybrid classes up to Class 5.' };
  }
  return {
    stage: 'GRAP Stage IV (Severe+ Emergency)',
    details: 'Ban on entry of truck traffic (except essentials), 50% WFH advisory, physical classes suspended for Class 1 to 9 & 11 (Class 10 & 12 board students continue offline).',
  };
}

const GENERAL_NEGATION_REGEX = /\b(no|not|never|avoid|avoiding|stop|stopped|quit|removed|don't|dont|nahi|mat|without)\b/i;
const VENTILATION_NEGATION_REGEX = /\b(no|not|never|avoid|avoiding|stop|stopped|quit|removed|don't|dont|nahi|mat|without|closed|close|shut|lock|locked|sealed|band|bandh)\b/i;

// Sentence & sub-clause proximity detector with local negation awareness
export function detectProximityFlag(
  text: string,
  positiveKeywords: string[],
  customNegationRegex: RegExp = GENERAL_NEGATION_REGEX
): boolean {
  if (!text) return false;
  const clauses = text.split(/[.!?\n;,]+|\b(?:and|but|aur|par|lekin)\b/i);

  for (const clause of clauses) {
    const trimmed = clause.trim();
    if (!trimmed) continue;
    if (customNegationRegex.test(trimmed)) continue;
    const lower = trimmed.toLowerCase();
    const hasMatch = positiveKeywords.some((kw) => lower.includes(kw.toLowerCase()));
    if (hasMatch) return true;
  }
  return false;
}

export function runSentenceProximityAnalysis(text: string): DetectedHazards {
  const earlyMorningVentilation = detectProximityFlag(
    text,
    ['window', 'khidki', 'door', 'balcony', 'ventilat', 'airing', 'fresh air', 'subah khol'],
    VENTILATION_NEGATION_REGEX
  );
  const plantMythReliance = detectProximityFlag(text, ['plant', 'snake plant', 'areca', 'money plant', 'paudha']);
  const clothOrNoMask = detectProximityFlag(text, [
    'cloth',
    'cotton',
    'surgical',
    'handkerchief',
    'rumaal',
    'dupatta',
    'scarf',
    'no mask',
    'bina mask',
  ]);
  const drySweeping = detectProximityFlag(text, ['broom', 'jhadu', 'dry sweep', 'dry mop']);
  const indoorSmokeSource = detectProximityFlag(text, [
    'agarbatti',
    'incense',
    'dhoop',
    'mosquito coil',
    'coil',
    'cigarette',
    'beedi',
    'unvented',
    'tadka',
  ]);
  const boardExamStudent = detectProximityFlag(text, ['class 10', 'class 12', 'board exam', '10th', '12th']);

  return {
    earlyMorningVentilation,
    plantMythReliance,
    clothOrNoMask,
    drySweeping,
    indoorSmokeSource,
    boardExamStudent,
  };
}

export function getCleanAirHindiSummary(): string[] {
  return [
    'आज हवा की गुणवत्ता संतोषजनक है—आप सामान्य रूप से खिड़कियां खोलकर ताजी हवा ले सकते हैं।',
    'सुबह की सैर और बच्चों का बाहर खेलना आज सुरक्षित है; किसी विशेष मास्क की आवश्यकता नहीं है।',
    'नियमित गीला पोंछा जारी रखें और मौसम बदलने पर CPCB या Sameer ऐप पर AQI देखते रहें।',
  ];
}

export function getPollutedHindiSummary(): string[] {
  return [
    'सुबह 6 से 9 बजे के बीच खिड़कियां बिल्कुल बंद रखें, ताजी हवा के नाम पर घर में प्रदूषित धुंध न आने दें।',
    'झाड़ू लगाते समय हमेशा गीला पोंछा लगाएं (सूखी झाड़ू से PM2.5 कण हवा में उड़कर फेफड़ों में जाते हैं)।',
    'घर से बाहर निकलते समय BIS-प्रमाणित N95 मास्क पहनें, कपड़े का रुमाल या सर्जिकल मास्क सूक्ष्म कणों को नहीं रोकता।',
  ];
}

export function analyzeLocally(input: UserInput, effectiveAqi?: number): ExtractedContext {
  const pii = maskPii(input.routineText || '');
  const proximity = runSentenceProximityAnalysis(pii.maskedText);
  const resolvedAqi = effectiveAqi ?? (input.inputMode === 'pm25' ? convertPm25ToAqi(input.aqiValue) : input.aqiValue);

  let initialMask: 'none' | 'cloth_surgical' | 'certified_n95' = 'none';
  if (proximity.clothOrNoMask) initialMask = 'cloth_surgical';
  if (input.vulnerability === 'elderly_asthmatic' && !proximity.clothOrNoMask && resolvedAqi > 100) {
    initialMask = 'cloth_surgical';
  }

  let initialIndoor: 'none' | 'wet_mop_sealed' | 'diy_box_hepa' | 'branded_hepa' = 'none';
  if (proximity.drySweeping || proximity.indoorSmokeSource) initialIndoor = 'none';
  else initialIndoor = 'wet_mop_sealed';

  return {
    detectedAqiValue: resolvedAqi,
    detectedScale: input.inputMode === 'pm25' ? 'pm25_ugm3' : 'cpcb_india',
    detectedRegionGroup: input.regionGroup,
    detectedMaskGrade: initialMask,
    detectedIndoorControl: initialIndoor,
    commuteTiming: 'peak_morning_night',
    detectedHazards: proximity,
    hindiActionSummary: resolvedAqi <= 100 ? getCleanAirHindiSummary() : getPollutedHindiSummary(),
    extractionNote: `Parsed locally from input routine (CPCB AQI ${resolvedAqi}). PII scrubbed locally.`,
  };
}

// 24-hour diurnal curve calculation (supports live Open-Meteo hourly array or deterministic winter curve)
export function compute24HourSimulation(
  basePm25: number,
  whatIf: WhatIfControls,
  hazards: DetectedHazards,
  vulnerability: string,
  liveHourlyPm25?: number[]
): {
  hourlyCurve: HourlyExposurePoint[];
  baselineDailyDoseUg: number;
  optimizedDailyDoseUg: number;
  whoSafeDailyDoseUg: number;
} {
  const inversionMultipliers = [
    1.05, 1.10, 1.18, 1.25, 1.28, 1.22, 1.12, 1.00,
    0.92, 0.82, 0.75, 0.70, 0.66, 0.64, 0.65, 0.70,
    0.80, 0.95, 1.10, 1.22, 1.30, 1.34, 1.25, 1.15,
  ];

  // CPCB Satisfactory upper limit is 60 µg/m³ (AQI 100)
  const isSafeDay = basePm25 <= 60;
  const hasLiveHourly = Array.isArray(liveHourlyPm25) && liveHourlyPm25.length === 24;

  const hourlyCurve: HourlyExposurePoint[] = [];
  let totalBaselineDose = 0;
  let totalOptimizedDose = 0;
  let totalBreathingVolume = 0;

  const baseBreathingRate = vulnerability === 'outdoor_worker' ? 1.45 : vulnerability === 'elderly_asthmatic' ? 0.50 : 0.65;

  for (let h = 0; h < 24; h++) {
    const mult = isSafeDay ? 1.0 + Math.sin(h / 3) * 0.08 : inversionMultipliers[h];
    const outdoor = hasLiveHourly
      ? Math.max(0, Math.round(liveHourlyPm25[h]))
      : Math.round(basePm25 * mult);
    const isAiringHour = h >= 13 && h <= 17;

    let baselineInfilt = 0.62;
    if (!isSafeDay) {
      if (hazards.earlyMorningVentilation && h >= 6 && h <= 9) baselineInfilt = 0.90;
      if (hazards.drySweeping && h >= 8 && h <= 19) baselineInfilt += 0.25;
      if (hazards.indoorSmokeSource && (h === 8 || h === 19 || h === 20)) baselineInfilt += 0.35;
    }
    const baselineIndoor = Math.round(outdoor * baselineInfilt);

    let optInfilt = 0.45;
    if (whatIf.indoorControl === 'wet_mop_sealed') optInfilt = 0.38;
    else if (whatIf.indoorControl === 'diy_box_hepa') optInfilt = 0.20;
    else if (whatIf.indoorControl === 'branded_hepa') optInfilt = 0.12;

    if (whatIf.shiftAiringWindow && isAiringHour) {
      optInfilt = 0.50;
    } else if (!whatIf.shiftAiringWindow && !isSafeDay && hazards.earlyMorningVentilation && h >= 6 && h <= 9) {
      optInfilt = 0.75;
    }

    if (!whatIf.removeSmokeAndSweep && !isSafeDay) {
      if (hazards.drySweeping && h >= 8 && h <= 19) optInfilt += 0.15;
      if (hazards.indoorSmokeSource && (h === 8 || h === 19)) optInfilt += 0.20;
    }
    const optimizedIndoor = isSafeDay ? baselineIndoor : Math.max(5, Math.round(outdoor * optInfilt));

    const isOutdoorTime = h === 8 || h === 9 || h === 18 || h === 19;
    const breathingRate = isOutdoorTime ? baseBreathingRate * 1.8 : baseBreathingRate;
    totalBreathingVolume += breathingRate;

    const baselineMaskPen = 1.0;
    const optimizedMaskPen = whatIf.maskGrade === 'certified_n95' ? 0.12 : whatIf.maskGrade === 'cloth_surgical' ? 0.80 : 1.0;

    const effectiveBaselineExposure = isOutdoorTime ? outdoor * baselineMaskPen : baselineIndoor;
    const effectiveOptimizedExposure = isSafeDay
      ? effectiveBaselineExposure
      : isOutdoorTime
      ? outdoor * optimizedMaskPen
      : optimizedIndoor;

    const baseDose = effectiveBaselineExposure * breathingRate;
    const optDose = effectiveOptimizedExposure * breathingRate;

    totalBaselineDose += baseDose;
    totalOptimizedDose += optDose;

    const padZero = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    hourlyCurve.push({
      hour: h,
      label: `${padZero(h)}:00`,
      outdoorPm25: outdoor,
      baselineIndoorPm25: baselineIndoor,
      optimizedIndoorPm25: optimizedIndoor,
      baselineDoseUg: Math.round(baseDose),
      optimizedDoseUg: Math.round(optDose),
      isSafeAiringWindow: isAiringHour,
    });
  }

  // WHO 24-hour safe PM2.5 guideline is 15 µg/m³
  const whoSafeDailyDoseUg = Math.max(1, 15 * totalBreathingVolume);

  return {
    hourlyCurve,
    baselineDailyDoseUg: Math.round(totalBaselineDose),
    optimizedDailyDoseUg: Math.round(totalOptimizedDose),
    whoSafeDailyDoseUg,
  };
}

export function generateSafeguards(
  hazards: DetectedHazards,
  whatIf: WhatIfControls,
  effectiveAqi: number
): SafeguardAlert[] {
  const alerts: SafeguardAlert[] = [];

  if (effectiveAqi <= 100) {
    return [
      {
        id: 'safe_control',
        title: 'Air Quality is Satisfactory / Good',
        description: 'No emergency pollution mitigation required. Enjoy normal outdoor activities and natural ventilation.',
        severity: 'info',
        category: 'timing',
        correctedAction: 'Keep windows open for fresh air exchange.',
        costInr: 0,
      },
    ];
  }

  if (hazards.earlyMorningVentilation) {
    alerts.push({
      id: 'vent_shift',
      title: 'Hazardous Morning Ventilation Detected',
      description: 'Opening windows between 5 AM and 9 AM draws peak inversion smog directly into living spaces.',
      severity: 'high',
      category: 'ventilation',
      correctedAction: 'Shift airing window strictly to 1:00 PM – 5:00 PM when solar mixing lowers ground PM2.5.',
      costInr: 0,
    });
  }

  if (hazards.drySweeping) {
    alerts.push({
      id: 'dry_sweep',
      title: 'Dry Broom Sweeping Creates Indoor PM2.5 Spikes',
      description: 'Dry jhadu stirs settled toxic dust and micro-particulates into breathing zones, exceeding outdoor levels.',
      severity: 'high',
      category: 'indoor_cleaning',
      correctedAction: 'Switch immediately to wet mopping with a disinfectant or damp microfiber cloth.',
      costInr: 0,
    });
  }

  if (hazards.plantMythReliance) {
    alerts.push({
      id: 'plant_myth',
      title: 'Snake Plants Cannot Replace HEPA Purifiers',
      description: 'Scientific studies show indoor plants have negligible Clean Air Delivery Rate (CADR) against heavy winter smog.',
      severity: 'medium',
      category: 'indoor_cleaning',
      correctedAction: 'Supplement rooms with a BIS-certified (IS 9473) N95 mask outdoors or DIY box-fan HEPA filter indoors.',
      costInr: 1800,
    });
  }

  if (hazards.clothOrNoMask && whatIf.maskGrade !== 'certified_n95') {
    alerts.push({
      id: 'mask_grade',
      title: 'Cloth/Surgical Masks Offer Inadequate Protection',
      description: 'Woven cloth and loose surgical masks allow >85% of sub-micron PM2.5 particulate matter to pass straight through.',
      severity: 'high',
      category: 'masking',
      correctedAction: 'Upgrade to BIS-certified (IS 9473) N95 or KN95 respirators with tight facial seal.',
      costInr: 250,
    });
  }

  if (hazards.indoorSmokeSource) {
    alerts.push({
      id: 'smoke_source',
      title: 'Indoor Combustion (Incense/Coils/Tadka)',
      description: 'Mosquito coils and unvented tadka release high concentrations of benzene and PM2.5 indoors.',
      severity: 'high',
      category: 'indoor_cleaning',
      correctedAction: 'Use electric mosquito repellents and turn on chimney/exhaust fans during cooking.',
      costInr: 150,
    });
  }

  if (hazards.boardExamStudent && effectiveAqi > 400) {
    alerts.push({
      id: 'board_exam_travel',
      title: 'Class 10/12 Offline Exam Travel Under CAQM Stage IV',
      description: 'Physical schools are suspended under CAQM Stage IV, but board examinees may need travel. Severe smog poses acute transit risks.',
      severity: 'high',
      category: 'masking',
      correctedAction: 'Wear a tight-fitting N95 respirator during exam travel and avoid waiting outside unmasked.',
      costInr: 250,
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: 'general_alert',
      title: 'Maintain Sealed Indoor Barriers',
      description: 'Keep weather-stripping taped on balcony doors and run air purifiers continuously on medium speed.',
      severity: 'info',
      category: 'indoor_cleaning',
      correctedAction: 'Monitor hourly AQI updates via CPCB Sameer app.',
      costInr: 0,
    });
  }

  return alerts;
}

export function generateRoutineSlots(
  effectiveAqi: number,
  vulnerability: string = 'healthy_adult',
  hazards?: DetectedHazards
): RoutineSlot[] {
  if (effectiveAqi <= 100) {
    return [
      {
        timeWindow: '06:00 – 09:00',
        phaseName: 'Morning Awakening',
        iconName: 'Sun',
        baselineAction: 'Open all windows, morning walk in local park.',
        safeAction: 'Enjoy fresh morning air and outdoor exercise normally.',
        exposureRisk: 'Low',
        rationale: 'Satisfactory air quality allows normal outdoor routines.',
      },
      {
        timeWindow: '13:00 – 17:00',
        phaseName: 'Afternoon Hours',
        iconName: 'CloudSun',
        baselineAction: 'Normal daily activities and ventilation.',
        safeAction: 'Ventilate home thoroughly during peak solar mixing.',
        exposureRisk: 'Low',
        rationale: 'Maximum thermal dispersion.',
      },
      {
        timeWindow: '21:00 – 06:00',
        phaseName: 'Night Rest',
        iconName: 'Moon',
        baselineAction: 'Normal sleeping with standard doors.',
        safeAction: 'Rest with comfortable ventilation and clean bedding.',
        exposureRisk: 'Low',
        rationale: 'Calm night conditions.',
      },
    ];
  }

  let baselineMorning = 'Opening windows for fresh air; morning jogging outdoors; dry sweeping.';
  let safeMorning = 'Swap outdoor morning run for indoor fitness/yoga; keep windows locked tight and wet-mop only.';
  let baselineEvening = 'Evening strolls, outdoor markets, commuting without proper N95 respirators.';
  let safeEvening = 'Swap evening outdoor cardio for indoor bodyweight workout; wear BIS-certified N95 for travel.';

  if (vulnerability === 'outdoor_worker') {
    baselineMorning = '2-wheeler commuting & field deliveries without N95 respirator during morning inversion.';
    safeMorning = 'Wear sealed N95 respirator + full helmet visor during 2-wheeler commute; batch deliveries into afternoon.';
    baselineEvening = 'Peak 9 PM 2-wheeler rides and late deliveries unmasked in heavy smog.';
    safeEvening = 'Mandatory N95 + helmet visor protection during peak 9 PM rides; use anti-fog eye protection.';
  } else if (vulnerability === 'elderly_asthmatic') {
    baselineMorning = 'Morning park walk and opening windows for fresh air.';
    safeMorning = 'Zero morning exertion outdoors; seal doors with a wet cloth and keep prescribed inhaler ready.';
    baselineEvening = 'Evening walks without monitoring peak AQI.';
    safeEvening = 'Rest indoors with wet-cloth door seal & purifier running; keep prescribed inhaler accessible.';
  } else if (vulnerability === 'school_student') {
    baselineMorning = 'Early morning school bus transit and outdoor assembly unmasked.';
    safeMorning = hazards?.boardExamStudent
      ? 'Class 10/12 board exams run offline even in CAQM Stage III/IV—wear tight-fit N95 during school transit.'
      : 'Follow CAQM Stage III/IV hybrid school suspension if NCR; wear N95 for Class 10/12 board offline travel.';
    baselineEvening = 'Outdoor play after school hours.';
    safeEvening = 'Indoor studies and homework; avoid outdoor sports grounds during secondary smog surge.';
  }

  return [
    {
      timeWindow: '06:00 – 09:00',
      phaseName: 'Morning Inversion Peak',
      iconName: 'AlertTriangle',
      baselineAction: baselineMorning,
      safeAction: safeMorning,
      exposureRisk: 'High',
      rationale: 'Morning thermal inversion traps vehicular exhaust and particulate matter close to ground level.',
    },
    {
      timeWindow: '13:00 – 17:00',
      phaseName: 'Solar Mixing Clean Window',
      iconName: 'Wind',
      baselineAction: 'Windows shut all day, causing stale indoor CO2 buildup.',
      safeAction: 'Open designated windows for 45 mins of quick indoor air exchange.',
      exposureRisk: 'Low',
      rationale: 'Warm afternoon sun creates atmospheric uplift, dropping ground-level PM2.5 to its daily minimum.',
    },
    {
      timeWindow: '18:00 – 22:00',
      phaseName: 'Evening Smog Surge',
      iconName: 'CloudFog',
      baselineAction: baselineEvening,
      safeAction: safeEvening,
      exposureRisk: 'High',
      rationale: 'Cooling evening air causes a secondary inversion spike coupled with heavy diesel truck traffic.',
    },
  ];
}

export function calculateAnalysis(
  input: UserInput,
  whatIf: WhatIfControls,
  aiExtracted?: ExtractedContext | null,
  telemetryOverride?: Partial<TelemetryInfo>
): AnalysisResult {
  const safeVal = Number.isFinite(input.aqiValue) && input.aqiValue >= 0 ? input.aqiValue : 0;
  const basePm25 = input.inputMode === 'pm25' ? Math.round(safeVal) : convertAqiToPm25(safeVal);
  const effectiveAqi = input.inputMode === 'pm25' ? convertPm25ToAqi(safeVal) : Math.round(safeVal);

  const localExtracted = analyzeLocally(input, effectiveAqi);

  // Merge Gemini AI extracted context cleanly when available while keeping local proximity safety floor
  const mergedHazards: DetectedHazards = aiExtracted
    ? {
        earlyMorningVentilation:
          localExtracted.detectedHazards.earlyMorningVentilation || aiExtracted.detectedHazards.earlyMorningVentilation,
        plantMythReliance:
          localExtracted.detectedHazards.plantMythReliance || aiExtracted.detectedHazards.plantMythReliance,
        clothOrNoMask:
          localExtracted.detectedHazards.clothOrNoMask ??
          (aiExtracted.detectedMaskGrade === 'none' || aiExtracted.detectedMaskGrade === 'cloth_surgical'),
        drySweeping: localExtracted.detectedHazards.drySweeping || aiExtracted.detectedHazards.drySweeping,
        indoorSmokeSource:
          localExtracted.detectedHazards.indoorSmokeSource || aiExtracted.detectedHazards.indoorSmokeSource,
        boardExamStudent:
          localExtracted.detectedHazards.boardExamStudent || aiExtracted.detectedHazards.boardExamStudent,
      }
    : localExtracted.detectedHazards;

  const extracted: ExtractedContext = aiExtracted
    ? {
        ...aiExtracted,
        detectedHazards: mergedHazards,
        hindiActionSummary:
          effectiveAqi <= 100
            ? getCleanAirHindiSummary()
            : aiExtracted.hindiActionSummary?.length > 0
            ? aiExtracted.hindiActionSummary
            : localExtracted.hindiActionSummary,
      }
    : localExtracted;

  const cpcb = getCpcbTier(effectiveAqi);
  const grap = getGrapInfo(effectiveAqi, input.regionGroup);

  const sim = compute24HourSimulation(
    basePm25,
    whatIf,
    mergedHazards,
    input.vulnerability,
    input.liveHourlyPm25
  );
  const safeguards = generateSafeguards(mergedHazards, whatIf, effectiveAqi);
  const routineSlots = generateRoutineSlots(effectiveAqi, input.vulnerability, mergedHazards);

  const reduction =
    sim.baselineDailyDoseUg > 0
      ? Math.max(0, Math.round(((sim.baselineDailyDoseUg - sim.optimizedDailyDoseUg) / sim.baselineDailyDoseUg) * 100))
      : 0;

  const monthlyDoseAvoidedMg = Math.max(
    0,
    Math.round((((sim.baselineDailyDoseUg - sim.optimizedDailyDoseUg) * 30) / 1000) * 10) / 10
  );

  let monthlyCost = 0;
  if (effectiveAqi > 100) {
    if (whatIf.maskGrade === 'certified_n95') monthlyCost += 250;
    if (whatIf.indoorControl === 'diy_box_hepa') monthlyCost += 300;
    if (whatIf.indoorControl === 'branded_hepa') monthlyCost += 900;
  }

  const whoLimitRatioBaseline = Math.round((sim.baselineDailyDoseUg / sim.whoSafeDailyDoseUg) * 10) / 10;
  const whoLimitRatioOptimized = Math.round((sim.optimizedDailyDoseUg / sim.whoSafeDailyDoseUg) * 10) / 10;

  return {
    inputs: input,
    effectiveAqi,
    basePm25,
    whoLimitRatioBaseline,
    whoLimitRatioOptimized,
    extracted,
    whatIf,
    grapStage: grap.stage,
    grapDetails: grap.details,
    cpcbTier: cpcb.tier,
    cpcbColorClass: cpcb.colorClass,
    baselineDailyDoseUg: sim.baselineDailyDoseUg,
    optimizedDailyDoseUg: sim.optimizedDailyDoseUg,
    doseReductionPercent: reduction,
    monthlyDoseAvoidedMg,
    monthlyCostInr: monthlyCost,
    hourlyCurve: sim.hourlyCurve,
    safeguards,
    routineSlots,
    telemetry: {
      modelUsed: telemetryOverride?.modelUsed ?? 'Local Deterministic Engine (Not Yet Audited)',
      latencyMs: telemetryOverride?.latencyMs ?? 1,
      cacheStatus: telemetryOverride?.cacheStatus ?? 'LOCAL',
      piiCounts: maskPii(input.routineText).counts,
    },
  };
}

export function formatWhatsAppCard(result: AnalysisResult, lang: 'en' | 'hi' = 'en'): string {
  if (lang === 'hi') {
    return formatHindiWhatsAppCard(result);
  }
  const cityLabel = result.inputs.cityName.trim() || 'My Home';
  return `🌿 *VAYUPLAN FAMILY ACTION CARD* 🌿
📍 *City:* ${cityLabel} | CPCB AQI: *${result.effectiveAqi}* (${result.cpcbTier})
🛡️ *CAQM Status:* ${result.grapStage}

📉 *Exposure Reduction:* *${result.doseReductionPercent}%* lower lung dose (~${result.monthlyDoseAvoidedMg} mg PM2.5 avoided/mo)!
💰 *Monthly Protection Cost:* ₹${result.monthlyCostInr}

⏰ *TODAY'S CRITICAL RULES:*
${
  result.effectiveAqi <= 100
    ? `1️⃣ *Ventilation:* Air quality is safe! Keep windows open for natural cross-ventilation.\n2️⃣ *Outdoors:* Normal walks and exercise are safe today.`
    : `1️⃣ *Ventilation:* Shut windows morning/night. Only air out between *1:00 PM – 5:00 PM*.\n2️⃣ *Cleaning:* NO dry sweeping! Wet mop only to prevent toxic dust suspension.\n3️⃣ *Masks:* Upgrade outdoor travel to BIS-certified *N95* respirators.`
}

_Generated securely via VayuPlan AI & Deterministic Engine._`;
}

export function formatTextExport(result: AnalysisResult): string {
  const cityLabel = result.inputs.cityName.trim() || 'Unspecified City';
  return `========================================
       VAYUPLAN 24-HOUR AIR ACTION REPORT
========================================
City: ${cityLabel}
CPCB AQI Level: ${result.effectiveAqi} (${result.cpcbTier}) | PM2.5: ${result.basePm25} µg/m³
Vulnerability Profile: ${result.inputs.vulnerability}
CAQM Rule: ${result.grapStage}
- ${result.grapDetails}

LUNG DOSE IMPACT:
- Baseline Daily Inhaled Dose: ${result.baselineDailyDoseUg.toLocaleString()} µg (~${result.whoLimitRatioBaseline}× WHO 24h limit)
- Optimized Plan Inhaled Dose: ${result.optimizedDailyDoseUg.toLocaleString()} µg (~${result.whoLimitRatioOptimized}× WHO 24h limit)
- Net Exposure Reduction: ${result.doseReductionPercent}%
- Estimated Monthly Protection Cost: ₹${result.monthlyCostInr}

TOP SAFEGUARD CORRECTIONS:
${result.safeguards.map((s, i) => `${i + 1}. [${s.severity.toUpperCase()}] ${s.title}\n   Action: ${s.correctedAction}`).join('\n\n')}

24-HOUR TIME-BLOCKED ROUTINE:
${result.routineSlots.map((r) => `[${r.timeWindow}] ${r.phaseName}\n- Action: ${r.safeAction}\n- Rationale: ${r.rationale}`).join('\n\n')}
========================================
Generated by VayuPlan Engine`;
}

export function formatHindiWhatsAppCard(result: AnalysisResult): string {
  const cityLabel = result.inputs.cityName.trim() || 'मेरा घर';
  const bullets = result.extracted.hindiActionSummary.map((b, i) => `${i + 1}️⃣ ${b}`).join('\n');
  return `🌿 *वायुप्लान परिवार एक्शन कार्ड* 🌿
📍 *शहर/क्षेत्र:* ${cityLabel} | CPCB AQI: *${result.effectiveAqi}* (${result.cpcbTier})
🛡️ *CAQM GRAP:* ${result.grapStage}

📉 *फेफड़ों के प्रदूषण में कमी:* *${result.doseReductionPercent}%* की सुरक्षा हासिल!
💰 *मासिक सुरक्षा लागत:* ₹${result.monthlyCostInr}

📝 *आज के मुख्य निर्देश:*
${bullets}

_VayuPlan AI & Deterministic Engine द्वारा सुरक्षित रूप से जनरेट किया गया।_`;
}

export function formatSpokenSummary(result: AnalysisResult, hasHindiVoice: boolean): string {
  if (hasHindiVoice) {
    return result.extracted.hindiActionSummary.join('. ');
  }
  const city = result.inputs.cityName.trim() || 'your area';
  if (result.effectiveAqi <= 100) {
    return `VayuPlan Update for ${city}. CPCB AQI is ${result.effectiveAqi}, which is in a safe range. Keep windows open for natural cross-ventilation and enjoy normal outdoor walks today.`;
  }
  return `VayuPlan Alert for ${city}. CPCB AQI is ${result.effectiveAqi}. Keep windows closed between 6 AM and 9 AM. Use wet mopping instead of dry sweeping. Wear a certified N95 mask outdoors.`;
}

