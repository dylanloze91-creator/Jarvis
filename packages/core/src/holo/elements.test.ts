import { describe, expect, it } from 'vitest';
import { ajoutsDe, avecAjouts, type Ajout } from '../atelier/ajouts.js';
import { avecDecoupes, decoupesDe, type Decoupe } from '../atelier/decoupes.js';
import type { Valeurs } from '../atelier/gabarits.js';
import { ecrireStlBinaire, lireStl, maillageBoiteCreuse, type Vec3 } from '../atelier/stl.js';
import {
  changeAussi,
  elementsDe,
  HOLO_PARTIE_DE_BASE,
  HOLO_PARTIE_MODELE,
  pourquoiPas,
  rayonPiece3d,
  pieceSansElement,
  trianglesDe,
  viser,
  ZONE_ALLUME_MS,
  ZONE_GARDE_MS,
  ZoneMontree,
  type Rayon,
} from './elements.js';
import { fausseMain, RAPPORT_ESSAI, type FausseMain } from './fausseMain.testkit.js';
import { MoteurHolo, type SortieHolo } from './gestes.js';
import { lireDegager, lireOrdreHolo } from './phrases.js';
import { facteurAffichage, POSE_DEPART, surEcran } from './scene.js';
import { rotationX, rotationY } from './vecteurs.js';

/** Le testeur a les vraies pièces (OpenSCAD) ; ici, une boîte pleine de parois : la place des éléments se calcule sans dessin. */
const BOITE: Valeurs = { longueur: 80, largeur: 50, hauteur: 30, paroi: 2, fond: 2 };
const maillage = lireStl(ecrireStlBinaire(maillageBoiteCreuse(80, 50, 30, 2, 2)));
const decoupe = (d: Partial<Decoupe>): Decoupe => ({ forme: 'rond', face: 'avant', largeur: 8, hauteur: 8, nombre: 1, u: 'centre', v: 'centre', ...d });
const VERS = { avant: [0, 1, 0], arriere: [0, -1, 0], gauche: [1, 0, 0], droite: [-1, 0, 0], dessous: [0, 0.01, 1], dessus: [0, 0.01, -1] } as const;
const depuis = (face: keyof typeof VERS, point: Vec3): Rayon => ({ origine: point.map((x, i) => x - VERS[face][i]! * 300) as Vec3, sens: [...VERS[face]] });
const vu = (valeurs: Valeurs, face: keyof typeof VERS, point: Vec3, gabarit = 'boite'): string | null => {
  const cible = viser(depuis(face, point), maillage.positions, elementsDe(gabarit, valeurs), maillage);
  return cible === null || cible === 'base' ? cible : cible.id;
};

