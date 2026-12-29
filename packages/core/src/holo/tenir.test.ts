import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../atelier/stl.js';
import { fausseMain, RAPPORT_ESSAI, type FausseMain } from './fausseMain.testkit.js';
import { MoteurHolo, type SortieHolo } from './gestes.js';
import type { MainVue } from './mains.js';
import { calculerReglage, profondeurParTaille, SuiviProfondeur, type ReglageProfondeur } from './profondeur.js';
import { facteurAffichage, rayonEcran } from './scene.js';
import { produit3, rotationX, rotationY } from './vecteurs.js';

const TAILLE: Vec3 = [15, 20, 3];
const FACTEUR = facteurAffichage(TAILLE);
const PAS = 33;
const CENTRE = { x: 0.5, y: 0.5 };

/** La fenêtre du Holo desk sans caméra : la profondeur, puis les gestes, à trente images par seconde. */
function banc(reglage: ReglageProfondeur | null = null) {
  const moteur = new MoteurHolo({ rapport: RAPPORT_ESSAI, tailleMm: TAILLE, facteur: FACTEUR });
  const profondeur = new SuiviProfondeur(RAPPORT_ESSAI);
  let t = 0;
  let sortie: SortieHolo | null = null;
  return {
    jouer(duree: number, mains: (part: number) => { face: FausseMain[]; cote?: MainVue[] }): SortieHolo {
      const images = Math.max(1, Math.round(duree / PAS));
      for (let i = 1; i <= images; i += 1) {
        const vue = mains(i / images);
        t += PAS;
        sortie = moteur.etape({ t, mains: profondeur.mains(vue.face.map(fausseMain), vue.cote ?? null, reglage).mains });
      }
      return sortie!;
    },
    /** Taille à l'écran, 1 = la taille normale. */
    taille: () => rayonEcran(moteur.poseCourante(), TAILLE, FACTEUR) / rayonEcran({ position: [0, 0, 0], rotation: moteur.poseCourante().rotation, echelle: [1, 1, 1] }, TAILLE, FACTEUR),
  };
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

  it('avancer la main grossit doucement ; la ramener rend la taille normale, même en changeant de prise', () => {
    const b = banc();
    b.jouer(300, () => ({ face: [poing({})] }));
    b.jouer(300, () => ({ face: [poing({ pince: true })] }));
    b.jouer(1500, (part) => ({ face: [poing({ pince: true, taille: 0.18 + 0.12 * Math.min(1, part * 2) })] }));
    const pres = b.taille();
    expect(pres).toBeGreaterThan(1.05);
    expect(pres).toBeLessThan(1.3);
    // Lâchée près de l'écran, reprise près de lui : elle revient à sa taille.
    b.jouer(400, () => ({ face: [poing({ taille: 0.3 })] }));
    expect(b.taille()).toBeCloseTo(pres, 1);
    b.jouer(400, () => ({ face: [poing({})] }));
    b.jouer(3000, () => ({ face: [poing({ pince: true })] }));
    expect(b.taille()).toBeCloseTo(1, 1);
  });

  it.each([{ rotation: rotationX(60) }, { rotation: rotationY(60) }, { rotation: produit3(rotationX(35), rotationY(45)) }])('une main tournée n’est pas plus loin (%#)', ({ rotation }) => {
    const droite = fausseMain({ ...CENTRE });
    const tournee = fausseMain({ ...CENTRE, rotation });
    expect(profondeurParTaille(tournee, RAPPORT_ESSAI)).toBeCloseTo(profondeurParTaille(droite, RAPPORT_ESSAI), 2);
    // Sans les points en mètres aussi.
    expect(profondeurParTaille({ points: tournee.points }, RAPPORT_ESSAI)).toBeCloseTo(profondeurParTaille({ points: droite.points }, RAPPORT_ESSAI), 2);
  });

  it('deux webcams, avec un réglage d’avant : main près de lui = taille normale, même quand la webcam de côté ne la voit pas encore', () => {
    // Le réglage enregistré n'a que trois nombres, faits avec les anciennes consignes : il sert tel quel.
    const r = calculerReglage(
      [
        { position: 'pres', face: 0.5, cote: 0.2 },
        { position: 'loin', face: 0.5, cote: 0.7 },
        { position: 'gauche', face: 0.2, cote: 0.4875 },
        { position: 'droite', face: 0.8, cote: 0.4125 },
      ],
      'avant',
    );
    if (!r.ok) throw new Error(r.raison);
    const cote = (x: number) => {
      const main = fausseMain({ ...CENTRE });
      const decale = x - main.points[9]!.x;
      return [{ ...main, points: main.points.map((p) => ({ ...p, x: p.x + decale })) }];
    };
    const b = banc(r.reglage);
    b.jouer(300, () => ({ face: [poing({})], cote: [] }));
    b.jouer(300, () => ({ face: [poing({ pince: true })], cote: [] }));
    b.jouer(2500, () => ({ face: [poing({ pince: true })], cote: cote(0.7) }));
    expect(b.taille()).toBeCloseTo(1, 1);
    b.jouer(2500, () => ({ face: [poing({ pince: true })], cote: cote(0.2) }));
    expect(b.taille()).toBeGreaterThan(1.2);
    expect(b.taille()).toBeLessThan(1.45);

    // La webcam de côté perd la main pendant qu'elle traverse l'écran : la pièce ne change pas de taille.
    const tenue = b.taille();
    b.jouer(1500, (part) => ({ face: [poing({ pince: true, x: 0.5 - 0.3 * Math.min(1, part * 2) })], cote: cote(0.2) }));
    b.jouer(1500, (part) => ({ face: [poing({ pince: true, x: 0.2 + 0.6 * part })], cote: [] }));
    expect(Math.abs(b.taille() - tenue)).toBeLessThan(0.12);
  });

  it('première prise bras tendu, puis une prise près de lui : taille normale', () => {
    const b = banc();
    b.jouer(300, () => ({ face: [poing({ taille: 0.3 })] }));
    b.jouer(500, () => ({ face: [poing({ taille: 0.3, pince: true })] }));
    b.jouer(400, () => ({ face: [poing({ taille: 0.3 })] }));
    b.jouer(400, () => ({ face: [poing({})] }));
    b.jouer(3000, () => ({ face: [poing({ pince: true })] }));
    expect(Math.abs(b.taille() - 1)).toBeLessThan(0.03);
  });

  it('réglage oublié ou webcam de gauche coupée en pleine prise : la pièce revient à sa taille, sans saut', () => {
    const moteur = new MoteurHolo({ rapport: RAPPORT_ESSAI, tailleMm: TAILLE, facteur: FACTEUR });
    const main = (pince: boolean) => fausseMain(poing({ pince }));
    const z = profondeurParTaille(main(true), RAPPORT_ESSAI);
    let t = 0;
    let avant = 0;
    let saut = 0;
    const jouer = (ms: number, pince: boolean, extra: { z: number; repos?: number }) => {
      for (let i = 0; i < ms / PAS; i += 1) {
        const p = moteur.etape({ t: (t += PAS), mains: [{ ...main(pince), ...extra }] }).pose.position[2];
        saut = Math.max(saut, Math.abs(p - avant));
        avant = p;
      }
    };
    jouer(300, false, { z: -1.2, repos: -1.2 });
    jouer(1000, true, { z: -1.2, repos: -1.2 });
    jouer(1500, true, { z });
    jouer(300, false, { z });
    jouer(1500, true, { z });
    expect(avant).toBeCloseTo(0, 1);
    expect(saut).toBeLessThan(0.1);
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
