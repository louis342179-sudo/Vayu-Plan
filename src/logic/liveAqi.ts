import { RegionGroup } from '../types/vayu';
import { convertPm25ToAqi } from './engine';

export interface LiveCityResult {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export interface LiveAirQualityResult {
  pm25: number;
  cpcbAqi: number;
  usAqi: number;
  hourlyPm25: number[];
  regionGroup: RegionGroup;
  fetchedAt: string;
}

const REQUEST_TIMEOUT_MS = 6000;

export function detectRegionGroupFromCoords(lat: number, lon: number): RegionGroup {
  if (lat >= 28.05 && lat <= 29.05 && lon >= 76.65 && lon <= 77.8) {
    return 'delhi_ncr';
  }
  if (lat >= 24.5 && lat <= 34.0 && lon >= 72.5 && lon <= 88.5) {
    return 'other_north_india';
  }
  return 'rest_of_india';
}

async function fetchJsonWithTimeout(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveCitySearch(query: string): Promise<LiveCityResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=5&language=en&format=json`;

  const data = await fetchJsonWithTimeout(url);
  if (!data || !Array.isArray(data.results)) {
    return [];
  }

  return data.results
    .filter(
      (item: any) =>
        typeof item?.name === 'string' &&
        typeof item?.latitude === 'number' &&
        typeof item?.longitude === 'number'
    )
    .map((item: any) => ({
      id: Number(item.id) || Math.round(item.latitude * 1000 + item.longitude),
      name: item.name,
      admin1: typeof item.admin1 === 'string' ? item.admin1 : undefined,
      country: typeof item.country === 'string' ? item.country : undefined,
      latitude: item.latitude,
      longitude: item.longitude,
    }));
}

export async function fetchLiveAirQuality(lat: number, lon: number): Promise<LiveAirQualityResult> {
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(
    String(lat)
  )}&longitude=${encodeURIComponent(
    String(lon)
  )}&current=pm2_5,us_aqi&hourly=pm2_5&timezone=auto&forecast_days=1`;

  const data = await fetchJsonWithTimeout(url);

  if (
    data?.current?.pm2_5 === null ||
    data?.current?.pm2_5 === undefined ||
    !Number.isFinite(Number(data.current.pm2_5))
  ) {
    throw new Error('Live station PM2.5 unavailable');
  }

  const rawPm25 = Number(data.current.pm2_5);
  const pm25 = Number.isFinite(rawPm25) && rawPm25 >= 0 ? Math.round(rawPm25 * 10) / 10 : 0;

  const rawUsAqi = Number(data?.current?.us_aqi);
  const usAqi = Number.isFinite(rawUsAqi) && rawUsAqi >= 0 ? Math.round(rawUsAqi) : 0;

  const rawHourly: unknown[] = Array.isArray(data?.hourly?.pm2_5) ? data.hourly.pm2_5 : [];
  const hourlyPm25: number[] = Array.from({ length: 24 }, (_, idx) => {
    const val = Number(rawHourly[idx]);
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 10) / 10 : pm25;
  });

  return {
    pm25,
    cpcbAqi: convertPm25ToAqi(pm25),
    usAqi,
    hourlyPm25,
    regionGroup: detectRegionGroupFromCoords(lat, lon),
    fetchedAt: new Date().toISOString(),
  };
}
