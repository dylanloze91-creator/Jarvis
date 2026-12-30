import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../atelier/stl.js';
import { fausseMain, RAPPORT_ESSAI, type FausseMain } from './fausseMain.testkit.js';
import { MoteurHolo, type SortieHolo } from './gestes.js';
import type { MainVue } from './mains.js';
import { calculerReglage, profondeurParTaille, SuiviProfondeur, type ReglageProfondeur } from './profondeur.js';
import { facteurAffichage, rayonEcran } from './scene.js';
import { angleEntre, IDENTITE3, produit3, rotationX, rotationY, rotationZ } from './vecteurs.js';

const TAILLE: Vec3 = [15, 20, 3];
const FACTEUR = facteurAffichage(TAILLE);
const PAS = 33;
/** Une image par pas, sauf celles que `manque` retire : la webcam d'en face de Dylan n'en donne que quinze par seconde. */
const CADENCES = [
  { nom: '30 images par seconde', pas: 33, manque: () => false },
  { nom: '15 images par seconde', pas: 67, manque: () => false },
  { nom: '15 images par seconde, une image sur quatre sans main', pas: 67, manque: (i: number) => i % 4 === 3 },
];
const CENTRE = { x: 0.5, y: 0.5 };

/** La fenêtre du Holo desk sans caméra : la profondeur, puis les gestes, à trente images par seconde. */
function banc(reglage: ReglageProfondeur | null = null, { pas, manque }: { pas: number; manque: (i: number) => boolean } = CADENCES[0]!) {
  const moteur = new MoteurHolo({ rapport: RAPPORT_ESSAI, tailleMm: TAILLE, facteur: FACTEUR });
  const profondeur = new SuiviProfondeur(RAPPORT_ESSAI);
  let t = 0;
  let sortie: SortieHolo | null = null;
  let numero = 0;
  let avant: number | null = null;
  const b = {
    /** Le plus grand changement de profondeur de la pièce d'une image à la suivante. */
    saut: 0,
    moteur,
    evenements: [] as string[],
    jouer(duree: number, mains: (part: number) => { face: FausseMain[]; cote?: MainVue[] | null; reglage?: ReglageProfondeur | null }): SortieHolo {
      const images = Math.max(1, Math.round(duree / pas));
      for (let i = 1; i <= images; i += 1) {
        const vue = mains(i / images);
        t += pas;
        numero += 1;
        const face = manque(numero) ? [] : vue.face.map(fausseMain);
        sortie = moteur.etape({ t, mains: profondeur.mains(face, vue.cote ?? null, vue.reglage === undefined ? reglage : vue.reglage, t).mains });
        b.evenements.push(...sortie.evenements.map((e) => e.type));
        const z = sortie.pose.position[2];
        if (avant !== null) b.saut = Math.max(b.saut, Math.abs(z - avant));
        avant = z;
      }
      return sortie!;
    },
    /** Taille à l'écran, 1 = la taille normale. */
    taille: () => rayonEcran(moteur.poseCourante(), TAILLE, FACTEUR) / rayonEcran({ position: [0, 0, 0], rotation: moteur.poseCourante().rotation, echelle: [1, 1, 1] }, TAILLE, FACTEUR),
  };
  return b;
}

const poing = (reste: Partial<FausseMain>): FausseMain => ({ ...CENTRE, doigtsTendus: false, ...reste });

