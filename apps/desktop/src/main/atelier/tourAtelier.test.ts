import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMessage, ecrireStlBinaire, MoonrakerClient, PHONE_CANNOT_START, SPEAKER_CANNOT_START, type AtelierEtat, type ChatMessage } from '@jarvis/core';
import { FakeMoonraker } from '../../../../../packages/core/src/quotidien/fakeMoonraker.testkit.js';
import { dossierAtelier, lireFichierAtelier } from './atelierPC.js';
import {
  ATELIER_FILE_ABSENTE,
  ATELIER_FILE_AUTO,
  ATELIER_IMPRIMANTE_ABSENTE,
  ATELIER_SANS_OPENSCAD,
  tourAtelier,
  type AtelierDeps,
  type ImprimanteAtelier,
} from './tourAtelier.js';

/** Pavé plein fermé de L × W × H (12 triangles). */
function pave(L: number, W: number, H: number): Uint8Array {
  const p = [
    [0, 0, 0], [L, 0, 0], [L, W, 0], [0, W, 0],
    [0, 0, H], [L, 0, H], [L, W, H], [0, W, H],
  ] as const;
  const faces = [
    [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5],
    [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7],
  ];
  return ecrireStlBinaire(faces.flatMap((f) => f.flatMap((i) => [...p[i]!])));
}

let racine: string;
let rendus: string[];
let tranches: string[];

/** Faux OpenSCAD : un pavé plein aux cotes du premier `cube([…])` de la pièce. */
function deps(extra: Partial<AtelierDeps> = {}, imprimante: ImprimanteAtelier | null = null): AtelierDeps {
  return {
    racine,
    jour: () => '2026-11-23',
    volume: async () => ({ x: 250, y: 250, z: 250 }),
    imprimante: () => imprimante,
    programmes: {
      openscad: () => 'openscad.com',
      rendreStl: async (_exe, scad, stl) => {
        rendus.push(stl);
        const m = /cube\(\[([\d.]+), ([\d.]+), ([\d.]+)\]\)/.exec(await readFile(scad, 'utf8'))!;
        await writeFile(stl, pave(Number(m[1]), Number(m[2]), Number(m[3])));
        return { ok: true, message: 'Pièce dessinée.' };
      },
      rendreImage: async () => ({ ok: false }),
      trancher: async (stl, sortie) => {
        tranches.push(stl);
        const gcode = join(racine, 'plate_1.gcode');
        await writeFile(gcode, '; G-code de test\n');
        expect(sortie).toContain('-tranche');
        return {
          ok: true,
          message: 'Fichier préparé.',
          gcode,
          infos: {
            secondes: 1020, dureeTexte: '17m 0s', filamentMm: 1400, filamentG: 4.3, filamentCm3: 3.4, couches: 100,
            hauteurMax: 30, trancheur: 'OrcaSlicer 2.4.2', plateau: 'Cool Plate', imprimante: null, reglage: null,
            filament: 'Generic PETG', saveur: 'klipper', buse: 245, lit: 60, objets: [],
          },
        };
      },
    },
    ...extra,
  };
}

/**
 * Fausse imprimante : le vrai client Moonraker sur le faux Moonraker du cœur, dont la file d'attente
 * suit `job_queue.py` (ajout sans lancement, passage automatique, chargement au démarrage).
 */
class FausseImprimante extends MoonrakerClient implements ImprimanteAtelier {
  envois: { name: string; print: boolean }[] = [];
  constructor(etat = 'standby', readonly fake = new FakeMoonraker()) {
    super('http://printer.local:7125', 'synthetique-test-cle', fake.fetch);
    if (etat !== 'standby') fake.status = { ...fake.status, state: etat, filename: 'en-cours-synthetique-test.gcode', progress: 0.4 };
  }
  override async upload(name: string, bytes: Uint8Array, print: boolean): Promise<void> {
    this.envois.push({ name, print });
    await super.upload(name, bytes, print);
  }
}

