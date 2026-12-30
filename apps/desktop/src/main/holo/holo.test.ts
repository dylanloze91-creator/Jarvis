import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AVERTISSEMENT_IMPORTE,
  ecrireStlBinaire,
  HOLO_COUPE,
  HOLO_ENCEINTE,
  HOLO_FERME,
  HOLO_FICHIERS,
  HOLO_OUVERT,
  HOLO_PARTIE_DE_BASE,
  HOLO_PARTIE_IMPORTEE,
  HOLO_QUELLE_PARTIE,
  HOLO_QUELLES_ZONES,
  HOLO_PAS_OUVERT,
  lireStl,
  lireZonesDites,
  maillageBoiteCreuse,
  TROP_GRAND,
  type AtelierEtat,
  type ChatMessage,
} from '@jarvis/core';
import { fabriquerVersion } from '../atelier/etapes.js';
import type { AtelierDeps } from '../atelier/tourAtelier.js';
import { allowPermissionCheck, allowPermissionRequest } from '../mediaPermissions.js';
import { HoloCanal } from '../../shared/holoCanaux.js';
import { avecPieceHolo, creerHoloDiscussion, type Atelier, type HoloPourDiscussion } from './holoDiscussion.js';
import { etatPieceValide, HoloService, type EtatPiece } from './holoService.js';

/**
 * Holo desk, côté PC : la pièce redessinée par l'atelier (parois et trous gardés, une version
 * ajoutée, « annule »), le STL importé, le lien avec la discussion, et la sécurité (caméra en
 * vidéo seulement dans sa fenêtre, fichiers de MediaPipe servis du disque, rien qui imprime).
 * Aucune caméra, aucune image : un faux OpenSCAD écrit un pavé aux cotes demandées.
 */
let racine: string;
let userData: string;
let rendus: string[];
let webcams: { camFace: string; camGauche: string } | null;

function fabrication(openscad: string | null = 'openscad.com'): Pick<AtelierDeps, 'racine' | 'programmes' | 'volume' | 'jour' | 'numeroReserve'> {
  return {
    racine,
    numeroReserve: true,
    jour: () => '2026-12-04',
    volume: async () => ({ x: 300, y: 300, z: 300 }),
    programmes: {
      openscad: () => openscad,
      rendreStl: async (_exe, scad, stl) => {
        rendus.push(stl);
        const m = /cube\(\[([\d.]+), ([\d.]+), ([\d.]+)\]\)/.exec(await readFile(scad, 'utf8'))!;
        await writeFile(stl, ecrireStlBinaire(maillageBoiteCreuse(Number(m[1]), Number(m[2]), Number(m[3]), 2, 2)));
        return { ok: true, message: 'Pièce dessinée.' };
      },
      rendreImage: async () => ({ ok: false }),
      rendreVues: async () => ({ troisQuarts: null, dessus: null }),
      trancher: async () => {
        throw new Error('le Holo desk ne tranche jamais');
      },
    },
  };
}

function service(openscad?: string | null): HoloService {
  return new HoloService({
    fabrication: fabrication(openscad),
    fichierReglage: () => join(userData, 'holo.json'),
    reglage: () => undefined,
    garderWebcams: async (choix) => {
      webcams = choix;
    },
  });
}

beforeEach(async () => {
  racine = await mkdtemp(join(tmpdir(), 'jarvis-holo-atelier-'));
  userData = await mkdtemp(join(tmpdir(), 'jarvis-holo-data-'));
  rendus = [];
  webcams = null;
});
afterEach(async () => {
  await rm(racine, { recursive: true, force: true });
  await rm(userData, { recursive: true, force: true });
});

