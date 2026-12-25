import { describe, expect, it } from 'vitest';
import { lightChange, lightColorName, lightHasChanged, lightOrderBody, lightStateWords, readLightColor, readLightState } from './lumieres.js';
import { readLightAnswers } from './mdns.js';

const body = (light: Record<string, unknown>): unknown => ({ numberOfLights: 1, lights: [light] });

describe('l’état d’une lampe', () => {
  it('en couleur, en blanc, illisible', () => {
    expect(readLightState(body({ on: 1, hue: 225, saturation: 100, brightness: 40 }))).toEqual({ on: true, hue: 225, saturation: 100, brightness: 40 });
    expect(readLightState(body({ on: 0, brightness: 25, temperature: 222 }))).toEqual({ on: false, brightness: 25, temperature: 222 });
    for (const bad of [null, {}, { lights: [] }, body({ brightness: 3 }), body({ on: 1 }), 'x']) expect(readLightState(bad)).toBeNull();
  });

  it('se dit en français', () => {
    expect(lightStateWords({ on: true, hue: 224, saturation: 98, brightness: 40 }, true)).toBe('allumées, en bleu, à 40 %');
    expect(lightStateWords({ on: true, temperature: 333, brightness: 30 })).toBe('allumée, en blanc chaud, à 30 %');
    expect(lightStateWords({ on: false, brightness: 30 }, true)).toBe('éteintes');
    expect(lightColorName({ on: true, hue: 0, saturation: 0, brightness: 1 })).toBe('blanc');
    expect(lightColorName({ on: true, hue: 358, saturation: 100, brightness: 1 })).toBe('rouge');
  });
});

describe('un ordre devient un changement', () => {
  const lit = { on: true, hue: 0, saturation: 100, brightness: 50 };
  const off = { on: false, hue: 0, saturation: 100, brightness: 50 };

  it('monter, baisser, régler, colorer', () => {
    expect(lightChange({ action: 'baisser' }, lit)).toEqual({ brightness: 30 });
    expect(lightChange({ action: 'baisser' }, { ...lit, brightness: 12 })).toEqual({ brightness: 5 });
    // Baisser une lampe éteinte ne l'allume pas.
    expect(lightChange({ action: 'baisser' }, off)).toBeNull();
    expect(lightChange({ action: 'monter', valeur: 10 }, lit)).toEqual({ on: true, brightness: 60 });
    expect(lightChange({ action: 'monter' }, { ...lit, brightness: 95 })).toEqual({ on: true, brightness: 100 });
    expect(lightChange({ action: 'regler', valeur: 40 }, off)).toEqual({ on: true, brightness: 40 });
    expect(lightChange({ action: 'couleur', couleur: 'bleu' }, off)).toEqual({ on: true, color: { hue: 225, saturation: 100 } });
    expect(lightChange({ action: 'eteindre' }, lit)).toEqual({ on: false });
  });

  it('n’envoie que ce qui change', () => {
    expect(lightOrderBody({ on: true, color: { hue: 225, saturation: 100 } })).toEqual({ numberOfLights: 1, lights: [{ on: 1, hue: 225, saturation: 100 }] });
    expect(lightOrderBody({ color: { temperature: 900 } })).toEqual({ numberOfLights: 1, lights: [{ temperature: 344 }] });
  });

  it('la relecture dit si c’est fait', () => {
    expect(lightHasChanged({ ...lit, brightness: 41 }, { brightness: 40 })).toBe(true);
    expect(lightHasChanged(off, { on: true })).toBe(false);
    expect(lightHasChanged({ on: true, hue: 359, saturation: 99, brightness: 5 }, { color: { hue: 0, saturation: 100 } })).toBe(true);
    // Encore en couleur alors qu'on a demandé du blanc.
    expect(lightHasChanged(lit, { color: { temperature: 222 } })).toBe(false);
  });
});

it('les couleurs dites ou mal dictées', () => {
  expect(readLightColor('en bleu ciel')?.name).toBe('bleu ciel');
  expect(readLightColor('Bleux')?.name).toBe('bleu');
  expect(readLightColor('blanche')?.name).toBe('blanc');
  expect(readLightColor('chaud')?.name).toBe('blanc chaud');
  expect(readLightColor('jaune poussin')).toBeNull();
});

describe('la réponse mDNS d’une lampe', () => {
  const instance = 'Lampe Essai 0A1B._elg._tcp.local';
  const records = [
    { name: '_elg._tcp.local', type: 'PTR', data: instance },
    { name: instance, type: 'SRV', data: { port: 9123, target: 'lampe-essai.local' } },
    { name: 'lampe-essai.local', type: 'A', data: '10.0.0.7' },
  ];

  it('son nom, son adresse et son port', () => {
    expect(readLightAnswers(records, '10.0.0.7')).toEqual([{ id: 'Lampe Essai 0A1B', address: '10.0.0.7', port: 9123 }]);
    // Sans l'adresse dans la réponse : celle d'où vient le paquet.
    expect(readLightAnswers(records.slice(0, 2), '10.0.0.9')).toEqual([{ id: 'Lampe Essai 0A1B', address: '10.0.0.9', port: 9123 }]);
  });

  it('un autre appareil, une adresse d’Internet, un port absent : rien', () => {
    expect(readLightAnswers([{ name: '_http._tcp.local', type: 'PTR', data: 'Box._http._tcp.local' }], '10.0.0.7')).toEqual([]);
    expect(readLightAnswers([...records.slice(0, 2), { name: 'lampe-essai.local', type: 'A', data: '93.184.216.34' }], '10.0.0.7')).toEqual([]);
    expect(readLightAnswers(records.slice(0, 1), '10.0.0.7')).toEqual([]);
    expect(readLightAnswers(records.slice(0, 2), '127.0.0.1')).toEqual([]);
  });
});
