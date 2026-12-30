import { describe, expect, it } from 'vitest';
import { gabarit, fabriquer, type Valeurs } from '../atelier/gabarits.js';
import type { Vec3 } from '../atelier/stl.js';
import { SuiteDessins } from './dessins.js';
import { choisirWebcams, webcamsInterdites } from './webcams.js';
import { parseSettings } from '../settings.js';
import { AVERTISSEMENT_IMPORTE, cotesEnDirect, limitesCotes, redessiner, TROP_GRAND } from './cotes.js';
import { fausseMain, RAPPORT_ESSAI, type FausseMain } from './fausseMain.testkit.js';
import { FiltreUnEuro } from './filtre.js';
import { MoteurHolo, PERTE_MS, type EvenementHolo, type MainHolo, type SortieHolo } from './gestes.js';
import { depuisMediaPipe, ecartPince, mainOuverteFace, reperePaume } from './mains.js';
import { holoActif, lireOrdreHolo } from './phrases.js';
import { calculerReglage, lireReglage, profondeurDeuxWebcams, profondeurParTaille, SuiviProfondeur, Z_LOIN, Z_PRES, type MesureReglage } from './profondeur.js';
import { facteurAffichage, imageVersScene, surEcran } from './scene.js';
import { angleEntre, IDENTITE3, rotationZ } from './vecteurs.js';

const TAILLE: Vec3 = [15, 20, 3];
const PAS = 33;

function moteur(taille: Vec3 = TAILLE): MoteurHolo {
  return new MoteurHolo({ rapport: RAPPORT_ESSAI, tailleMm: taille, facteur: facteurAffichage(taille) });
}

/** Joue des images toutes les 33 ms pendant `duree` ms ; rend la dernière sortie et tous les événements. */
function jouer(m: MoteurHolo, horloge: { t: number }, duree: number, mains: (part: number) => (FausseMain | MainHolo)[]): { sortie: SortieHolo; evenements: EvenementHolo[] } {
  const evenements: EvenementHolo[] = [];
  let sortie: SortieHolo | null = null;
  const images = Math.max(1, Math.round(duree / PAS));
  for (let i = 1; i <= images; i += 1) {
    horloge.t += PAS;
    sortie = m.etape({ t: horloge.t, mains: mains(i / images).map((x) => ('points' in x ? x : fausseMain(x))) });
    evenements.push(...sortie.evenements);
  }
  return { sortie: sortie!, evenements };
}

const POING = { doigtsTendus: false } as const;
const CENTRE = { x: 0.5, y: 0.5 };

describe('Holo desk — lire une main', () => {
  it('reconnaît une pince et une main ouverte', () => {
    expect(ecartPince(fausseMain({ ...CENTRE, pince: true }), RAPPORT_ESSAI)).toBeLessThan(0.2);
    expect(ecartPince(fausseMain({ ...CENTRE }), RAPPORT_ESSAI)).toBeGreaterThan(0.6);
    expect(mainOuverteFace(fausseMain({ ...CENTRE }), RAPPORT_ESSAI)).toBe(true);
    expect(mainOuverteFace(fausseMain({ ...CENTRE, pince: true }), RAPPORT_ESSAI)).toBe(false);
    expect(mainOuverteFace(fausseMain({ ...CENTRE, ...POING }), RAPPORT_ESSAI)).toBe(false);
  });

  it('mesure la rotation de la paume', () => {
    const droite = reperePaume(fausseMain({ ...CENTRE }), RAPPORT_ESSAI)!;
    const tournee = reperePaume(fausseMain({ ...CENTRE, rotation: rotationZ(90) }), RAPPORT_ESSAI)!;
    expect(angleEntre(droite, tournee)).toBeCloseTo(90, 3);
  });

  it('retourne les points de MediaPipe pour l’image en miroir', () => {
    const brut = Array.from({ length: 21 }, (_, i) => ({ x: 0.2 + i * 0.01, y: 0.5, z: 0 }));
    const main = depuisMediaPipe(brut, brut, true);
    expect(main.points[0]!.x).toBeCloseTo(0.8);
    expect(main.monde![0]!.x).toBeCloseTo(-0.2);
    expect(depuisMediaPipe(brut, undefined, false).points[0]!.x).toBeCloseTo(0.2);
  });

  it('lisse un tremblement sans traîner derrière un vrai mouvement', () => {
    const f = new FiltreUnEuro();
    let t = 0;
    let v = 0;
    for (let i = 0; i < 60; i += 1) v = f.filtrer(0.5 + (i % 2 ? 0.004 : -0.004), (t += PAS));
    expect(Math.abs(v - 0.5)).toBeLessThan(0.002);
    for (let i = 0; i < 30; i += 1) v = f.filtrer(0.9, (t += PAS));
    expect(v).toBeGreaterThan(0.89);
  });
});

