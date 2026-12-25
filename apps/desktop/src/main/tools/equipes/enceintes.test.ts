import { beforeEach, describe, expect, it } from 'vitest';
import { teamOnlyTools, teamToolView, ToolManager, type ToolTurn } from '@jarvis/core';
import { createTeamSpeakerTools, type LinkedSpeaker, type TeamSpeakersPort } from './enceintes.js';

/** Outils manquants, lot 3b : fausses enceintes, aucun son, aucun fichier. */
let speakers: LinkedSpeaker[];
let said: Array<{ ids: string[]; text: string }>;
let delays: Record<string, number | null>;
let broken = false;
let ignored = false;

const speaker = (id: string, name: string, extra: Partial<LinkedSpeaker> = {}): LinkedSpeaker => ({ id, name, volume: 100, muted: false, reminders: false, ...extra });

const port: TeamSpeakersPort = {
  linked: () => speakers,
  setVolume: async (changes) => {
    if (broken) throw new Error('disque plein');
    if (!ignored) speakers = speakers.map((item) => ({ ...item, ...changes.get(item.id) }));
  },
  setReminders: async (id) => {
    if (broken) throw new Error('disque plein');
    speakers = speakers.map((item) => ({ ...item, reminders: item.id === id }));
  },
  say: (ids, text) => {
    said.push({ ids: [...ids], text });
    return ids.map((id) => ({ id, seconds: id in delays ? delays[id]! : 30 }));
  },
};

beforeEach(() => {
  speakers = [speaker('c', 'Chambre'), speaker('s', 'Salon')];
  said = [];
  delays = {};
  broken = false;
  ignored = false;
});

function use(name: string, args: Record<string, unknown>, request: string, turn: Partial<ToolTurn> = {}) {
  const manager = new ToolManager().registerAll(teamOnlyTools(createTeamSpeakerTools(port)));
  return teamToolView(manager, 'pc', { request, turn: { place: 'fenetre', ...turn } }).execute(
    { id: '1', name, arguments: args },
    { requestConfirmation: async () => { throw new Error('aucune carte attendue'); } },
  );
}

describe('volume_enceinte', () => {
  it('baisse l’enceinte dite, même si le modèle en nomme une autre, et relit', async () => {
    const outcome = await use('volume_enceinte', { action: 'baisser', enceinte: 'salon' }, 'Baisse l’enceinte de la chambre');
    expect(outcome).toMatchObject({ status: 'ok', content: 'Enceinte Chambre : 80 % (elle était à 100 %).' });
    expect(speakers.map((item) => item.volume)).toEqual([80, 100]);
  });

  it('« baisse » ne va jamais jusqu’au silence, « monte » jamais au-dessus de 100', async () => {
    speakers = [speaker('c', 'Chambre', { volume: 20 })];
    expect((await use('volume_enceinte', { action: 'baisser' }, 'Baisse l’enceinte')).content).toBe(
      'Enceinte Chambre : 10 % (elle était à 20 %). Les rappels et les réveils y sonneront aussi à ce volume.',
    );
    expect((await use('volume_enceinte', { action: 'baisser' }, 'Baisse l’enceinte')).content).toContain('déjà au plus bas (10 %)');
    await use('volume_enceinte', { action: 'regler', valeur: 100 }, 'Mets l’enceinte à 100');
    expect((await use('volume_enceinte', { action: 'monter' }, 'Monte l’enceinte')).content).toContain('Plus fort, il faudrait changer le programme de la carte.');
  });

  it('coupe, prévient pour les rappels, puis remet la valeur d’avant', async () => {
    speakers = [speaker('c', 'Chambre', { volume: 60 })];
    expect((await use('volume_enceinte', { action: 'couper' }, 'Coupe le son de l’enceinte')).content).toBe('Enceinte Chambre : son coupé. Les rappels et les réveils ne s’y entendront plus.');
    expect((await use('volume_enceinte', { action: 'lire' }, 'Le volume de l’enceinte ?')).content).toBe('Chambre : son coupé (réglé à 60 %).');
    expect((await use('volume_enceinte', { action: 'remettre' }, 'Remets le son de l’enceinte')).content).toBe('Enceinte Chambre : 60 % (elle était coupée).');
  });

  it('toutes, celle qui parle, ou une question', async () => {
    await use('volume_enceinte', { action: 'regler', valeur: 40 }, 'Mets toutes les enceintes à 40');
    expect(speakers.map((item) => item.volume)).toEqual([40, 40]);
    await use('volume_enceinte', { action: 'monter' }, 'Parle plus fort', { place: 'enceinte', speaker: 'Salon' });
    expect(speakers.map((item) => item.volume)).toEqual([40, 60]);
    const outcome = await use('volume_enceinte', { action: 'monter' }, 'Monte l’enceinte');
    expect(outcome).toMatchObject({ status: 'error', ask: { question: 'Quelle enceinte ?', choices: ['Chambre', 'Salon', 'toutes'] } });
    expect(speakers.map((item) => item.volume)).toEqual([40, 60]);
  });

  it('rien n’est changé ni annoncé : musique, pièce sans enceinte, valeur absente, écriture ratée, relecture différente', async () => {
    expect((await use('volume_enceinte', { action: 'baisser' }, 'Baisse la musique sur l’enceinte du salon')).content).toMatch(/équipe musique.*rien changé/);
    expect((await use('volume_enceinte', { action: 'baisser' }, 'Baisse l’enceinte de la cuisine')).content).toBe(
      'Échec : je n’ai pas d’enceinte « cuisine ». Enceintes reliées : Chambre, Salon. Je n’ai rien fait.',
    );
    expect((await use('volume_enceinte', { action: 'regler' }, 'Règle l’enceinte du salon')).content).toMatch(/me faut le volume/);
    broken = true;
    expect((await use('volume_enceinte', { action: 'baisser' }, 'Baisse l’enceinte du salon')).content).toBe('Échec : le réglage n’a pas pu être enregistré, le volume de l’enceinte Salon n’a pas changé.');
    broken = false;
    ignored = true;
    expect((await use('volume_enceinte', { action: 'baisser' }, 'Baisse l’enceinte du salon')).content).toMatch(/après relecture/);
    expect(speakers.map((item) => item.volume)).toEqual([100, 100]);
  });
});

