import { ToolManager, type FoundLight, type ToolCallOutcome, type ToolTurn } from '@jarvis/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { changeLight, readLight } from '../../maison/elgato.js';
import { FakeElgato } from '../../maison/fakeElgato.testkit.js';
import { createTeamLightTools, type TeamLight } from './maison.js';

/** Les lumières du bureau, avec de vraies fausses lampes en boucle locale. Noms inventés. */
let lamps: FakeElgato[];
let places: FoundLight[];
let names: Record<string, string>;

beforeEach(async () => {
  lamps = [new FakeElgato('Lampe Essai 0A1B'), new FakeElgato('Lampe Essai 2C3D')];
  places = await Promise.all(lamps.map((lamp) => lamp.start()));
  names = {};
});
afterEach(async () => {
  await Promise.all(lamps.map((lamp) => lamp.stop()));
});

async function use(name: string, args: Record<string, unknown>, request: string, turn: Partial<ToolTurn> = {}): Promise<ToolCallOutcome> {
  const manager = new ToolManager();
  const at = (id: string): FoundLight => places.find((place) => place.id === id)!;
  for (const tool of createTeamLightTools({
    look: () =>
      Promise.all(places.map(async ({ id }): Promise<TeamLight> => ({ id, ...(names[id] ? { name: names[id] } : {}), state: await readLight(at(id)).catch(() => null) }))),
    read: (id) => readLight(at(id)),
    change: (id, change) => changeLight(at(id), change),
    lookMs: 1,
  }))
    manager.register(tool);
  return manager.execute(
    { id: 'a', name, arguments: args },
    {
      signal: new AbortController().signal,
      requestConfirmation: () => Promise.reject(new Error('aucune carte pour une lumière')),
      turn: { request, place: 'fenetre', ...turn },
    } as never,
  );
}
const set = (args: Record<string, unknown>, request = 'Occupe-toi de la lumière du bureau', turn: Partial<ToolTurn> = {}): Promise<ToolCallOutcome> => use('lumieres_regler', args, request, turn);
const lights = (): unknown[] => lamps.map((lamp) => lamp.light);

describe('les deux ensemble', () => {
  it('allumer, relu sur chaque lampe', async () => {
    const outcome = await set({ action: 'allumer' });
    expect(outcome).toMatchObject({ status: 'ok', content: 'Les lumières du bureau sont allumées.' });
    expect(lamps.map((lamp) => lamp.light.on)).toEqual([1, 1]);
  });

  it('couleur, intensité, un cran de moins, puis éteindre', async () => {
    expect((await set({ action: 'couleur', couleur: 'bleu', valeur: 60 })).content).toBe('Les lumières du bureau sont en bleu, à 60 %.');
    expect((await set({ action: 'baisser' })).content).toBe('Les lumières du bureau sont à 40 %.');
    expect((await set({ action: 'regler', valeur: 30, couleur: 'blanc chaud' })).content).toBe('Les lumières du bureau sont en blanc chaud, à 30 %.');
    expect((await set({ action: 'regler', valeur: 0 })).content).toBe('Les lumières du bureau sont éteintes.');
    expect((await set({ action: 'eteindre' })).content).toBe('Les lumières du bureau étaient déjà éteintes.');
  });

  it('déjà au plus bas : dit, avec la façon d’éteindre', async () => {
    for (const lamp of lamps) lamp.light = { on: 1, brightness: 5, hue: 0, saturation: 100 };
    expect((await set({ action: 'baisser' })).content).toBe('Les lumières du bureau étaient déjà au plus bas (5 %). Pour les éteindre, dis « éteins la lumière ».');
  });

  it('baisser quand tout est éteint n’allume rien', async () => {
    const outcome = await set({ action: 'baisser' });
    expect(outcome.status).toBe('error');
    expect(outcome.content).toContain('les lumières du bureau sont éteintes');
    expect(lamps.flatMap((lamp) => lamp.orders)).toEqual([]);
  });

  it('« toutes les lumières » : les seules reliées, c’est dit', async () => {
    expect((await set({ action: 'allumer' }, 'allume toutes les lumières')).content).toBe('Les lumières du bureau sont allumées. Ce sont les seules lumières reliées à Jarvis.');
  });

  it('depuis une enceinte ou Siri : permis, sans carte', async () => {
    expect((await set({ action: 'allumer' }, 'allume la lumière', { place: 'enceinte', noCard: true })).status).toBe('ok');
  });
});

