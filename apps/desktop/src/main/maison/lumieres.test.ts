import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FoundLight } from '@jarvis/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeElgato } from './fakeElgato.testkit.js';
import { blinkLight, changeLight, readLight } from './elgato.js';
import { cleanLightName, HouseLights } from './lumieres.js';

const DESK = 'Lampe Essai 0A1B';
const SHELF = 'Lampe Essai 2C3D';

let folder: string;
let lamps: FakeElgato[];
let places: FoundLight[];
let searches: string[][];
let now: number;

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'jarvis-maison-'));
  lamps = [new FakeElgato(DESK), new FakeElgato(SHELF)];
  places = await Promise.all(lamps.map((lamp) => lamp.start()));
  searches = [];
  now = 1_000_000;
});
afterEach(async () => {
  await Promise.all(lamps.map((lamp) => lamp.stop()));
  rmSync(folder, { recursive: true, force: true });
});

const house = (answers: () => FoundLight[] = () => places): HouseLights =>
  new HouseLights({
    folder: () => folder,
    find: async (expected) => {
      searches.push([...expected]);
      return answers();
    },
    now: () => now,
  });
const saved = (): string => readFileSync(join(folder, 'maison.json'), 'utf8');

describe('une lampe, par le réseau', () => {
  it('lire, changer, faire clignoter', async () => {
    await changeLight(places[0]!, { on: true, brightness: 40 });
    expect(await readLight(places[0]!)).toMatchObject({ on: true, brightness: 40, hue: 0 });
    await changeLight(places[0]!, { color: { temperature: 333 } });
    expect(await readLight(places[0]!)).toEqual({ on: true, brightness: 40, temperature: 333 });
    expect(lamps[0]!.orders).toEqual([{ on: 1, brightness: 40 }, { temperature: 333 }]);
    await blinkLight(places[0]!);
    expect(lamps[0]!.blinks).toBe(1);
  });

  it('jamais hors du réseau de la maison', async () => {
    await expect(readLight({ address: '93.184.216.34', port: 80 })).rejects.toThrow('hors du réseau');
    await expect(changeLight({ address: 'example.com', port: 80 }, { on: true })).rejects.toThrow('hors du réseau');
  });

  it('une réponse d’un autre appareil n’est pas une lampe', async () => {
    lamps[0]!.light = {} as never;
    await expect(readLight(places[0]!)).rejects.toThrow('illisible');
  });
});

describe('les lampes de la maison', () => {
  it('rien n’est cherché avant qu’on le demande, puis les adresses servent dix minutes', async () => {
    const lights = house();
    expect(searches).toEqual([]);
    expect((await lights.look()).map((lamp) => [lamp.id, lamp.state?.on])).toEqual([
      [DESK, false],
      [SHELF, false],
    ]);
    await lights.look();
    expect(searches).toHaveLength(1);
    now += 11 * 60_000;
    await lights.look();
    // Les lampes connues sont annoncées à la recherche : elle s'arrête dès qu'elles ont répondu.
    expect(searches).toEqual([[], [DESK, SHELF]]);
  });

  it('le fichier garde les noms, jamais une adresse', async () => {
    const lights = house();
    await lights.look();
    await lights.rename(DESK, '  Étagère «du» haut\n');
    expect(JSON.parse(saved())).toEqual({ version: 1, lamps: [{ id: DESK, name: 'Étagère du haut' }, { id: SHELF }] });
    expect(saved()).not.toContain('127.0.0.1');
    // Relu au lancement suivant, sans rien chercher tant qu'on ne demande rien.
    const again = house();
    expect((await again.look())[0]).toMatchObject({ id: DESK, name: 'Étagère du haut' });
    await again.rename(DESK, '');
    expect(JSON.parse(saved()).lamps[0]).toEqual({ id: DESK });
  });

  it('une lampe connue qui ne répond plus reste dans la liste, sans ralentir chaque ordre', async () => {
    const lights = house();
    await lights.look();
    await lamps[1]!.stop();
    places = [places[0]!];
    expect((await lights.look()).map((lamp) => lamp.state !== null)).toEqual([true, false]);
    // Cherchée une fois, puis plus avant une minute.
    now += 61_000;
    await lights.look();
    const after = searches.length;
    await lights.look();
    await lights.look();
    expect(searches).toHaveLength(after);
    await lights.forget(SHELF);
    expect((await lights.look()).map((lamp) => lamp.id)).toEqual([DESK]);
  });

  it('la box a changé l’adresse d’une lampe : elle est retrouvée', async () => {
    const lights = house();
    await lights.look();
    await lamps[0]!.stop();
    lamps[0] = new FakeElgato(DESK);
    places = [await lamps[0].start(), places[1]!];
    now += 61_000;
    expect((await lights.look()).every((lamp) => lamp.state !== null)).toBe(true);
  });

  it('aucune lampe : liste vide, et aucun fichier', async () => {
    expect(await house(() => []).look()).toEqual([]);
    expect(existsSync(join(folder, 'maison.json'))).toBe(false);
  });

  it('les réglages cherchent aussi les nouvelles', async () => {
    const both = places;
    places = [both[0]!];
    const lights = house();
    await lights.look();
    places = both;
    expect(await lights.look()).toHaveLength(1);
    expect(await lights.look(true)).toHaveLength(2);
    expect(searches.at(-1)).toEqual([]);
  });

  it('un fichier abîmé n’arrête rien', async () => {
    writeFileSync(join(folder, 'maison.json'), '\0\0\0');
    expect(await house().look()).toHaveLength(2);
  });

  it('un nom reste court et sans signe gênant', () => {
    expect(cleanLightName(`« ${'a'.repeat(80)} »`)).toHaveLength(40);
  });
});