describe('Holo desk — les gestes', () => {
  it('pincer sur la pièce : attrapée, et elle suit la main', () => {
    const m = moteur();
    const h = { t: 0 };
    jouer(m, h, 300, () => [{ ...CENTRE, ...POING }]);
    const prise = jouer(m, h, 300, () => [{ ...CENTRE, pince: true }]);
    expect(prise.evenements).toContainEqual({ type: 'attrape' });
    expect(prise.sortie.mode).toBe('tenue');
    const apres = jouer(m, h, 1500, (part) => [{ x: 0.5 + 0.2 * part, y: 0.5 - 0.1 * part, pince: true }]);
    const attendu = imageVersScene({ x: 0.7, y: 0.4 }, RAPPORT_ESSAI);
    const vu = surEcran(apres.sortie.pose.position);
    expect(vu[0]).toBeCloseTo(attendu[0], 1);
    expect(vu[1]).toBeCloseTo(attendu[1], 1);
    expect(apres.sortie.mains[0]!.tient).toBe(true);
  });

  it('pincer à côté de la pièce : rien', () => {
    const m = moteur();
    const h = { t: 0 };
    const r = jouer(m, h, 800, () => [{ x: 0.12, y: 0.2, pince: true }]);
    expect(r.evenements).toEqual([]);
    expect(r.sortie.mode).toBe('libre');
    expect(r.sortie.pose.position).toEqual([0, 0, 0]);
  });

  it('une main déjà pincée qui passe devant la pièce n’attrape rien', () => {
    const m = moteur();
    const h = { t: 0 };
    const r = jouer(m, h, 2000, (part) => [{ x: 0.1 + 0.8 * part, y: 0.5, pince: true }]);
    expect(r.evenements).toEqual([]);
    expect(r.sortie.mode).toBe('libre');
  });

  // Tâche 08a, décision de Dylan : un poignet ne fait qu'un quart de tour, la pièce tourne deux fois plus que la main.
  // L'attendu d'avant (90° de main = 90° de pièce) est remplacé par celui de la carte.
  it('tourner la main de 45° : la pièce tourne d’environ 90°, dans le même sens', () => {
    const m = moteur();
    const h = { t: 0 };
    jouer(m, h, 300, () => [{ ...CENTRE, pince: true }]);
    const r = jouer(m, h, 3000, (part) => [{ ...CENTRE, pince: true, rotation: rotationZ(45 * Math.min(1, part * 2)) }]);
    expect(angleEntre(IDENTITE3, r.sortie.pose.rotation)).toBeGreaterThan(84);
    expect(angleEntre(rotationZ(90), r.sortie.pose.rotation)).toBeLessThan(6);
  });

  it('lâcher, reprendre, tourner encore : la pièce continue d’où elle en était ; une main immobile ne la fait pas bouger', () => {
    const m = moteur();
    const h = { t: 0 };
    jouer(m, h, 300, () => [{ ...CENTRE, pince: true }]);
    jouer(m, h, 1500, (part) => [{ ...CENTRE, pince: true, rotation: rotationZ(40 * Math.min(1, part * 1.5)) }]);
    const lachee = jouer(m, h, 500, () => [{ ...CENTRE, ...POING, rotation: rotationZ(40) }]);
    // La main revient à plat, doigts ouverts, puis reprend : rien ne revient en arrière.
    jouer(m, h, 500, () => [{ ...CENTRE, ...POING }]);
    const reprise = jouer(m, h, 400, () => [{ ...CENTRE, pince: true }]);
    expect(angleEntre(lachee.sortie.pose.rotation, reprise.sortie.pose.rotation)).toBeLessThan(0.01);
    const immobile = jouer(m, h, 1000, () => [{ ...CENTRE, pince: true }]);
    expect(angleEntre(reprise.sortie.pose.rotation, immobile.sortie.pose.rotation)).toBeLessThan(0.01);
    const encore = jouer(m, h, 1500, (part) => [{ ...CENTRE, pince: true, rotation: rotationZ(40 * Math.min(1, part * 1.5)) }]);
    // Deux fois 40° de main : environ 160° de pièce en tout.
    expect(angleEntre(IDENTITE3, encore.sortie.pose.rotation)).toBeGreaterThan(150);
    expect(angleEntre(rotationZ(160), encore.sortie.pose.rotation)).toBeLessThan(8);
  });

  it('ouvrir la main : lâchée, la pièce reste où elle est', () => {
    const m = moteur();
    const h = { t: 0 };
    jouer(m, h, 300, () => [{ ...CENTRE, pince: true }]);
    const tenue = jouer(m, h, 1000, (part) => [{ x: 0.5 + 0.15 * part, y: 0.5, pince: true }]);
    const lachee = jouer(m, h, 400, () => [{ x: 0.65, y: 0.5, ...POING }]);
    expect(lachee.evenements).toEqual([{ type: 'lache', change: false }]);
    expect(lachee.sortie.mode).toBe('libre');
    expect(lachee.sortie.pose).toEqual(tenue.sortie.pose);
    // La main s'en va : la pièce ne la suit plus.
    const loin = jouer(m, h, 600, (part) => [{ x: 0.65 - 0.4 * part, y: 0.5, ...POING }]);
    expect(loin.sortie.pose).toEqual(tenue.sortie.pose);
  });

  it('deux mains en diagonale qui s’écartent du double : les trois cotes × 2', () => {
    const m = moteur();
    const h = { t: 0 };
    // Deux coins opposés de la pièce, à 45° : aucun côté n'est en ligne avec les mains.
    const d = 0.05;
    const coins = (k: number) => [
      { x: 0.5 - (d * k) / RAPPORT_ESSAI, y: 0.5 + d * k, pince: true },
      { x: 0.5 + (d * k) / RAPPORT_ESSAI, y: 0.5 - d * k, pince: true },
    ];
    const prise = jouer(m, h, 300, () => coins(1));
    expect(prise.evenements).toContainEqual({ type: 'deux-mains', mode: 'agrandir', axe: null });
    const r = jouer(m, h, 3000, (part) => coins(1 + Math.min(1, part * 2)));
    expect(r.sortie.mode).toBe('agrandir');
    for (const e of r.sortie.pose.echelle) expect(e).toBeCloseTo(2, 1);
    const cotes = cotesEnDirect(TAILLE, r.sortie.pose.echelle, { arrondi: 'mm' });
    expect(cotes.mm).toEqual([30, 40, 6]);
    const fin = jouer(m, h, 400, () => coins(2).map((c) => ({ ...c, pince: false, ...POING })));
    expect(fin.evenements).toEqual([{ type: 'lache', change: true }]);
  });

  it('deux mains le long de la longueur : seule la longueur change', () => {
    const m = moteur();
    const h = { t: 0 };
    const faces = (k: number) => [
      { x: 0.5 - 0.06 * k, y: 0.5, pince: true },
      { x: 0.5 + 0.06 * k, y: 0.5, pince: true },
    ];
    const prise = jouer(m, h, 300, () => faces(1));
    expect(prise.evenements).toContainEqual({ type: 'deux-mains', mode: 'etirer', axe: 0 });
    const r = jouer(m, h, 3000, (part) => faces(1 + 2 * Math.min(1, part * 2)));
    expect(r.sortie.axe).toBe(0);
    expect(r.sortie.pose.echelle[0]).toBeCloseTo(3, 1);
    expect(r.sortie.pose.echelle[1]).toBe(1);
    expect(r.sortie.pose.echelle[2]).toBe(1);
    expect(cotesEnDirect(TAILLE, r.sortie.pose.echelle, { arrondi: 'mm' }).mm).toEqual([45, 20, 3]);
  });

  it('deux mains en hauteur : c’est la largeur de la pièce (son côté vertical à l’écran) qui change', () => {
    const m = moteur();
    const h = { t: 0 };
    const faces = (k: number) => [
      { x: 0.5, y: 0.5 - 0.08 * k, pince: true },
      { x: 0.5, y: 0.5 + 0.08 * k, pince: true },
    ];
    const prise = jouer(m, h, 300, () => faces(1));
    expect(prise.evenements).toContainEqual({ type: 'deux-mains', mode: 'etirer', axe: 1 });
  });

  it('main perdue : la pièce ne bouge pas, rien n’est lâché', () => {
    const m = moteur();
    const h = { t: 0 };
    jouer(m, h, 300, () => [{ ...CENTRE, pince: true }]);
    const tenue = jouer(m, h, 800, (part) => [{ x: 0.5 + 0.1 * part, y: 0.5, pince: true }]);
    const absente = jouer(m, h, 500, () => []);
    expect(absente.evenements).toEqual([]);
    expect(absente.sortie.gelee).toBe(true);
    expect(absente.sortie.mode).toBe('tenue');
    expect(absente.sortie.pose).toEqual(tenue.sortie.pose);
    // Elle revient ailleurs, toujours pincée : la pièce ne saute pas, elle repart de là.
    const revenue = jouer(m, h, 100, () => [{ x: 0.3, y: 0.3, pince: true }]);
    expect(revenue.sortie.pose.position[0]).toBeCloseTo(tenue.sortie.pose.position[0], 2);
    // Elle disparaît pour de bon : « perdue », jamais « lâchée ».
    const perdue = jouer(m, h, PERTE_MS + 200, () => []);
    expect(perdue.evenements).toEqual([{ type: 'perdue' }]);
    expect(perdue.sortie.mode).toBe('libre');
  });

  it('tremblement : aucun attrapé fantôme, et une pièce tenue ne tremble pas', () => {
    const m = moteur();
    const h = { t: 0 };
    let i = 0;
    // Les doigts hésitent autour du seuil, une image sur deux.
    const hesite = jouer(m, h, 3000, () => [{ ...CENTRE, pince: (i += 1) % 2 ? 0.25 : 0.33 }]);
    expect(hesite.evenements).toEqual([]);
    expect(hesite.sortie.mode).toBe('libre');
    jouer(m, h, 300, () => [{ ...CENTRE, ...POING }]);
    jouer(m, h, 300, () => [{ ...CENTRE, pince: true }]);
    const positions: number[] = [];
    const evenements: EvenementHolo[] = [];
    for (let n = 0; n < 60; n += 1) {
      const r = jouer(m, h, PAS, () => [{ x: 0.5 + (n % 2 ? 0.003 : -0.003), y: 0.5, pince: n % 2 ? 0.14 : 0.2 }]);
      positions.push(r.sortie.pose.position[0]);
      evenements.push(...r.evenements);
    }
    expect(evenements).toEqual([]);
    const fin = positions.slice(-20);
    expect(Math.max(...fin) - Math.min(...fin)).toBeLessThan(0.004);
  });

  // Carte 08a : « elle reste pincée alors qu'il a ouvert les doigts ». Calcul de `lacher.ts` (Qwen 4, mission 6).
  describe('le lâcher part dès que les doigts s’écartent nettement', () => {
    /** Tient la pièce, puis joue les écarts donnés, une image chacun ; rend le numéro de l'image où elle est lâchée. */
    const lacheA = (ecarts: readonly number[]): number | null => {
      const m = moteur();
      const h = { t: 0 };
      jouer(m, h, 400, () => [{ ...CENTRE, pince: true }]);
      for (const [n, pince] of ecarts.entries()) if (jouer(m, h, PAS, () => [{ ...CENTRE, pince }]).evenements.some((e) => e.type === 'lache')) return n + 1;
      return null;
    };
    it('ouverture lente : lâchée vers 0,36 d’écart (avant : au-delà de 0,45, puis 120 ms d’attente)', () => {
      const lente = Array.from({ length: 40 }, (_, n) => 0.12 + 0.02 * (n + 1));
      const image = lacheA(lente)!;
      expect(lente[image - 1]).toBeLessThan(0.4);
      expect(lente[image - 1]).toBeGreaterThan(0.3);
    });
    it('main ouverte d’un coup : lâchée à la deuxième image, pas à la première (avant : la quatrième ou la cinquième)', () => {
      expect(lacheA([1, 1, 1, 1, 1, 1])).toBe(2);
    });
    it('une seule image fausse, même très ouverte, ne lâche pas ; une main qui tremble non plus', () => {
      expect(lacheA([0.12, 0.9, 0.12, 0.12, 1.2, 0.14, 0.12, 0.12])).toBeNull();
      expect(lacheA(Array.from({ length: 60 }, (_, n) => (n % 2 ? 0.14 : 0.24)))).toBeNull();
      expect(lacheA(Array.from({ length: 60 }, (_, n) => 0.18 + 0.06 * Math.sin(n / 3)))).toBeNull();
    });
    // Retour du vérificateur : la règle lente comptait depuis le plus petit écart vu, sans plancher absolu. Une position
    // jugée pincée était lâchée, puis reprise trois images plus tard.
    it.each([
      ['serrés puis un peu desserrés', [...Array.from({ length: 12 }, () => 0.02), ...Array.from({ length: 30 }, () => 0.27)]],
      ['serrés, puis un tremblement large sous le seuil de pince', Array.from({ length: 60 }, (_, n) => (n % 4 < 2 ? 0.27 : 0.03))],
      ['une seule image lue à zéro pendant la tenue', [0.2, 0, ...Array.from({ length: 30 }, () => 0.27)]],
    ])('jamais de lâcher sur une position jugée pincée : %s', (_, ecarts) => {
      expect(lacheA(ecarts)).toBeNull();
    });
    it('une main tenue qui tremble au hasard ne lâche pas (vingt tenues de 10 s)', () => {
      // Hasard à graine fixe : écart moyen 0,15 puis 0,2, écart type 0,05.
      let graine = 7919;
      const hasard = () => ((graine = (graine * 1664525 + 1013904223) >>> 0) + 0.5) / 2 ** 32;
      const bruit = () => Math.sqrt(-2 * Math.log(hasard())) * Math.cos(2 * Math.PI * hasard());
      for (const moyenne of [0.15, 0.2])
        for (let tenue = 0; tenue < 10; tenue += 1)
          expect(lacheA(Array.from({ length: 300 }, () => Math.max(0, moyenne + 0.05 * bruit())))).toBeNull();
    });
    it('une main qui tourne en tenant la pièce ne la lâche pas', () => {
      const m = moteur();
      const h = { t: 0 };
      jouer(m, h, 400, () => [{ ...CENTRE, pince: true }]);
      const tourne = jouer(m, h, 1500, (part) => [{ ...CENTRE, pince: true, rotation: rotationZ(60 * part) }]);
      expect(tourne.evenements.filter((e) => e.type === 'lache')).toEqual([]);
    });
  });

  it('main ouverte face à l’écran une seconde : revenir ; pas juste après avoir lâché', () => {
    const m = moteur();
    const h = { t: 0 };
    jouer(m, h, 300, () => [{ ...CENTRE, pince: true }]);
    jouer(m, h, 1000, (part) => [{ x: 0.5 + 0.2 * part, y: 0.5, pince: true }]);
    // Elle lâche en ouvrant grand la main, et la garde ouverte une seconde : pas de « revenir ».
    const lache = jouer(m, h, 1000, () => [{ x: 0.7, y: 0.5 }]);
    expect(lache.evenements).toEqual([{ type: 'lache', change: false }]);
    expect(lache.sortie.pose.position[0]).not.toBeCloseTo(0, 1);
    // Tenue plus longtemps : la pièce revient à sa place, une seule fois.
    const revient = jouer(m, h, 2500, () => [{ x: 0.7, y: 0.5 }]);
    expect(revient.evenements).toEqual([{ type: 'revenir', dejaEnPlace: false }]);
    expect(revient.sortie.pose.position).toEqual([0, 0, 0]);
    // Main refermée puis rouverte une seconde : déjà en place = « la version d'avant ».
    jouer(m, h, 300, () => [{ x: 0.7, y: 0.5, ...POING }]);
    const encore = jouer(m, h, 1200, () => [{ x: 0.7, y: 0.5 }]);
    expect(encore.evenements).toEqual([{ type: 'revenir', dejaEnPlace: true }]);
  });

  it('les deux mains ouvertes ensemble : un seul « revenir », jamais la version d’avant', () => {
    const m = moteur();
    const h = { t: 0 };
    jouer(m, h, 300, () => [{ ...CENTRE, pince: true }]);
    jouer(m, h, 1000, (part) => [{ x: 0.5 + 0.2 * part, y: 0.5, pince: true }]);
    jouer(m, h, 300, () => [{ x: 0.7, y: 0.5, ...POING }]);
    const deux = jouer(m, h, 4000, () => [{ x: 0.7, y: 0.5 }, { x: 0.3, y: 0.5 }]);
    expect(deux.evenements.filter((e) => e.type === 'revenir')).toEqual([{ type: 'revenir', dejaEnPlace: false }]);
  });

  it('aucun geste n’imprime : seuls cinq événements existent', () => {
    const m = moteur();
    const h = { t: 0 };
    const vus = new Set<string>();
    let graine = 7;
    const hasard = () => ((graine = (graine * 16807) % 2147483647) % 1000) / 1000;
    for (let n = 0; n < 400; n += 1) {
      const r = jouer(m, h, 200, () =>
        Array.from({ length: Math.floor(hasard() * 3) }, () => ({ x: 0.3 + hasard() * 0.4, y: 0.3 + hasard() * 0.4, pince: hasard() > 0.5, doigtsTendus: hasard() > 0.5 })),
      );
      for (const e of r.evenements) vus.add(e.type);
    }
    for (const type of vus) expect(['attrape', 'lache', 'perdue', 'deux-mains', 'revenir']).toContain(type);
    expect(vus.has('attrape')).toBe(true);
  });

  it('pièce redessinée : sa nouvelle taille devient l’étirement 1, à la même place', () => {
    const m = moteur();
    const h = { t: 0 };
    jouer(m, h, 300, () => [{ ...CENTRE, pince: true }]);
    const tenue = jouer(m, h, 800, (part) => [{ x: 0.5 + 0.1 * part, y: 0.5, pince: true }]);
    m.changerPiece([45, 20, 3], facteurAffichage(TAILLE), true);
    expect(m.poseCourante().position).toEqual(tenue.sortie.pose.position);
    expect(m.poseCourante().echelle).toEqual([1, 1, 1]);
    // La main encore pincée ne rattrape pas la pièce toute seule.
    const apres = jouer(m, h, 300, () => [{ x: 0.6, y: 0.5, pince: true }]);
    expect(apres.sortie.mode).toBe('libre');
  });
});