describe('Holo desk — ce que le doigt montre (tâche 08b)', () => {
  it.each([
    ['avant', [40, 0, 16]],
    ['arriere', [40, 50, 16]],
    ['gauche', [0, 25, 16]],
    ['droite', [80, 25, 16]],
    ['dessous', [40, 25, 0]],
  ] as const)('un trou %s : montré de son côté, jamais au travers d’une autre paroi', (face, point) => {
    const v = avecDecoupes(BOITE, [decoupe({ face })]);
    expect(vu(v, face, [...point])).toBe('decoupe:0');
    for (const autre of ['avant', 'arriere', 'gauche', 'droite'] as const) if (autre !== face) expect(vu(v, autre, [40, 25, 16])).toBe('base');
    // À côté du trou : la paroi.
    expect(vu(v, face, [...point].map((x, k) => (VERS[face][k] === 0 && k < 2 ? x + 15 : x)) as Vec3)).toBe('base');
  });

  it('à côté de la pièce : rien ; deux trous en face l’un de l’autre : le plus proche', () => {
    const v = avecDecoupes(BOITE, [decoupe({}), decoupe({ face: 'arriere' })]);
    expect(vu(v, 'avant', [200, 0, 16])).toBeNull();
    expect(vu(v, 'avant', [40, 0, 16])).toBe('decoupe:0');
    expect(vu(v, 'arriere', [40, 50, 16])).toBe('decoupe:1');
  });

  it('toutes les formes d’ouverture ont une place', () => {
    const formes = [decoupe({ forme: 'rect', largeur: 20, hauteur: 12 }), decoupe({ forme: 'rect', largeur: 20, hauteur: 12, rayon: 3 }), decoupe({ forme: 'rect', largeur: 20, hauteur: 10, evase: [0, 0] }), decoupe({ forme: 'encoche', largeur: 6, hauteur: 0 }), decoupe({ nombre: 3, largeur: 5, hauteur: 5 })];
    for (const une of formes) {
      const [element] = elementsDe('boite', avecDecoupes(BOITE, [une]));
      expect(element?.boites.length).toBeGreaterThanOrEqual(une.nombre);
      expect(vu(avecDecoupes(BOITE, [une]), 'avant', [40, 0, une.forme === 'encoche' ? 27 : 16])).toBe('decoupe:0');
    }
  });

  it('un rebord se montre sur son bord, pas au milieu de la boîte', () => {
    const v = avecAjouts(BOITE, [{ genre: 'rebord' } as Ajout]);
    expect(vu(v, 'dessus', [40, 25, 2])).toBe('base');
    expect(elementsDe('boite', v)[0]!.boites).toHaveLength(4);
    expect(vu(v, 'dessus', [40, 3, 28])).toBe('ajout:0');
  });

  it('Raspberry Pi 5 : ses prises se montrent sur la paroi, le fond nu reste le fond', () => {
    const grande: Valeurs = { longueur: 120, largeur: 100, hauteur: 50, paroi: 2, fond: 2 };
    const m = lireStl(ecrireStlBinaire(maillageBoiteCreuse(120, 100, 50, 2, 2)));
    for (const ports of ['droite', 'avant', 'gauche', 'arriere'] as const) {
      const [pi] = elementsDe('boite', avecAjouts(grande, [{ genre: 'composant', composant: 'raspberry_pi_5', ports } as Ajout]));
      const fond = pi!.boites.filter((b) => b.min[2] < 3);
      // Quatre plots et leurs avant-trous, rien d’autre au sol.
      expect(fond).toHaveLength(8);
      // Le reste est au bord de la boîte : les prises, et les avant-trous des plots.
      expect(pi!.boites.some((b) => b.min[0] < 2 || b.min[1] < 2 || b.max[0] > 118 || b.max[1] > 98)).toBe(true);
      const nu = ([[10, 10], [60, 50], [110, 10], [10, 90], [110, 90]] as const).find(([x, y]) => !fond.some((b) => x > b.min[0] - 3 && x < b.max[0] + 3 && y > b.min[1] - 3 && y < b.max[1] + 3))!;
      expect(viser(depuis('dessus', [nu[0], nu[1], 2]), m.positions, [pi!], m)).toBe('base');
    }
  });

  it('enlever le rebord : ce qui s’adapte est dit ; enlever un trou ne change rien d’autre', () => {
    const v = avecAjouts(avecDecoupes(BOITE, [decoupe({})]), [{ genre: 'rebord' } as Ajout, { genre: 'bossages' } as Ajout]);
    expect(changeAussi('boite', v, 'ajout:0')).toMatch(/les autres ajouts se sont adaptés/);
    expect(changeAussi('boite', v, 'decoupe:0')).toBeNull();
    expect(changeAussi('boite', avecAjouts(BOITE, [{ genre: 'nervure', sens: 'largeur' } as Ajout, { genre: 'nervure', sens: 'longueur' } as Ajout]), 'ajout:0')).toBeNull();
  });

  it('une forme dont l’atelier ne garde pas le détail n’est jamais devinée', () => {
    expect(elementsDe('crochet', {})).toEqual([]);
    expect(pourquoiPas('crochet', {})).toBe(HOLO_PARTIE_MODELE);
    expect(pourquoiPas('boite', BOITE)).toBe(HOLO_PARTIE_DE_BASE);
  });

  it('enlever un élément laisse les autres tels quels', () => {
    const v = avecAjouts(avecDecoupes(BOITE, [decoupe({}), decoupe({ face: 'gauche' })]), [{ genre: 'nervure', sens: 'largeur' } as Ajout]);
    const sans = pieceSansElement(v, 'decoupe:0')!;
    expect(sans.nom).toMatch(/trou de 8 mm à l’avant/);
    expect(decoupesDe(sans.valeurs)).toEqual([decoupe({ face: 'gauche' })]);
    expect(ajoutsDe(sans.valeurs)).toEqual(ajoutsDe(v));
    expect(ajoutsDe(pieceSansElement(v, 'ajout:0')!.valeurs)).toEqual([]);
    for (const id of ['base', 'decoupe:9', 'ajout:1', 'x']) expect(pieceSansElement(v, id)).toBeNull();
    expect(decoupesDe(v)).toHaveLength(2);
  });

  it('le rayon suit la pièce déplacée, tournée et étirée', () => {
    const facteur = facteurAffichage([80, 50, 30]);
    const v = avecDecoupes(BOITE, [decoupe({})]);
    // Couchée vers l'utilisateur, l'avant de la boîte (y = 0) fait face à l'écran.
    const face = { ...POSE_DEPART, rotation: rotationX(-90) };
    const montre = (ecran: [number, number], pose = face): string | null => {
      const cible = viser(rayonPiece3d(ecran, pose, [40, 25, 15], facteur), maillage.positions, elementsDe('boite', v), maillage);
      return cible === null || cible === 'base' ? cible : cible.id;
    };
    expect(montre([0, 0])).toBe('decoupe:0');
    expect(montre([0.25, 0])).toBe('base');
    expect(montre([1.5, 0])).toBeNull();
    // La face est plus près de l'œil que le centre de la pièce : elle se voit un peu plus loin sur l'écran.
    expect(montre(surEcran([0.5, 0.2, 25 * facteur]), { ...face, position: [0.5, 0.2, 0] })).toBe('decoupe:0');
    expect(montre([0, 0], { ...face, echelle: [2, 1, 1] })).toBe('decoupe:0');
    // Retournée : l'arrière, sans trou.
    expect(montre([0, 0], { ...POSE_DEPART, rotation: rotationX(90) })).toBe('base');
  });

  it('allumer : seulement les triangles de l’élément', () => {
    const [element] = elementsDe('boite', avecDecoupes(BOITE, [decoupe({})]));
    expect(trianglesDe(element!, maillage.positions).some(Boolean)).toBe(false);
    const dedans = new Float32Array([38, 0, 15, 42, 0, 15, 40, 2, 17, 0, 0, 0, 80, 0, 0, 80, 0, 30]);
    expect(trianglesDe(element!, dedans)).toEqual([true, false]);
  });

  it('s’allume après un instant, reste le temps de parler, s’éteint à côté', () => {
    const zone = new ZoneMontree();
    expect(zone.etape('decoupe:0', 1000)).toBeNull();
    expect(zone.etape('decoupe:0', 1000 + ZONE_ALLUME_MS)).toBe('decoupe:0');
    // La main redescend en passant sur autre chose : rien ne change.
    expect(zone.etape('ajout:1', 1500)).toBe('decoupe:0');
    expect(zone.etape(undefined, 1600)).toBe('decoupe:0');
    expect(zone.etape(undefined, 1200 + ZONE_GARDE_MS)).toBe('decoupe:0');
    expect(zone.etape(undefined, 1400 + ZONE_GARDE_MS)).toBeNull();
    zone.etape('ajout:1', 20_000);
    expect(zone.etape('ajout:1', 20_400)).toBe('ajout:1');
    zone.etape(null, 20_500);
    expect(zone.etape(null, 20_900)).toBeNull();
  });
});

