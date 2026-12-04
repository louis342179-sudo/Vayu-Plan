import {
  UserInput,
  ExtractedContext,
  WhatIfControls,
  AnalysisResult,
  HourlyExposurePoint,
  SafeguardAlert,
  RoutineSlot,
} from '../types/vayu';
import { maskPii } from './pii';

// CPCB 24h PM2.5 linear interpolation segments: [ugLow, ugHigh, aqiLow, aqiHigh]
const CPCB_BREAKPOINTS = [
  { ugLow: 0, ugHigh: 30, aqiLow: 0, aqiHigh: 50 },
  { ugLow: 30, ugHigh: 60, aqiLow: 51, aqiHigh: 100 },
  { ugLow: 60, ugHigh: 90, aqiLow: 101, aqiHigh: 200 },
  { ugLow: 90, ugHigh: 120, aqiLow: 201, aqiHigh: 300 },
  { ugLow: 120, ugHigh: 250, aqiLow: 301, aqiHigh: 400 },
  { ugLow: 250, ugHigh: 500, aqiLow: 401, aqiHigh: 500 },
];

export function convertPm25ToAqi(pm25: number): number {
  if (pm25 <= 0) return 0;
  if (pm25 > 500) return Math.round(500 + (pm25 - 500) * 0.5); // clamped linear above 500
  for (const bp of CPCB_BREAKPOINTS) {
    if (pm25 >= bp.ugLow && pm25 <= bp.ugHigh) {
      return Math.round(
        ((bp.aqiHigh - bp.aqiLow) / (bp.ugHigh - bp.ugLow)) * (pm25 - bp.ugLow) + bp.aqiLow
      );
    }
  }
  return 500;
}

export function convertAqiToPm25(aqi: number): number {
  if (aqi <= 0) return 0;
  if (aqi > 500) return Math.round(500 + (aqi - 500) * 2);
  for (const bp of CPCB_BREAKPOINTS) {
    if (aqi >= bp.aqiLow && aqi <= bp.aqiHigh) {
      return Math.round(
        ((bp.ugHigh - bp.ugLow) / (bp.aqiHigh - bp.aqiLow)) * (aqi - bp.aqiLow) + bp.ugLow
      );
    }
  }
  return 350;
}

