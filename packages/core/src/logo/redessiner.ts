/**
 * Redessiner un petit logo flou : quelques aplats, des bords nets, à la taille donnée.
 * Calcul pur, sur le PC, sans modèle : rien n'est inventé, ni forme ni lettre. Ce qui
 * ne peut pas être refait honnêtement est refusé, avec ce qu'il faut demander au client.
 *
 * Code écrit pour Jarvis (aucune bibliothèque, donc aucune licence à reprendre). L'idée
 * de lire un bord flou comme une couverture et de couper à la moitié est celle
 * d'Open Vectorizer (MIT), dont aucun code n'est repris.
 */

import { adoucir, contraste, distance, entre, palette, premultiplie } from './couleurs.js';
import { adoucirTrace, aire, aplatir, cheminSvg, contoursPositifs, retrouverAngles, simplifier, type Trace } from './contours.js';
import { ENDROITS_MAX, endroitsDouteux, montrerEndroits, type Endroit } from './douteux.js';
import { chercherDetails, detailMange } from './details.js';
import { elementPerdu } from './fidelite.js';
import { traitsTropFins } from './finesse.js';
import { peindre, type Forme } from './rendu.js';
import type { Couleur, Image } from './types.js';

export interface Demande {
  /** La largeur que le client a donnée, en millimètres. */
  largeurMm?: number;
  /** Ou en pixels, si c'est ce qu'il a donné. */
  largeurPx?: number;
  /** Points par pouce du PNG quand la largeur est en millimètres. */
  dpi?: number;
  /** Plus petit trait que la lame et l'échenillage supportent. */
  traitMinMm?: number;
}

export interface Dessin {
  image: Image;
  svg: string;
  couleurs: string[];
  remarques: string[];
}

/** Un dessin douteux n'est pas « prêt » : c'est à l'utilisateur de regarder les endroits montrés, puis de décider. */
export type Resultat =
  | ({ pret: true } & Dessin)
  | { pret: false; raison: string; aDemander: string; aVerifier?: undefined }
  | ({ pret: false; raison: string; aDemander: string; aVerifier: Endroit[]; montre: Image } & Dessin);

const DPI = 300;
const TRAIT_MIN_MM = 1;
const COTE_MIN = 24;
/** En dessous, les bords redessinés ondulent visiblement. */
const NET_A_PARTIR_DE = 150;
const COTE_MAX = 1200;
const SORTIE_MAX = 6000;
/** La finesse des traits se mesure sur une image bornée : au-delà, plus lent pour rien. */
const MESURE_MAX = 2000;
const COULEURS_MAX = 6;

const refus = (raison: string, aDemander: string): Resultat => ({ pret: false, raison, aDemander });
const AUTRE_FICHIER = 'Demande au client le fichier d’origine du logo (SVG, PDF ou AI), ou une image bien plus grande et nette.';
const PAS_APLATS =
  'Demande au client une version du logo en couleurs unies, sans dégradé ni photo, ou son fichier d’origine.';

const hexa = (c: Couleur): string => {
  if (c[3] < 128) return 'transparent';
  return `#${[0, 1, 2].map((k) => Math.min(255, Math.round((c[k]! * 255) / c[3])).toString(16).padStart(2, '0')).join('')}`;
};

