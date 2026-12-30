/**
 * Holo desk — pincer et lâcher : le calcul pur, image par image.
 *
 * `suivrePince(etat, image)` reçoit l'état précédent (`null` à la première image) et une image :
 * `ecart` est la distance entre le pouce et l'index, en tailles de main (0 = ils se touchent),
 * `t` est l'heure de l'image, en millisecondes (environ 30 images par seconde). Elle rend un
 * nouvel état gelé ; l'état reçu n'est jamais muté.
 *
 * Règles :
 *  - pincement : `ecart` reste sous `SEUIL_PINCE` au moins `DELAI_PINCE_MS` (un tremblement ne dure pas) ;
 *  - lâcher sur écartement net, confirmé sur deux images, par l'une des deux règles :
 *      * montée rapide : hausse par image entre `HAUSSE_MIN` et `HAUSSE_MAX` avec `ecart ≥ ECart_NET` ;
 *      * ouverture lente : `ecart ≥ plancher + MARGE_LENTE`, le plancher étant le plus petit `ecart`
 *        vu depuis la pince, et jamais sous `ECart_NET` ;
 *  - aucun lâcher sous `ECart_NET`, donc jamais sur un écart qui vaut une pince (`SEUIL_PINCE`) : le plancher
 *    est une seule image, la plus basse, et un tremblement le faisait descendre ;
 *  - une image où les doigts sont très ouverts (`ECART_TRES_OUVERT`) lâche sans attendre une deuxième
 *    image : c'est un écartement net, pas un pic de suivi ;
 *  - après un lâcher, le plancher est remis à zéro : on peut pincer à nouveau tout de suite.
 * Une seule image fausse au milieu d'images pincées ne lâche pas : sa hausse par image sort de la
 * bande rapide, et la règle lente n'est confirmée que sur deux images.
 */

/** Doigts plus proches que cela : c'est une pince. */
export const SEUIL_PINCE = 0.28;
/** La pince doit durer ce temps (ms) pour compter. */
export const DELAI_PINCE_MS = 60;
/** En dessous de cet écart, rien ne lâche. */
export const ECart_NET = 0.35;
/** Hausse par image minimale pour une montée rapide. */
export const HAUSSE_MIN = 0.05;
/** Hausse par image maximale pour une montée rapide (au-dessus : un pic, pas un geste). */
export const HAUSSE_MAX = 0.2;
/** Marge au-dessus du plancher pour une ouverture lente. */
export const MARGE_LENTE = 0.22;
/** Doigts très ouverts : une seule image suffit pour lâcher. */
export const ECart_TRES_OUVERT = 0.75;

/** Une image : l'écart des doigts et l'heure à laquelle elle a été prise. */
export interface ImagePince {
  /** Distance entre le pouce et l'index, en tailles de main (0 = ils se touchent). */
  ecart: number;
  /** Heure de l'image, en millisecondes. */
  t: number;
}

/** L'état de la pince, porté d'image en image. */
export interface EtatPince {
  /** Vrai si la main pince actuellement. */
  pincee: boolean;
  /** Début du courant écart < `SEUIL_PINCE` ; null sinon. */
  sousSeuilDepuis: number | null;
  /** Plus petit écart vu depuis la pince ; null si la main ne pince pas. */
  plancher: number | null;
  /** Début du courant écartement net (première image de la règle) ; null sinon. */
  netDepuis: number | null;
  /** L'image précédente, pour mesurer la hausse par image. */
  precedent: ImagePince | null;
}

/**
 * Rend le nouvel état gelé pour cette image, sans muter l'état reçu (`null` à la première image).
 */
export function suivrePince(etat: EtatPince | null, image: ImagePince): EtatPince {
  const { ecart, t } = image;
  let pincee = etat?.pincee ?? false;
  let sousSeuilDepuis = etat?.sousSeuilDepuis ?? null;
  let plancher = etat?.plancher ?? null;
  let netDepuis = etat?.netDepuis ?? null;

  if (pincee) {
    plancher = plancher === null ? ecart : Math.min(plancher, ecart);
    const hausse = etat?.precedent ? ecart - etat.precedent.ecart : 0;
    const rapide = ecart >= ECart_NET && hausse >= HAUSSE_MIN && hausse <= HAUSSE_MAX;
    const lente = plancher !== null && ecart >= Math.max(plancher + MARGE_LENTE, ECart_NET);
    if (ecart >= ECart_TRES_OUVERT) {
      // Doigts très ouverts : l'écartement est net, rien à attendre.
      pincee = false;
    } else if (rapide || lente) {
      // Écartement net confirmé sur deux images.
      if (netDepuis !== null) pincee = false;
      else netDepuis = t;
    } else {
      netDepuis = null;
    }
    if (!pincee) {
      // Plancher remis à zéro : un re-pincement immédiat est possible.
      plancher = null;
      netDepuis = null;
      sousSeuilDepuis = null;
    }
  } else {
    if (ecart < SEUIL_PINCE) {
      sousSeuilDepuis ??= t;
      if (t - sousSeuilDepuis >= DELAI_PINCE_MS) {
        pincee = true;
        plancher = ecart;
        sousSeuilDepuis = null;
      }
    } else {
      sousSeuilDepuis = null;
    }
  }

  return Object.freeze({
    pincee,
    sousSeuilDepuis,
    plancher,
    netDepuis,
    precedent: Object.freeze({ ecart, t }),
  });
}