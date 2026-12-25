import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { talk, type Step, type TalkOptions } from './conversation.testkit.js';

/**
 * Les recettes (outils manquants, lot 5b) dans la vraie session : proposées une fois après une demande en
 * plusieurs étapes réussie, gardées après un « oui », refaites avec d'autres valeurs et toutes leurs
 * cartes. Aucun vrai modèle, aucun vrai outil. Phrases et noms inventés.
 */
const root = mkdtempSync(join(tmpdir(), 'jarvis-recettes-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

vi.mock('electron', () => ({
  app: { getPath: () => root, getVersion: () => '5.0.84', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
const { RecipeBook } = await import('./recettes/book.js');

const SPEAKER = { place: { kind: 'enceinte' as const, name: 'Salon' }, source: 'voice' as const };
const ASKED = 'crée un dossier Martin sur le bureau puis copie le fichier modele.docx dans le dossier Martin';
const model = join(root, 'modele.docx');
const copy = (name: string): Step[] => [{ call: { name: 'copy_file', arguments: { source: model, destination: `C:\\Users\\utilisateur\\Desktop\\${name}\\modele.docx` } } }, { say: 'Le modèle est copié.' }];

let dirs = 0;
let userData = '';
let book: InstanceType<typeof RecipeBook>;
beforeEach(() => {
  userData = join(root, `essai-${(dirs += 1)}`);
  book = new RecipeBook({ userData: () => userData, on: () => true });
  writeFileSync(model, 'modèle');
});
const start = (options: TalkOptions = {}) =>
  talk(core, ChatSession, {
    ...options,
    deps: { recipes: book, ...options.deps },
    scripts: { FICHIERS: [...copy('Martin'), ...copy('Dupont')], ...options.scripts },
  });

describe('« Je garde la recette ? »', () => {
  it('proposée après la réussite, gardée après le oui, relue sur le disque', async () => {
    const jarvis = await start({ confirm: ['copy_file'] });
    const turn = await jarvis.say(ASKED);
    expect(turn.calls.map((call) => call.name)).toEqual(['create_folder', 'copy_file']);
    expect(turn.reply.endsWith('\n\nJe garde la recette ?')).toBe(true);
    // Rien n'est gardé avant le oui.
    expect(await book.all()).toEqual([]);
    const yes = await jarvis.say('oui, appelle-la Dossier client');
    expect(yes.who).toEqual([]);
    expect(yes.calls).toEqual([]);
    expect(yes.routes).toEqual([['memoire', 'direct']]);
    expect(yes.reply).toBe('C’est gardé : la recette « Dossier client ». Pour la refaire, dis « fais la recette Dossier client », avec un autre nom si tu veux.');
    const stored = JSON.parse(await readFile(join(userData, 'recettes', 'recettes.json'), 'utf8'));
    expect(stored.recipes[0]).toMatchObject({
      name: 'Dossier client',
      steps: [{ tools: ['create_folder'] }, { tools: ['copy_file'] }],
      pitfalls: ['L’étape 2 demande ton accord.'],
      values: [{ text: 'Martin', kind: 'nom' }],
      files: [model],
    });
    // La discussion garde les deux phrases, comme d'habitude.
    expect((await jarvis.saved()).messages.filter((message) => message.role === 'user' && !message.step).map((message) => message.content)).toEqual([ASKED, 'oui, appelle-la Dossier client']);
  });

  it('une seule fois : ni après « non », ni pour les mêmes étapes avec un autre nom', async () => {
    const jarvis = await start();
    await jarvis.say(ASKED);
    expect((await jarvis.say('non')).reply).toBe('D’accord, je ne la garde pas.');
    const again = await jarvis.say(ASKED.replaceAll('Martin', 'Dupont'));
    expect(again.reply).not.toContain('recette');
    expect(await book.all()).toEqual([]);
    // Il change d'avis : il le dit lui-même.
    expect((await jarvis.say('garde la recette')).reply).toContain('C’est gardé');
  });

  it('une autre demande : la question tombe, et rien n’est gardé', async () => {
    const jarvis = await start();
    await jarvis.say(ASKED);
    const other = await jarvis.say('ouvre Word');
    expect(other.calls.map((call) => call.name)).toEqual(['open_application']);
    const yes = await jarvis.say('oui');
    expect(yes.reply).not.toContain('gardé');
    expect(await book.all()).toEqual([]);
  });

  it('pas pour deux petits gestes, ni pour une suite ratée, ni réglage coupé', async () => {
    const small = await start();
    expect((await small.say('Ouvre Word et monte le son du PC à 70')).reply).not.toContain('recette');
    const failed = await start({ pannes: ['son-du-pc-muet'] });
    expect((await failed.say(`${ASKED} puis monte le son du PC à 70`)).reply).toContain('Je me suis arrêté à l’étape 3');
    const off = await start({ settings: { orchestra: { enabled: true, brain: 'qwen2.5:7b', recettes: false } } });
    expect((await off.say(ASKED)).reply).not.toContain('recette');
  });
});

describe('la refaire', () => {
  const kept = async (options: TalkOptions = {}) => {
    const jarvis = await start(options);
    await jarvis.say(ASKED);
    await jarvis.say('oui, appelle-la Dossier client');
    return jarvis;
  };

  it('avec un autre nom : les mêmes étapes, l’une après l’autre, et chaque carte revient', async () => {
    const jarvis = await kept({ confirm: ['create_folder', 'copy_file'] });
    const turn = await jarvis.say('fais la recette dossier client pour Dupont');
    expect(turn.of('waiting')[0]!.message).toBe('Je refais la recette « Dossier client », avec « Dupont » à la place de « Martin » : deux étapes.');
    expect(turn.cards).toHaveLength(2);
    expect(turn.calls.map((call) => call.name)).toEqual(['create_folder', 'copy_file']);
    expect(JSON.stringify(turn.calls[0]!.arguments)).toContain('Dupont');
    expect(turn.of('plan').at(-1)!.plan.steps.map((step) => step.text)).toEqual(['crée un dossier Dupont sur le bureau', 'copie le fichier modele.docx dans le dossier Dupont']);
    // L'équipe sait quel outil a marché la dernière fois ; elle ne reçoit rien d'autre de la recette.
    expect(turn.requests.at(-1)!.system).toContain('La dernière fois, cette étape a marché avec « copy_file ».');
    expect(turn.reply).not.toContain('Je garde la recette');
    expect((await book.all())[0]).toMatchObject({ uses: 1 });
  });

  it('une carte refusée arrête la recette, comme n’importe quelle demande', async () => {
    const jarvis = await kept({ confirm: ['create_folder', 'copy_file'] });
    jarvis.refuse();
    const turn = await jarvis.say('refais la recette dossier client');
    expect(turn.cards).toHaveLength(1);
    expect(turn.calls).toEqual([]);
    expect(turn.reply).toContain('tu as refusé');
    expect((await book.all())[0]!.uses).toBe(0);
  });

  it('un fichier disparu ou une valeur pas claire : rien ne part', async () => {
    const jarvis = await kept();
    const unsure = await jarvis.say('fais la recette dossier client avec 12 et Leroy');
    expect(unsure.calls).toEqual([]);
    expect(unsure.reply).toContain('Je ne sais pas quoi remplacer');
    rmSync(model);
    const gone = await jarvis.say('fais la recette dossier client pour Dupont');
    expect(gone.calls).toEqual([]);
    expect(gone.reply).toBe('Je ne lance pas la recette « Dossier client » : le fichier « modele.docx » n’est plus à sa place. Rien n’a été fait.');
  });

  it('à la voix : la liste, renommer, oublier (rangée, pas effacée)', async () => {
    const jarvis = await kept();
    expect((await jarvis.say('quelles recettes tu connais ?', SPEAKER)).reply).toBe('Je connais une recette : « Dossier client ».');
    expect((await jarvis.say('renomme la recette dossier client en Nouveau chantier')).reply).toContain('« Nouveau chantier »');
    expect((await jarvis.say('oublie la recette nouveau chantier')).reply).toContain('archives');
    expect((await jarvis.say('quelles recettes tu connais ?')).reply).toContain('encore aucune recette');
    expect(await book.all()).toHaveLength(1);
    // La cuisine n'est pas pour le carnet.
    expect((await jarvis.say('fais la recette des crêpes')).routes.at(-1)?.[1]).not.toBe('direct');
  });
});

describe('une demande proche, sans nommer la recette', () => {
  const ask = 'prépare un dossier sur le bureau pour Dupont';
  const allOfIt = 'prépare un dossier sur le bureau avec la copie du modele pour Dupont';
  const kept = async (choice: string) => {
    const jarvis = await start({ brain: ['fichiers'], scripts: { RECETTE: [{ say: choice }] } });
    await jarvis.say(ASKED);
    await jarvis.say('oui, appelle-la Dossier client');
    return jarvis;
  };

  it('le cerveau ne voit que le nom et la description, puis Jarvis demande', async () => {
    const jarvis = await kept('1');
    const turn = await jarvis.say(ask);
    expect(turn.who).toEqual(['RECETTE']);
    expect(JSON.stringify(turn.requests[0]!.messages)).not.toContain('demande ton accord');
    expect(turn.calls).toEqual([]);
    expect(turn.reply).toBe('Je refais ta recette « Dossier client », avec « Dupont » à la place de « Martin » ?');
    const yes = await jarvis.say('oui');
    expect(yes.calls.map((call) => call.name)).toEqual(['create_folder', 'copy_file']);
  });

  it('chaque étape est citée : la question se pose sans consulter le cerveau, et rien ne part avant le « oui » (lot 5b bis)', async () => {
    const jarvis = await kept('non');
    const turn = await jarvis.say(allOfIt);
    expect([turn.who, turn.calls]).toEqual([[], []]);
    expect(turn.reply).toBe('Je refais ta recette « Dossier client », avec « Dupont » à la place de « Martin » ?');
    expect((await jarvis.say('oui')).calls.map((call) => call.name)).toEqual(['create_folder', 'copy_file']);
  });

  it('« non » rend sa demande au chemin habituel ; dans le doute du cerveau aussi', async () => {
    const jarvis = await kept('1');
    await jarvis.say(ask);
    const no = await jarvis.say('non');
    expect(no.who[0]).toBe('tri');
    expect(JSON.stringify(no.requests.at(-1)!.messages)).toContain('prépare un dossier');
    const doubt = await (await kept('Peut-être la 1, je ne sais pas')).say(ask);
    expect(doubt.reply).not.toContain('Je refais');
  });
});

it('sans carnet de recettes ou sans chef d’orchestre : rien ne change', async () => {
  const without = await start({ deps: { recipes: undefined } });
  expect((await without.say(ASKED)).reply).not.toContain('recette');
  const all = vi.spyOn(book, 'all');
  const plain = await start({ orchestra: false });
  await plain.say('quelles recettes tu connais ?');
  expect(all).not.toHaveBeenCalled();
});