describe('jamais « c’est fait » sans l’avoir vu', () => {
  it('une seule lampe a suivi', async () => {
    lamps[1]!.trouble = 'ignore';
    const outcome = await set({ action: 'allumer' });
    expect(outcome.status).toBe('error');
    expect(outcome.content).toBe('Échec : une lumière sur 2 n’a pas suivi : « Lampe Essai 2C3D » a reçu l’ordre mais n’a pas changé, l’autre est allumée.');
  });

  it('une lampe muette, appelée par son nom', async () => {
    names = { 'Lampe Essai 0A1B': 'Étagère' };
    await lamps[0]!.stop();
    expect((await set({ action: 'couleur', couleur: 'rouge' })).content).toBe('Échec : une lumière sur 2 n’a pas suivi : « Étagère » ne répond pas, l’autre est en rouge.');
  });

  it('ordre accepté, état inchangé', async () => {
    for (const lamp of lamps) lamp.trouble = 'ignore';
    expect((await set({ action: 'allumer' })).content).toBe('Échec : les lumières du bureau ont reçu l’ordre mais n’ont pas changé.');
  });

  it('ordre parti, relecture impossible : pas vérifié', async () => {
    for (const lamp of lamps) lamp.trouble = 'coupe';
    const outcome = await set({ action: 'allumer' });
    expect(outcome.content).toMatch(/J’ai envoyé l’ordre aux lumières du bureau.*pas pu vérifier/u);
  });

  it('aucune lampe trouvée, ou toutes débranchées', async () => {
    for (const lamp of lamps) await lamp.stop();
    expect((await set({ action: 'allumer' })).content).toBe('Échec : les lumières du bureau ne répondent pas. Elles sont peut-être débranchées, ou plus sur le Wi-Fi. Je n’ai rien changé.');
    places = [];
    const outcome = await set({ action: 'allumer' });
    expect(outcome.status).toBe('error');
    expect(outcome.content).toMatch(/^Échec : je n’ai trouvé aucune lumière du bureau sur le réseau/u);
  });
});

describe('une autre lumière, un autre moment', () => {
  it.each([
    ['éteins la lumière du salon', /lumière du salon n’est pas reliée à Jarvis : je n’ai rien fait/u],
    ['éteins la lumière dans dix minutes', /je ne programme pas les lumières/u],
  ])('%s : rien n’est touché', async (request, said) => {
    const outcome = await set({ action: 'eteindre' }, request);
    expect(outcome.status).toBe('error');
    expect(outcome.content).toMatch(said);
    expect(lamps.flatMap((lamp) => lamp.orders)).toEqual([]);
  });

  it('une seule lampe, quand l’utilisateur l’a nommée', async () => {
    names = { 'Lampe Essai 0A1B': 'Étagère' };
    expect((await set({ action: 'allumer', lampe: 'étagère' }, 'allume seulement la lumière de l’étagère')).content).toBe('La lumière « Étagère » est allumée.');
    expect(lamps.map((lamp) => lamp.light.on)).toEqual([1, 0]);
  });

  it('un nom écrit par le modèle seul ne compte pas ; un nom inconnu est dit', async () => {
    expect((await set({ action: 'allumer', lampe: 'plafond' }, 'allume la lumière')).content).toBe('Les lumières du bureau sont allumées.');
    const outcome = await set({ action: 'eteindre', lampe: 'plafond' }, 'éteins la lumière du plafond');
    expect(outcome.content).toMatch(/aucune lumière « plafond »/u);
    expect(lamps.map((lamp) => lamp.light.on)).toEqual([1, 1]);
  });

  it('une couleur inconnue, une couleur ou une intensité qui manque', async () => {
    expect((await set({ action: 'couleur', couleur: 'poussin' })).content).toMatch(/je ne connais pas la couleur « poussin »/u);
    expect((await set({ action: 'couleur' })).ask?.question).toBe('Quelle couleur ?');
    expect((await set({ action: 'regler' })).ask?.question).toBe('À combien, de 1 à 100 ?');
    expect(lights()).toEqual([
      { on: 0, brightness: 50, hue: 0, saturation: 100 },
      { on: 0, brightness: 50, hue: 0, saturation: 100 },
    ]);
  });
});

describe('où en sont les lumières ?', () => {
  it('pareilles, différentes, muettes', async () => {
    const ask = (): Promise<ToolCallOutcome> => use('lumieres_etat', {}, 'la lumière du bureau est allumée ?');
    expect((await ask()).content).toBe('Les lumières du bureau sont éteintes.');
    lamps[0]!.light = { on: 1, brightness: 40, hue: 225, saturation: 100 };
    expect((await ask()).content).toBe('Les lumières du bureau : « Lampe Essai 0A1B » est allumée, en bleu, à 40 % ; « Lampe Essai 2C3D » est éteinte.');
    await lamps[1]!.stop();
    expect((await ask()).content).toBe('Les lumières du bureau : « Lampe Essai 0A1B » est allumée, en bleu, à 40 % ; « Lampe Essai 2C3D » ne répond pas.');
    await lamps[0]!.stop();
    expect((await ask()).status).toBe('error');
  });
});