describe('Holo desk — les cotes', () => {
  it('étirer la longueur par 3, agrandir le tout par 2', () => {
    expect(cotesEnDirect(TAILLE, [3, 1, 1]).mm).toEqual([45, 20, 3]);
    expect(cotesEnDirect(TAILLE, [2, 2, 2]).mm).toEqual([30, 40, 6]);
    expect(cotesEnDirect(TAILLE, [1.5, 1, 1]).cotes[0].texte).toBe('22,5 mm');
    expect(cotesEnDirect(TAILLE, [1.51, 1, 1], { arrondi: 'mm' }).cotes[0].texte).toBe('23 mm');
  });

  it('au-delà de 300 mm : rouge, et la phrase', () => {
    const r = cotesEnDirect(TAILLE, [21, 1, 1]);
    expect(r.cotes[0].etat).toBe('trop-grand');
    expect(r.cotes[1].etat).toBe('ok');
    expect(r.phrase?.toLowerCase()).toContain(TROP_GRAND);
    expect(cotesEnDirect(TAILLE, [20, 1, 1]).phrase).toBeNull();
  });

  it('sous le minimum du gabarit : « trop petit »', () => {
    const boite = gabarit('boite')!;
    const piece = fabriquer(boite, { longueur: 80, largeur: 50, hauteur: 30 });
    if (!piece.ok) throw new Error('boîte refusée');
    const { minimum, maximum } = limitesCotes(boite, piece.valeurs);
    expect(minimum).toEqual([10, 10, 5]);
    expect(maximum).toEqual([290, 290, 290]);
    const r = cotesEnDirect(piece.taille, [0.1, 1, 1], { minimum });
    expect(r.cotes[0].etat).toBe('trop-petit');
    expect(r.phrase).toContain('Trop petit');
  });
});

