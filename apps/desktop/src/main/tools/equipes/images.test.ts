import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSettings, sidecarText, teamOnlyTools, teamToolView, ToolManager, type ImageProject, type ToolTurn } from '@jarvis/core';
import { ForgeError } from '../../images/ForgeClient.js';
import { ImagesService, type DirectGenerateInput } from '../../images/ImagesService.js';
import { createImagesPort } from '../../images/teamPort.js';
import { createTeamImageTools } from './images.js';

/**
 * Outils manquants, lot 3b : vrai dossier d'images (temporaire), vrai `ImagesService` dont la
 * génération est remplacée : ni Forge, ni carte graphique, ni téléphone, ni fenêtre.
 */
const root = mkdtempSync(join(tmpdir(), 'jarvis-images-faites-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
const forgeDir = join(root, 'forge');
let outputRoot = '';
let count = 0;
let enabled = true;
let openAfter = true;
let opened: string[] = [];
let sent: string[] = [];
let devices: { id: string; name: string }[] | null = [{ id: 't', name: 'iPhone' }];
let refusal = '';
let seen = true;

const service = new ImagesService({ getSettings: () => parseSettings({ images: { enabled, outputRoot, forgeDir, openAfterGeneration: openAfter } }) });
const direct = vi.spyOn(service, 'generateDirect');
const fromPhoto = vi.spyOn(service, 'generate');

const payload = { prompt: 'x', negative_prompt: 'blurry', width: 1024, height: 1024, steps: 30, cfg_scale: 5, sampler_name: 'Euler a', scheduler: 'Karras' } as Parameters<typeof sidecarText>[0]['payload'];

/** Une image d'Imager sur le disque, avec ou sans son `.txt`. */
function made(day: string, name: string, request: string | null, extra: Partial<Parameters<typeof sidecarText>[0]> = {}, project: ImageProject = 'perso'): string {
  const folder = join(outputRoot, project, day);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${name}.png`), 'png');
  if (request) writeFileSync(join(folder, `${name}.txt`), sidecarText({ project, userPrompt: request, payload, seed: 7, createdAt: new Date(), ...extra }));
  return join(folder, `${name}.png`);
}

beforeEach(() => {
  outputRoot = join(root, `images-${(count += 1)}`);
  mkdirSync(join(forgeDir, 'models', 'Stable-diffusion'), { recursive: true });
  writeFileSync(join(forgeDir, 'models', 'Stable-diffusion', 'photo.safetensors'), '');
  enabled = true;
  openAfter = true;
  opened = [];
  sent = [];
  devices = [{ id: 't', name: 'iPhone' }];
  refusal = '';
  seen = true;
  const result = (path: string) => async () => ({ project: 'perso', folder: outputRoot, files: [{ png: path, txt: '', seed: 7, preview: '' }], width: 1024, height: 1024, durationMs: 1000, warnings: [], finalPrompt: 'y', refined: null, checkpoint: null, subjectType: 'autre', render: 'auto' }) as never;
  direct.mockReset().mockImplementation(result(join(outputRoot, 'neuve.png')));
  fromPhoto.mockReset().mockImplementation(result(join(outputRoot, 'neuve.png')));
});

function use(name: string, args: Record<string, unknown>, request: string, turn: Partial<ToolTurn> = {}) {
  const port = createImagesPort(service, {
    openPath: async (path) => (opened.push(path), refusal),
    windowTitled: async () => seen,
    phone: {
      devices: () => devices,
      send: (_id, path) => (sent.push(path), { id: 'a', nom: 'x.png', genre: 'image', taille: 3, quand: 1 }),
      notify: async () => true,
    },
  });
  const manager = new ToolManager().registerAll(teamOnlyTools(createTeamImageTools(port)));
  return teamToolView(manager, 'images', { request, turn: { place: 'fenetre', ...turn } }).execute(
    { id: '1', name, arguments: args },
    { requestConfirmation: async () => { throw new Error('aucune carte attendue'); } },
  );
}

const lastDirect = (): DirectGenerateInput => direct.mock.calls.at(-1)![0];

describe('retrouver les images', () => {
  it('la plus récente d’abord, tous projets, et seulement celles d’Imager', async () => {
    const old = made('2026-12-20', '101500-un-renard-1', 'un renard roux');
    const second = made('2026-12-24', '090000-une-tasse-1', 'une tasse', {}, 'vx');
    const twins = [made('2026-12-24', '141000-une-maison-1', 'une maison au toit rouge'), made('2026-12-24', '141000-une-maison-2', 'une maison au toit rouge')];
    // Rien de tout ça n'est une image d'Imager.
    for (const name of ['141000-une-maison-1-grand', '141000-une-maison-1-nb', 'vacances', '141000-photo-source']) made('2026-12-24', name, null);
    made('2026-12-24', '235959-photo-jointe-1', null, {}, '_references' as ImageProject);
    made('bureau', '235959-ailleurs-1', null);
    expect((await service.recentImages(10)).map((image) => image.path)).toEqual([...twins, second, old]);
    expect((await service.recentImages(2)).map((image) => image.path)).toEqual(twins);

    const list = await use('images_dernieres', { nombre: 2 }, 'Montre-moi mes deux dernières images');
    expect(list.status).toBe('ok');
    expect(list.content.split('\n')).toHaveLength(3);
    expect(list.content).toContain(`« une maison au toit rouge »`);
    const fox = await use('images_dernieres', { mots: 'renard' }, 'Retrouve l’image du renard');
    expect(fox.content).toMatch(/^1 image avec « renard » :\n4\. « un renard roux » \(le 20 décembre à 10 h 15\) : /u);
    expect((await use('images_dernieres', { mots: 'bateau' }, 'Retrouve l’image du bateau')).content).toMatch(/Aucune image ne parle de « bateau »/);
  });

  it('dossier vide ou absent : dit, sans erreur ; module coupé : outils absents', async () => {
    expect((await use('images_dernieres', {}, 'Mes dernières images')).content).toBe('Échec : je n’ai trouvé aucune image faite par Jarvis Imager.');
    expect((await use('image_montrer', {}, 'Montre la dernière image')).content).toBe('Échec : je n’ai trouvé aucune image faite par Jarvis Imager.');
    enabled = false;
    expect((await use('image_montrer', {}, 'Montre la dernière image')).status).toBe('error');
  });
});

describe('image_montrer', () => {
  it('à l’écran du PC : la dernière, vérifiée par sa fenêtre', async () => {
    made('2026-12-20', '101500-un-renard-1', 'un renard roux');
    const path = made('2026-12-24', '141000-une-maison-1', 'une maison');
    const shown = await use('image_montrer', { image: 'renard' }, 'Montre-moi la dernière image');
    expect(opened).toEqual([path]);
    expect(shown.content).toMatch(/^À l’écran du PC : « une maison »/);
    seen = false;
    expect((await use('image_montrer', {}, 'Montre-moi la dernière image')).content).toMatch(/pas pu (?:le )?vérifier/);
    refusal = 'aucune application';
    expect((await use('image_montrer', {}, 'Montre-moi la dernière image')).content).toMatch(/^Échec : Windows n’a pas ouvert/);
    expect(sent).toEqual([]);
  });

  it('sur le téléphone, même demandé à une enceinte ; plusieurs téléphones : la question', async () => {
    const path = made('2026-12-24', '141000-une-maison-1', 'une maison');
    const told = await use('image_montrer', {}, 'Montre la dernière image sur mon téléphone', { place: 'enceinte' });
    expect(told.content).toMatch(/^Envoyée sur « iPhone » : « une maison »/);
    expect(sent).toEqual([path]);
    expect(opened).toEqual([]);
    devices = [{ id: 'a', name: 'iPhone' }, { id: 'b', name: 'Tablette' }];
    expect(await use('image_montrer', { ou: 'telephone' }, 'Envoie-la sur mon téléphone')).toMatchObject({ status: 'error', ask: { question: 'Sur quel téléphone ?' } });
    devices = null;
    expect((await use('image_montrer', { ou: 'telephone' }, 'Envoie-la')).content).toMatch(/accès depuis le téléphone est coupé/);
    expect(sent).toHaveLength(1);
  });

  it('demandé depuis le téléphone : l’image part avec la réponse, rien ne s’ouvre sur le PC', async () => {
    const path = made('2026-12-24', '141000-une-maison-1', 'une maison');
    const shown = await use('image_montrer', {}, 'Montre-moi la dernière image', { place: 'telephone' });
    expect(shown.content).toContain(path);
    expect(opened).toEqual([]);
    await use('image_montrer', {}, 'Montre la dernière image sur l’écran du PC', { place: 'telephone' });
    expect(opened).toEqual([path]);
  });
});

describe('image_refaire', () => {
  it('repart de la demande d’origine, avec les mots de l’utilisateur et la même graine', async () => {
    made('2026-12-24', '141000-une-maison-1', 'une maison au toit rouge', { checkpoint: 'photo.safetensors', direct: 'complétée par Imager (règles seules)' }, 'vx');
    const outcome = await use('image_refaire', { changement: 'ajoute un chien', image: 'toit' }, 'Refais la dernière image avec le toit jaune');
    expect(lastDirect()).toEqual({ prompt: 'une maison au toit jaune', negative: '', project: 'vx', seed: 7, format: 'carre', checkpoint: 'photo.safetensors', improve: true });
    expect(outcome.status).toBe('ok');
    expect(outcome.content).toMatch(/^Refaite avec « le toit jaune », à partir de « une maison au toit rouge ».*L’image d’avant est gardée\.\n/u);
    expect(opened).toEqual([join(outputRoot, 'neuve.png')]);
  });

  it('sans changement : une autre graine ; un modèle disparu du disque n’est pas demandé', async () => {
    made('2026-12-24', '141000-une-maison-1', 'une maison', { checkpoint: 'parti.safetensors' });
    openAfter = false;
    await use('image_refaire', {}, 'Refais la dernière image');
    expect(lastDirect()).toEqual({ prompt: 'une maison', negative: '', project: 'perso', format: 'carre', improve: true });
    expect(opened).toEqual([]);
  });

  it('envoyée telle quelle : elle le reste, avec ses réglages', async () => {
    made('2026-12-24', '141000-une-maison-1', 'a red house', { direct: 'envoyée telle quelle' });
    await use('image_refaire', { changement: 'darker' }, 'Je la voudrais darker');
    expect(lastDirect()).toMatchObject({ prompt: 'a red house, darker', negative: 'blurry', improve: false, steps: 30, cfg: 5, sampler: 'Euler a', scheduler: 'Karras' });
  });

  it('faite depuis une photo : la même photo, si elle est dans le dossier des images', async () => {
    const photo = join(outputRoot, 'perso', '2026-12-24', '141000-photo-source.jpg');
    made('2026-12-24', '141000-photo-1', 'la même en peinture', { sourceImage: photo, fidelity: 0.45 });
    await use('image_refaire', {}, 'Refais la dernière image en plus sombre');
    expect(fromPhoto).not.toHaveBeenCalled(); // la photo n'est plus là
    writeFileSync(photo, 'jpg');
    await use('image_refaire', {}, 'Refais la dernière image en plus sombre');
    expect(fromPhoto.mock.calls[0]![0]).toEqual({ prompt: 'la même en peinture, plus sombre', project: 'perso', seed: 7, initImage: { path: photo, fidelity: 0.45 } });
  });

  it('pas de demande gardée, ou Forge en panne : dit tel quel, rien n’est annoncé', async () => {
    made('2026-12-24', '141000-une-maison-1', null);
    const lost = await use('image_refaire', {}, 'Refais la dernière image');
    expect(lost.status).toBe('error');
    expect(lost.content).toMatch(/pas gardé la demande/);
    expect(direct).not.toHaveBeenCalled();
    made('2026-12-24', '150000-une-tasse-1', 'une tasse');
    direct.mockRejectedValue(new ForgeError('unreachable', 'Forge ne répond pas.'));
    const down = await use('image_refaire', {}, 'Refais la dernière image');
    expect(down).toMatchObject({ status: 'error' });
    expect(down.content).toMatch(/^Forge ne répond pas\./);
    expect(direct).toHaveBeenCalledTimes(1); // jamais refait tout seul
  });
});
