export type RegionGroup = 'delhi_ncr' | 'other_north_india' | 'rest_of_india';

export type ScaleType = 'cpcb_india' | 'us_epa' | 'pm25_ugm3' | 'unknown';

export type MaskGrade = 'none' | 'cloth_surgical' | 'certified_n95' | 'unknown';

export type IndoorControl = 'none' | 'wet_mop_sealed' | 'diy_box_hepa' | 'branded_hepa' | 'unknown';

export type CommuteTiming = 'peak_morning_night' | 'afternoon_safe' | 'indoor_mostly' | 'unknown';

export interface UserInput {
  presetId?: string;
  cityName: string;
  regionGroup: RegionGroup;
  vulnerability: 'elderly_asthmatic' | 'school_student' | 'outdoor_worker' | 'healthy_adult';
  aqiValue: number;
  inputMode: 'aqi' | 'pm25';
  monthlyBudgetInr: number;
  routineText: string;
  screenshotDataUrl?: string;
  liveHourlyPm25?: number[];
  liveSourceLabel?: string;
}

export interface DetectedHazards {
  earlyMorningVentilation: boolean;
  plantMythReliance: boolean;
  clothOrNoMask: boolean;
  drySweeping: boolean;
  indoorSmokeSource: boolean;
  boardExamStudent: boolean;
}

export interface ExtractedContext {
  detectedAqiValue: number;
  detectedScale: ScaleType;
  detectedRegionGroup: RegionGroup;
  detectedMaskGrade: MaskGrade;
  detectedIndoorControl: IndoorControl;
  commuteTiming: CommuteTiming;
  detectedHazards: DetectedHazards;
  hindiActionSummary: string[];
  extractionNote: string;
  fallbackUsed?: boolean;
  modelUsed?: string;
}

export interface WhatIfControls {
  shiftAiringWindow: boolean;
  maskGrade: MaskGrade;
  indoorControl: IndoorControl;
  removeSmokeAndSweep: boolean;
}

export interface HourlyExposurePoint {
  hour: number;
  label: string;
  outdoorPm25: number;
  baselineIndoorPm25: number;
  optimizedIndoorPm25: number;
  baselineDoseUg: number;
  optimizedDoseUg: number;
  isSafeAiringWindow: boolean;
}

export interface SafeguardAlert {
  id: string;
  title: string;
  description: string;
  severity: 'high' | 'medium' | 'info';
  category: 'ventilation' | 'masking' | 'indoor_cleaning' | 'timing' | 'policy';
  correctedAction: string;
  costInr: number;
}

export interface RoutineSlot {
  timeWindow: string;
  phaseName: string;
  iconName: string;
  baselineAction: string;
  safeAction: string;
  exposureRisk: 'High' | 'Moderate' | 'Low';
  rationale: string;
}

export interface TelemetryInfo {
  modelUsed: string;
  latencyMs: number;
  cacheStatus: 'LOCAL' | 'HIT' | 'MISS' | 'FALLBACK';
  piiCounts: { phones: number; ids: number; emails: number; total: number };
}

export interface SavedHouseholdProfile {
  id: string;
  name: string;
  input: UserInput;
}

export interface AnalysisResult {
  inputs: UserInput;
  effectiveAqi: number;
  basePm25: number;
  whoLimitRatioBaseline: number;
  whoLimitRatioOptimized: number;
  extracted: ExtractedContext;
  whatIf: WhatIfControls;
  grapStage: string;
  grapDetails: string;
  cpcbTier: string;
  cpcbColorClass: string;
  baselineDailyDoseUg: number;
  optimizedDailyDoseUg: number;
  doseReductionPercent: number;
  monthlyDoseAvoidedMg: number;
  monthlyCostInr: number;
  hourlyCurve: HourlyExposurePoint[];
  safeguards: SafeguardAlert[];
  routineSlots: RoutineSlot[];
  telemetry: TelemetryInfo;
}