export function redessinerLogo(recue: Image, demande: Demande): Resultat {
  const { width, height } = recue;
  const { largeurMm, largeurPx } = demande;
  const dpi = demande.dpi ?? DPI;
  const voulue = largeurPx ?? (largeurMm !== undefined ? (largeurMm / 25.4) * dpi : undefined);
  if (voulue === undefined || !Number.isFinite(voulue) || voulue < 16) {
    return refus('Il me manque la largeur voulue : je ne la devine pas.', 'Demande au client la largeur finale, en millimètres.');
  }
  if (Math.min(width, height) < COTE_MIN) return refus('L’image est minuscule : trop flou pour en tirer un dessin.', AUTRE_FICHIER);
  if (Math.max(width, height) > COTE_MAX) {
    return refus(`L’image fait plus de ${COTE_MAX} pixels : ce n’est pas un petit logo à redessiner.`, 'Demande au client une version réduite, ou le fichier d’origine.');
  }
  const sortieL = Math.round(voulue);
  const sortieH = Math.max(1, Math.round((voulue * height) / width));
  if (Math.max(sortieL, sortieH) > SORTIE_MAX) {
    return refus(`La taille demandée dépasse ${SORTIE_MAX} pixels : je ne sais pas faire un PNG aussi grand.`, 'Demande au client une taille plus petite, ou travaille à partir du SVG.');
  }

  const pixels = width * height;
  const net = premultiplie(recue);
  const doux = adoucir(net, width, height);
  const calme = contraste(doux, width, height);
  const couleurs = palette(doux, calme, pixels);
  if (couleurs.length < 2) return refus('Je ne vois qu’une couleur : le logo est trop flou ou vide.', AUTRE_FICHIER);

  // Chaque pixel : un aplat, ou un mélange de deux. Ce qui n'est ni l'un ni l'autre compte à part.
  const couverture = couleurs.map(() => new Float32Array(pixels));
  const pur = new Uint8Array(pixels);
  let inexplique = 0;
  let inexpliqueCalme = 0;
  let meleCalme = 0;
  for (let p = 0; p < pixels; p += 1) {
    let meilleur = { a: 0, b: 0, t: 0, ecart: Infinity };
    couleurs.forEach((c, a) => {
      const d = distance(doux, p * 4, c);
      if (d < meilleur.ecart) meilleur = { a, b: a, t: 0, ecart: d };
    });
    if (meilleur.ecart > 24) {
      for (let a = 0; a < couleurs.length; a += 1)
        for (let b = a + 1; b < couleurs.length; b += 1) {
          const m = entre(doux, p * 4, couleurs[a]!, couleurs[b]!);
          if (m.ecart < meilleur.ecart - 1) meilleur = { a, b, t: m.t, ecart: m.ecart };
        }
    }
    const { a, b, t, ecart } = meilleur;
    couverture[a]![p] = couverture[a]![p]! + 1 - t;
    couverture[b]![p] = couverture[b]![p]! + t;
    if (ecart > 40) {
      inexplique += 1;
      if (calme[p]! < 30) inexpliqueCalme += 1;
    }
    if (t < 0.2 || t > 0.8) pur[p] = 1;
    else if (calme[p]! < 14) meleCalme += 1;
  }
  // Des couleurs inconnues seulement là où tout change vite : des traits trop petits pour
  // avoir gardé leur vraie couleur, pas une photo.
  if (inexplique > pixels * 0.04 && inexpliqueCalme < inexplique * 0.3 && couleurs.length <= COULEURS_MAX) {
    return refus('Le logo est trop petit ou trop flou : des traits ont perdu leur couleur.', AUTRE_FICHIER);
  }
  if (couleurs.length > COULEURS_MAX || inexplique > pixels * 0.04) {
    return refus('Trop de couleurs différentes : on dirait une photo ou des dégradés.', PAS_APLATS);
  }
  if (meleCalme > pixels * 0.03) {
    return refus('De grandes zones passent doucement d’une couleur à l’autre : un dégradé, ou une image trop floue.', PAS_APLATS);
  }

  // Une tache qui n'atteint nulle part sa vraie couleur est un détail que le flou a mangé.
  const aplat = new Uint8Array(pixels);
  for (let p = 0; p < pixels; p += 1) {
    let k = 0;
    for (let c = 1; c < couleurs.length; c += 1) if (couverture[c]![p]! > couverture[k]![p]!) k = c;
    aplat[p] = k;
  }
  // Un point, un filet, de petites lettres que le flou a mangés : le dessin ne peut que les perdre ou les inventer,
  // et le contrôle du dessin ne les voit pas (ils n'ont pas d'intérieur). On les cherche sur l'image reçue.
  if (detailMange(chercherDetails(doux, aplat, pur, couleurs, width, height))) {
    return refus(
      'Un petit détail du logo est trop flou pour être redessiné sans l’inventer : un point, un trait fin ou de petites lettres.',
      AUTRE_FICHIER,
    );
  }
  if (flou(aplat, pur, width, height)) {
    return refus('Le logo est trop flou : des détails sont mélangés, je devrais les inventer.', AUTRE_FICHIER);
  }

  // Grille fine : les bords sont coupés à la moitié, entre les pixels reçus.
  const facteur = Math.max(2, Math.min(8, Math.ceil(1200 / Math.max(width, height))));
  const fl = width * facteur;
  const fh = height * facteur;
  const fines = couverture.map((c) => agrandir(c, width, height, facteur));
  const champ = new Float32Array(fl * fh);
  const traces: { couleur: Couleur; liste: Trace[]; surface: number }[] = couleurs.map((couleur, k) => {
    let surface = 0;
    for (let p = 0; p < champ.length; p += 1) {
      let autre = 0;
      for (let c = 0; c < fines.length; c += 1) if (c !== k && fines[c]![p]! > autre) autre = fines[c]![p]!;
      champ[p] = fines[k]![p]! - autre;
      if (champ[p]! > 0) surface += 1;
    }
    const liste = contoursPositifs(champ, fl, fh)
      // Une poussière de moins de deux pixels reçus n'est pas un dessin.
      .filter((c) => Math.abs(aire(c)) > 2 * facteur * facteur)
      .map((c) => adoucirTrace(retrouverAngles(c, simplifier(c, 0.45 * facteur), facteur)));
    return { couleur, liste, surface };
  });
  // La plus grande surface d'abord : les petites se posent dessus sans laisser de jour.
  traces.sort((a, b) => b.surface - a.surface);
  const visibles = traces.filter((t) => t.couleur[3] >= 128 && t.liste.length > 0);
  const formes: Forme[] = visibles.map((t) => ({
    couleur: [...[0, 1, 2].map((k) => Math.min(255, Math.round((t.couleur[k]! * 255) / t.couleur[3]))), 255] as unknown as Couleur,
    contours: t.liste.map(aplatir),
  }));
  const montrees = couleurs.map((c) => (c[3] < 128 ? ([0, 0, 0, 0] as const) : c));
  const petit = peindre(formes, fl, fh, width, height);
  if (elementPerdu(doux, petit, montrees)) {
    return refus(
      'Une partie du logo serait perdue ou changerait de couleur : un détail trop petit, ou une couleur trop proche d’une autre.',
      AUTRE_FICHIER,
    );
  }
  const image = peindre(formes, fl, fh, sortieL, sortieH);

  const remarques = ['Compare les deux côte à côte et relis chaque lettre avant de découper.'];
  if (Math.max(width, height) < NET_A_PARTIR_DE) {
    remarques.push('L’image reçue est petite : les bords peuvent être irréguliers. Une image plus grande donnerait mieux.');
  }
  if (largeurMm !== undefined) {
    // En millimètres réels de la largeur donnée, quelle que soit la taille du PNG demandé.
    const mesureL = Math.max(16, Math.min(MESURE_MAX, Math.round((largeurMm / 25.4) * dpi)));
    const mesureH = Math.max(1, Math.round((mesureL * height) / width));
    const mesure = mesureL === sortieL && mesureH === sortieH ? image : peindre(formes, fl, fh, mesureL, mesureH);
    const diametre = ((demande.traitMinMm ?? TRAIT_MIN_MM) / largeurMm) * mesureL;
    const fin = formes.some((forme) => {
      const c = forme.couleur;
      const masque = new Uint8Array(mesureL * mesureH);
      for (let p = 0; p < masque.length; p += 1) {
        const i = p * 4;
        const d = Math.abs(mesure.data[i]! - c[0]) + Math.abs(mesure.data[i + 1]! - c[1]) + Math.abs(mesure.data[i + 2]! - c[2]);
        masque[p] = mesure.data[i + 3]! > 127 && d < 60 ? 1 : 0;
      }
      return traitsTropFins(masque, mesureL, mesureH, diametre);
    });
    if (fin) {
      return refus(
        `Des traits sont trop fins pour la lame à cette taille (moins de ${demande.traitMinMm ?? TRAIT_MIN_MM} mm).`,
        'Demande au client s’il accepte une taille plus grande, ou une version aux traits plus épais.',
      );
    }
  } else {
    remarques.push('Largeur en pixels : je n’ai pas pu vérifier si les traits sont assez larges pour la lame.');
  }

  const chemins = visibles
    .map((t, i) => `<path fill="${hexa([...formes[i]!.couleur] as unknown as Couleur)}" fill-rule="evenodd" d="${t.liste.map(cheminSvg).join('')}"/>`)
    .join('');
  const taille =
    largeurMm !== undefined ? `width="${largeurMm}mm" height="${Math.round(((largeurMm * height) / width) * 100) / 100}mm"` : `width="${sortieL}" height="${sortieH}"`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" ${taille} viewBox="0 0 ${fl} ${fh}">${chemins}</svg>`;
  const dessin: Dessin = { image, svg, couleurs: traces.map((t) => hexa(t.couleur)), remarques };
  const douteux = endroitsDouteux(net, petit);
  if (douteux.length === 0) return { pret: true, ...dessin };
  const aVerifier = douteux.slice(0, ENDROITS_MAX);
  const combien = aVerifier.length === 1 ? 'un endroit' : `${aVerifier.length} endroits`;
  return {
    pret: false,
    raison: `Je ne suis pas sûr de moi : à ${combien}, l’image reçue montre quelque chose que mon dessin n’a peut-être pas gardé.${douteux.length > ENDROITS_MAX ? ' Il y en a d’autres, plus petits.' : ''}`,
    aDemander: 'Regarde les endroits encadrés. S’il n’y manque rien, le dessin est bon. Sinon, demande au client une image plus grande ou le fichier d’origine.',
    aVerifier,
    montre: montrerEndroits(recue, aVerifier),
    ...dessin,
  };
}

