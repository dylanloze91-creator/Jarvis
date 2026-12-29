/**
 * Holo desk — faire tourner la pièce avec la main, deux fois plus que la main.
 * Un essai par cas de la demande ; les titres reprennent ses mots entre « ».
 */
import { describe, expect, it } from 'vitest';
import { angleEntre, colonne, IDENTITE3, norme, produit3, rotationX, rotationY, rotationZ, transposee, type Mat3 } from './vecteurs.js';
import { tournerAvecLaMain } from './tourner.js';

/** Angle, en degrés, d'une rotation autour de l'axe z, ramené dans [0, 360) : le sens compte. */
function angleAutourDeZ(m: Mat3): number {
  const degres = (Math.atan2(m[3]!, m[0]!) * 180) / Math.PI;
  return degres < 0 ? degres + 360 : degres;
}

/** Déterminant d'une matrice 3 × 3 rangée ligne par ligne. */
function determinant(m: Mat3): number {
  return (
    m[0]! * (m[4]! * m[8]! - m[5]! * m[7]!) -
    m[1]! * (m[3]! * m[8]! - m[5]! * m[6]!) +
    m[2]! * (m[3]! * m[7]! - m[4]! * m[6]!)
  );
}

describe('Holo desk — la pièce tourne avec la main', () => {
  it('« la pièce tourne deux fois plus que ma main »', () => {
    const etat = { repere: IDENTITE3, rotation: IDENTITE3 };
    // La main tourne 120° autour de z petit à petit : trois images à 40°, 80° puis 120°.
    // Chaque pas mesure 40° (sous 60°, donc pas un saut) : la pièce compte à chaque image et
    // tourne au total de 2 × 120° = 240° autour du même axe, sans jamais repartir à l'envers.
    const gain2 = tournerAvecLaMain(
      tournerAvecLaMain(tournerAvecLaMain(etat, rotationZ(40)), rotationZ(80)),
      rotationZ(120),
    );
    const axe = colonne(gain2.rotation, 2);
    expect(axe[2]).toBeCloseTo(1, 9);
    expect(Math.hypot(axe[0]!, axe[1]!)).toBeLessThan(1e-9);
    expect(angleAutourDeZ(gain2.rotation)).toBeCloseTo(240, 6);
    // Même montée en douceur, mais gain personnalisé à 1,5 : 120° × 1,5 = 180°, pas 240°.
    const gain15 = tournerAvecLaMain(
      tournerAvecLaMain(tournerAvecLaMain(etat, rotationZ(40), { gain: 1.5 }), rotationZ(80), { gain: 1.5 }),
      rotationZ(120),
      { gain: 1.5 },
    );
    expect(angleAutourDeZ(gain15.rotation)).toBeCloseTo(180, 6);
    expect(angleAutourDeZ(gain15.rotation)).not.toBeCloseTo(240, 3);
  });

  it("« on compte d'une image à l'autre, sans jamais repartir à l'envers »", () => {
    const etat = { repere: IDENTITE3, rotation: IDENTITE3 };
    // La main avance par petits pas de 0,4°, chacun sous le seuil de 0,5° : le cumul depuis le repère grandit.
    const un = tournerAvecLaMain(etat, rotationZ(0.4)); // cumul 0,4° < seuil : rien ne change, repère inchangé
    const deux = tournerAvecLaMain(un, rotationZ(0.8)); // cumul 0,8° > seuil : un seul comptage
    const trois = tournerAvecLaMain(deux, rotationZ(1.2)); // pas suivant de 0,4° < seuil : plus rien
    // La pièce a compté une seule fois : angle = gain × cumul au comptage, dans le même sens que la main.
    expect(angleAutourDeZ(trois.rotation)).toBeCloseTo(2 * 0.8, 6);
    expect(trois.repere).toEqual(rotationZ(0.8));
    // Deux appels seulement, la main reste à 0,4° du repère (sous le seuil) : rien ne bouge.
    const deuxAppels = tournerAvecLaMain(tournerAvecLaMain(etat, rotationZ(0.4)), rotationZ(0.4));
    expect(deuxAppels.rotation).toEqual(IDENTITE3);
    expect(deuxAppels.repere).toEqual(IDENTITE3);
  });

  it('« une main presque immobile ne fait pas trembler la pièce »', () => {
    const rotation = rotationY(30);
    const etat = { repere: IDENTITE3, rotation };
    // Écart de 0,2° depuis le repère, sous le seuil de 0,5° : ni la pièce ni le repère ne changent.
    const immobile = tournerAvecLaMain(etat, rotationZ(0.2));
    expect(immobile.rotation).toEqual(rotation);
    expect(immobile.repere).toEqual(IDENTITE3);
    expect(immobile).not.toBe(etat);
    // Même écart mais seuil abaissé à 0,1° : l'écart le dépasse, la pièce tourne de 2 × 0,2° = 0,4°.
    const sensible = tournerAvecLaMain(etat, rotationZ(0.2), { seuil: 0.1 });
    expect(angleEntre(rotation, sensible.rotation)).toBeCloseTo(0.4, 6);
    expect(sensible.repere).toEqual(rotationZ(0.2));
  });

  it('« si la main saute de plus de 60 degrés, la pièce ne bouge pas mais on repart de la nouvelle position »', () => {
    const rotation = rotationY(40);
    const etat = { repere: IDENTITE3, rotation };
    // Saut de 90° depuis le repère : erreur de lecture, la pièce ne bouge pas, nouveau repère.
    const saut = tournerAvecLaMain(etat, rotationZ(90));
    expect(saut.rotation).toEqual(rotation);
    expect(saut.rotation).not.toBe(rotation);
    expect(saut.repere).toEqual(rotationZ(90));
    // 60° exactement : ce n'est pas un saut, la pièce tourne de 2 × 60° = 120° autour de l'axe z.
    const pile = tournerAvecLaMain(etat, rotationZ(60));
    const increment = produit3(pile.rotation, transposee(rotation));
    expect(angleAutourDeZ(increment)).toBeCloseTo(120, 6);
    expect(pile.repere).toEqual(rotationZ(60));
  });

  it("« après des milliers d'images, la rotation reste une vraie rotation »", () => {
    // 3000 petites rotations autour d'axes variés : la rotation finale reste orthonormée.
    let courant = { repere: IDENTITE3, rotation: IDENTITE3 };
    let main = IDENTITE3;
    const axes = [rotationX(1), rotationY(1.3), rotationZ(0.9)];
    for (let i = 0; i < 3000; i += 1) {
      main = produit3(main, axes[i % 3]!);
      courant = tournerAvecLaMain(courant, main);
    }
    expect(determinant(courant.rotation)).toBeCloseTo(1, 9);
    for (const i of [0, 1, 2] as const) {
      expect(norme(colonne(courant.rotation, i))).toBeCloseTo(1, 9);
    }
    // 3000 images avec des sauts de plus de 60° entrecoupés de petits pas : toujours orthonormée,
    // et le repère suit la dernière main.
    let sautant = { repere: IDENTITE3, rotation: IDENTITE3 };
    let derniereMain = IDENTITE3;
    for (let i = 0; i < 3000; i += 1) {
      const saut = rotationZ(i % 2 === 0 ? 65 : -65); // toujours à plus de 60° du repère courant
      sautant = tournerAvecLaMain(sautant, saut);
      const petitPas = produit3(saut, rotationX(1)); // pas de 1°, compté après chaque saut
      sautant = tournerAvecLaMain(sautant, petitPas);
      derniereMain = petitPas;
    }
    expect(determinant(sautant.rotation)).toBeCloseTo(1, 9);
    expect(sautant.repere).toEqual(derniereMain);
  });

  it('« elle rend le nouvel etat, sans modifier celui que je donne »', () => {
    const etat = { repere: rotationZ(20), rotation: rotationY(35) };
    // Appel qui compte (30° depuis le repère, sous 60°), avec un gain personnalisé.
    const nouveau = tournerAvecLaMain(etat, rotationZ(50), { gain: 1 });
    // L'état reçu est profondément inchangé ; l'objet renvoyé est distinct.
    expect(etat).toEqual({ repere: rotationZ(20), rotation: rotationY(35) });
    expect(nouveau).not.toBe(etat);
    expect(nouveau.rotation).not.toBe(etat.rotation);
    expect(nouveau.repere).not.toBe(etat.repere);
    // En dessous du seuil : renvoi distinct aux mêmes valeurs, entrée toujours intacte.
    const immobile = tournerAvecLaMain(etat, rotationZ(20.2));
    expect(etat).toEqual({ repere: rotationZ(20), rotation: rotationY(35) });
    expect(immobile).not.toBe(etat);
    expect(immobile.rotation).toEqual(etat.rotation);
    expect(immobile.repere).toEqual(etat.repere);
  });
});