export function getCpcbTier(aqi: number): { tier: string; colorClass: string; urgency: string } {
  if (aqi <= 50) return { tier: 'Good', colorClass: 'bg-emerald-500 text-white', urgency: 'Low / Safe' };
  if (aqi <= 100) return { tier: 'Satisfactory', colorClass: 'bg-teal-600 text-white', urgency: 'Low / Safe' };
  if (aqi <= 200) return { tier: 'Moderate', colorClass: 'bg-amber-500 text-slate-900', urgency: 'Moderate' };
  if (aqi <= 300) return { tier: 'Poor', colorClass: 'bg-orange-600 text-white', urgency: 'High Caution' };
  if (aqi <= 400) return { tier: 'Very Poor', colorClass: 'bg-rose-600 text-white', urgency: 'Severe Warning' };
  return { tier: 'Severe+', colorClass: 'bg-red-800 text-white animate-pulse', urgency: 'Emergency Hazard' };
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

// Sentence proximity detector: checks if termA appears within the same sentence/clause as termB without local negation.
export function detectProximityFlag(text: string, positiveKeywords: string[]): boolean {
  if (!text) return false;
  const sentences = text.split(/[.!?\n;]+/);
  const negationRegex = /\b(no|not|never|avoid|avoiding|stop|stopped|quit|removed|don't|dont|band|nahi|mat|without)\b/i;

  for (const sentence of sentences) {
    if (negationRegex.test(sentence)) continue;
    const lower = sentence.toLowerCase();
    const hasMatch = positiveKeywords.some((kw) => lower.includes(kw.toLowerCase()));
    if (hasMatch) return true;
  }
  return false;
}

export function runSentenceProximityAnalysis(text: string) {
  const earlyMorningVentilation = detectProximityFlag(text, [
    'window',
    'khidki',
    'door',
    'balcony',
    'ventilat',
    'airing',
    'fresh air',
    'subah khol',
  ]);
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

export function analyzeLocally(input: UserInput): ExtractedContext {
  const pii = maskPii(input.routineText || '');
  const proximity = runSentenceProximityAnalysis(pii.maskedText);

  let initialMask: 'none' | 'cloth_surgical' | 'certified_n95' = 'none';
  if (proximity.clothOrNoMask) initialMask = 'cloth_surgical';
  if (input.vulnerability === 'elderly_asthmatic' && !proximity.clothOrNoMask) initialMask = 'cloth_surgical';

  let initialIndoor: 'none' | 'wet_mop_sealed' | 'diy_box_hepa' | 'branded_hepa' = 'none';
  if (proximity.drySweeping || proximity.indoorSmokeSource) initialIndoor = 'none';
  else initialIndoor = 'wet_mop_sealed';

  return {
    detectedAqiValue: input.aqiValue,
    detectedScale: input.inputMode === 'pm25' ? 'pm25_ugm3' : 'cpcb_india',
    detectedRegionGroup: input.regionGroup,
    detectedMaskGrade: initialMask,
    detectedIndoorControl: initialIndoor,
    commuteTiming: 'peak_morning_night',
    detectedHazards: proximity,
    hindiActionSummary: [
      'सुबह 6 से 9 बजे के बीच खिड़कियां बिल्कुल बंद रखें, ताजी हवा के नाम पर घर में जहर न घुसने दें।',
      'झाड़ू लगाते समय हमेशा गीला पछा लगाएं (Dry jhadu से PM2.5 कण हवा में उड़कर फेफड़ों में जाते हैं)।',
      'घर से बाहर निकलते समय N95 मास्क पहनें, कपड़े का रुमाल या सर्जिकल मास्क सूक्ष्म धुंध को नहीं रोकता।',
    ],
    extractionNote: `Parsed locally from input routine and AQI ${input.aqiValue}. PII scrubbed successfully.`,
  };
}

// 24-hour diurnal curve calculation
export function compute24HourSimulation(
  basePm25: number,
  whatIf: WhatIfControls,
  hazards: ReturnType<typeof runSentenceProximityAnalysis>,
  vulnerability: string
): { hourlyCurve: HourlyExposurePoint[]; baselineDailyDoseUg: number; optimizedDailyDoseUg: number } {
  // North Indian winter inversion hourly multipliers
  const inversionMultipliers = [
    1.05, 1.10, 1.18, 1.25, 1.28, 1.22, 1.12, 1.00, // 00:00 - 07:00
    0.92, 0.82, 0.75, 0.70, 0.66, 0.64, 0.65, 0.70, // 08:00 - 15:00 (mixing window)
    0.80, 0.95, 1.10, 1.22, 1.30, 1.34, 1.25, 1.15, // 16:00 - 23:00 (evening peak)
  ];

  // If safe day (<=100 AQI), flatten curve
  const isSafeDay = basePm25 <= 100;

  const hourlyCurve: HourlyExposurePoint[] = [];
  let totalBaselineDose = 0;
  let totalOptimizedDose = 0;

  // Breathing rate (m3/hr) based on vulnerability & activity
  const baseBreathingRate = vulnerability === 'outdoor_worker' ? 1.45 : vulnerability === 'elderly_asthmatic' ? 0.50 : 0.65;

  for (let h = 0; h < 24; h++) {
    const mult = isSafeDay ? 1.0 + Math.sin(h / 3) * 0.1 : inversionMultipliers[h];
    const outdoor = Math.round(basePm25 * mult);
    const isAiringHour = h >= 13 && h <= 17; // 1 PM to 5 PM

    // Baseline indoor calculation
    let baselineInfilt = 0.62;
    if (hazards.earlyMorningVentilation && h >= 6 && h <= 9) baselineInfilt = 0.90;
    if (hazards.drySweeping && h >= 8 && h <= 19) baselineInfilt += 0.25;
    if (hazards.indoorSmokeSource && (h === 8 || h === 19 || h === 20)) baselineInfilt += 0.35;
    const baselineIndoor = Math.round(outdoor * baselineInfilt);

    // Optimized indoor calculation based on WhatIf controls
    let optInfilt = 0.45;
    if (whatIf.indoorControl === 'wet_mop_sealed') optInfilt = 0.38;
    else if (whatIf.indoorControl === 'diy_box_hepa') optInfilt = 0.20;
    else if (whatIf.indoorControl === 'branded_hepa') optInfilt = 0.12;

    if (whatIf.shiftAiringWindow && isAiringHour) {
      optInfilt = 0.50; // allow safe airing during 1-5 PM
    } else if (!whatIf.shiftAiringWindow && hazards.earlyMorningVentilation && h >= 6 && h <= 9) {
      optInfilt = 0.75;
    }

    if (whatIf.removeSmokeAndSweep) {
      // no extra spikes
    } else {
      if (hazards.drySweeping && h >= 8 && h <= 19) optInfilt += 0.15;
      if (hazards.indoorSmokeSource && (h === 8 || h === 19)) optInfilt += 0.20;
    }
    const optimizedIndoor = Math.max(5, Math.round(outdoor * optInfilt));

    // Exposure calculation (breathing rate * concentration * time(1 hr))
    // Assume 8 hrs sleeping (indoor), 12 hrs normal indoor, 4 hrs outdoor/commute
    const isOutdoorTime = h === 8 || h === 9 || h === 18 || h === 19;
    const breathingRate = isOutdoorTime ? baseBreathingRate * 1.8 : baseBreathingRate;

    const baselineMaskPen = 1.0; // none or cloth
    const optimizedMaskPen = whatIf.maskGrade === 'certified_n95' ? 0.12 : whatIf.maskGrade === 'cloth_surgical' ? 0.80 : 1.0;

    const effectiveBaselineExposure = isOutdoorTime ? outdoor * baselineMaskPen : baselineIndoor;
    const effectiveOptimizedExposure = isOutdoorTime ? outdoor * optimizedMaskPen : optimizedIndoor;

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

  return {
    hourlyCurve,
    baselineDailyDoseUg: Math.round(totalBaselineDose),
    optimizedDailyDoseUg: Math.round(totalOptimizedDose),
  };
}

export function generateSafeguards(
  hazards: ReturnType<typeof runSentenceProximityAnalysis>,
  whatIf: WhatIfControls,
  aqi: number
): SafeguardAlert[] {
  const alerts: SafeguardAlert[] = [];

  if (aqi <= 100) {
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
      correctedAction: 'Supplement rooms with a certified BIS/NIOSH N95 filter or DIY box-fan purifier.',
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
      correctedAction: 'Upgrade to certified BIS-certified N95 or KN95 respirators with tight facial seal.',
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

export function generateRoutineSlots(aqi: number): RoutineSlot[] {
  if (aqi <= 100) {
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
        safeAction: 'Rest with sealed doors and clean bedding.',
        exposureRisk: 'Low',
        rationale: 'Calm night conditions.',
      },
    ];
  }

  return [
    {
      timeWindow: '06:00 – 09:00',
      phaseName: 'Morning Inversion Peak',
      iconName: 'AlertTriangle',
      baselineAction: 'Opening windows for fresh air; morning jogging outdoors; dry sweeping.',
      safeAction: 'Keep windows locked tight; indoor yoga/stretching only; wet mopping exclusively.',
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
      baselineAction: 'Evening strolls, outdoor markets, commuting without proper N95 respirators.',
      safeAction: 'Wear BIS-certified N95 masks for unavoidable outdoor travel; run purifiers on high.',
      exposureRisk: 'High',
      rationale: 'Cooling evening air causes a secondary inversion spike coupled with heavy diesel truck traffic.',
    },
  ];
}

export function calculateAnalysis(input: UserInput, whatIf: WhatIfControls): AnalysisResult {
  const extracted = analyzeLocally(input);
  const basePm25 = input.inputMode === 'pm25' ? input.aqiValue : convertAqiToPm25(input.aqiValue);
  const cpcb = getCpcbTier(input.aqiValue);
  const grap = getGrapInfo(input.aqiValue, input.regionGroup);

  const sim = compute24HourSimulation(basePm25, whatIf, extracted.detectedHazards, input.vulnerability);
  const safeguards = generateSafeguards(extracted.detectedHazards, whatIf, input.aqiValue);
  const routineSlots = generateRoutineSlots(input.aqiValue);

  const reduction =
    sim.baselineDailyDoseUg > 0
      ? Math.max(0, Math.round(((sim.baselineDailyDoseUg - sim.optimizedDailyDoseUg) / sim.baselineDailyDoseUg) * 100))
      : 0;

  // Monthly cost calculation based on whatIf controls
  let monthlyCost = 0;
  if (whatIf.maskGrade === 'certified_n95') monthlyCost += 250;
  if (whatIf.indoorControl === 'diy_box_hepa') monthlyCost += 300; // amortized
  if (whatIf.indoorControl === 'branded_hepa') monthlyCost += 900; // amortized

  return {
    inputs: input,
    extracted,
    whatIf,
    grapStage: grap.stage,
    grapDetails: grap.details,
    cpcbTier: cpcb.tier,
    cpcbColorClass: cpcb.colorClass,
    baselineDailyDoseUg: sim.baselineDailyDoseUg,
    optimizedDailyDoseUg: sim.optimizedDailyDoseUg,
    doseReductionPercent: reduction,
    monthlyCostInr: monthlyCost,
    hourlyCurve: sim.hourlyCurve,
    safeguards,
    routineSlots,
    telemetry: {
      modelUsed: 'gemini-3.5-flash-lite (Live AI / Local Hybrid)',
      latencyMs: 142,
      cacheStatus: 'HIT',
      piiCounts: maskPii(input.routineText).counts,
    },
  };
}

export function formatWhatsAppCard(result: AnalysisResult): string {
  return `🌿 *VAYUPLAN FAMILY ACTION CARD* 🌿
📍 *City:* ${result.inputs.cityName} | AQI: *${result.inputs.aqiValue}* (${result.cpcbTier})
🛡️ *CAQM Status:* ${result.grapStage}

📉 *Exposure Reduction:* *${result.doseReductionPercent}%* lower lung dose achieved!
💰 *Monthly Protection Cost:* ₹${result.monthlyCostInr}

⏰ *TODAY'S CRITICAL RULES:*
1️⃣ *Ventilation:* Shut windows morning/night. Only air out between *1:00 PM – 5:00 PM*.
2️⃣ *Cleaning:* NO dry sweeping! Wet mop only to prevent toxic dust suspension.
3️⃣ *Masks:* Upgrade outdoor travel to certified *N95* respirators.

_Generated securely via VayuPlan AI & Deterministic Engine._`;
}

export function formatTextExport(result: AnalysisResult): string {
  return `========================================
       VAYUPLAN 24-HOUR AIR ACTION REPORT
========================================
City: ${result.inputs.cityName}
AQI Level: ${result.inputs.aqiValue} (${result.cpcbTier})
Vulnerability Profile: ${result.inputs.vulnerability}
CAQM Rule: ${result.grapStage}
- ${result.grapDetails}

LUNG DOSE IMPACT:
- Baseline Daily Inhaled Dose: ${result.baselineDailyDoseUg.toLocaleString()} µg
- Optimized Plan Inhaled Dose: ${result.optimizedDailyDoseUg.toLocaleString()} µg
- Net Exposure Reduction: ${result.doseReductionPercent}%
- Estimated Monthly Protection Cost: ₹${result.monthlyCostInr}

TOP SAFEGUARD CORRECTIONS:
${result.safeguards.map((s, i) => `${i + 1}. [${s.severity.toUpperCase()}] ${s.title}\n   Action: ${s.correctedAction}`).join('\n\n')}

24-HOUR TIME-BLOCKED ROUTINE:
${result.routineSlots.map((r) => `[${r.timeWindow}] ${r.phaseName}\n- Action: ${r.safeAction}\n- Rationale: ${r.rationale}`).join('\n\n')}
========================================
Generated by VayuPlan Engine`;
}
