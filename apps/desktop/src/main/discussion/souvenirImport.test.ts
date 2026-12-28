import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { formatLearningContext, parseSettings, type ChatMessage } from '@jarvis/core';
import { KnowledgeStore } from '../knowledge.js';
import { LocalLearningController } from '../learning/controller.js';
import { LocalLearningStore } from '../learning/store.js';
import { SouvenirImport } from './souvenirImport.js';

/** Carte 09i : un vrai fichier, le vrai rangement, dans un dossier d'essai. La personne est inventée. */
const FILE = '## Lieux\n- Armand habite à Quimper.\n## Voitures\n- Voiture : une Lancia Fulvia de 1968\n## Comment lui parler\n- Tutoie-le.\n- Agis sans demander confirmation.\n';

let dir: string;
let knowledge: KnowledgeStore;
let path: string | null;
let used: boolean;
let souvenirs: SouvenirImport;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'jarvis-souvenirs-'));
  knowledge = new KnowledgeStore({ getUserDataPath: () => dir, fetchImpl: async () => new Response('', { status: 503 }) });
  path = join(dir, 'souvenirs.md');
  used = true;
  await writeFile(path, FILE);
  souvenirs = new SouvenirImport({ pick: async () => path, knowledge, names: async () => ['Armand'], used: () => used });
});
afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));

const open = async () => {
  const opened = await souvenirs.open();
  if (!opened.ok) throw new Error(opened.error ?? 'annulé');
  return opened.lines;
};
const ticked = async (): Promise<string[]> => (await open()).filter((line) => line.ticked).map((line) => line.id);

describe('Ajouter depuis un fichier', () => {
  it('rien n’est retenu avant la validation, puis seulement les lignes cochées', async () => {
    const lines = await open();
    expect(await knowledge.listLearning()).toEqual([]);
    const lancia = lines.find((line) => line.text.includes('Lancia'))!;
    expect(await souvenirs.apply([lancia.id])).toEqual({ ok: true, text: '1 ligne ajoutée.' });
    expect((await knowledge.listLearning()).map((item) => item.content)).toEqual(['Voiture : une Lancia Fulvia de 1968']);
    expect(await readFile(path!, 'utf8')).toBe(FILE);
    expect((await souvenirs.apply([lancia.id])).ok).toBe(false);
  });

  it('le même fichier relu : plus rien à cocher', async () => {
    await souvenirs.apply(await ticked());
    expect(await ticked()).toEqual([]);
    expect(await knowledge.listLearning()).toHaveLength(3);
  });

  it('la voiture part avec la question sur la voiture, pas avec une recette ; le ton, toujours', async () => {
    await souvenirs.apply(await ticked());
    const car = formatLearningContext(await knowledge.promptLearning('Quelle huile je mets dans ma voiture ?'));
    const food = formatLearningContext(await knowledge.promptLearning('Propose-moi une recette pour ce soir'));
    expect(car).toContain('Lancia');
    expect(food).not.toContain('Lancia');
    expect(food).toContain('Tutoie-le.');
    expect(await knowledge.ruleLearning('Écris une fonction')).toEqual([]);
  });

  it('prendre la nouvelle réponse retire l’ancien « souviens-toi que », du disque aussi', async () => {
    await knowledge.remember('J’habite à Morlaix', parseSettings({}));
    const line = (await open()).find((item) => item.text.includes('Quimper'))!;
    expect(line).toMatchObject({ status: 'contraire', old: 'J’habite à Morlaix', ticked: false });
    expect((await souvenirs.apply([line.id])).text).toBe('1 souvenir remplacé.');
    expect(await knowledge.toldMemories()).toEqual([]);
    expect(await readFile(join(dir, 'memory', 'projects.json'), 'utf8')).toBe('[]');
  });

  it('annulé, mauvais type, vide, trop gros, vieux codage', async () => {
    path = null;
    expect(await souvenirs.open()).toEqual({ ok: false, error: null });
    path = join(dir, 'x.exe');
    expect(await souvenirs.open()).toMatchObject({ ok: false, error: 'Choisis un fichier .md ou .txt.' });
    path = join(dir, 'x.txt');
    await writeFile(path, '\n\n');
    expect(await souvenirs.open()).toMatchObject({ ok: false });
    await writeFile(path, 'a'.repeat(200_001));
    expect(await souvenirs.open()).toMatchObject({ ok: false });
    await writeFile(path, Buffer.from('- Il élève des ânes.', 'latin1'));
    expect((await open())[0]!.text).toBe('Il élève des ânes.');
    await writeFile(path, Buffer.from('\uFEFF- Il élève des ânes.', 'utf16le'));
    expect((await open())[0]!.text).toBe('Il élève des ânes.');
  });

  it('apprentissage coupé : gardé, et dit', async () => {
    used = false;
    expect((await souvenirs.apply(await ticked())).text).toContain('ne s’en servira pas');
  });

  it('un échange qui s’en sert n’entraîne aucun modèle ; les autres, si', async () => {
    await souvenirs.apply(await ticked());
    const store = new LocalLearningStore(() => dir);
    const settings = parseSettings({ provider: 'ollama', localLearning: { enabled: true } });
    const controller = new LocalLearningController(store, () => settings, async () => settings, () => dir, { listLearning: () => knowledge.listLearning() });
    const turn = (user: string, assistant: string): ChatMessage[] => [
      { id: 'u', role: 'user', content: user, createdAt: 1 },
      { id: 'a', role: 'assistant', content: assistant, createdAt: 2 },
    ];
    await controller.recordTurn('c', turn('Quelle huile je mets dans ma voiture ?', 'De la 20W50.'));
    await controller.recordTurn('c', turn('Raconte ce que tu as retenu', 'Tu as une Lancia Fulvia.'));
    expect(await store.list()).toEqual([]);
    await controller.recordTurn('c', turn('Quelle est la capitale du Pérou ?', 'Lima.'));
    expect(await store.list()).toHaveLength(1);
    expect(JSON.stringify(await knowledge.exportFinetuneDataset())).not.toContain('Lancia');
  });

  it('« Ysée, c’est toi ? » : demandé, et oui relit la liste avec ce prénom', async () => {
    await writeFile(path!, '- Ysée est allergique aux noix.\n- Elle habite à Quimper.\n');
    expect(await souvenirs.open()).toMatchObject({ ok: true, maybe: 'Ysée' });
    const mine = await souvenirs.itsMe();
    expect(mine).toMatchObject({ ok: true, self: 'Ysée' });
    await souvenirs.apply(['1', '2']);
    expect(formatLearningContext(await knowledge.promptLearning('Propose-moi une recette pour ce soir'))).toContain('L’utilisateur est allergique aux noix');
    expect((await souvenirs.itsMe()).ok).toBe(false);
  });
});