describe('Holo desk — la pièce redessinée par l’atelier', () => {
  const boite = gabarit('boite')!;
  const depart: Valeurs = (() => {
    const p = fabriquer(boite, { longueur: 80, largeur: 50, hauteur: 30, paroi: 2, fond: 2, decoupes: '' });
    if (!p.ok) throw new Error('boîte refusée');
    return p.valeurs;
  })();

  it('une boîte agrandie garde ses parois et son fond', () => {
    const r = redessiner(boite, depart, [160, 100, 60]);
    if (!r.ok) throw new Error(r.raison);
    expect(r.valeurs).toMatchObject({ longueur: 160, largeur: 100, hauteur: 60, paroi: 2, fond: 2 });
    expect(r.taille).toEqual([160, 100, 60]);
    expect(r.changement).toBe('Holo desk : 80 × 50 × 30 mm → 160 × 100 × 60 mm.');
    expect(r.notes).toEqual([]);
    // Les valeurs passent telles quelles à `fabriquer`.
    expect(fabriquer(boite, r.valeurs).ok).toBe(true);
  });

  it('étirer un seul côté ne touche pas aux autres mesures', () => {
    const r = redessiner(boite, depart, [240, 50, 30]);
    if (!r.ok) throw new Error(r.raison);
    expect(r.valeurs).toEqual({ ...depart, longueur: 240 });
  });

  it('les découpes (trous) suivent sans grandir', () => {
    const avecTrou = fabriquer(boite, { ...depart });
    if (!avecTrou.ok) throw new Error('refus');
    const valeurs: Valeurs = { ...avecTrou.valeurs, decoupes: 'memo-des-decoupes' };
    // `redessiner` ne lit pas les découpes : il les rend telles quelles à l'atelier.
    const r = redessiner({ ...boite, verifier: () => [] }, valeurs, [100, 50, 30], { x: 300, y: 300, z: 300 });
    if (!r.ok) throw new Error(r.raison);
    expect(r.valeurs.decoupes).toBe('memo-des-decoupes');
    expect(r.valeurs.paroi).toBe(2);
  });

  it('trop grand pour l’imprimante, trop petit pour la pièce : dit, jamais caché', () => {
    const grand = redessiner(boite, depart, [320, 50, 30]);
    expect(grand).toMatchObject({ ok: false, genre: 'trop-grand' });
    expect(!grand.ok && grand.raison).toContain(TROP_GRAND);
    const petit = redessiner(boite, depart, [80, 50, 2]);
    expect(petit).toMatchObject({ ok: false, genre: 'trop-petit' });
    expect(!petit.ok && petit.raison).toContain('au moins 5 mm');
    // Trop grand pour le plateau réglé dans le trancheur (plus petit que la fiche).
    expect(redessiner(boite, depart, [260, 50, 30], { x: 250, y: 250, z: 250 })).toMatchObject({ ok: false, genre: 'trop-grand' });
  });

  it('une entretoise ronde : longueur et largeur vont ensemble, c’est dit', () => {
    const entretoise = gabarit('entretoise')!;
    const p = fabriquer(entretoise, { diametre: 10, trou: 3, hauteur: 8 });
    if (!p.ok) throw new Error('refus');
    const r = redessiner(entretoise, p.valeurs, [20, 10, 8]);
    if (!r.ok) throw new Error(r.raison);
    expect(r.valeurs.diametre).toBe(20);
    expect(r.valeurs.trou).toBe(3);
    expect(r.taille).toEqual([20, 20, 8]);
    expect(r.notes.join(' ')).toContain('Largeur');
  });

  it('rien n’a changé, ou une pièce sans cote réglable : refus dit', () => {
    expect(redessiner(boite, depart, [80, 50, 30])).toMatchObject({ ok: false, genre: 'fixe' });
    const ecran = gabarit('boitier_ecran')!;
    const taille = ecran.taille({});
    const r = redessiner(ecran, {}, [taille[0] + 5, taille[1], taille[2]]);
    expect(r).toMatchObject({ ok: false, genre: 'fixe' });
  });

  it('tous les gabarits : doubler une cote réglable donne une pièce que l’atelier accepte', () => {
    for (const id of ['boite', 'boite_couvercle', 'bac', 'entretoise', 'equerre', 'crochet', 'socle', 'cale', 'porte_etiquette', 'support_telephone']) {
      const g = gabarit(id);
      if (!g) continue;
      const p = fabriquer(g, {});
      if (!p.ok) continue;
      const { maximum } = limitesCotes(g, p.valeurs);
      const axe = ([0, 1, 2] as const).find((i) => maximum[i] > p.taille[i] * 1.2);
      if (axe === undefined) continue;
      const demande: Vec3 = [...p.taille];
      demande[axe] = Math.min(maximum[axe], p.taille[axe] * 1.2);
      const r = redessiner(g, p.valeurs, demande);
      if (r.ok) expect(Math.abs(r.taille[axe] - demande[axe]), id).toBeLessThan(0.3);
      else expect(r.raison.length, id).toBeGreaterThan(5);
    }
  });

  it('un STL importé : seulement agrandi, avec son avertissement', () => {
    expect(AVERTISSEMENT_IMPORTE).toContain('Les parois et les trous grandissent aussi');
    expect(cotesEnDirect([40, 40, 10], [2, 2, 2]).mm).toEqual([80, 80, 20]);
  });
});

