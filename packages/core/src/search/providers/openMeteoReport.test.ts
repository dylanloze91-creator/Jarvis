import { describe, expect, it, vi } from 'vitest';
import { weatherWhen } from '../../agent/webIntents.js';
import { fetchWeatherReport, sayWeather, type WeatherReport } from './openMeteoReport.js';

/** Jeudi 24 décembre 2026, 10 h 15 : 14 jours, 24 heures par jour, chiffres inventés. */
const NOW = new Date(2026, 11, 24, 10, 15);
const DATES = Array.from({ length: 14 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 11, 24 + index));
  return date.toISOString().slice(0, 10);
});
const BODY = {
  current: { time: '2026-12-24T10:15', temperature_2m: 5.6, apparent_temperature: 2.4, weather_code: 3, wind_speed_10m: 12.2 },
  daily: {
    time: DATES,
    weather_code: DATES.map((_, day) => (day === 1 ? 63 : 3)),
    temperature_2m_max: DATES.map((_, day) => 8 + day),
    temperature_2m_min: DATES.map((_, day) => 1 + day),
    precipitation_probability_max: DATES.map((_, day) => (day === 1 ? 80 : 10)),
    wind_speed_10m_max: DATES.map(() => 20),
  },
  hourly: {
    time: DATES.flatMap((date) => Array.from({ length: 24 }, (_, hour) => `${date}T${String(hour).padStart(2, '0')}:00`)),
    temperature_2m: DATES.flatMap(() => Array.from({ length: 24 }, (_, hour) => hour / 2)),
    weather_code: DATES.flatMap(() => Array.from({ length: 24 }, (_, hour) => (hour >= 18 ? 61 : 2))),
    precipitation_probability: DATES.flatMap(() => Array.from({ length: 24 }, (_, hour) => (hour >= 18 ? 70 : 5))),
    wind_speed_10m: DATES.flatMap(() => Array.from({ length: 24 }, () => 9)),
  },
};
const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const report = (): Promise<WeatherReport> => fetchWeatherReport({ latitude: 1, longitude: 2 }, { fetchImpl: answer(BODY) });
const say = async (text: string): Promise<string | null> => sayWeather(await report(), 'Lyon', weatherWhen(text, NOW));

describe('le relevé Open-Meteo', () => {
  it('maintenant, puis aujourd’hui', async () => {
    expect(await say('quel temps fait-il ?')).toBe(
      'Météo : Lyon (Open-Meteo, relevé de 10 h 15).\nMaintenant : 6 °C (ressenti 2 °C), ciel couvert, vent 12 km/h.\nAujourd’hui : 1 à 8 °C, ciel couvert, risque de pluie 10 %, vent jusqu’à 20 km/h.',
    );
  });

  it('un jour, un week-end, un moment du jour', async () => {
    expect(await say('il pleut demain ?')).toContain('Demain (vendredi 25 décembre) : 2 à 9 °C, pluie modérée, risque de pluie 80 %');
    expect(await say('il pleut demain ?')).not.toContain('Maintenant');
    const weekend = await say('ce week-end');
    expect(weekend).toContain('Samedi 26 décembre : ');
    expect(weekend).toContain('Dimanche 27 décembre : ');
    expect(await say('ce soir')).toContain('Ce soir : 9 à 12 °C, pluie faible, risque de pluie 70 %');
    expect(await say('demain matin')).toContain('Demain matin (vendredi 25 décembre) : 3 à 6 °C');
    // « Cette nuit » : de 22 h à 6 h le lendemain.
    expect(await say('cette nuit')).toContain('Cette nuit : 0 à 12 °C');
    // « Ce matin » dit à 10 h 15 : ce qui reste de la matinée.
    expect(await say('ce matin')).toContain('Ce matin : 5 à 6 °C');
    expect(await say('dans trois jours')).toContain('Dimanche 27 décembre');
  });

  it('jamais un relevé sans mesure', async () => {
    await expect(fetchWeatherReport({ latitude: 1, longitude: 2 }, { fetchImpl: answer({}) })).rejects.toThrow('sans mesure');
    await expect(fetchWeatherReport({ latitude: 1, longitude: 2 }, { fetchImpl: answer({}, 503) })).rejects.toThrow('503');
    expect(sayWeather(await report(), 'Lyon', { days: [], now: false })).toBeNull();
  });
});
