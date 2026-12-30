/**
 * Holo desk — la pièce se relâche quand les doigts s'écartent nettement, sans se relâcher toute seule.
 * Un essai par cas de la demande ; les titres reprennent ses mots entre « ».
 * Les flux simulent environ 30 images par seconde : une image tous les 33 ms.
 */
import { describe, expect, it } from 'vitest';
import { suivrePince, type EtatPince, type ImagePince } from './lacher.js';

/** Une image tous les 33 ms : environ 30 images par seconde. */
const PAS_MS = 33;

/** Main pincée à l'écart `ecart`, sans mémoire des images d'avant. */
function mainPincee(ecart = 0.2): EtatPince {
  return { pincee: true, sousSeuilDepuis: null, plancher: ecart, netDepuis: null, precedent: null };
}

/** Main ouverte, sans mémoire des images d'avant. */
function mainOuverte(): EtatPince {
  return { pincee: false, sousSeuilDepuis: null, plancher: null, netDepuis: null, precedent: null };
}

/** Passe les images dans l'ordre depuis `etat` et rend chaque sortie, une par image. */
function suivreFlux(etat: EtatPince | null, images: readonly ImagePince[]): EtatPince[] {
  let courant = etat;
  const sorties: EtatPince[] = [];
  for (const image of images) {
    courant = suivrePince(courant, image);
    sorties.push(courant);
  }
  return sorties;
}

/** Montée linéaire de `debut` à `fin` en `dureeMs`, une image tous les `PAS_MS`, à partir de `t0`. */
function montee(debut: number, fin: number, dureeMs: number, t0 = 0): ImagePince[] {
  const images: ImagePince[] = [];
  for (let t = t0; t <= t0 + dureeMs; t += PAS_MS) {
    const part = Math.min(1, (t - t0) / dureeMs);
    images.push({ t, ecart: debut + (fin - debut) * part });
  }
  return images;
}