describe('Holo desk — montrer avec le majeur', () => {
  const TAILLE: Vec3 = [80, 50, 30];
  const jouer = (moteur: MoteurHolo, de: number, duree: number, main: FausseMain): { sortie: SortieHolo; types: string[] } => {
    let sortie!: SortieHolo;
    const types: string[] = [];
    for (let t = de; t < de + duree; t += 33) {
      sortie = moteur.etape({ t, mains: [fausseMain(main)] });
      types.push(...sortie.evenements.map((e) => e.type));
    }
    return { sortie, types };
  };
  const moteur = (): MoteurHolo => new MoteurHolo({ rapport: RAPPORT_ESSAI, tailleMm: TAILLE, facteur: facteurAffichage(TAILLE) });

  it.each([['de face', undefined], ['tournée', rotationY(40)], ['penchée', rotationX(35)]])('majeur seul, main %s : montre au bout du doigt, n’attrape pas, ne fait pas « revenir »', (_nom, rotation) => {
    const { sortie, types } = jouer(moteur(), 0, 4000, { x: 0.5, y: 0.5, majeur: true, ...(rotation ? { rotation } : {}) });
    expect(types).toEqual([]);
    expect(sortie.mode).toBe('libre');
    expect(sortie.revenir).toBe(0);
    expect(sortie.montre!.x).toBeCloseTo(0.5, 2);
    expect(sortie.montre!.y).toBeCloseTo(0.5, 2);
  });

  it('pincer attrape comme avant, main ouverte revient comme avant, un poing ne montre rien', () => {
    const pince = moteur();
    jouer(pince, 0, 200, { x: 0.5, y: 0.5, doigtsTendus: false });
    const prise = jouer(pince, 200, 300, { x: 0.5, y: 0.5, pince: true });
    expect(prise.types).toEqual(['attrape']);
    expect(prise.sortie.montre).toBeNull();
    // La pièce tenue ne se lâche pas et ne montre rien si le majeur se tend.
    expect(jouer(pince, 500, 60, { x: 0.5, y: 0.5, majeur: true }).sortie.montre).toBeNull();
    const ouverte = jouer(moteur(), 0, 1500, { x: 0.5, y: 0.5 });
    expect(ouverte.types).toContain('revenir');
    expect(ouverte.sortie.montre).toBeNull();
    expect(jouer(moteur(), 0, 500, { x: 0.5, y: 0.5, doigtsTendus: false }).sortie.montre).toBeNull();
  });
});