describe('Holo desk — la taille ne dérive pas (tâche 08a)', () => {
  it('vingt prises de suite avec la main qui tourne : la même taille à l’écran', () => {
    const b = banc();
    const tailles: number[] = [];
    for (let prise = 0; prise < 20; prise += 1) {
      b.jouer(200, () => ({ face: [poing({})] }));
      b.jouer(150, () => ({ face: [poing({ pince: true })] }));
      b.jouer(500, (part) => ({ face: [poing({ pince: true, rotation: rotationX(60 * part) })] }));
      b.jouer(300, () => ({ face: [poing({ rotation: rotationX(60) })] }));
      tailles.push(b.taille());
    }
    // Avant : 0,82 après la première prise, 0,48 après la sixième.
    for (const taille of tailles) expect(Math.abs(taille - 1)).toBeLessThan(0.03);
  });

  // Le suivi de la 5.0.85, choisi par Dylan après l'avoir comparé (30 décembre) : la pièce avance autant que la main,
  // et reste où il la laisse. Elle ne glisse plus vers une « taille normale » à la prise suivante.
  it.each(CADENCES)('avancer la main grossit la pièce, la ramener lui rend sa taille ; lâchée, elle reste où elle est ($nom)', (cadence) => {
    const b = banc(null, cadence);
    b.jouer(400, () => ({ face: [poing({})] }));
    b.jouer(400, () => ({ face: [poing({ pince: true })] }));
    b.jouer(2000, (part) => ({ face: [poing({ pince: true, taille: 0.18 + 0.12 * Math.min(1, part * 2) })] }));
    const pres = b.taille();
    expect(pres).toBeGreaterThan(1.15);
    b.jouer(2000, (part) => ({ face: [poing({ pince: true, taille: 0.3 - 0.12 * Math.min(1, part * 2) })] }));
    expect(b.taille()).toBeCloseTo(1, 1);
    b.jouer(2000, (part) => ({ face: [poing({ pince: true, taille: 0.18 + 0.12 * Math.min(1, part * 2) })] }));
    b.jouer(600, () => ({ face: [poing({ taille: 0.3 })] }));
    b.jouer(600, () => ({ face: [poing({})] }));
    b.jouer(1000, () => ({ face: [poing({ pince: true })] }));
    expect(b.taille()).toBeCloseTo(pres, 1);
  });

  it.each([{ rotation: rotationX(60) }, { rotation: rotationY(60) }, { rotation: produit3(rotationX(35), rotationY(45)) }])('une main tournée n’est pas plus loin (%#)', ({ rotation }) => {
    const droite = fausseMain({ ...CENTRE });
    const tournee = fausseMain({ ...CENTRE, rotation });
    expect(profondeurParTaille(tournee, RAPPORT_ESSAI)).toBeCloseTo(profondeurParTaille(droite, RAPPORT_ESSAI), 2);
    // Sans les points en mètres aussi.
    expect(profondeurParTaille({ points: tournee.points }, RAPPORT_ESSAI)).toBeCloseTo(profondeurParTaille({ points: droite.points }, RAPPORT_ESSAI), 2);
  });

});

/** Un réglage inventé : pres = 0,2 et loin = 0,7 dans la webcam de gauche. */
const REGLAGE = (() => {
  const r = calculerReglage(
    [
      { position: 'pres', face: 0.5, cote: 0.2 },
      { position: 'loin', face: 0.5, cote: 0.7 },
      { position: 'gauche', face: 0.2, cote: 0.4875 },
      { position: 'droite', face: 0.8, cote: 0.4125 },
    ],
    'essai',
  );
  if (!r.ok) throw new Error(r.raison);
  return r.reglage;
})();

/** Une main vue par la webcam de gauche, à cette place. */
const cote = (x: number, taille = 0.18): MainVue => {
  const main = fausseMain({ ...CENTRE, taille });
  const decale = x - main.points[9]!.x;
  return { ...main, points: main.points.map((p) => ({ ...p, x: p.x + decale })) };
};

