import { describe, expect, it } from 'vitest';
import { toPhrase } from './phrase.js';
import { findWhen, readDuration, sayClock, sayDuration, sayMoment } from './temps.js';

/** Mercredi 23 décembre 2026, 14 h. */
const NOW = new Date(2026, 11, 23, 14, 0, 0);
const MIN = 60_000;
function when(text: string, bare: 'duree' | 'heure' | 'aucun' = 'aucun') {
  return findWhen(toPhrase(text).plain, NOW, { bare });
}
function at(day: number, hour: number, minute = 0, month = 11, year = 2026): number {
  return new Date(year, month, day, hour, minute).getTime();
}

describe('durées dites', () => {
  const cases: Array<[string, number]> = [
    ['10 minutes', 10 * MIN],
    ['dix minute', 10 * MIN],
    ['une heure', 60 * MIN],
    ['1 heure 30', 90 * MIN],
    ['1h30', 90 * MIN],
    ['une heure et demie', 90 * MIN],
    ['une demi heure', 30 * MIN],
    ['un quart d heure', 15 * MIN],
    ['trois quarts d heure', 45 * MIN],
    ['deux minutes trente', 150_000],
    ['45 secondes', 45_000],
    ['vingt cinq minutes', 25 * MIN],
    ['2 heures', 120 * MIN],
  ];
  it.each(cases)('%s', (text, ms) => {
    expect(readDuration(text)).toBe(ms);
  });
  it('ce qui n’est pas une durée', () => {
    expect(readDuration('le garage')).toBeNull();
    expect(readDuration('')).toBeNull();
  });
  it('se redit simplement', () => {
    expect(sayDuration(10 * MIN)).toBe('10 minutes');
    expect(sayDuration(60 * MIN)).toBe('1 heure');
    expect(sayDuration(90 * MIN)).toBe('1 heure 30');
    expect(sayDuration(45_000)).toBe('45 secondes');
    expect(sayDuration(MIN)).toBe('1 minute');
  });
});

describe('moments dits', () => {
  it('une durée demande « dans », sauf pour un minuteur', () => {
    expect(when('dans une heure')?.at.getTime()).toBe(at(23, 15));
    expect(when('dans 20 minutes')).toMatchObject({ kind: 'duree', durationMs: 20 * MIN });
    expect(when('10 minutes')).toBeNull();
    expect(when('10 minutes', 'duree')?.at.getTime()).toBe(at(23, 14, 10));
    expect(when('dans deux jours')?.at.getDate()).toBe(25);
  });

  it('une heure demande « à », sauf pour un réveil ; passée, c’est demain', () => {
    expect(when('à 18h30')?.at.getTime()).toBe(at(23, 18, 30));
    expect(when('a 8 heures')?.at.getTime()).toBe(at(24, 8));
    expect(when('7 h')).toBeNull();
    expect(when('7 h', 'heure')?.at.getTime()).toBe(at(24, 7));
    expect(when('à midi')?.at.getTime()).toBe(at(24, 12));
    expect(when('à minuit')?.at.getTime()).toBe(at(24, 0));
    expect(when('vers 15 heures et quart')?.at.getTime()).toBe(at(23, 15, 15));
    expect(when('à sept heures et demie')?.at.getTime()).toBe(at(24, 7, 30));
  });

  it('les jours', () => {
    expect(when('demain à 8 h')?.at.getTime()).toBe(at(24, 8));
    expect(when('demain 8h')?.at.getTime()).toBe(at(24, 8));
    expect(when('demain')).toMatchObject({ kind: 'jour', defaultedTime: true });
    expect(when('demain')?.at.getTime()).toBe(at(24, 9));
    expect(when('demain matin')?.at.getTime()).toBe(at(24, 8));
    expect(when('demain soir')?.at.getTime()).toBe(at(24, 19));
    expect(when('ce soir')?.at.getTime()).toBe(at(23, 19));
    expect(when('ce soir à 8 h')?.at.getTime()).toBe(at(23, 20));
    expect(when('après-demain à 10h')?.at.getTime()).toBe(at(25, 10));
    expect(when('lundi à 9 h')?.at.getTime()).toBe(at(28, 9));
    expect(when('mercredi à 9 h')?.at.getTime()).toBe(at(30, 9));
    expect(when('le 3 janvier à 10 h')?.at.getTime()).toBe(at(3, 10, 0, 0, 2027));
    // « ce matin » dit l'après-midi, sans heure : dans une heure ; avec une heure passée : c'est dit.
    expect(when('ce matin')?.at.getTime()).toBe(at(23, 15));
    expect(when('ce matin à 9 h')).toMatchObject({ past: true });
    expect(when('aujourd hui à 16 h')?.at.getTime()).toBe(at(23, 16));
  });

  it('rien à lire', () => {
    expect(when('appeler le garage')).toBeNull();
    expect(when('acheter 3 baguettes')).toBeNull();
    expect(when('la saison 2 de la série')).toBeNull();
  });

  it('se redit simplement', () => {
    expect(sayClock(new Date(2026, 0, 1, 8, 0))).toBe('8 h');
    expect(sayClock(new Date(2026, 0, 1, 15, 42))).toBe('15 h 42');
    expect(sayClock(new Date(2026, 0, 1, 12, 0))).toBe('midi');
    expect(sayMoment(new Date(at(23, 15, 42)), NOW)).toBe('à 15 h 42');
    expect(sayMoment(new Date(at(24, 8)), NOW)).toBe('demain à 8 h');
    expect(sayMoment(new Date(at(28, 9)), NOW)).toBe('lundi à 9 h');
    expect(sayMoment(new Date(at(3, 12, 0, 0, 2027)), NOW)).toBe('le 3 janvier 2027 à midi');
  });
});