describe('Holo desk — la profondeur', () => {
  // Valeurs inventées, tirées de : profondeur = 2 × côté + 0,25 × face − 0,525.
  const mesures: MesureReglage[] = [
    { position: 'pres', face: 0.5, cote: 0.2 },
    { position: 'loin', face: 0.5, cote: 0.7 },
    { position: 'gauche', face: 0.2, cote: 0.4875 },
    { position: 'droite', face: 0.8, cote: 0.4125 },
  ];

  it('le réglage à quatre positions donne la bonne correspondance', () => {
    const r = calculerReglage(mesures, '2026-12-04');
    if (!r.ok) throw new Error(r.raison);
    expect(r.reglage.a).toBeCloseTo(2, 6);
    expect(r.reglage.b).toBeCloseTo(0.25, 6);
    expect(r.reglage.c).toBeCloseTo(-0.525, 6);
    expect(profondeurDeuxWebcams(r.reglage, 0.5, 0.2)).toBeCloseTo(Z_PRES, 6);
    expect(profondeurDeuxWebcams(r.reglage, 0.5, 0.7)).toBeCloseTo(Z_LOIN, 6);
    expect(profondeurDeuxWebcams(r.reglage, 0.2, 0.4875)).toBeCloseTo((Z_PRES + Z_LOIN) / 2, 6);
    expect(lireReglage(JSON.parse(JSON.stringify(r.reglage)))).toEqual(r.reglage);
  });

  it('refuse un réglage incomplet, ou une webcam de gauche qui ne voit pas la profondeur', () => {
    expect(calculerReglage(mesures.slice(0, 3), 'x')).toMatchObject({ ok: false });
    const plat = mesures.map((m) => ({ ...m, cote: 0.5 }));
    const r = calculerReglage(plat, 'x');
    expect(!r.ok && r.raison).toContain('webcam de gauche');
    expect(lireReglage({ a: 1, b: 'x', c: 0 })).toBeNull();
    expect(lireReglage(null)).toBeNull();
  });

  it('une seule webcam : la taille de la main, en mode moins précis', () => {
    const pres = profondeurParTaille(fausseMain({ ...CENTRE, taille: 0.3 }), RAPPORT_ESSAI);
    const loin = profondeurParTaille(fausseMain({ ...CENTRE, taille: 0.1 }), RAPPORT_ESSAI);
    expect(pres).toBeGreaterThan(loin);
    const suivi = new SuiviProfondeur(RAPPORT_ESSAI);
    const r = suivi.mains([fausseMain({ ...CENTRE, taille: 0.3 })], null, null);
    expect(r.precise).toBe(false);
    expect(r.mains[0]!.z).toBeCloseTo(pres, 6);
  });

  it('deux webcams : la profondeur vient de celle de gauche ; main cachée = dernière valeur gardée', () => {
    const reglage = (() => {
      const r = calculerReglage(mesures, 'x');
      if (!r.ok) throw new Error(r.raison);
      return r.reglage;
    })();
    const suivi = new SuiviProfondeur(RAPPORT_ESSAI);
    const face = fausseMain({ x: 0.5, y: 0.5 });
    const xFace = face.points[9]!.x;
    const cote = fausseMain({ x: 0.3, y: 0.5 });
    const r = suivi.mains([face], [cote], reglage);
    expect(r.precise).toBe(true);
    expect(r.mains[0]!.z).toBeCloseTo(profondeurDeuxWebcams(reglage, xFace, cote.points[9]!.x), 6);
    const cachee = suivi.mains([face], [], reglage);
    expect(cachee.mains[0]!.z).toBeCloseTo(r.mains[0]!.z, 6);
  });

  it('approcher la main en tenant la pièce : elle s’approche aussi', () => {
    const m = moteur();
    const h = { t: 0 };
    jouer(m, h, 300, () => [{ ...CENTRE, pince: true, z: 0 }]);
    const r = jouer(m, h, 2000, (part) => [{ ...CENTRE, pince: true, z: 0.5 * Math.min(1, part * 2) }]);
    // Deux fois plus doux depuis la 08a (demande de Dylan).
    expect(r.sortie.pose.position[2]).toBeCloseTo(0.25, 1);
    // Elle reste sous les doigts à l'écran.
    expect(surEcran(r.sortie.pose.position)[0]).toBeCloseTo(0, 2);
  });
});