describe('Holo desk — les deux webcams ensemble (tâche 08a)', () => {
  it.each(CADENCES)('la webcam de gauche ne voit la main qu’après la prise : dix prises, et la pièce garde sa taille ($nom)', (cadence) => {
    const b = banc(REGLAGE, cadence);
    for (let prise = 0; prise < 10; prise += 1) {
      b.jouer(1300, () => ({ face: [], cote: [] }));
      b.jouer(400, () => ({ face: [poing({})], cote: [] }));
      b.jouer(400, () => ({ face: [poing({ pince: true })], cote: [] }));
      b.jouer(1000, () => ({ face: [poing({ pince: true })], cote: [cote(0.65)] }));
      b.jouer(500, () => ({ face: [poing({})], cote: [cote(0.65)] }));
    }
    // Avec la 5.0.85, chaque prise faisait changer la profondeur d'échelle, et la pièce rétrécissait.
    expect(Math.abs(b.taille() - 1)).toBeLessThan(0.03);
    expect(b.evenements.filter((e) => e === 'attrape')).toHaveLength(10);
  });

  it.each(CADENCES)('la profondeur vient de la webcam de gauche, même si elle ne voit la main qu’une image sur trois ($nom)', (cadence) => {
    const fin = (vue: (i: number) => boolean) => {
      const b = banc(REGLAGE, cadence);
      let i = 0;
      const jouer = (duree: number, x: (part: number) => number, pince: boolean) =>
        b.jouer(duree, (part) => ({ face: [poing({ pince })], cote: vue((i += 1)) ? [cote(x(part))] : [] }));
      jouer(600, () => 0.6, false);
      jouer(600, () => 0.6, true);
      jouer(2500, (part) => 0.6 - 0.2 * Math.min(1, part * 1.6), true);
      return b;
    };
    const [toujours, parfois] = [fin(() => true), fin((i) => i % 3 === 0)];
    // 0,2 de moins dans son image, c'est 0,8 plus près de l'écran.
    expect(toujours.moteur.poseCourante().position[2]).toBeCloseTo(0.8, 1);
    expect(parfois.moteur.poseCourante().position[2]).toBeCloseTo(0.8, 1);
    expect(parfois.saut).toBeLessThan(0.2);
  });

  it.each(CADENCES)('quand elle ne voit plus la main, la taille prend le relais ; quand elle la revoit, pas de saut ($nom)', (cadence) => {
    const b = banc(REGLAGE, cadence);
    b.jouer(500, () => ({ face: [poing({})], cote: [cote(0.6)] }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.6)] }));
    b.jouer(2000, (part) => ({ face: [poing({ pince: true, taille: 0.18 + 0.09 * Math.min(1, part * 2) })], cote: [] }));
    // La 5.0.85 gardait la dernière profondeur : ici, la pièce avance quand même.
    expect(b.moteur.poseCourante().position[2]).toBeGreaterThan(0.3);
    b.jouer(1500, () => ({ face: [poing({ pince: true, taille: 0.27 })], cote: [cote(0.45)] }));
    expect(b.moteur.poseCourante().position[2]).toBeCloseTo(0.6, 1);
    expect(b.saut).toBeLessThan(0.1);
  });

  it.each(CADENCES)('les deux échelles ne sont pas d’accord après une longue absence : elle rattrape en douceur ($nom)', (cadence) => {
    const b = banc(REGLAGE, cadence);
    b.jouer(500, () => ({ face: [poing({})], cote: [cote(0.65)] }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.65)] }));
    b.jouer(2500, (part) => ({ face: [poing({ pince: true, taille: 0.18 + 0.14 * part })], cote: [] }));
    b.saut = 0;
    b.jouer(2000, () => ({ face: [poing({ pince: true, taille: 0.32 })], cote: [cote(0.38)] }));
    expect(b.moteur.poseCourante().position[2]).toBeCloseTo(1.08, 1);
    expect(b.saut).toBeLessThan(0.08);
  });

  it.each([330, 670, 1000])('la webcam de gauche ne voit la main qu’une image de temps en temps (%i ms) : elle corrige quand même', (trou) => {
    const b = banc(REGLAGE, CADENCES[1]);
    b.jouer(500, () => ({ face: [poing({})], cote: [cote(0.65)] }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.65)] }));
    b.jouer(1500, (part) => ({ face: [poing({ pince: true, taille: 0.18 * (1 + 0.43 * part) })], cote: [] }));
    for (let i = 0; i < 12; i += 1) {
      b.jouer(67, () => ({ face: [poing({ pince: true, taille: 0.18 * 1.43 })], cote: [cote(0.45)] }));
      b.jouer(trou, () => ({ face: [poing({ pince: true, taille: 0.18 * 1.43 })], cote: [] }));
    }
    expect(b.moteur.poseCourante().position[2]).toBeCloseTo(0.8, 1);
  });

  // Vérificateur, 30/12 : la première main vue à gauche n'était pas la bonne, et la bonne était refusée ensuite.
  it.each([0.15, 0.25, 0.35, 0.5, 0.8].flatMap((autre) => [1, 0.6, 0].map((part) => [autre, part] as const)))(
    'la webcam de gauche voit d’abord l’autre main (en %f), puis la bonne : la pièce avance autant (taille vue à %f de l’avance)',
    (autre, part) => {
      for (const cadence of CADENCES.slice(0, 2)) {
        const b = banc(REGLAGE, cadence);
        b.jouer(600, () => ({ face: [poing({})], cote: [cote(autre)] }));
        b.jouer(600, () => ({ face: [poing({ pince: true })], cote: [cote(autre)] }));
        const avant = b.moteur.poseCourante().position[2];
        b.jouer(600, () => ({ face: [poing({ pince: true })], cote: [cote(0.65)] }));
        expect(Math.abs(b.moteur.poseCourante().position[2] - avant), 'la bonne main arrive').toBeLessThan(0.05);
        b.jouer(1600, (avance) => ({ face: [poing({ pince: true, taille: 0.18 * (1 + 0.43 * part * avance) })], cote: [cote(0.65 - 0.2 * avance)] }));
        b.jouer(800, () => ({ face: [poing({ pince: true, taille: 0.18 * (1 + 0.43 * part) })], cote: [cote(0.45)] }));
        expect(b.moteur.poseCourante().position[2] - avant).toBeCloseTo(0.8, 1);
      }
    },
  );

  // Relecture, 30/12 : après une absence, un seul pas était rattrapé, puis plus rien tant que la main ne bougeait pas.
  it('retrouvée à gauche après une longue absence, la main ne bouge plus : tout l’écart est rattrapé', () => {
    const b = banc(REGLAGE, CADENCES[1]);
    b.jouer(500, () => ({ face: [poing({})], cote: [cote(0.65)] }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.65)] }));
    b.jouer(1500, (avance) => ({ face: [poing({ pince: true, taille: 0.18 * (1 + 0.43 * avance) })], cote: [] }));
    b.jouer(2000, () => ({ face: [poing({ pince: true, taille: 0.18 * 1.43 })], cote: [cote(0.4)] }));
    expect(b.moteur.poseCourante().position[2]).toBeCloseTo(1, 1);
  });

  // Séance du 30/12 : une webcam rend parfois une image coupée, tout le bas décalé sur le côté.
  it.each([0.08, 0.2, 0.4, -0.12, -0.3])('une image de gauche abîmée de temps en temps (main vue à %f de sa place) : la pièce ne bouge pas, et avance pareil', (decalage) => {
    for (const cadence of CADENCES.slice(0, 2)) {
      const joue = (abime: boolean) => {
        const b = banc(REGLAGE, cadence);
        let i = 0;
        const gauche = (vraie: number) => ((i += 1) % 7 === 0 && abime ? [cote(vraie + decalage)] : i % 11 === 0 && abime ? [] : [cote(vraie)]);
        b.jouer(500, () => ({ face: [poing({})], cote: [cote(0.65)] }));
        b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.65)] }));
        const z: number[] = [];
        for (let n = 0; n < 20; n += 1) {
          b.jouer(100, () => ({ face: [poing({ pince: true })], cote: gauche(0.65) }));
          z.push(b.moteur.poseCourante().position[2]);
        }
        b.jouer(1600, (avance) => ({ face: [poing({ pince: true, taille: 0.18 * (1 + 0.43 * avance) })], cote: gauche(0.65 - 0.2 * avance) }));
        return { remue: Math.max(...z) - Math.min(...z), fin: b.moteur.poseCourante().position[2] };
      };
      const abimee = joue(true);
      expect(abimee.remue).toBeLessThan(0.08);
      expect(Math.abs(abimee.fin - joue(false).fin)).toBeLessThan(0.06);
    }
  });

  it('les deux mains vues tour à tour à gauche : la pièce avance avec celle qui la tient, sans sauter', () => {
    const b = banc(REGLAGE, CADENCES[1]);
    let i = 0;
    const alterne = (vraie: number) => [cote((i += 1) % 3 === 0 ? 0.25 : vraie)];
    b.jouer(500, () => ({ face: [poing({})], cote: alterne(0.65) }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: alterne(0.65) }));
    b.jouer(1600, (avance) => ({ face: [poing({ pince: true, taille: 0.18 * (1 + 0.43 * avance) })], cote: alterne(0.65 - 0.2 * avance) }));
    expect(b.moteur.poseCourante().position[2]).toBeGreaterThan(0.4);
    expect(b.saut).toBeLessThan(0.1);
  });

  it.each([1000, 4000])('la webcam de gauche ne voit que l’autre main, posée, pendant %i ms : la pièce avance avec celle qui la tient', (duree) => {
    for (const autre of [0.25, 0.6]) {
      const b = banc(REGLAGE, CADENCES[1]);
      b.jouer(500, () => ({ face: [poing({})], cote: [cote(0.6)] }));
      b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.6)] }));
      b.jouer(duree, () => ({ face: [poing({ pince: true })], cote: [cote(autre)] }));
      b.jouer(2000, (part) => ({ face: [poing({ pince: true, taille: 0.18 + 0.14 * part })], cote: [cote(autre)] }));
      expect(b.moteur.poseCourante().position[2], String(autre)).toBeGreaterThan(0.3);
    }
  });

  it.each(CADENCES)('la webcam de gauche voit l’autre main, hors du champ d’en face : la pièce tenue ne bouge pas ($nom)', (cadence) => {
    const b = banc(REGLAGE, cadence);
    b.jouer(500, () => ({ face: [poing({})], cote: [cote(0.6)] }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.6)] }));
    b.jouer(4000, () => ({ face: [poing({ pince: true })], cote: [cote(0.25)] }));
    b.jouer(1000, () => ({ face: [poing({ pince: true })], cote: [] }));
    expect(Math.abs(b.taille() - 1)).toBeLessThan(0.03);
    expect(b.saut).toBeLessThan(0.02);
  });

  it('l’autre main arrive, et la webcam de gauche ne voit qu’elle : la pièce tenue ne bouge pas', () => {
    const b = banc(REGLAGE);
    b.jouer(400, () => ({ face: [poing({})], cote: [cote(0.65)] }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.65)] }));
    b.jouer(1000, () => ({ face: [poing({ x: 0.15 }), poing({ pince: true })], cote: [cote(0.52)] }));
    expect(b.saut).toBeLessThan(0.02);
  });

  it('la main traverse l’écran sans être vue de gauche : la pièce ne change pas de taille', () => {
    const b = banc(REGLAGE);
    b.jouer(400, () => ({ face: [poing({})], cote: [cote(0.6)] }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.6)] }));
    b.jouer(1500, (part) => ({ face: [poing({ pince: true, x: 0.5 - 0.3 * part })], cote: [] }));
    b.jouer(1500, (part) => ({ face: [poing({ pince: true, x: 0.2 + 0.6 * part })], cote: [] }));
    expect(Math.abs(b.taille() - 1)).toBeLessThan(0.03);
  });

  it('réglage oublié ou webcam de gauche coupée en pleine prise : aucun saut', () => {
    const b = banc(REGLAGE);
    b.jouer(400, () => ({ face: [poing({})], cote: [cote(0.65)] }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.65)] }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: null, reglage: null }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.65)] }));
    expect(b.saut).toBeLessThan(0.02);
    expect(b.taille()).toBeCloseTo(1, 1);
  });

  it('l’autre main arrive, et la webcam de gauche n’en voit qu’une : c’est toujours celle qui tient', () => {
    const b = banc(REGLAGE);
    b.jouer(400, () => ({ face: [poing({})], cote: [cote(0.65)] }));
    b.jouer(800, () => ({ face: [poing({ pince: true })], cote: [cote(0.65)] }));
    b.jouer(800, () => ({ face: [poing({ x: 0.15 }), poing({ pince: true })], cote: [cote(0.65)] }));
    // Puis les deux, la nouvelle plus petite dans son image : l'ordre des tailles se tromperait.
    b.jouer(800, () => ({ face: [poing({ x: 0.15 }), poing({ pince: true })], cote: [cote(0.65, 0.25), cote(0.3, 0.12)] }));
    expect(b.saut).toBeLessThan(0.02);
    expect(b.taille()).toBeCloseTo(1, 1);
  });
});

