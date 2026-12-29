import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../atelier/stl.js';
import { fausseMain, RAPPORT_ESSAI, type FausseMain } from './fausseMain.testkit.js';
import { MoteurHolo, type SortieHolo } from './gestes.js';
import type { MainVue } from './mains.js';
import { calculerReglage, profondeurParTaille, SuiviProfondeur, type ReglageProfondeur } from './profondeur.js';
import { facteurAffichage, rayonEcran } from './scene.js';
import { produit3, rotationX, rotationY, type Mat3 } from './vecteurs.js';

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
    console.log('tailles', tailles.map((x) => x.toFixed(3)).join(' '));
    for (const taille of tailles) expect(Math.abs(taille - 1)).toBeLessThan(0.03);
  });
});
void [calculerReglage, profondeurParTaille, produit3, rotationY] as unknown as Mat3;