/** Vrai si trop de surface appartient à des taches sans aucun pixel franc. */
function flou(aplat: Uint8Array, pur: Uint8Array, width: number, height: number): boolean {
  const vu = new Uint8Array(aplat.length);
  let perdu = 0;
  let bords = 0;
  let meles = 0;
  for (let i = 0; i < aplat.length; i += 1) {
    if (!pur[i]) meles += 1;
    if (i % width < width - 1 && aplat[i] !== aplat[i + 1]) bords += 1;
    if (i + width < aplat.length && aplat[i] !== aplat[i + width]) bords += 1;
    if (vu[i]) continue;
    vu[i] = 1;
    const pile = [i];
    let taille = 0;
    let francs = 0;
    while (pile.length) {
      const p = pile.pop()!;
      taille += 1;
      francs += pur[p]!;
      const x = p % width;
      for (const q of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p - width, p + width]) {
        if (q >= 0 && q < height * width && !vu[q] && aplat[q] === aplat[p]) {
          vu[q] = 1;
          pile.push(q);
        }
      }
    }
    if (taille >= 6 && francs < taille * 0.08) perdu += taille;
  }
  // Largeur moyenne d'un bord : les pixels mélangés rapportés à la longueur des contours.
  return perdu > aplat.length * 0.015 || meles / Math.max(1, bords) > 2.6;
}

/** Agrandissement bilinéaire d'une carte, centres des pixels alignés. */
function agrandir(src: Float32Array, width: number, height: number, facteur: number): Float32Array {
  const out = new Float32Array(width * facteur * height * facteur);
  for (let y = 0; y < height * facteur; y += 1) {
    const sy = Math.min(height - 1, Math.max(0, (y + 0.5) / facteur - 0.5));
    const y0 = sy | 0;
    const y1 = Math.min(height - 1, y0 + 1);
    const ty = sy - y0;
    for (let x = 0; x < width * facteur; x += 1) {
      const sx = Math.min(width - 1, Math.max(0, (x + 0.5) / facteur - 0.5));
      const x0 = sx | 0;
      const x1 = Math.min(width - 1, x0 + 1);
      const tx = sx - x0;
      out[y * width * facteur + x] =
        (src[y0 * width + x0]! * (1 - tx) + src[y0 * width + x1]! * tx) * (1 - ty) +
        (src[y1 * width + x0]! * (1 - tx) + src[y1 * width + x1]! * tx) * ty;
    }
  }
  return out;
}