/** Joue une phrase comme la session : réponse ajoutée avec son état. */
async function dire(
  messages: ChatMessage[],
  text: string,
  d: AtelierDeps,
  options: { place?: 'fenetre' | 'telephone' | 'enceinte'; confirm?: (s: string) => Promise<boolean> } = {},
): Promise<{ texte: string; etat?: AtelierEtat } | null> {
  const sortie = await tourAtelier(
    { text, messages, place: options.place ?? 'fenetre', confirm: options.confirm ?? (async () => false) },
    d,
  );
  messages.push(createMessage('user', text));
  if (sortie) messages.push({ ...createMessage('assistant', sortie.texte), ...(sortie.etat ? { atelier: sortie.etat } : {}) });
  return sortie;
}

beforeEach(async () => {
  racine = await mkdtemp(join(tmpdir(), 'jarvis-atelier-'));
  rendus = [];
  tranches = [];
});
afterEach(async () => {
  await rm(racine, { recursive: true, force: true });
});

describe('atelier dans la discussion, côté PC', () => {
  it('de la phrase à la pièce, puis une nouvelle version (l’ancienne gardée)', async () => {
    const messages: ChatMessage[] = [];
    const d = deps();
    const v1 = await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    expect(v1?.texte).toContain('Boîte de 80 × 50 × 30 mm.');
    expect(v1?.texte).toContain('imprime-la');
    expect(v1?.etat).toMatchObject({ etape: 'piece', dossier: 'boite-2026-11-23-1', versionChoisie: 1, plateau: { x: 250, y: 250 } });

    const v2 = await dire(messages, 'plus haute', d);
    expect(v2?.texte).toContain('Version 2 (Hauteur : 30 mm → 38 mm)');
    const etat = v2?.etat;
    if (etat?.etape !== 'piece') throw new Error('pas de pièce');
    expect(etat.versions.map((v) => v.numero)).toEqual([1, 2]);
    expect(existsSync(join(racine, 'boite-2026-11-23-1', 'v1.stl'))).toBe(true);
    expect(existsSync(join(racine, 'boite-2026-11-23-1', 'v2.stl'))).toBe(true);
    expect(existsSync(join(racine, 'boite-2026-11-23-1', 'v2.scad'))).toBe(true);

    // Deuxième pièce le même jour : autre dossier.
    const autre = await dire(messages, 'Fais-moi une boîte de 40 par 40 par 20', d);
    expect(autre?.etat).toMatchObject({ dossier: 'boite-2026-11-23-2' });
  });

  it('questions une à la fois, puis la pièce', async () => {
    const messages: ChatMessage[] = [];
    const q = await dire(messages, 'Fais-moi un support de téléphone', deps());
    expect(q?.etat).toMatchObject({ etape: 'question', mesure: 'angle' });
    expect(rendus).toHaveLength(0);
    expect(await dire(messages, 'Quelle heure est-il ?', deps())).toBeNull();
    // La question est passée : une autre réponse est venue entre-temps (ici, simulée).
    messages.push(createMessage('assistant', 'Il est 16 h.'));
    expect(await dire(messages, '70', deps())).toBeNull();
  });

  it('plus grande que la surface réglée : refusée, rien de rendu', async () => {
    const sortie = await dire([], 'Fais-moi une boîte de 280 par 100 par 40', deps());
    expect(sortie?.texte).toContain('250 × 250 × 250');
    // La question reste ouverte : « bon alors 240 par 100 par 40 » refait la pièce (nuit du 25 novembre).
    expect(sortie?.etat).toMatchObject({ etape: 'question', gabarit: 'boite' });
    expect(rendus).toHaveLength(0);
  });

  it('pièce qui ne s’imprime pas sans support : dit, avec l’endroit', async () => {
    // Faux OpenSCAD : une « table » de 80 × 50 × 30, plateau tenu par deux pieds à 60 mm l'un de l'autre.
    const morceau = (x0: number, x1: number, z0: number, z1: number) => {
      const p = [[x0, 0, z0], [x1, 0, z0], [x1, 50, z0], [x0, 50, z0], [x0, 0, z1], [x1, 0, z1], [x1, 50, z1], [x0, 50, z1]] as const;
      const faces = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
      return faces.flatMap((f) => f.flatMap((i) => [...p[i]!]));
    };
    const d = deps({
      programmes: {
        ...deps().programmes,
        rendreStl: async (_exe, _scad, stl) => {
          await writeFile(stl, ecrireStlBinaire([...morceau(0, 10, 0, 27), ...morceau(70, 80, 0, 27), ...morceau(0, 80, 27, 30)]));
          return { ok: true, message: 'Pièce dessinée.' };
        },
      },
    });
    const sortie = await dire([], 'Fais-moi une boîte de 80 par 50 par 30', d);
    expect(sortie?.texte).toMatch(/Sans support, ça risque de mal s’imprimer : Boîte : pont de (?:59,5|6\d(?:,\d)?) mm sans appui \(25 mm au plus\), à 27 mm de haut/);
    expect(sortie?.etat).toMatchObject({ etape: 'piece' });
  });

  it('composant à mesurer : la question, puis la mesure gardée dans composants-mesures.json', async () => {
    const messages: ChatMessage[] = [];
    const d = deps();
    await dire(messages, 'Fais-moi une boîte de 120 par 100 par 40', d);
    const q1 = await dire(messages, 'mets des plots pour l’ESP32', d);
    expect(q1?.texte).toMatch(/Mesure 1 sur 5 : la longueur de la carte/);
    expect(q1?.etat).toMatchObject({ etape: 'mesure', composant: 'esp32_s3_devkitc_1_borniers', champ: 'longueur' });
    const q2 = await dire(messages, '62', d);
    expect(q2?.texte).toMatch(/^Mesure 2 sur 5 : la largeur de la carte/);
    const fichier = JSON.parse(await readFile(join(racine, 'composants-mesures.json'), 'utf8'));
    expect(fichier.composants).toEqual({ esp32_s3_devkitc_1_borniers: { longueur: 62 } });
    // Une autre discussion le lendemain : la mesure déjà donnée n'est pas redemandée.
    const autre: ChatMessage[] = [];
    await dire(autre, 'Fais-moi une boîte de 120 par 100 par 40', d);
    expect((await dire(autre, 'mets des plots pour l’ESP32', d))?.texte).toMatch(/^Mesure 2 sur 5/);
  });

  it('ampli et micro : posés sans question avec des cotes par défaut, dites « à vérifier », jamais écrites', async () => {
    const messages: ChatMessage[] = [];
    const d = deps();
    await dire(messages, 'Fais-moi une boîte de 120 par 100 par 40', d);
    const ampli = await dire(messages, 'pose l’ampli dans la boîte', d);
    expect(ampli?.etat).toMatchObject({ etape: 'piece', versionChoisie: 2 });
    expect(ampli?.texte).toMatch(/Pour ampli I2S MAX98357A, j'ai pris mes cotes par défaut \(celles des modules les plus courants, pas les tiens\) : à vérifier sur ta pièce avant d'imprimer\. Pour donner les tiennes : « je veux mesurer l'ampli »/);
    const micro = await dire(messages, 'pose le micro dans la boîte', d);
    expect(micro?.etat).toMatchObject({ etape: 'piece', versionChoisie: 3 });
    expect(micro?.texte).toMatch(/cotes par défaut/);
    // Rien d'inventé sur le disque : ni mesure, ni cote « trouvée ».
    expect(existsSync(join(racine, 'composants-mesures.json'))).toBe(false);
    expect(existsSync(join(racine, 'composants-cotes.json'))).toBe(false);
    // À l'enceinte : une phrase courte.
    const voix: ChatMessage[] = [];
    await dire(voix, 'Fais-moi une boîte de 120 par 100 par 40', d, { place: 'enceinte' });
    expect((await dire(voix, 'pose l’ampli dans la boîte', d, { place: 'enceinte' }))?.texte).toMatch(/Cotes par défaut pour ampli I2S MAX98357A : à vérifier\./);
  });

  it('haut-parleur : pas encore tenu, mais sa place par défaut est dite « à vérifier »', async () => {
    const messages: ChatMessage[] = [];
    const d = deps();
    await dire(messages, 'Fais-moi une boîte de 120 par 100 par 40', d);
    const r = await dire(messages, 'pose le haut-parleur dans la boîte', d);
    expect(r?.texte).toMatch(/compte environ 40 mm de diamètre et 20 mm de profondeur : ce sont des cotes par défaut pour un haut-parleur rond courant de 40 mm, à vérifier sur le tien/);
  });

  it('« je veux mesurer l’ampli » : ses mesures remplacent les cotes par défaut ; « oublie mes mesures » les met de côté', async () => {
    const messages: ChatMessage[] = [];
    const d = deps();
    const q1 = await dire(messages, 'je veux mesurer l’ampli', d);
    expect(q1?.texte).toMatch(/^D'accord : tes mesures remplaceront mes cotes par défaut\. .*Mesure 1 sur 5 : la longueur de la carte/);
    const reponses = ['20', '18', '1,6', '9'];
    for (const [i, r] of reponses.entries()) expect((await dire(messages, r, d))?.texte).toMatch(new RegExp(`^Mesure ${i + 2} sur 5`));
    const fin = await dire(messages, '3', d);
    expect(fin?.texte).toMatch(/^C'est noté : j'ai tes mesures pour ampli I2S MAX98357A, elles remplacent mes cotes par défaut\./);
    const fichier = JSON.parse(await readFile(join(racine, 'composants-mesures.json'), 'utf8'));
    expect(fichier.composants.max98357a).toEqual({ longueur: 20, largeur: 18, epaisseur: 1.6, hauteur_dessus: 9, hauteur_dessous: 3 });
    // Posé ensuite : ce sont ses mesures, plus un mot sur des cotes par défaut.
    await dire(messages, 'Fais-moi une boîte de 120 par 100 par 40', d);
    expect((await dire(messages, 'pose l’ampli dans la boîte', d))?.texte).not.toMatch(/cotes par défaut/);
    const oubli = await dire(messages, 'oublie mes mesures de l’ampli', d);
    expect(oubli?.texte).toMatch(/^C'est fait : j'ai mis de côté tes 5 mesures pour ampli I2S MAX98357A/);
    const apres = JSON.parse(await readFile(join(racine, 'composants-mesures.json'), 'utf8'));
    expect(apres.composants.max98357a).toBeUndefined();
    expect(apres.mises_de_cote.max98357a[0].champs).toMatchObject({ longueur: 20 });
    expect((await dire([], 'oublie mes mesures', d))?.texte).toBe("Je n'ai aucune mesure de toi à oublier.");
  });

  it('sans OpenSCAD : dit, rien inventé', async () => {
    const sortie = await dire([], 'Fais-moi une boîte de 80 par 50 par 30', deps({ programmes: { ...deps().programmes, openscad: () => null } }));
    expect(sortie).toEqual({ texte: ATELIER_SANS_OPENSCAD });
  });

  it('imprimer : tranche, carte avec temps, filament et plaque, puis Moonraker', async () => {
    const imprimante = new FausseImprimante();
    const d = deps({}, imprimante);
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    let carte = '';
    const sortie = await dire(messages, 'Imprime-la', d, {
      confirm: async (texte) => {
        carte = texte;
        return true;
      },
    });
    expect(carte).toBe(
      "Lancer l'impression de « boîte », version 1. Environ 17 min et 4,3 g de filament (1,40 m). Plaque : Cool Plate, lit 60 °C, buse 245 °C, filament Generic PETG. Vérifie que le plateau est vide.",
    );
    expect(imprimante.envois).toEqual([{ name: 'boite-2026-11-23-1-v1.gcode', print: true }]);
    expect(sortie?.texte).toBe('Impression lancée : boite-2026-11-23-1-v1.gcode.');
    if (sortie?.etat?.etape !== 'piece') throw new Error('pas de pièce');
    expect(sortie.etat.versions[0]).toMatchObject({ temps: '17m 0s', filament: '4,3 g' });
  });

  it('carte refusée : rien envoyé', async () => {
    const imprimante = new FausseImprimante();
    const d = deps({}, imprimante);
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    const sortie = await dire(messages, 'imprime la version 1', d, { confirm: async () => false });
    expect(sortie?.texte).toBe("Rien n'a été lancé.");
    expect(imprimante.envois).toEqual([]);
  });

  it('« imprime-la » pendant une impression : carte « Ajouter à la file d’attente », envoi sans lancer, file relue', async () => {
    const imprimante = new FausseImprimante('printing');
    const d = deps({}, imprimante);
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    let carte = '';
    const sortie = await dire(messages, 'Imprime-la', d, {
      confirm: async (texte) => {
        carte = texte;
        return true;
      },
    });
    expect(carte).toMatch(/^L'imprimante est occupée\. Ajouter à la file d'attente « boîte », version 1\. Environ 17 min/);
    expect(carte).toContain('Rien ne sera lancé');
    expect(imprimante.envois).toEqual([{ name: 'boite-2026-11-23-1-v1.gcode', print: false }]);
    expect(imprimante.fake.queue.map((j) => j.filename)).toEqual(['boite-2026-11-23-1-v1.gcode']);
    expect(imprimante.fake.queueState).toBe('paused');
    // L'impression en cours n'a pas bougé, et rien n'a été lancé ni relancé.
    expect(imprimante.fake.status).toMatchObject({ state: 'printing', filename: 'en-cours-synthetique-test.gcode' });
    expect(imprimante.fake.calls).not.toContain('POST /printer/print/start');
    expect(imprimante.fake.calls).not.toContain('POST /server/job_queue/start');
    expect(imprimante.fake.calls.filter((c) => c.startsWith('POST /printer/'))).toEqual([]);
    // Relue après l'ajout.
    expect(imprimante.fake.calls.slice(-1)).toEqual(['GET /server/job_queue/status']);
    expect(sortie?.texte).toBe(
      "« boîte », version 1, est dans la file d'attente : boite-2026-11-23-1-v1.gcode. Rien n'est lancé, la file reste en pause. Quand le plateau sera vide, dis-moi « le plateau est vide, lance la suivante ».",
    );
    // Fin de l'impression en cours : la file en pause ne lance rien toute seule.
    imprimante.fake.finishPrint();
    expect(imprimante.fake.status.state).toBe('complete');
    expect(imprimante.fake.queue).toHaveLength(1);
  });

  it('« mets-la dans la file » : carte refusée, rien envoyé ; deuxième pièce derrière la première', async () => {
    const imprimante = new FausseImprimante('printing');
    const d = deps({}, imprimante);
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    const non = await dire(messages, 'Mets-la dans la file', d, { confirm: async () => false });
    expect(non?.texte).toBe("Rien n'a été ajouté à la file.");
    expect(imprimante.envois).toEqual([]);
    expect(imprimante.fake.queue).toEqual([]);

    let carte = '';
    await dire(messages, 'mets la version 1 dans la file d’attente', d, { confirm: async (t) => ((carte = t), true) });
    expect(carte).toMatch(/^Ajouter à la file d'attente « boîte », version 1\./);
    await dire(messages, 'plus haute', d);
    const deux = await dire(messages, 'ajoute-la à la file', d, { confirm: async () => true });
    expect(deux?.texte).toContain('version 2, est dans la file d\'attente (place 2 sur 2)');
    expect(imprimante.fake.queue.map((j) => j.filename)).toEqual(['boite-2026-11-23-1-v1.gcode', 'boite-2026-11-23-1-v2.gcode']);
  });

  it('téléphone, lancement coupé (printer.phoneStart: false) : ni « imprime-la » ni « lance la suivante », la file reste permise', async () => {
    const imprimante = new FausseImprimante();
    const d = deps({ telephonePeutLancer: () => false }, imprimante);
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d, { place: 'telephone' });
    const cartes: string[] = [];
    const confirm = async (t: string) => (cartes.push(t), true);

    const imprime = await dire(messages, 'Imprime-la', d, { place: 'telephone', confirm });
    expect(imprime?.texte).toBe(PHONE_CANNOT_START);
    expect(imprime?.etat).toMatchObject({ etape: 'piece', versionChoisie: 1 });
    const suivante = await dire(messages, 'Le plateau est vide, lance la suivante', d, { place: 'telephone', confirm });
    expect(suivante?.texte).toBe(PHONE_CANNOT_START);
    expect(cartes).toEqual([]);
    expect(tranches).toEqual([]);
    expect(imprimante.envois).toEqual([]);

    const file = await dire(messages, 'Mets-la dans la file', d, { place: 'telephone', confirm });
    expect(file?.texte).toContain("est dans la file d'attente");
    expect(imprimante.envois).toEqual([{ name: 'boite-2026-11-23-1-v1.gcode', print: false }]);
    expect(imprimante.fake.queue.map((j) => j.filename)).toEqual(['boite-2026-11-23-1-v1.gcode']);
    expect(imprimante.fake.status.state).toBe('standby');
  });

  it('téléphone, réglage absent : comme avant, le lancement passe par la carte', async () => {
    const imprimante = new FausseImprimante();
    const d = deps({}, imprimante);
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d, { place: 'telephone' });
    let carte = '';
    await dire(messages, 'Imprime-la', d, { place: 'telephone', confirm: async (t) => ((carte = t), false) });
    expect(carte).toMatch(/^Lancer l'impression de « boîte », version 1\./);
    expect(imprimante.envois).toEqual([]);
  });

  it('les deux vues (trois quarts, dessus) sont posées sur la version quand le PC sait les faire', async () => {
    const d = deps();
    d.programmes.rendreVues = async (_exe, dossier, numero) => {
      await writeFile(join(dossier, `v${numero}.png`), 'x');
      return { troisQuarts: `v${numero}.png`, dessus: `v${numero}-dessus.png` };
    };
    const v1 = await dire([], 'Fais-moi une boîte de 80 par 50 par 30', d);
    const etat = v1?.etat as Extract<AtelierEtat, { etape: 'piece' }>;
    expect(etat.versions[0]).toMatchObject({ image: 'v1.png', imageDessus: 'v1-dessus.png' });
  });

  it('même version deux fois : un nouveau nom, jamais le fichier en cours écrasé', async () => {
    const imprimante = new FausseImprimante('printing');
    imprimante.fake.status = { ...imprimante.fake.status, filename: 'boite-2026-11-23-1-v1.gcode' };
    imprimante.fake.files.push({ path: 'boite-2026-11-23-1-v1.gcode', size: 10 });
    const d = deps({}, imprimante);
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    await dire(messages, 'Mets-la dans la file', d, { confirm: async () => true });
    expect(imprimante.envois).toEqual([{ name: 'boite-2026-11-23-1-v1-2.gcode', print: false }]);
    expect(imprimante.fake.status.filename).toBe('boite-2026-11-23-1-v1.gcode');
  });

  it('passage automatique ou chargement au démarrage réglés : refus avant la carte, rien envoyé', async () => {
    for (const reglage of [{ automatic_transition: 'True' }, { load_on_startup: 'true' }]) {
      const imprimante = new FausseImprimante('printing');
      imprimante.fake.jobQueue = reglage;
      const d = deps({}, imprimante);
      const messages: ChatMessage[] = [];
      await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
      let carte = false;
      const sortie = await dire(messages, 'Imprime-la', d, { confirm: async () => ((carte = true), true) });
      expect(sortie?.texte).toBe(ATELIER_FILE_AUTO);
      expect(carte).toBe(false);
      expect(imprimante.envois).toEqual([]);
    }
    const sansFile = new FausseImprimante('printing');
    sansFile.fake.jobQueue = null;
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', deps({}, sansFile));
    expect((await dire(messages, 'Imprime-la', deps({}, sansFile), { confirm: async () => true }))?.texte).toBe(ATELIER_FILE_ABSENTE);
    expect(sansFile.envois).toEqual([]);
  });

  it('file laissée « ready » par quelqu’un : mise en pause avant l’ajout, l’impression en cours continue', async () => {
    const imprimante = new FausseImprimante('printing');
    imprimante.fake.queueState = 'ready';
    const d = deps({}, imprimante);
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    const sortie = await dire(messages, 'Imprime-la', d, { confirm: async () => true });
    expect(imprimante.fake.calls.indexOf('POST /server/job_queue/pause')).toBeLessThan(imprimante.fake.calls.indexOf('POST /server/files/upload'));
    expect(imprimante.fake.queueState).toBe('paused');
    expect(imprimante.fake.status.state).toBe('printing');
    expect(sortie?.texte).toContain("J'ai mis la file en pause");
  });

  it('« le plateau est vide, lance la suivante » : seule façon de relancer, après une carte, imprimante libre', async () => {
    const imprimante = new FausseImprimante('printing');
    const d = deps({}, imprimante);
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    await dire(messages, 'Imprime-la', d, { confirm: async () => true });

    // Sans « plateau vide », rien n'est relancé.
    // (L'atelier le dit lui-même, au lieu de laisser la phrase partir à la musique : « morceau suivant ».)
    expect((await dire(messages, 'lance la suivante', d, { confirm: async () => true }))?.texte).toContain('le plateau est vide');
    // Impression encore en cours : refus, sans carte.
    let carte = '';
    const tot = await dire(messages, 'Le plateau est vide, lance la suivante', d, { confirm: async (t) => ((carte = t), true) });
    expect(tot?.texte).toContain('encore en cours');
    expect(carte).toBe('');
    // Fin, carte refusée : rien.
    imprimante.fake.finishPrint();
    const non = await dire(messages, 'Le plateau est vide, lance la suivante', d, { confirm: async () => false });
    expect(non?.texte).toBe("Rien n'a été lancé.");
    expect(imprimante.fake.status.state).toBe('complete');
    // Depuis une enceinte : jamais.
    expect((await dire(messages, 'Le plateau est vide, lance la suivante', d, { place: 'enceinte', confirm: async () => true }))?.texte).toBe(SPEAKER_CANNOT_START);
    // Accord : lancée directement, retirée de la file, la file reste en pause.
    const oui = await dire(messages, 'Jarvis, le plateau est vide, lance la suivante', d, { confirm: async (t) => ((carte = t), true) });
    expect(carte).toContain('boite-2026-11-23-1-v1.gcode');
    expect(oui?.texte).toBe('Impression lancée : boite-2026-11-23-1-v1.gcode.');
    expect(imprimante.fake.status).toMatchObject({ state: 'printing', filename: 'boite-2026-11-23-1-v1.gcode' });
    expect(imprimante.fake.queue).toEqual([]);
    expect(imprimante.fake.queueState).toBe('paused');
    expect(imprimante.fake.calls).not.toContain('POST /server/job_queue/start');
    // File vide ensuite.
    imprimante.fake.finishPrint();
    expect((await dire(messages, 'le plateau est vide, lance la suivante', d, { confirm: async () => true }))?.texte).toContain('vide');
  });

  it('jamais depuis une enceinte, et imprimante non réglée : le fichier est prêt, rien envoyé', async () => {
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', deps());
    const enceinte = await dire(messages, 'Imprime-la', deps({}, new FausseImprimante()), { place: 'enceinte' });
    expect(enceinte?.texte).toBe(SPEAKER_CANNOT_START);
    expect(tranches).toHaveLength(0);
    messages.pop();
    messages.pop();
    const sansImprimante = await dire(messages, 'Imprime-la', deps());
    expect(sansImprimante?.texte).toContain(ATELIER_IMPRIMANTE_ABSENTE);
  });

  it('la fenêtre ne lit que les fichiers des pièces', async () => {
    const messages: ChatMessage[] = [];
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', deps());
    const stl = await lireFichierAtelier('boite-2026-11-23-1', 'v1.stl', racine);
    expect(stl.byteLength).toBeGreaterThan(84);
    await expect(lireFichierAtelier('..', 'v1.stl', racine)).rejects.toThrow('refusé');
    await expect(lireFichierAtelier('boite-2026-11-23-1', 'v1.scad', racine)).rejects.toThrow('refusé');
    await expect(lireFichierAtelier('boite-2026-11-23-1', '..\\..\\secret.stl', racine)).rejects.toThrow('refusé');
    expect(dossierAtelier('a/b', racine)).toBeNull();
    expect(dossierAtelier('boite-2026-11-23-1', racine)).toBe(join(racine, 'boite-2026-11-23-1'));
  });
});

describe('« où est le fichier STL ? » (Live 5.0.81, 26 novembre)', () => {
  it('dit le dossier de la pièce et ses fichiers, et l’ouvre depuis la fenêtre', async () => {
    const messages: ChatMessage[] = [];
    const ouverts: string[] = [];
    const d = deps({ ouvrirDossier: (chemin) => ouverts.push(chemin) });
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    const sortie = await dire(messages, 'Tu peux me montrer où est le fichier STL de la boîte ?', d);
    const dossier = join(racine, 'boite-2026-11-23-1');
    expect(sortie?.texte).toContain(`Les fichiers de cette pièce sont dans le dossier ${dossier}.`);
    expect(sortie?.texte).toContain('Pour la version 1 : v1.stl.');
    expect(sortie?.texte).toContain('Je l’ouvre.');
    expect(ouverts).toEqual([dossier]);
    // La pièce reste à l'écran : la phrase suivante la change toujours.
    expect(sortie?.etat).toMatchObject({ etape: 'piece', versionChoisie: 1 });
    const suite = await dire(messages, 'plus haute', d);
    expect(suite?.texte).toContain('Version 2');
  });

  it('un nom de fichier dicté avec sa date : les fichiers, jamais une mesure', async () => {
    const messages: ChatMessage[] = [];
    const d = deps();
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    const sortie = await dire(messages, 'boîte 2026-11-23 v1', d);
    expect(sortie?.texte).toContain('Les fichiers de cette pièce sont dans le dossier');
    expect(sortie?.texte).not.toContain('hors des limites');
    // Sans moyen d'ouvrir (téléphone, essais) : le chemin est dit, rien n'est ouvert.
    expect(sortie?.texte).not.toContain('Je l’ouvre.');
  });

  it('objet sans modèle (Live 5.0.82, 7 décembre) : la forme approchante, de la fenêtre, du téléphone et d’une enceinte', async () => {
    for (const place of ['fenetre', 'telephone', 'enceinte'] as const) {
      const messages: ChatMessage[] = [];
      const d = deps();
      const proposition = await dire(messages, 'Je souhaite que tu modélises une tour de 5 cm de haut par 6 de large.', d, { place });
      expect(proposition?.texte, place).toBe("Je n'ai pas de modèle de tour : je te fais un bloc plein de 6 × 6 × 5 cm, ça te va ? Dis « oui », ou donne-moi d'autres cotes.");
      const piece = await dire(messages, 'oui', d, { place });
      expect(piece?.etat, place).toMatchObject({ etape: 'piece', gabarit: 'socle' });
      if (piece?.etat?.etape === 'piece') expect(piece.etat.versions[0]?.taille, place).toEqual([60, 60, 50]);
    }
  });

  it('depuis le téléphone ou une enceinte : rien n’est ouvert sur le PC', async () => {
    const messages: ChatMessage[] = [];
    const ouverts: string[] = [];
    const d = deps({ ouvrirDossier: (chemin) => ouverts.push(chemin) });
    await dire(messages, 'Fais-moi une boîte de 80 par 50 par 30', d);
    const telephone = await dire(messages, 'où est le fichier stl', d, { place: 'telephone' });
    expect(telephone?.texte).toContain('v1.stl');
    const enceinte = await dire(messages, 'où est le fichier stl', d, { place: 'enceinte' });
    expect(enceinte?.texte).toContain('sur le PC');
    expect(ouverts).toEqual([]);
  });
});