describe('annonce_vocale', () => {
  it('sur toutes, avec les mots de l’utilisateur et le délai de la plus lente', async () => {
    delays = { s: 5 };
    const outcome = await use('annonce_vocale', { message: 'Le dîner est servi, venez vite.' }, 'Annonce sur toutes les enceintes que le repas est prêt');
    expect(said).toEqual([{ ids: ['c', 's'], text: 'Le repas est prêt' }]);
    expect(outcome).toMatchObject({ status: 'ok', content: 'Annonce en route vers les enceintes Chambre, Salon : « Le repas est prêt ». Elle sera dite dans 30 secondes au plus.' });
  });

  it('une pièce, ou la phrase préparée par le modèle', async () => {
    await use('annonce_vocale', { message: 'x' }, 'Dis sur l’enceinte de la chambre que c’est l’heure');
    await use('annonce_vocale', { message: 'Venez manger.' }, 'Préviens les enfants sur les enceintes que ça va refroidir, à ta façon');
    expect(said).toEqual([
      { ids: ['c'], text: 'C’est l’heure' },
      { ids: ['c', 's'], text: 'Venez manger.' },
    ]);
  });

  it('la demande récrite par une suite, la réponse à « Quelle enceinte ? » : seule la phrase est dite', async () => {
    await use('annonce_vocale', { message: 'À table', enceinte: 'chambre' }, 'Annonce sur l’enceinte de la chambre : À table');
    await use('annonce_vocale', { message: 'Je sors', enceinte: 'Chambre' }, 'Annonce sur l’enceinte que je sors (précision : Chambre)');
    expect(said).toEqual([
      { ids: ['c'], text: 'À table' },
      { ids: ['c'], text: 'Je sors' },
    ]);
  });

  it('une enceinte muette ou coupée est dite, et toutes : échec', async () => {
    delays = { s: null };
    expect((await use('annonce_vocale', {}, 'Annonce que je pars')).content).toBe(
      'Annonce en route vers l’enceinte Chambre : « Je pars ». Elle sera dite dans 30 secondes au plus. L’enceinte Salon ne répond plus : rien n’y sera dit.',
    );
    speakers = speakers.map((item) => (item.id === 'c' ? { ...item, muted: true } : item));
    const outcome = await use('annonce_vocale', {}, 'Annonce que je pars');
    expect(outcome.status).toBe('error');
    expect(outcome.content).toBe('Échec : l’annonce n’est pas partie. L’enceinte Salon ne répond plus : rien n’y sera dit. Le son de l’enceinte Chambre est coupé : rien n’y sera dit.');
  });

  it('jamais sans qu’on le demande, ni sans phrase, ni ailleurs que dans la pièce dite', async () => {
    expect((await use('annonce_vocale', { message: 'Bonjour' }, 'Ouvre Chrome')).content).toMatch(/pas une annonce/);
    expect(await use('annonce_vocale', {}, 'Fais une annonce sur les enceintes')).toMatchObject({ status: 'error', ask: { question: 'Je dis quoi sur les enceintes ?' } });
    expect((await use('annonce_vocale', {}, 'Annonce sur l’enceinte de la cuisine que je pars')).content).toMatch(/pas d’enceinte « cuisine »/);
    expect(said).toEqual([]);
  });
});

describe('choisir_enceinte', () => {
  it('une seule, la question, puis toutes', async () => {
    expect((await use('choisir_enceinte', {}, 'Fais sonner les rappels seulement sur l’enceinte de la chambre')).content).toBe(
      'C’est réglé. Les rappels, minuteurs et réveils sonnent seulement sur l’enceinte Chambre, et sur le PC comme avant.',
    );
    expect((await use('choisir_enceinte', { enceinte: 'salon' }, 'Quelle enceinte sonne pour les rappels ?')).content).toMatch(/seulement sur l’enceinte Chambre/);
    expect(speakers.map((item) => item.reminders)).toEqual([true, false]);
    expect((await use('choisir_enceinte', {}, 'Fais sonner les rappels sur toutes les enceintes')).content).toMatch(/sur toutes les enceintes \(Chambre, Salon\)/);
    expect(speakers.some((item) => item.reminders)).toBe(false);
  });

  it('prévient si l’enceinte choisie est coupée ; un raté ne dit pas « réglé »', async () => {
    speakers[1]!.muted = true;
    expect((await use('choisir_enceinte', {}, 'Choisis l’enceinte du salon pour les rappels')).content).toContain('Attention : le son de l’enceinte Salon est coupé.');
    broken = true;
    expect((await use('choisir_enceinte', {}, 'Choisis l’enceinte de la chambre pour les rappels')).content).toBe('Échec : le choix n’a pas pu être enregistré, rien n’a changé.');
  });
});

it('aucune enceinte reliée : les outils n’existent pas', () => {
  speakers = [];
  const manager = new ToolManager().registerAll(teamOnlyTools(createTeamSpeakerTools(port)));
  expect(manager.teamSchemas()).toEqual([]);
});