describe('Holo desk — la pièce redessinée par l’atelier', () => {
  it('sans pièce : une boîte d’essai, qui devient une vraie pièce au premier changement', async () => {
    const s = service();
    const essai = await s.piece();
    expect(essai).toMatchObject({ genre: 'essai', tailleMm: [80, 50, 30], peutAnnuler: false, volume: [300, 300, 300] });
    expect(lireStl(essai.stl).triangles).toBeGreaterThan(0);
    expect(s.etatModifie()).toBeNull();

    const r = await s.redessiner([160, 100, 60]);
    if (!r.ok) throw new Error(r.raison);
    expect(r.piece).toMatchObject({ genre: 'atelier', version: 1, tailleMm: [160, 100, 60] });
    expect(r.message).toBe('Version 1 : 160 × 100 × 60 mm.');
    const etat = s.etatModifie()!;
    // Agrandie, la boîte garde ses parois et son fond : seules les trois cotes ont changé.
    expect(etat.versions[0]!.valeurs).toMatchObject({ longueur: 160, largeur: 100, hauteur: 60, paroi: 2, fond: 2 });
    expect(existsSync(join(racine, etat.dossier, 'v1.stl'))).toBe(true);
  });

  it('une version s’ajoute à la pièce de l’atelier ; « annule » rend la précédente', async () => {
    const s = service();
    const premiere = await s.redessiner([80, 50, 40]);
    if (!premiere.ok) throw new Error(premiere.raison);
    const depart = s.etatModifie()!;

    const autre = service();
    autre.prendre(depart);
    expect(autre.etatModifie()).toBeNull();
    expect(await autre.piece()).toMatchObject({ genre: 'atelier', version: 1, tailleMm: [80, 50, 40], minimum: [10, 10, 5] });

    const r = await autre.redessiner([240, 50, 40]);
    if (!r.ok) throw new Error(r.raison);
    const etat = autre.etatModifie()!;
    expect(etat.dossier).toBe(depart.dossier);
    expect(etat.versions.map((v) => v.numero)).toEqual([1, 2]);
    expect(etat.versionChoisie).toBe(2);
    expect(etat.versions[1]).toMatchObject({ valeurs: { longueur: 240, largeur: 50, hauteur: 40, paroi: 2, fond: 2 }, changement: 'Holo desk : 80 × 50 × 40 mm → 240 × 50 × 40 mm.' });
    expect(r.piece.peutAnnuler).toBe(true);
    expect(existsSync(join(racine, etat.dossier, 'v2.stl'))).toBe(true);

    const retour = await autre.annuler();
    if (!retour.ok) throw new Error(retour.raison);
    expect(retour.piece).toMatchObject({ version: 1, tailleMm: [80, 50, 40], peutAnnuler: false });
    expect(retour.message).toContain('version 1');
    // La version 2 n'est pas effacée : on a seulement choisi la 1.
    expect(autre.etatModifie()).toMatchObject({ versionChoisie: 1 });
    expect(autre.etatModifie()!.versions).toHaveLength(2);
    expect(await autre.annuler()).toEqual({ ok: false, raison: 'Il n’y a pas de version d’avant.' });
  });

  it('une ancienne version rouverte ne fait jamais écraser une plus récente', async () => {
    const s = service();
    await s.redessiner([80, 50, 40]);
    const v1 = s.etatModifie()!;
    await s.redessiner([90, 50, 40]);
    const apres = service();
    apres.prendre(v1);
    const r = await apres.redessiner([100, 50, 40]);
    if (!r.ok) throw new Error(r.raison);
    expect(r.piece.version).toBe(3);
  });

  it('un geste fait sur une pièce ne vaut jamais pour une autre', async () => {
    const s = service();
    const { cle, stl } = await s.piece();
    await s.importer(stl, 'x.stl');
    expect((await s.redessiner([100, 50, 30], cle)).ok).toBe(false);
    expect((await s.piece()).tailleMm).toEqual([80, 50, 30]);
  });

  it('une autre pièce arrivée pendant le dessin reste à l’écran, et la version faite n’est pas oubliée', async () => {
    const autre = service();
    await autre.redessiner([60, 50, 40]);
    const b = autre.etatModifie()!;
    const s = service();
    await s.redessiner([80, 50, 40]);
    const a = s.etatModifie()!;
    const dessin = s.redessiner([90, 50, 40]);
    await new Promise((r) => setTimeout(r, 0));
    s.discussionAJour(b);
    expect((await dessin).ok).toBe(false);
    expect(await s.piece()).toMatchObject({ tailleMm: [60, 50, 40] });
    expect(s.etatModifie(a.dossier)).toBeTruthy();
  });

  it('la discussion change la même pièce pendant le dessin : sa version reste à l’écran, et c’est dit', async () => {
    const s = service();
    await s.redessiner([80, 50, 40]);
    const v1 = s.etatModifie()!;
    const cle = (await s.piece()).cle;
    const dessin = s.redessiner([90, 50, 40], cle);
    const discussion = await fabriquerVersion({ gabarit: 'boite', valeurs: { ...v1.versions[0]!.valeurs, hauteur: 60 }, base: v1 }, fabrication());
    s.discussionAJour(discussion.produit!.etat);
    const r = await dessin;
    if (!r.ok) expect(r.raison).toContain('a changé');
    expect(await s.piece()).toMatchObject({ tailleMm: [80, 50, 60] });
    expect((await s.redessiner([90, 50, 40], cle)).ok).toBe(false);
  });

  it('la discussion et le Holo desk ajoutent une version en même temps : deux numéros, rien d’écrasé', async () => {
    const s = service();
    await s.redessiner([80, 50, 40]);
    const v1 = s.etatModifie()!;
    const faire = (longueur: number) => fabriquerVersion({ gabarit: 'boite', valeurs: { ...v1.versions[0]!.valeurs, longueur }, base: v1 }, fabrication());
    const [x, y] = await Promise.all([faire(90), faire(100)]);
    expect([x, y].map((r) => r.produit?.version?.numero).sort()).toEqual([2, 3]);
  });

  it('une pièce changée puis quittée pour un STL reste connue de la discussion', async () => {
    const s = service();
    await s.redessiner([80, 50, 40]);
    const faite = s.etatModifie()!;
    expect((await s.importer((await s.piece()).stl, 'x.stl')).ok).toBe(true);
    expect(s.etatModifie(null)).toBeNull();
    expect(s.etatModifie(faite.dossier)).toEqual(faite);
    expect(s.etatModifie('autre')).toBeNull();
    s.prendre(faite);
    expect(s.etatModifie()).toEqual(faite);
  });

  it('une webcam notée dans une chambre ne peut pas être choisie', async () => {
    const s = new HoloService({ fabrication: fabrication(), fichierReglage: () => join(userData, 'holo.json'), reglage: () => undefined, interdites: () => ['Cam B'], garderWebcams: async (choix) => void (webcams = choix) });
    expect((await s.reglages()).interdites).toEqual(['Cam B']);
    expect(await s.garderWebcams({ camFace: 'Cam B', camGauche: '' })).toBe(false);
    expect(await s.garderWebcams({ camFace: 'Cam A', camGauche: 'Cam B' })).toBe(false);
    expect(webcams).toBeNull();
    expect(await s.garderWebcams({ camFace: 'Cam A', camGauche: '' })).toBe(true);
  });

  it('« dégage ça » : une version sans la partie montrée ; « annule » rend exactement la pièce d’avant', async () => {
    const depart = service();
    await depart.redessiner([80, 50, 40]);
    const etat = structuredClone(depart.etatModifie()!);
    const trou = (face: string) => ({ forme: 'rond', face, largeur: 8, hauteur: 8, nombre: 1, u: 'centre', v: 'centre' });
    etat.versions[0]!.valeurs = { ...etat.versions[0]!.valeurs, decoupes: JSON.stringify([trou('avant'), trou('gauche')]) };
    const s = service();
    s.prendre(etat);
    const avant = await s.piece();
    expect(avant.elements.map((e) => e.id)).toEqual(['decoupe:0', 'decoupe:1']);
    const montrer = (id: string, version: number | null = avant.version) => s.montrer({ id, cle: avant.cle, version });

    // Rien d'allumé, éteint, ou allumé sur une autre version ou une autre pièce : la question.
    for (const rien of [() => undefined, () => s.montrer(null), () => montrer('decoupe:0', 7), () => s.montrer({ id: 'decoupe:0', cle: avant.cle + 1, version: avant.version }), () => montrer('../x')]) {
      rien();
      expect(await s.enlever()).toEqual({ ok: false, raison: HOLO_QUELLE_PARTIE });
    }
    montrer('base');
    expect(await s.enlever()).toEqual({ ok: false, raison: HOLO_PARTIE_DE_BASE });
    montrer('decoupe:1');
    expect(await s.enlever('rebord')).toMatchObject({ ok: false, raison: expect.stringMatching(/trou de 8 mm sur le côté gauche/) });
    expect(rendus).toHaveLength(1);

    const r = await s.enlever('trou');
    if (!r.ok) throw new Error(r.raison);
    expect(r.message).toMatch(/^Enlevé : trou de 8 mm sur le côté gauche\. Version 2/);
    expect(r.piece.elements.map((e) => e.nom)).toEqual(['trou de 8 mm à l’avant']);
    // Une fois : la partie n'est plus allumée.
    expect(await s.enlever()).toEqual({ ok: false, raison: HOLO_QUELLE_PARTIE });

    const retour = await s.annuler();
    if (!retour.ok) throw new Error(retour.raison);
    expect(retour.piece).toEqual(avant);
    expect(s.etatModifie()!.versions[0]).toEqual(etat.versions[0]);

    // Une autre partie, après « annule » : « annule » rend encore la pièce d'où l'on vient, pas la version 2.
    montrer('decoupe:0');
    const autre = await s.enlever('ouverture');
    if (!autre.ok) throw new Error(autre.raison);
    expect(autre.piece.version).toBe(3);
    const encore = await s.annuler();
    if (!encore.ok) throw new Error(encore.raison);
    expect(encore.piece).toEqual(avant);
  });

  it('« dégage ça » : la boîte d’essai, un STL importé et un contrôle raté ne changent rien', async () => {
    const s = service();
    const essai = await s.piece();
    s.montrer({ id: 'base', cle: essai.cle, version: null });
    expect(await s.enlever()).toEqual({ ok: false, raison: HOLO_PARTIE_DE_BASE });
    await s.importer(ecrireStlBinaire(maillageBoiteCreuse(40, 40, 20, 2, 2)), 'x.stl');
    expect(await s.enlever()).toEqual({ ok: false, raison: HOLO_PARTIE_IMPORTEE });
    expect(rendus).toEqual([]);

    const bon = service();
    await bon.redessiner([80, 50, 40]);
    const etat = structuredClone(bon.etatModifie()!);
    etat.versions[0]!.valeurs = { ...etat.versions[0]!.valeurs, decoupes: JSON.stringify([{ forme: 'rond', face: 'avant', largeur: 8, hauteur: 8, nombre: 1, u: 'centre', v: 'centre' }]) };
    // Sans son dessin d'origine, l'atelier ne reprend pas la version identique déjà faite.
    await rm(join(racine, etat.dossier, 'v1.scad'));
    const casse = fabrication();
    // Le dessin sort à la mauvaise taille : le contrôle habituel le voit.
    casse.programmes = { ...casse.programmes, rendreStl: async (_exe, _scad, stl) => (await writeFile(stl, ecrireStlBinaire(maillageBoiteCreuse(20, 20, 20, 2, 2))), { ok: true, message: '' }) };
    const r = new HoloService({ fabrication: casse, fichierReglage: () => join(userData, 'holo.json'), reglage: () => undefined, garderWebcams: async () => undefined });
    r.prendre(etat);
    const avant = await r.piece();
    r.montrer({ id: 'decoupe:0', cle: avant.cle, version: avant.version });
    expect(await r.enlever()).toMatchObject({ ok: false, raison: expect.stringMatching(/Je n’ai rien changé/) });
    expect(await r.piece()).toEqual(avant);
    expect(r.etatModifie()).toBeNull();
    // Encore allumée dans la fenêtre : le redire donne la même raison, pas « quelle partie ? ».
    expect(r.partieAllumee()).toBe(true);
    expect(await r.enlever()).toMatchObject({ ok: false, raison: expect.stringMatching(/Je n’ai rien changé/) });
  });

  it('fichier importé : un morceau détaché s’enlève entier, « annule » le remet, l’original n’est pas touché', async () => {
    const [grand, petit] = [maillageBoiteCreuse(40, 40, 20, 2, 2), maillageBoiteCreuse(10, 12, 14, 2, 2).map((x, i) => (i % 3 === 0 ? x + 60 : x))];
    const s = service();
    const r = await s.importer(ecrireStlBinaire(Float32Array.from([...grand, ...petit])), 'deux.stl');
    if (!r.ok) throw new Error(r.raison);
    expect(await s.enlever()).toEqual({ ok: false, raison: HOLO_QUELLE_PARTIE });
    s.montrer({ id: 'morceau:1', cle: r.piece.cle, version: null });
    expect(await s.enlever('trou')).toMatchObject({ ok: false, raison: expect.stringMatching(/10 × 12 × 14 mm/) });
    // La pièce a changé de taille depuis : ce qui était montré ne compte plus.
    const agrandie = await s.redessiner([140, 80, 40]);
    if (!agrandie.ok) throw new Error(agrandie.raison);
    expect(await s.enlever()).toEqual({ ok: false, raison: HOLO_QUELLE_PARTIE });
    s.montrer({ id: 'morceau:1', cle: agrandie.piece.cle, version: null });
    const sans = await s.enlever();
    if (!sans.ok) throw new Error(sans.raison);
    expect(sans.message).toMatch(/^Enlevé : morceau de 20 × 24 × 28 mm\./);
    sans.piece.tailleMm.forEach((x, i) => expect(x).toBeCloseTo([80, 80, 40][i]!, 3));
    expect(sans.notes[0]).toMatch(/v2\.stl$/);
    // Il n'en reste qu'un : plus rien à enlever.
    s.montrer({ id: 'morceau:0', cle: sans.piece.cle, version: null });
    expect(await s.enlever()).toEqual({ ok: false, raison: HOLO_PARTIE_IMPORTEE });
    const retour = await s.annuler();
    if (!retour.ok) throw new Error(retour.raison);
    expect(retour.piece.stl).toEqual(agrandie.piece.stl);
    // Montré avant « annule » : ne vaut plus.
    s.montrer({ id: 'morceau:0', cle: sans.piece.cle, version: null });
    expect(await s.enlever()).toEqual({ ok: false, raison: HOLO_QUELLE_PARTIE });
  });

  it('trop grand, trop petit, cotes illisibles : dit, rien d’écrit', async () => {
    const s = service();
    const grand = await s.redessiner([320, 50, 30]);
    expect(grand.ok).toBe(false);
    expect(!grand.ok && grand.raison).toContain(TROP_GRAND);
    const petit = await s.redessiner([80, 50, 2]);
    expect(!petit.ok && petit.raison).toContain('trop petit');
    for (const faux of [null, [1, 2], ['a', 2, 3], [0, 10, 10], [Number.NaN, 1, 1]]) expect(await s.redessiner(faux)).toEqual({ ok: false, raison: 'Cotes illisibles.' });
    expect(rendus).toEqual([]);
    expect(s.etatModifie()).toBeNull();
  });

  it('sans OpenSCAD : dit, la pièce ne change pas', async () => {
    const s = service(null);
    const r = await s.redessiner([160, 50, 30]);
    expect(!r.ok && r.raison).toContain('OpenSCAD');
    expect(await s.piece()).toMatchObject({ genre: 'essai' });
  });

  it('un STL importé : seulement agrandi, avec l’avertissement', async () => {
    const s = service();
    const stl = ecrireStlBinaire(maillageBoiteCreuse(40, 40, 10, 2, 2));
    const ouvert = await s.importer(stl, 'support.stl');
    if (!ouvert.ok) throw new Error(ouvert.raison);
    expect(ouvert.piece).toMatchObject({ nom: 'support', genre: 'importee', tailleMm: [40, 40, 10], avertissement: AVERTISSEMENT_IMPORTE });

    const r = await s.redessiner([80, 80, 20]);
    if (!r.ok) throw new Error(r.raison);
    expect(r.piece.tailleMm).toEqual([80, 80, 20]);
    expect(r.message).toContain('Les parois et les trous grandissent aussi');
    // Mis à l'échelle : la paroi de 2 mm en fait 4. Aucun appel à OpenSCAD.
    expect(rendus).toEqual([]);
    expect(existsSync(join(racine, '2026-12-04-stl-importe-1', 'v1.stl'))).toBe(true);
    expect((await s.redessiner([400, 80, 20])).ok).toBe(false);
    const retour = await s.annuler();
    expect(retour.ok && retour.piece.tailleMm).toEqual([40, 40, 10]);
    expect(await s.importer(new Uint8Array([1, 2, 3]), 'x.stl')).toMatchObject({ ok: false });
  });

  it('un état venu de la fenêtre est contrôlé', async () => {
    const s = service();
    const r = await s.redessiner([90, 50, 30]);
    if (!r.ok) throw new Error(r.raison);
    const bon = s.etatModifie()!;
    expect(etatPieceValide(bon)).toEqual(bon);
    expect(etatPieceValide({ ...bon, dossier: '..\\ailleurs' })).toBeNull();
    expect(etatPieceValide({ ...bon, dossier: 'C:/Windows' })).toBeNull();
    expect(etatPieceValide({ ...bon, versions: [{ ...bon.versions[0]!, stl: '../secret.stl' }] })).toBeNull();
    expect(etatPieceValide({ ...bon, versionChoisie: 9 })).toBeNull();
    expect(etatPieceValide({ etape: 'question' })).toBeNull();
    expect(etatPieceValide(null)).toBeNull();
    // Un dossier qui n'existe pas : la boîte d'essai, sans erreur.
    const autre = service();
    autre.prendre({ ...bon, dossier: 'piece-disparue' });
    expect(await autre.piece()).toMatchObject({ genre: 'essai' });
  });

  it('le réglage de profondeur est la seule chose enregistrée', async () => {
    const s = service();
    expect(await s.reglages()).toEqual({ arrondi: 'dixieme', camFace: '', camGauche: '', profondeur: null, interdites: [] });
    expect(await s.garderProfondeur({ a: 2, b: 0.25, c: -0.5, faitLe: '04/12/2026' })).toBe(true);
    expect(await s.garderProfondeur({ a: 'x' })).toBe(false);
    expect(JSON.parse(readFileSync(join(userData, 'holo.json'), 'utf8'))).toEqual({ profondeur: { a: 2, b: 0.25, c: -0.5, faitLe: '04/12/2026' } });
    expect((await service().reglages()).profondeur).toEqual({ a: 2, b: 0.25, c: -0.5, faitLe: '04/12/2026' });
    expect(await s.garderWebcams({ camFace: 'Webcam A', camGauche: 'Webcam B' })).toBe(true);
    expect(webcams).toEqual({ camFace: 'Webcam A', camGauche: 'Webcam B' });
    expect(await s.garderWebcams({ camFace: 1 })).toBe(false);
  });

  it('le service n’a aucun moyen d’imprimer', () => {
    const noms = Object.getOwnPropertyNames(HoloService.prototype).join(' ');
    expect(noms).not.toMatch(/imprim|tranch|print|gcode|moonraker/i);
    const source = readFileSync(join(__dirname, 'holoService.ts'), 'utf8') + readFileSync(join(__dirname, 'holoFenetre.ts'), 'utf8');
    expect(source).not.toMatch(/MoonrakerClient|imprimante\(|trancher\(|\.print\(/);
  });
});

describe('Holo desk — le lien avec la discussion', () => {
  function monde(options: { actif?: boolean; ouvert?: boolean; recent?: boolean; allume?: boolean; combien?: number; modifie?: EtatPiece | null; lire?: typeof lireZonesDites } = {}) {
    const appels: string[] = [];
    const vus: (readonly ChatMessage[])[] = [];
    let ouvert = options.ouvert ?? false;
    const holo: HoloPourDiscussion = {
      actif: () => options.actif ?? true,
      ouvert: () => ouvert,
      ouvrir: (etat) => {
        appels.push(`ouvrir:${etat ? etat.dossier : 'rien'}`);
        ouvert = true;
      },
      fermer: () => {
        appels.push('fermer');
        ouvert = false;
      },
      annuler: async () => {
        appels.push('annuler');
        return { ok: false, raison: 'Il n’y a pas de version d’avant.' };
      },
      remettre: () => appels.push('remettre'),
      partieAllumee: () => options.allume === true,
      combienDe: () => options.combien ?? 1,
      degager: async (mot) => {
        appels.push(`degager:${mot ?? 'ça'}`);
        return { ok: false, raison: 'Quelle partie ?' };
      },
      colorier: (demande) => appels.push(`colorier:${demande?.map(({ zone }) => zone).join('+') ?? 'rien'}`),
      etatModifie: (dossier) => (dossier === null || dossier === options.modifie?.dossier ? (options.modifie ?? null) : null),
      recent: () => ouvert || options.recent === true,
      discussionAJour: (etat) => appels.push(`a-jour:${etat?.etape ?? 'rien'}`),
    };
    const atelier: Atelier = async (input) => {
      vus.push(input.messages);
      appels.push(`atelier:${input.text}`);
      return input.text === 'plus haute' ? { texte: 'Version 3.', etat: { etape: 'piece' } as AtelierEtat } : null;
    };
    const dire = (text: string, place: 'fenetre' | 'telephone' | 'enceinte' = 'fenetre', messages: ChatMessage[] = []) =>
      creerHoloDiscussion(holo, atelier, options.lire ?? ((phrase) => (phrase === 'enlève les couleurs' ? 'enlever' : phrase === 'dedans en jaune' ? [{ zone: 'interieur', couleur: 'jaune' }] : null)))({ text, messages, place, confirm: async () => false, progress: () => undefined });
    return { dire, appels, vus };
  }
  const piece = (dossier: string, versions = 1): EtatPiece =>
    ({
      etape: 'piece',
      gabarit: 'boite',
      nom: 'boîte',
      dossier,
      versions: Array.from({ length: versions }, (_, i) => ({ numero: i + 1, valeurs: {}, fiche: '', mesures: [], taille: [80, 50, 30], stl: `v${i + 1}.stl` })),
      versionChoisie: versions,
      plateau: { x: 300, y: 300 },
    }) as EtatPiece;
  const message = (role: 'user' | 'assistant', atelier?: AtelierEtat): ChatMessage => ({ id: 'm', role, content: 'x', ...(atelier ? { atelier } : {}) }) as unknown as ChatMessage;

  it('« ouvre le Holo desk » : sans modèle, avec la pièce de la discussion', async () => {
    const m = monde();
    expect(await m.dire('Jarvis, ouvre le Holo desk', 'fenetre', [message('assistant', piece('boite-1'))])).toEqual({ texte: HOLO_OUVERT });
    expect(m.appels).toEqual(['ouvrir:boite-1']);
    expect(await m.dire('ferme le Holo desk')).toEqual({ texte: HOLO_FERME });
    expect(await m.dire('ferme le Holo desk')).toEqual({ texte: HOLO_PAS_OUVERT });
    expect(m.appels).toEqual(['ouvrir:boite-1', 'fermer']);
  });

  it('les couleurs : seulement Holo desk ouvert, sur le PC, et avant l’atelier', async () => {
    const m = monde({ ouvert: true });
    expect((await m.dire('dedans en jaune'))?.texte).toContain('l’intérieur en jaune');
    expect((await m.dire('enlève les couleurs'))?.texte).toBe('Les couleurs sont enlevées.');
    expect(m.appels).toEqual(['colorier:interieur', 'colorier:rien']);
    for (const [autre, place] of [[monde(), 'fenetre'], [monde({ ouvert: true }), 'telephone'], [monde({ ouvert: true, actif: false }), 'fenetre']] as const) {
      await autre.dire('dedans en jaune', place);
      expect(autre.appels).toEqual(['atelier:dedans en jaune']);
    }
  });

  it('les vraies phrases de couleurs : la pièce est coloriée, une zone qui manque est demandée, le reste suit son chemin', async () => {
    const m = monde({ ouvert: true, lire: lireZonesDites });
    expect((await m.dire('mets l’intérieur en jaune et les supports en bleu'))?.texte).toContain('45°');
    expect((await m.dire('en jaune'))?.texte).toBe(HOLO_QUELLES_ZONES);
    await m.dire('fais un trou de 8');
    await m.dire('dessine un chat jaune');
    expect(m.appels).toEqual(['colorier:interieur+supports', 'atelier:fais un trou de 8', 'atelier:dessine un chat jaune']);
    const ferme = monde({ lire: lireZonesDites });
    await ferme.dire('en jaune');
    expect(ferme.appels).toEqual(['atelier:en jaune']);
  });

  it('« dégage ça » : seulement Holo desk ouvert, sur le PC, et avant l’atelier', async () => {
    const m = monde({ ouvert: true });
    expect(await m.dire('dégage ça')).toEqual({ texte: 'Quelle partie ?' });
    await m.dire('enlève ce trou');
    await m.dire('enlève le rebord');
    // Rien d'allumé : « enlève-le » reste à l'atelier.
    await m.dire('enlève-le');
    expect(m.appels).toEqual(['degager:ça', 'degager:trou', 'atelier:enlève le rebord', 'atelier:enlève-le']);
    const allume = monde({ ouvert: true, allume: true });
    await allume.dire('enlève-le');
    expect(allume.appels).toEqual(['degager:ça']);
    for (const [autre, place] of [[monde(), 'fenetre'], [monde({ ouvert: true }), 'telephone'], [monde({ ouvert: true }), 'enceinte'], [monde({ ouvert: true, actif: false }), 'fenetre']] as const) {
      await autre.dire('dégage ça', place);
      expect(autre.appels).toEqual(['atelier:dégage ça']);
    }
  });

  it('« dégage le trou » : jamais un modèle ; plusieurs trous, la question (testeur, 29 décembre)', async () => {
    const un = monde({ ouvert: true });
    expect((await un.dire('dégage le trou'))?.texte).toContain('Quelle partie ?');
    expect(un.appels).toEqual(['atelier:dégage le trou']);
    const trois = monde({ ouvert: true, combien: 3 });
    expect((await trois.dire('dégage le trou'))?.texte).toContain('Il y en a 3. Quelle partie ?');
    expect(trois.appels).toEqual([]);
    const allume = monde({ ouvert: true, combien: 3, allume: true });
    await allume.dire('vire le trou');
    expect(allume.appels).toEqual(['degager:trou']);
    // « Le trou de devant » dit lequel ; « le minuteur » n'est pas une partie de pièce.
    await trois.dire('dégage le trou de devant');
    expect(await trois.dire('supprime le minuteur')).toBeNull();
    expect(trois.appels).toEqual(['atelier:dégage le trou de devant', 'atelier:supprime le minuteur']);
  });

  it('coupé dans les réglages : dit, rien ne s’ouvre ; depuis une enceinte ou le téléphone : jamais', async () => {
    const coupe = monde({ actif: false });
    expect(await coupe.dire('ouvre le Holo desk')).toEqual({ texte: HOLO_COUPE });
    expect(coupe.appels).toEqual([]);
    const m = monde();
    expect(await m.dire('ouvre le Holo desk', 'enceinte')).toEqual({ texte: HOLO_ENCEINTE });
    expect(await m.dire('ouvre le Holo desk', 'telephone')).toEqual({ texte: HOLO_ENCEINTE });
    expect(m.appels).toEqual([]);
  });

  it('« annule » ne compte que Holo desk ouvert ; sinon la phrase suit son chemin', async () => {
    const ferme = monde();
    expect(await ferme.dire('annule')).toBeNull();
    expect(ferme.appels).toEqual(['atelier:annule']);
    const ouvert = monde({ ouvert: true });
    expect(await ouvert.dire('Annule')).toEqual({ texte: 'Il n’y a pas de version d’avant.' });
    expect(await ouvert.dire('remets la pièce en place')).toEqual({ texte: 'La pièce est revenue à sa place.' });
    expect(ouvert.appels).toEqual(['annuler', 'remettre']);
  });

  it('une impression ne passe jamais par le Holo desk : elle va à l’atelier, avec la pièce redessinée', async () => {
    const holo = piece('boite-1', 3);
    const m = monde({ ouvert: true, modifie: holo });
    await m.dire('imprime-la', 'fenetre', [message('assistant', piece('boite-1', 2)), message('user')]);
    expect(m.appels).toEqual(['atelier:imprime-la']);
    // L'atelier voit la version 3 faite au Holo desk comme sa dernière pièce.
    expect(m.vus[0]!.at(-1)!.atelier).toEqual(holo);
  });

  it('la pièce du Holo desk ne remplace pas une autre pièce de la discussion', () => {
    const holo = piece('boite-1', 2);
    expect(avecPieceHolo([message('assistant', piece('crochet-1'))], holo)).toHaveLength(1);
    expect(avecPieceHolo([message('assistant', piece('boite-1'))], holo)).toHaveLength(2);
    expect(avecPieceHolo([], holo)).toHaveLength(1);
    expect(avecPieceHolo([message('user')], null)).toHaveLength(1);
  });

  it('fermer coupe la caméra même réglage coupé, et depuis le téléphone', async () => {
    const m = monde({ actif: false, ouvert: true });
    expect(await m.dire('ferme le Holo desk', 'telephone')).toEqual({ texte: HOLO_FERME });
    expect(m.appels).toEqual(['fermer']);
  });

  it('« annule » dit depuis une enceinte ou le téléphone ne touche pas à la fenêtre du PC', async () => {
    const m = monde({ ouvert: true });
    await m.dire('annule', 'enceinte');
    await m.dire('annule', 'telephone');
    expect(m.appels).toEqual(['atelier:annule', 'atelier:annule']);
  });

  it('une discussion sans pièce ne vise celle du Holo desk que sur le PC, fenêtre ouverte ou à peine fermée', async () => {
    const holo = piece('boite-1', 2);
    const vieux = monde({ modifie: holo });
    await vieux.dire('imprime-la');
    expect(vieux.vus[0]).toEqual([]);
    const recent = monde({ modifie: holo, recent: true });
    await recent.dire('imprime-la');
    await recent.dire('imprime-la', 'telephone');
    expect(recent.vus.map((v) => v.length)).toEqual([1, 0]);
    // La pièce est encore à l'écran de cette discussion : sa dernière version, même plus tard.
    await vieux.dire('imprime-la', 'fenetre', [message('assistant', piece('boite-1'))]);
    expect(vieux.vus[1]!.at(-1)!.atelier).toEqual(holo);
  });

  it('quand l’atelier rend une pièce, la sienne fait foi', async () => {
    const m = monde({ modifie: piece('boite-1', 2) });
    expect(await m.dire('plus haute')).toMatchObject({ texte: 'Version 3.' });
    expect(m.appels).toEqual(['atelier:plus haute', 'a-jour:piece']);
  });
});

describe('Holo desk — sécurité', () => {
  const renderer = join(__dirname, '..', '..', 'renderer');

  it('la fenêtre de Jarvis refuse toujours la caméra', () => {
    const page = 'file:///C:/Jarvis/resources/app.asar/out/renderer/index.html';
    expect(allowPermissionRequest('media', { mediaTypes: ['video'], requestingUrl: page })).toBe(false);
    expect(allowPermissionRequest('media', { mediaTypes: ['audio', 'video'], requestingUrl: page })).toBe(false);
    expect(allowPermissionCheck('media', 'video')).toBe(false);
  });

  it('MediaPipe : seulement les trois fichiers du disque, jamais Internet', async () => {
    const { servirFichierHolo } = await import('./holoFenetre.js');
    const dossier = await mkdtemp(join(tmpdir(), 'jarvis-holo-fichiers-'));
    try {
      const modele = HOLO_FICHIERS.find((f) => f.nom === 'hand_landmarker.task')!;
      await writeFile(join(dossier, modele.nom), new Uint8Array(modele.octets));
      await writeFile(join(dossier, 'vision_wasm_internal.js'), 'abîmé');
      await writeFile(join(dossier, 'autre.js'), 'x');
      const demander = (url: string, method = 'GET') => servirFichierHolo({ url, method }, dossier);
      const bon = await demander('jarvis-oww://holo/hand_landmarker.task');
      expect(bon.status).toBe(200);
      expect(bon.headers.get('content-length')).toBe(String(modele.octets));
      await bon.body?.cancel();
      expect((await demander('jarvis-oww://holo/hand_landmarker.task', 'HEAD')).status).toBe(200);
      // Un fichier d'une autre taille que celui vérifié n'est pas servi.
      expect((await demander('jarvis-oww://holo/vision_wasm_internal.js')).status).toBe(409);
      expect((await demander('jarvis-oww://holo/vision_wasm_internal.wasm')).status).toBe(404);
      for (const refuse of ['jarvis-oww://holo/autre.js', 'jarvis-oww://holo/../holo.json', 'jarvis-oww://whisper/config.json', 'jarvis-oww://holo/', 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js']) {
        expect((await demander(refuse)).status, refuse).toBe(404);
      }
      expect((await demander('jarvis-oww://holo/hand_landmarker.task', 'POST')).status).toBe(405);
    } finally {
      await rm(dossier, { recursive: true, force: true });
    }
    // Chaque fichier a son empreinte ; une seule adresse Internet, celle du téléchargement à l'installation.
    for (const f of HOLO_FICHIERS) expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(HOLO_FICHIERS.filter((f) => f.source !== 'paquet').map((f) => f.nom)).toEqual(['hand_landmarker.task']);
  });

  it('la page du Holo desk : aucune adresse Internet, pas de `unsafe-eval`', () => {
    const html = readFileSync(join(renderer, 'holo.html'), 'utf8');
    const csp = /Content-Security-Policy"\s+content="([^"]+)"/.exec(html)![1]!;
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp.replaceAll("'wasm-unsafe-eval'", '')).not.toContain('unsafe-eval');
    // Seules adresses : le PC lui-même (rechargement en développement).
    expect(csp).not.toMatch(/https?:/);
    expect([...csp.matchAll(/wss?:\/\/([^:\s]+)/g)].map((m) => m[1])).toEqual(['localhost', '127.0.0.1']);
    expect(/script-src([^;]+)/.exec(csp)![1]).not.toContain('unsafe-inline');
    for (const fichier of ['holo.html', 'src/holo/main.ts', 'src/holo/suiviMains.ts', 'src/holo/sceneHolo.ts']) {
      const texte = readFileSync(join(renderer, fichier), 'utf8');
      expect(texte, fichier).not.toMatch(/https?:\/\//);
      expect(texte, fichier).not.toMatch(/cdn\.|jsdelivr|unpkg|googleapis/);
    }
    expect(readFileSync(join(renderer, 'src/holo/suiviMains.ts'), 'utf8')).toContain('HOLO_ORIGINE');
  });

  it('la fenêtre du Holo desk ne peut demander ni impression, ni outil, ni discussion', () => {
    const preload = readFileSync(join(__dirname, '..', '..', 'preload', 'holo.ts'), 'utf8');
    const canaux = [...preload.matchAll(/'(holo:[a-z-]+)'/g)].map((m) => m[1]).sort();
    const permis = Object.values(HoloCanal).filter((c) => c !== HoloCanal.holoOuvrir && c !== HoloCanal.holoDisponible);
    expect([...new Set(canaux)]).toEqual([...permis].sort());
    expect(preload).not.toMatch(/chat:|tool|atelier:|printer|imprim/i);
    // Ce fichier ne charge qu'Electron : une fenêtre isolée ne peut rien charger d'autre.
    expect([...preload.matchAll(/^import (?!type )[^;]*from '([^']+)'/gm)].map((m) => m[1])).toEqual(['electron']);
    const page = readFileSync(join(renderer, 'src/holo/main.ts'), 'utf8');
    expect(page).not.toMatch(/window\.jarvis\b|imprim(?!e\b)[a-z]*\(|\.print\(/);
  });
});

describe('Holo desk — sa fenêtre : la caméra en vidéo seulement, coupée à la fermeture', () => {
  it('autorise la vidéo pour sa fenêtre seulement, et se détruit en se fermant', async () => {
    vi.resetModules();
    const sessions: Record<string, { demande?: (...a: unknown[]) => void; verif?: (...a: unknown[]) => boolean; protocole?: string }> = {};
    const fenetres: { detruite: boolean; options: { webPreferences: { session: unknown; sandbox: boolean; contextIsolation: boolean; nodeIntegration: boolean } }; webContents: object }[] = [];
    vi.doMock('electron', () => ({
      dialog: {},
      session: {
        fromPartition: (nom: string) => {
          const s = (sessions[nom] ??= {});
          return {
            nom,
            setPermissionRequestHandler: (h: (...a: unknown[]) => void) => (s.demande = h),
            setPermissionCheckHandler: (h: (...a: unknown[]) => boolean) => (s.verif = h),
            protocol: { handle: (schema: string) => (s.protocole = schema) },
          };
        },
      },
      BrowserWindow: class {
        detruite = false;
        webContents = { on: () => undefined, setWindowOpenHandler: () => undefined, send: () => undefined };
        constructor(readonly options: (typeof fenetres)[number]['options']) {
          fenetres.push(this as never);
        }
        on(): void {}
        once(): void {}
        show(): void {}
        focus(): void {}
        setMenuBarVisibility(): void {}
        isDestroyed(): boolean {
          return this.detruite;
        }
        destroy(): void {
          this.detruite = true;
        }
      },
    }));
    const { HoloFenetre, HOLO_PARTITION } = await import('./holoFenetre.js');
    const fenetre = new HoloFenetre({ service: service(), racineFichiers: () => racine, preload: 'holo.js', charger: async () => undefined, titre: 'Holo desk', actif: () => true });
    expect(fenetre.ouvert()).toBe(false);
    fenetre.ouvrir();
    expect(fenetre.ouvert()).toBe(true);
    // Une session à part : celle de la fenêtre de Jarvis n'est pas touchée.
    expect(Object.keys(sessions)).toEqual([HOLO_PARTITION]);
    expect(HOLO_PARTITION).toBe('holo-desk');
    const s = sessions[HOLO_PARTITION]!;
    expect(s.protocole).toBe('jarvis-oww');
    const prefs = fenetres[0]!.options.webPreferences;
    expect(prefs).toMatchObject({ sandbox: true, contextIsolation: true, nodeIntegration: false });

    const wc = fenetres[0]!.webContents;
    const demander = (contenu: object, permission: string, mediaTypes?: string[]) => {
      let reponse: boolean | null = null;
      s.demande!(contenu, permission, (ok: boolean) => (reponse = ok), { mediaTypes });
      return reponse;
    };
    expect(demander(wc, 'media', ['video'])).toBe(true);
    expect(demander(wc, 'media', ['audio'])).toBe(false);
    expect(demander(wc, 'media', ['video', 'audio'])).toBe(false);
    expect(demander(wc, 'media', [])).toBe(false);
    expect(demander({}, 'media', ['video'])).toBe(false);
    for (const autre of ['notifications', 'geolocation', 'display-capture', 'clipboard-read', 'midi', 'serial']) expect(demander(wc, autre)).toBe(false);
    expect(s.verif!(wc, 'media', '', { mediaType: 'video' })).toBe(true);
    expect(s.verif!(wc, 'media', '', { mediaType: 'audio' })).toBe(false);
    expect(s.verif!({}, 'media', '', { mediaType: 'video' })).toBe(false);

    // Fermer détruit la fenêtre : la page disparaît, donc la caméra s'éteint.
    fenetre.fermer();
    expect(fenetres[0]!.detruite).toBe(true);
    expect(fenetre.ouvert()).toBe(false);
    expect(demander(wc, 'media', ['video'])).toBe(false);
    vi.doUnmock('electron');
  });
});