describe('Holo desk — phrases et réglages', () => {
  it('lit « ouvre le Holo desk » et ce que la dictée en fait', () => {
    for (const phrase of ['Ouvre le Holo desk', 'Jarvis, ouvre le holodesk', 'ouvre le olo desk s’il te plaît', 'Lance le hollow desk.', 'ouvre le Holo-desk', 'Affiche-moi le holo desque']) {
      expect(lireOrdreHolo(phrase), phrase).toBe('ouvrir');
    }
    for (const phrase of ['Ferme le Holo desk', 'Jarvis, ferme le holodesk', 'quitte le holo desk']) expect(lireOrdreHolo(phrase), phrase).toBe('fermer');
    expect(lireOrdreHolo('Annule')).toBe('annuler');
    expect(lireOrdreHolo('reviens en arrière')).toBe('annuler');
    expect(lireOrdreHolo('Remets la pièce en place')).toBe('remettre');
  });

  it('ne prend pas une autre demande', () => {
    for (const phrase of ['ouvre le dossier', 'ouvre Chrome', 'annule mon rendez-vous de demain', 'c’est quoi le Holo desk ?', 'imprime-la', 'ouvre le Holo desk et imprime la pièce', 'ferme la fenêtre', '']) {
      expect(lireOrdreHolo(phrase), phrase).toBeNull();
    }
  });

  it('réglage absent par défaut ; sans fenêtre, pas de Holo desk', () => {
    expect('holo' in parseSettings({})).toBe(false);
    expect(parseSettings({ holo: { enabled: true, arrondi: 'mm' } }).holo).toEqual({ enabled: true, arrondi: 'mm' });
    const actif = parseSettings({ holo: { enabled: true } });
    expect(holoActif(actif, true)).toBe(true);
    expect(holoActif(actif, false)).toBe(false);
    expect(holoActif(parseSettings({}), true)).toBe(false);
  });
});

