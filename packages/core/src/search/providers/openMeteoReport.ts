import type { WeatherPart, WeatherWhen } from '../../agent/webIntents.js';
import { fetchSearchText } from '../http.js';
import { SearchProviderError } from '../types.js';
import { describeWeatherCode } from './openMeteo.js';

/**
 * Le relevé Open-Meteo de l'outil `meteo_lire` (outils manquants, lot 3a, 24 décembre 2026) :
 * gratuit, sans clé. Quatorze jours, et heure par heure pour « ce soir » ou « demain matin ».
 */
export interface WeatherReport {
  /** Heure du lieu, « 2026-12-24T10:15 ». */
  time?: string;
  now?: { temperature?: number; feels?: number; code?: number; wind?: number };
  days: { date: string; min?: number; max?: number; code?: number; rain?: number; wind?: number }[];
  hours: { time: string; temperature?: number; code?: number; rain?: number; wind?: number }[];
}

interface ForecastResponse {
  current?: { time?: string; temperature_2m?: number; apparent_temperature?: number; weather_code?: number; wind_speed_10m?: number };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
    wind_speed_10m_max?: number[];
  };
  hourly?: { time?: string[]; temperature_2m?: number[]; weather_code?: number[]; precipitation_probability?: number[]; wind_speed_10m?: number[] };
}

export async function fetchWeatherReport(
  place: { latitude: number; longitude: number },
  options: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {},
): Promise<WeatherReport> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  const params: Record<string, string> = {
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
    hourly: 'temperature_2m,weather_code,precipitation_probability,wind_speed_10m',
    timezone: 'auto',
    forecast_days: '14',
  };
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const reply = await fetchSearchText(url.toString(), 'Open-Meteo', { ...options, headers: { accept: 'application/json' } });
  if (reply.status !== 200) throw new SearchProviderError(`Open-Meteo : prévisions HTTP ${reply.status}.`, reply.status);
  const data = JSON.parse(reply.text) as ForecastResponse;
  const { current, daily, hourly } = data;
  const report: WeatherReport = {
    ...(current?.time ? { time: current.time } : {}),
    ...(current
      ? { now: { temperature: current.temperature_2m, feels: current.apparent_temperature, code: current.weather_code, wind: current.wind_speed_10m } }
      : {}),
    days: (daily?.time ?? []).map((date, index) => ({
      date,
      min: daily?.temperature_2m_min?.[index],
      max: daily?.temperature_2m_max?.[index],
      code: daily?.weather_code?.[index],
      rain: daily?.precipitation_probability_max?.[index],
      wind: daily?.wind_speed_10m_max?.[index],
    })),
    hours: (hourly?.time ?? []).map((time, index) => ({
      time,
      temperature: hourly?.temperature_2m?.[index],
      code: hourly?.weather_code?.[index],
      rain: hourly?.precipitation_probability?.[index],
      wind: hourly?.wind_speed_10m?.[index],
    })),
  };
  // Une réponse sans mesure n'est pas un relevé : jamais « ? °C » dit comme une météo.
  if (report.now?.temperature === undefined && !report.days.some((day) => day.max !== undefined)) {
    throw new SearchProviderError('Open-Meteo : réponse sans mesure.');
  }
  return report;
}

const DAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Heures de chaque moment, `nuit` : de 22 h à 6 h le lendemain. */
const PART_HOURS: Record<WeatherPart, [number, number]> = { matin: [6, 12], 'apres-midi': [12, 18], soir: [18, 24], nuit: [22, 30] };

function dayName(date: string, index: number, part?: WeatherPart): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const weekday = DAY_NAMES[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]!;
  const full = `${weekday} ${day === 1 ? '1er' : day} ${MONTH_NAMES[month - 1]}`;
  if (index === 0) return { matin: 'Ce matin', 'apres-midi': 'Cet après-midi', soir: 'Ce soir', nuit: 'Cette nuit', '': 'Aujourd’hui' }[part ?? ''];
  const when = { matin: ' matin', 'apres-midi': ' après-midi', soir: ' soir', nuit: ' dans la nuit', '': '' }[part ?? ''];
  return index === 1 ? `Demain${when} (${full})` : `${weekday.charAt(0).toUpperCase()}${full.slice(1)}${when ? `,${when}` : ''}`;
}

const known = (values: readonly (number | undefined)[]): number[] => values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
const round = (value: number): string => String(Math.round(value));

function facts(items: readonly { min?: number; max?: number; code?: number; rain?: number; wind?: number }[]): string | null {
  const low = known(items.map((item) => item.min));
  const high = known(items.map((item) => item.max));
  if (!low.length || !high.length) return null;
  const [min, max] = [round(Math.min(...low)), round(Math.max(...high))];
  // Les codes du temps vont du plus calme au plus fort : le plus fort de la période est dit.
  const codes = known(items.map((item) => item.code));
  const rain = known(items.map((item) => item.rain));
  const wind = known(items.map((item) => item.wind));
  return [
    min === max ? `${max} °C` : `${min} à ${max} °C`,
    ...(codes.length ? [describeWeatherCode(Math.max(...codes))] : []),
    ...(rain.length ? [`risque de pluie ${round(Math.max(...rain))} %`] : []),
    ...(wind.length ? [`vent jusqu’à ${round(Math.max(...wind))} km/h`] : []),
  ].join(', ');
}

function daySentence(report: WeatherReport, index: number, part?: WeatherPart): string | null {
  const day = report.days[index];
  if (!day) return null;
  if (part) {
    const [from, to] = PART_HOURS[part];
    // L'heure du relevé : « ce matin » demandé à onze heures ne parle plus de six heures.
    const start = report.hours.findIndex((hour) => hour.time === `${day.date}T00:00`);
    const hours = start < 0 ? [] : report.hours.slice(start + from, start + to);
    const ahead = index === 0 && report.time ? hours.filter((hour) => hour.time.slice(0, 13) >= report.time!.slice(0, 13)) : hours;
    const said = facts((ahead.length ? ahead : hours).map((hour) => ({ ...hour, min: hour.temperature, max: hour.temperature })));
    if (said) return `${dayName(day.date, index, part)} : ${said}.`;
  }
  const said = facts([day]);
  return said ? `${dayName(day.date, index)} : ${said}.` : null;
}

/** Le relevé en phrases, pour le modèle comme pour l'écran. `null` : rien pour ces jours-là. */
export function sayWeather(report: WeatherReport, place: string, when: WeatherWhen): string | null {
  const lines: string[] = [];
  const { now } = report;
  if (when.now && now?.temperature !== undefined) {
    const feels = now.feels !== undefined && Math.round(now.feels) !== Math.round(now.temperature) ? ` (ressenti ${round(now.feels)} °C)` : '';
    const wind = now.wind !== undefined ? `, vent ${round(now.wind)} km/h` : '';
    lines.push(`Maintenant : ${round(now.temperature)} °C${feels}, ${describeWeatherCode(now.code)}${wind}.`);
  }
  for (const index of when.days) {
    const sentence = daySentence(report, index, when.part);
    if (sentence) lines.push(sentence);
  }
  if (!lines.length) return null;
  const clock = /T(\d\d):(\d\d)/u.exec(report.time ?? '');
  const read = clock ? `, relevé de ${Number(clock[1])} h${clock[2] === '00' ? '' : ` ${clock[2]}`}` : '';
  return `Météo : ${place} (Open-Meteo${read}).\n${lines.join('\n')}`;
}