describe('Holo desk — la pièce tourne une fois et demie plus que la main (choix de Dylan)', () => {
  it.each(CADENCES)('45° de la main en donnent environ 67 ; lâcher, reprendre et tourner encore continue ($nom)', (cadence) => {
    const b = banc(null, cadence);
    const angles: number[] = [];
    for (let prise = 0; prise < 2; prise += 1) {
      b.jouer(500, () => ({ face: [poing({})] }));
      b.jouer(400, () => ({ face: [poing({ pince: true })] }));
      b.jouer(2500, (part) => ({ face: [poing({ pince: true, rotation: rotationZ(45 * Math.min(1, part * 2)) })] }));
      b.jouer(500, () => ({ face: [poing({ rotation: rotationZ(45) })] }));
      angles.push(angleEntre(IDENTITE3, b.moteur.poseCourante().rotation));
    }
    expect(Math.abs(angles[0]! - 67)).toBeLessThan(5);
    expect(Math.abs(angles[1]! - 134)).toBeLessThan(9);
    expect(b.evenements).not.toContain('perdue');
  });

  it.each(CADENCES)('une main qui tremble ne fait pas trembler la pièce plus qu’elle ($nom)', (cadence) => {
    const b = banc(null, cadence);
    b.jouer(400, () => ({ face: [poing({})] }));
    b.jouer(600, () => ({ face: [poing({ pince: true })] }));
    let i = 0;
    let [piece, plusGrand] = [b.moteur.poseCourante().rotation, 0];
    // Trois degrés dans un sens puis dans l'autre, à chaque image.
    for (let n = 0; n < 90; n += 1) {
      b.jouer(cadence.pas, () => ({ face: [poing({ pince: true, rotation: rotationX((i += 1) % 2 ? 3 : -3) })] }));
      const suivante = b.moteur.poseCourante().rotation;
      plusGrand = Math.max(plusGrand, angleEntre(piece, suivante));
      piece = suivante;
    }
    expect(plusGrand).toBeLessThan(1);
    expect(angleEntre(IDENTITE3, piece)).toBeLessThan(5);
  });

  it.each(CADENCES)('la paume mal lue une image, main immobile : la pièce est à sa place ensuite ($nom)', (cadence) => {
    for (const faux of [90, 120, 150]) {
      const b = banc(null, cadence);
      b.jouer(500, () => ({ face: [poing({})] }));
      b.jouer(800, () => ({ face: [poing({ pince: true })] }));
      b.jouer(cadence.pas, () => ({ face: [poing({ pince: true, rotation: rotationY(faux) })] }));
      b.jouer(2500, () => ({ face: [poing({ pince: true })] }));
      expect(angleEntre(IDENTITE3, b.moteur.poseCourante().rotation), String(faux)).toBeLessThan(3);
    }
  });

  it.each(CADENCES)('une longue prise, main qui bouge et tourne : jamais lâchée seule ; doigts ouverts, lâchée vite ($nom)', (cadence) => {
    const b = banc(null, cadence);
    b.jouer(500, () => ({ face: [poing({})] }));
    b.jouer(8000, (part) => ({ face: [poing({ pince: 0.12 + 0.12 * Math.abs(Math.sin(part * 40)), x: 0.5 + 0.2 * Math.sin(part * 12), rotation: rotationY(40 * Math.sin(part * 9)) })] }));
    expect(b.evenements).toEqual(['attrape']);
    b.jouer(340, () => ({ face: [poing({ x: 0.4 })] }));
    expect(b.evenements).toEqual(['attrape', 'lache']);
  });
});

it('chaque main garde son état, même si la caméra les donne dans un autre ordre', () => {
  const moteur = new MoteurHolo({ rapport: RAPPORT_ESSAI, tailleMm: TAILLE, facteur: FACTEUR });
  const [pincee, ouverte] = [fausseMain(poing({ x: 0.25, pince: true })), fausseMain(poing({ x: 0.75 }))];
  let t = 0;
  for (let i = 0; i < 10; i += 1) moteur.etape({ t: (t += PAS), mains: [pincee, ouverte] });
  expect(moteur.etape({ t: (t += PAS), mains: [pincee, ouverte] }).mains.map((m) => m.pincee)).toEqual([true, false]);
  expect(moteur.etape({ t: (t += PAS), mains: [ouverte, pincee] }).mains.map((m) => m.pincee)).toEqual([false, true]);
});