describe('Holo desk — un côté non touché garde sa cote', () => {
  it('au millimètre, 22,5 de haut reste 22,5 quand on étire la longueur', () => {
    const c = cotesEnDirect([80, 50, 22.5], [1.111, 1, 1], { arrondi: 'mm' });
    expect(c.mm).toEqual([89, 50, 22.5]);
    expect(c.cotes[2].texte).toBe('22,5 mm');
  });
});

describe('Holo desk — quelle webcam', () => {
  const rien = { camFace: '', camGauche: '' };
  const face = (nom: string) => ({ face: nom, gauche: '', gaucheManque: false });
  it('la seule branchée, ou celle choisie ; jamais une autre à sa place', () => {
    expect(choisirWebcams(['A'], rien, [])).toEqual(face('A'));
    expect(choisirWebcams(['A', 'B'], { camFace: 'B', camGauche: '' }, [])).toEqual(face('B'));
    expect(choisirWebcams(['A', 'B'], { camFace: 'A', camGauche: 'B' }, [])).toEqual({ face: 'A', gauche: 'B', gaucheManque: false });
    expect(choisirWebcams(['A'], { camFace: 'A', camGauche: 'B' }, [])).toEqual({ face: 'A', gauche: '', gaucheManque: true });
    for (const [vues, choix] of [[['A', 'B'], rien], [['A'], { camFace: 'B', camGauche: '' }], [[], rien], [[''], rien], [['A', 'A'], { camFace: 'A', camGauche: '' }]] as const) {
      expect(choisirWebcams(vues, choix, [])).toHaveProperty('raison');
    }
  });
  it('jamais celle d’une chambre, même choisie, même seule', () => {
    const interdites = webcamsInterdites([{ nom: 'A', piece: 'chambre' }, { nom: 'B', piece: 'bureau' }]);
    expect(interdites).toEqual(['A']);
    expect(choisirWebcams(['A'], rien, interdites)).toHaveProperty('raison');
    expect(choisirWebcams(['A', 'B'], { camFace: 'A', camGauche: '' }, interdites)).toHaveProperty('raison');
    expect(choisirWebcams(['A', 'B'], { camFace: 'B', camGauche: 'A' }, interdites)).toEqual({ face: 'B', gauche: '', gaucheManque: true });
  });
});

