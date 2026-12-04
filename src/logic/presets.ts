import { UserInput } from '../types/vayu';

export interface PresetItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  input: UserInput;
}

export const PRESETS: PresetItem[] = [
  {
    id: 'dwarka_severe_420',
    title: 'Delhi Dwarka (Severe AQI 420)',
    subtitle: 'Family with Asthmatic Elder & Class 8 Student',
    badge: 'Emergency Peak',
    input: {
      presetId: 'dwarka_severe_420',
      cityName: 'New Delhi (Dwarka Sec-12)',
      regionGroup: 'delhi_ncr',
      vulnerability: 'elderly_asthmatic',
      aqiValue: 420,
      inputMode: 'aqi',
      monthlyBudgetInr: 1500,
      routineText: 'Wake up at 6 AM, open balcony doors for fresh air until 8 AM. Maid does dry jhadu sweeping across rooms. We have 4 snake plants in the living room thinking they clean smog. Kids leave for school at 7:30 AM wearing surgical masks. Cook makes tadka with closed kitchen windows.',
      screenshotDataUrl: '',
    },
  },
  {
    id: 'noida_rider_365',
    title: 'Noida Sector 62 Commuter (AQI 365)',
    subtitle: 'Two-Wheeler Rider in Hinglish Routine',
    badge: 'High Exposure',
    input: {
      presetId: 'noida_rider_365',
      cityName: 'Noida (Sec 62)',
      regionGroup: 'delhi_ncr',
      vulnerability: 'outdoor_worker',
      aqiValue: 365,
      inputMode: 'aqi',
      monthlyBudgetInr: 500,
      routineText: 'Subah 8:30 baje bike se office nikalte hain. Muh pe cotton ka rumaal bandhte hain bas. PG room me rat ko mosquito coil jalate hain aur unvented kitchen me cooking hoti hai. Sham ko 9 baje wapas ride karke aate hain.',
      screenshotDataUrl: '',
    },
  },
  {
    id: 'bengaluru_safe_68',
    title: 'Bengaluru / Post-Rain Delhi (AQI 68)',
    subtitle: 'Healthy Adult in Satisfactory Air',
    badge: 'Safe Negative Control',
    input: {
      presetId: 'bengaluru_safe_68',
      cityName: 'Bengaluru (Indiranagar)',
      regionGroup: 'rest_of_india',
      vulnerability: 'healthy_adult',
      aqiValue: 68,
      inputMode: 'aqi',
      monthlyBudgetInr: 0,
      routineText: 'Normal morning jog at 6:30 AM in the park. Windows open all day for ventilation. Regular cleaning with wet mop. No air purifiers needed.',
      screenshotDataUrl: '',
    },
  },
];