describe('Holo desk — « dégage ça »', () => {
  it.each(['Dégage ça.', 'dégage-moi ça', 'supprime', 'Supprime ça', 'enlève cette partie', 'enlève cette partie-là', 'vire-moi ce morceau', 'Jarvis, retire ça s’il te plaît', 'tu peux enlever ça ?', 'enlève la partie que je montre', 'dégage ça de la pièce'])('« %s » : ce qui est montré', (phrase) => {
    expect(lireDegager(phrase)).toEqual({ mot: null, siAllume: false });
    expect(lireOrdreHolo(phrase)).toBeNull();
  });
  it.each(['enlève celle-là', 'enlève celui-là', 'OK dégage ça', 'Vas-y, supprime ça', 'enlève ça là'])('« %s » : aussi', (phrase) => {
    expect(lireDegager(phrase)).toEqual({ mot: null, siAllume: false });
  });
  it.each(['enlève-le', 'supprime-la', 'dégage-les', 'efface ça', 'oui supprime', 'bon, vire ça'])('« %s » : seulement si une partie est allumée', (phrase) => {
    expect(lireDegager(phrase)).toEqual({ mot: null, siAllume: true });
  });
  it('« ce trou » : le mot est gardé', () => {
    expect(lireDegager('enlève ce trou')).toEqual({ mot: 'trou', siAllume: false });
    expect(lireDegager('Supprime ces plots')).toEqual({ mot: 'plot', siAllume: false });
  });
  it.each(['enlève le rebord', 'supprime le trou de gauche', 'enlève les couleurs', 'supprime ma dernière note', 'dégage de là', 'supprime cette liste', 'enlève ça de ma liste de courses', 'annule', 'ça dégage bien', 'enlève 5 mm', 'supprime tout'])('« %s » : pas pour le doigt', (phrase) => {
    expect(lireDegager(phrase)).toBeNull();
  });
});