describe('Holo desk — lâchée pendant que l’atelier dessine', () => {
  type R = { ok: boolean; mm: number };
  const souffle = () => new Promise((r) => setTimeout(r, 0));
  const d1 = (mm: number, cle = 1) => ({ cle, mm: [mm, 1, 1] as [number, number, number] });
  function atelier() {
    const envoyes: number[] = [];
    const montres: [R, R | null][] = [];
    const finir: ((ok: boolean) => void)[] = [];
    const main = { libre: Promise.resolve() };
    const suite = new SuiteDessins<R>({
      envoyer: ({ mm }) => (envoyes.push(mm[0]), new Promise((r) => finir.push((ok) => r({ ok, mm: mm[0] })))),
      mainLibre: () => main.libre,
      montrer: (r, avant) => montres.push([r, avant]),
    });
    return { envoyes, montres, finir, main, suite };
  }

  it('seule la dernière taille voulue part ensuite ; la réponse attend que la main lâche', async () => {
    const { envoyes, montres, finir, main, suite } = atelier();
    expect([suite.demander(d1(1)), suite.demander(d1(2)), suite.demander(d1(3))]).toEqual(['parti', 'attend', 'attend']);
    finir[0]!(true);
    await souffle();
    expect(envoyes).toEqual([1, 3]);
    expect(montres).toEqual([]);
    let lacher = () => {};
    main.libre = new Promise((r) => (lacher = r));
    finir[1]!(false);
    await souffle();
    expect(montres).toEqual([]);
    lacher();
    await souffle();
    // Le second a raté : le premier, réussi, est rendu avec.
    expect(montres).toEqual([[{ ok: false, mm: 3 }, { ok: true, mm: 1 }]]);
    expect(suite.enCours()).toBe(false);
  });

  it('seulement déplacée pendant le dessin : rien n’est redemandé ; revenue à la première taille : la suite est oubliée', async () => {
    const { envoyes, montres, finir, suite } = atelier();
    expect([suite.demander(d1(1)), suite.demander(d1(1)), suite.demander(d1(2)), suite.demander(d1(2)), suite.demander(d1(1))]).toEqual(['parti', 'pareil', 'attend', 'pareil', 'pareil']);
    finir[0]!(true);
    await souffle();
    expect(envoyes).toEqual([1]);
    expect(montres).toHaveLength(1);
  });

  it('une autre pièce entre-temps : la première n’est jamais rendue avec elle', async () => {
    const { montres, finir, suite } = atelier();
    suite.demander(d1(1));
    expect(suite.demander(d1(1, 2))).toBe('attend');
    finir[0]!(true);
    await souffle();
    finir[1]!(false);
    await souffle();
    expect(montres).toEqual([[{ ok: false, mm: 1 }, null]]);
  });
});
