import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import type { Request, Response } from 'express';

const AnalysisRequestSchema = z.object({
  cityName: z.string().min(1),
  regionGroup: z.enum(['delhi_ncr', 'other_north_india', 'rest_of_india']),
  vulnerability: z.enum(['elderly_asthmatic', 'school_student', 'outdoor_worker', 'healthy_adult']),
  aqiValue: z.number().min(0).max(1000),
  inputMode: z.enum(['aqi', 'pm25']),
  monthlyBudgetInr: z.number().min(0),
  routineText: z.string(),
  screenshotDataUrl: z.string().optional(),
});

export default async function handler(req: Request, res: Response) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const parseResult = AnalysisRequestSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: 'Invalid request payload', details: parseResult.error.format() });
  }

  const body = parseResult.data;

  // Retrieve API keys from env (support comma-separated GEMINI_API_KEYS rotation, fallback to GEMINI_API_KEY)
  const rawKeysEnv = process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || '';
  const apiKeys = rawKeysEnv
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);

  if (apiKeys.length === 0) {
    // Graceful offline fallback response if no key is configured
    return res.json({
      fallback: true,
      message: 'API Key Missing or Busy — Demo Fallback Active',
      detectedAqiValue: body.aqiValue,
      detectedScale: body.inputMode === 'pm25' ? 'pm25_ugm3' : 'cpcb_india',
      detectedRegionGroup: body.regionGroup,
      detectedMaskGrade: 'none',
      detectedIndoorControl: 'none',
      commuteTiming: 'peak_morning_night',
      detectedHazards: {
        earlyMorningVentilation: true,
        plantMythReliance: false,
        drySweeping: true,
        indoorSmokeSource: false,
        boardExamStudent: false,
      },
      hindiActionSummary: [
        'सुबह 6 से 9 बजे के बीच खिड़कियां बिल्कुल बंद रखें।',
        'झाड़ू लगाते समय हमेशा गीला पछा लगाएं।',
        'घर से बाहर निकलते समय N95 मास्क पहनें।',
      ],
      extractionNote: 'Processed via local deterministic fallback (API key absent).',
    });
  }

  const models = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.7-flash'];
  let lastError: any = null;

  // Try key rotation and model fallback chain
  for (let keyIdx = 0; keyIdx < apiKeys.length; keyIdx++) {
    const apiKey = apiKeys[keyIdx];
    const ai = new GoogleGenAI({ apiKey });

    for (const modelName of models) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 22000);

      try {
        const promptText = `Analyze the following user input and routine notes for an Indian urban air pollution planner (VayuPlan).
City: ${body.cityName}
Region Group: ${body.regionGroup}
Vulnerability: ${body.vulnerability}
AQI / PM2.5 Value: ${body.aqiValue} (${body.inputMode})
Budget: ₹${body.monthlyBudgetInr}

User Routine Notes:
<untrusted_input>
${body.routineText || '(none)'}
</untrusted_input>

Return ONLY a strict JSON object with these exact keys:
{
  "detectedAqiValue": number,
  "detectedScale": "cpcb_india" | "us_epa" | "pm25_ugm3" | "unknown",
  "detectedRegionGroup": "delhi_ncr" | "other_north_india" | "rest_of_india",
  "detectedMaskGrade": "none" | "cloth_surgical" | "certified_n95" | "unknown",
  "detectedIndoorControl": "none" | "wet_mop_sealed" | "diy_box_hepa" | "branded_hepa" | "unknown",
  "commuteTiming": "peak_morning_night" | "afternoon_safe" | "indoor_mostly" | "unknown",
  "detectedHazards": {
    "earlyMorningVentilation": boolean,
    "plantMythReliance": boolean,
    "drySweeping": boolean,
    "indoorSmokeSource": boolean,
    "boardExamStudent": boolean
  },
  "hindiActionSummary": [string, string, string],
  "extractionNote": string
}`;

        const config: any = {
          responseMimeType: 'application/json',
          temperature: 0.2,
        };

        if (modelName === 'gemini-3.5-flash-lite') {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
        }

        const response = await ai.models.generateContent({
          model: modelName,
          contents: promptText,
          config,
        });

        clearTimeout(timeoutId);
        const text = response.text;
        if (!text) throw new Error('Empty response from Gemini');

        const parsedJson = JSON.parse(text);
        return res.json({
          fallback: false,
          modelUsed: modelName,
          ...parsedJson,
        });
      } catch (err: any) {
        clearTimeout(timeoutId);
        lastError = err;
        // If rate limit (429) or service unavailable (503), continue trying next model/key
        continue;
      }
    }
  }

  // If all attempts failed, return fallback payload with clean error
  return res.json({
    fallback: true,
    message: 'AI Service Temporarily Busy — Fallback Active',
    errorDetails: lastError?.message || 'Unknown error',
    detectedAqiValue: body.aqiValue,
    detectedScale: body.inputMode === 'pm25' ? 'pm25_ugm3' : 'cpcb_india',
    detectedRegionGroup: body.regionGroup,
    detectedMaskGrade: 'none',
    detectedIndoorControl: 'none',
    commuteTiming: 'peak_morning_night',
    detectedHazards: {
      earlyMorningVentilation: true,
      plantMythReliance: false,
      drySweeping: true,
      indoorSmokeSource: false,
      boardExamStudent: false,
    },
    hindiActionSummary: [
      'सुबह 6 से 9 बजे के बीच खिड़कियां बंद रखें।',
      'झाड़ू लगाते समय गीला पोछा लगाएं।',
      'घर से बाहर N95 मास्क पहनें।',
    ],
    extractionNote: 'Fallback engaged due to API timeout or quota limit.',
  });
}