describe('Holo desk — la pièce se relâche quand les doigts s’écartent nettement', () => {
  it('« Elle devient pincée quand ecart reste sous 0,28 pendant au moins 60 ms »', () => {
    // Des images à 0,2 tous les 33 ms jusqu'à 100 ms : pincee faux jusqu'à t = 66 ms, puis vrai ;
    // aucune image ne rend un objet non gelé.
    const pincage: ImagePince[] = [];
    for (let t = 0; t < 100; t += PAS_MS) pincage.push({ t, ecart: 0.2 });
    const sorties = suivreFlux(null, pincage);
    expect(sorties.map((s) => s.pincee)).toEqual([false, false, true, true]);
    expect(sorties.every((s) => Object.isFrozen(s))).toBe(true);
    // Le même appel depuis un départ déjà pincé : tout vrai — autre résultat que depuis null.
    const depuisPincee = suivreFlux(mainPincee(), pincage);
    expect(depuisPincee.every((s) => s.pincee)).toBe(true);
    // Un écart constamment à 0,30 pendant 500 ms : jamais pincé.
    const ouverte: ImagePince[] = [];
    for (let t = 0; t <= 495; t += PAS_MS) ouverte.push({ t, ecart: 0.3 });
    expect(suivreFlux(null, ouverte).every((s) => !s.pincee)).toBe(true);
  });

  it('« J’ouvre vite (de 0,2 à 0,8 en un quart de seconde) : c’est lâché 130 ms au plus après le début du geste »', () => {
    // Montée linéaire 0,2→0,8 en 250 ms par pas de 33 ms : lâchée au plus 130 ms après la première
    // image du geste, puis reste lâchée.
    const geste = montee(0.2, 0.8, 250);
    const sorties = suivreFlux(mainPincee(), geste);
    const relachee = sorties.findIndex((s) => !s.pincee);
    expect(relachee).toBeGreaterThanOrEqual(0);
    expect(geste[relachee]!.t - geste[0]!.t).toBeLessThanOrEqual(130);
    expect(sorties.slice(relachee).every((s) => !s.pincee)).toBe(true);
    // Le même appel depuis une main ouverte : 0,2 ne tient que 33 ms sous 0,28, donc jamais pincée,
    // rien à lâcher — autre résultat que depuis le départ pincé.
    const depuisOuverte = suivreFlux(mainOuverte(), geste);
    expect(depuisOuverte.every((s) => !s.pincee)).toBe(true);
    // La même main reste figée à 0,2 pendant 500 ms : jamais de lâcher.
    const figee: ImagePince[] = [];
    for (let t = 0; t <= 495; t += PAS_MS) figee.push({ t, ecart: 0.2 });
    expect(suivreFlux(mainPincee(), figee).every((s) => s.pincee)).toBe(true);
  });

  it('« J’ouvre doucement (de 0,2 à 0,8 en une seconde) : c’est lâché 450 ms au plus après le début du geste »', () => {
    // Montée linéaire 0,2→0,8 en 1000 ms par pas de 33 ms : lâchée au plus 450 ms après la première image.
    const geste = montee(0.2, 0.8, 1000);
    const sorties = suivreFlux(mainPincee(), geste);
    const relachee = sorties.findIndex((s) => !s.pincee);
    expect(relachee).toBeGreaterThanOrEqual(0);
    expect(geste[relachee]!.t - geste[0]!.t).toBeLessThanOrEqual(450);
    // Le même appel depuis une main ouverte : elle pince à 60 ms (0,2 tient sous 0,28), puis finit
    // par se lâcher aussi — premier résultat faux, contrairement au départ pincé.
    const depuisOuverte = suivreFlux(mainOuverte(), geste);
    expect(depuisOuverte[0]?.pincee).toBe(false);
    expect(depuisOuverte.some((s) => s.pincee)).toBe(true);
    expect(depuisOuverte.at(-1)?.pincee).toBe(false);
    // Montée seulement jusqu'à 0,40 en 1000 ms : pas un écartement net, la pièce reste tenue.
    const moderee = montee(0.2, 0.4, 1000);
    expect(suivreFlux(mainPincee(), moderee).every((s) => s.pincee)).toBe(true);
  });

  it('« Ma main tremble (ecart qui va et vient très vite entre 0,18 et 0,30) : ça ne se lâche pas »', () => {
    // Alternance 0,18 / 0,30 par pas de 33 ms pendant 600 ms : jamais de lâcher.
    const tremblement: ImagePince[] = [];
    for (let k = 0; k <= 18; k++) tremblement.push({ t: k * PAS_MS, ecart: k % 2 === 0 ? 0.18 : 0.3 });
    // Départ pincé : jamais de lâcher pendant le tremblement.
    expect(suivreFlux(mainPincee(), tremblement).every((s) => s.pincee)).toBe(true);
    // Le même appel depuis une main ouverte : 0,18 ne tient jamais 60 ms d'affilée, donc jamais
    // pincée — tout faux, autre résultat que depuis le départ pincé.
    expect(suivreFlux(mainOuverte(), tremblement).every((s) => !s.pincee)).toBe(true);
    // Même alternance, mais la dernière image monte à 0,8 : lâcher bien réel, pas un tremblement.
    tremblement[18] = { t: 18 * PAS_MS, ecart: 0.8 };
    const sorties = suivreFlux(mainPincee(), tremblement);
    expect(sorties.slice(0, 18).every((s) => s.pincee)).toBe(true);
    expect(sorties[18]?.pincee).toBe(false);
  });

  it('« Ma main tourne (ecart qui monte doucement de 0,2 à 0,38 en presque une seconde, puis redescend) : ça ne se lâche pas »', () => {
    // Montée 0,2→0,38 en 950 ms puis retour à 0,2 en 300 ms : jamais de lâcher.
    const tour = [...montee(0.2, 0.38, 950), ...montee(0.38, 0.2, 300, 957)];
    expect(suivreFlux(mainPincee(), tour).every((s) => s.pincee)).toBe(true);
    // Le même appel depuis une main ouverte : 0,2 tient sous 0,28 au début, donc elle pince à 60 ms
    // et reste pincée (0,38 ne dépasse pas plancher + 0,22) — premier résultat faux, autre résultat.
    const depuisOuverte = suivreFlux(mainOuverte(), tour);
    expect(depuisOuverte[0]?.pincee).toBe(false);
    expect(depuisOuverte.some((s) => s.pincee)).toBe(true);
    expect(depuisOuverte.at(-1)?.pincee).toBe(true);
    // Même allure, mais culminant à 0,8 : la pièce finit par être lâchée.
    const fort = [...montee(0.2, 0.8, 950), ...montee(0.8, 0.2, 300, 957)];
    const sorties = suivreFlux(mainPincee(), fort);
    expect(sorties.some((s) => !s.pincee)).toBe(true);
    expect(sorties.at(-1)?.pincee).toBe(false);
  });

  it('« Une seule image fausse (0,7 au milieu d’images à 0,2) : ça ne se lâche pas »', () => {
    // 0,2 ; 0,7 ; 0,2 ; 0,2 : pincee reste vrai sur toutes les images.
    const avecPic = [0.2, 0.7, 0.2, 0.2].map((ecart, k) => ({ t: k * PAS_MS, ecart }));
    expect(suivreFlux(mainPincee(), avecPic).every((s) => s.pincee)).toBe(true);
    // Le même appel depuis une main ouverte : le pic à 0,7 casse le chronomètre de pincement,
    // donc jamais pincée — tout faux, autre résultat que depuis le départ pincé.
    expect(suivreFlux(mainOuverte(), avecPic).every((s) => !s.pincee)).toBe(true);
    // 0,7 tenu trois images de suite : écartement net réel, la pièce est lâchée.
    const tenu = [0.7, 0.7, 0.7].map((ecart, k) => ({ t: k * PAS_MS, ecart }));
    const sorties = suivreFlux(mainPincee(), tenu);
    expect(sorties[1]?.pincee).toBe(false);
    expect(sorties.at(-1)?.pincee).toBe(false);
  });

  it('« La main disparaît une demi-seconde puis revient encore pincée : ça ne se lâche pas »', () => {
    // Aucun appel pendant 500 ms, puis un appel à 0,2 : pincee reste vrai, sortie neuve et gelée.
    const etat = mainPincee();
    const retour = suivrePince(etat, { ecart: 0.2, t: 500 });
    expect(retour.pincee).toBe(true);
    expect(Object.isFrozen(retour)).toBe(true);
    expect(retour).not.toBe(etat);
    // Aucun appel pendant 500 ms, puis un appel à 0,8 : la pièce est lâchée.
    expect(suivrePince(mainPincee(), { ecart: 0.8, t: 500 }).pincee).toBe(false);
  });

  it('« Après un lâcher, je peux pincer à nouveau tout de suite »', () => {
    // Ouverture rapide jusqu'à 0,8 (lâchée), puis retour à 0,2 tenu 100 ms : re-pincé dans les 100 ms.
    const ouverture = montee(0.2, 0.8, 250);
    const retour: ImagePince[] = [264, 297, 330, 363].map((t) => ({ t, ecart: 0.2 }));
    const etat = mainPincee();
    const copie = structuredClone(etat);
    const sorties = suivreFlux(etat, [...ouverture, ...retour]);
    expect(sorties.some((s) => !s.pincee)).toBe(true); // lâchée pendant l'ouverture
    expect(sorties[ouverture.length]?.pincee).toBe(false); // première image revenue à 0,2
    expect(sorties.at(-1)?.pincee).toBe(true);
    const indexRe = sorties.findIndex((s, i) => i >= ouverture.length && s.pincee);
    expect(retour[indexRe - ouverture.length]!.t - retour[0]!.t).toBeLessThanOrEqual(100);
    // L'état reçu n'est jamais muté (comparaison profonde avant/après).
    expect(etat).toEqual(copie);
    // Première image (etat null) puis 0,2 tenu 100 ms : faux tant que 60 ms ne sont pas tenus, puis vrai ;
    // l'etat null reçu n'est pas muté.
    const premiere: ImagePince[] = [0, 33, 66, 99].map((t) => ({ t, ecart: 0.2 }));
    const etatInitial: EtatPince | null = null;
    const sortiesNull = suivreFlux(etatInitial, premiere);
    expect(sortiesNull.map((s) => s.pincee)).toEqual([false, false, true, true]);
    expect(etatInitial).toBe(null);
    // Le même appel depuis un départ déjà pincé : tout vrai — autre résultat que depuis null.
    expect(suivreFlux(mainPincee(), premiere).every((s) => s.pincee)).toBe(true);
  });
});