# VayuPlan — 24-Hour Urban Air-Pollution Action Planner & Exposure Simulator

VayuPlan is a production-grade web application built for navigating severe North Indian winter air pollution. It transforms raw CPCB AQI numbers or weather app screenshots into time-blocked daily routines, low-cost indoor/commute protections, and live lung-dose calculations.

---

## 1. Problem Alignment
North Indian winter smog (Delhi-NCR) creates extreme decision fatigue around ventilation timing, mask efficacy, and household habits. VayuPlan addresses:
- **US EPA vs CPCB Confusion:** Clarifies official Indian particulate breakpoints.
- **Diurnal Inversion Peaks:** Identifies hazardous 9 AM and 10 PM inversion surges vs the 1 PM – 5 PM solar mixing clean airing window.
- **Regional CAQM GRAP Rules:** Applies Revised Sept 2026 CAQM restrictions when in Delhi-NCR.
- **Low-Cost Bharat Budgeting:** Focuses on ₹0–₹1,800 practical interventions (weather stripping, wet mopping, BIS N95 masks, DIY box-fan HEPA filters).

## 2. Google AI & Cloud Services Used
- **Model:** `gemini-3.5-flash-lite` with `ThinkingLevel.MINIMAL` as primary extractor, backed by `gemini-3.8-flash` and `gemini-3.7-flash` fallback chain.
- **Serverless API:** Self-contained Vercel serverless function (`api/analyze.ts`) with comma-separated `GEMINI_API_KEYS` rotation and strict Zod validation.
- **Hybrid AI Split:** Gemini extracts unstructured Hinglish routine notes and cropped screenshots into strict JSON; 100% of CPCB math, CAQM GRAP rules, sentence-proximity hazard detection, and 24-hour lung-dose curve math run deterministically in TypeScript (`src/logic/engine.ts`).

## 3. Architecture & Code Quality
Modular clean structure separating logic, API handlers, UI zones, and types:
- `api/analyze.ts`: Vercel serverless handler with zero `../src/` cross-imports.
- `src/logic/engine.ts`: Pure deterministic engine.
- `src/logic/pii.ts`: Local PII scrubber.
- `src/components/`: 3-Zone Workspace (`ZoneInput`, `ZoneSimulator`, `ZoneActionPlan`, `Navbar`, `ErrorBoundary`).

## 4. Security & Privacy
- **Browser-First PII Masking:** Scrubs Indian Phone numbers first, Aadhaar-like 12-digit numbers second, and emails third before any text leaves the client.
- **Prompt-Injection Defense:** User text is wrapped in `<untrusted_input>` delimiters in the API prompt.
- **Zero Login Wall:** Opens straight into Incognito HTTP 200 with instant preset simulations.

## 5. Efficiency & Caching
- **Single-Call Fast Hybrid Pipeline:** 2–5s round trip with a 20s `Promise.race` server timeout, 20s client `AbortController`, and multi-key pool rotation.
- **Dual-Layer Caching:** Client-side SHA-256 `sessionStorage` cache plus bounded 100-entry 60s server memory cache (`Cache-Control: private, no-store`).
- **Client-Side Live Recalc:** What-If controls update the 24-hour SVG curve in 1ms without re-calling Gemini.
- **Lightweight Bundle:** Clean production bundle under 10 MB.

## 6. Testing
- **Vitest Suite (`npm test`):** Covers CPCB breakpoint accuracy, PII masking precedence, sentence-proximity negation handling, CAQM regional isolation, and DOM interaction tests (`@testing-library/react`).

## 7. Accessibility & Bharat Empathy
- **320px Mobile Safety:** 3-Zone layout with `tabular-nums` and `whitespace-nowrap` safe KPI blocks.
- **1-Click Hindi Action Card:** Devanagari summary with zero-KB browser speech synthesis (`window.speechSynthesis` in `hi-IN`).
- **Dual Export:** WhatsApp Family Card copy and `.txt` / print export.

## 8. Vercel Deployment
Configured with `vercel.json` (SPA rewrites excluding `/api/*`, 30s max duration, and robust security headers). Set `GEMINI_API_KEYS` (comma-separated) or `GEMINI_API_KEY` in Vercel project settings.
