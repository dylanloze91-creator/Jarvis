/**
 * Atelier 3D : une demande de modélisation va toujours à l'atelier, même pour un objet qu'il ne
 * connaît pas (essai de la Live 5.0.82, 7 décembre : « modélise-moi une tour de 5 cm de haut par 6
 * de large » partait à l'équipe Code, « dessine-moi une tour… » chez Imager).
 *
 * Deux règles, sans modèle :
 * - `demandeModelisation` : la phrase demande une pièce 3D (modélise, fabrique-moi, imprime-moi un
 *   objet, fais-moi en 3D, ou « dessine » avec des cotes ou un mot de pièce). « Dessine-moi un chat »
 *   reste une image, « crée une fonction… » reste du code.
 * - `formeApprochee` : l'objet n'a pas de modèle ; la forme connue la plus proche aux cotes dites
 *   (une tour = un bloc plein, un cylindre = un socle rond), ou rien d'approchant.
 *
 * Pur : aucune dépendance hors de l'atelier. Cotes en millimètres.
 */

import { plier } from './lecture.js';
import type { Valeurs } from './gabarits.js';

/** Ce qui précède le verbe : politesse, « tu peux », « je souhaite que tu »… (texte plié). */
const PREFIXE =
  /^(?:(?:bon|alors|ok|eh|dis|dis moi|stp|svp|au fait|et|aussi|maintenant|ecoute|tiens|salut|bonjour|hello|coucou) ,? ?)*(?:(?:est ce que |est ce qu )?(?:tu (?:peux|pourrais|veux bien|voudrais bien|sais|saurais)|peux tu|pourrais tu|sais tu|saurais tu|tu veux) |(?:je (?:souhaiterais|souhaite|voudrais|veux|veux bien|aimerais|voudrais bien)|j aimerais|il (?:me |nous )?(?:faudrait|faut)|faudrait|ce serait (?:bien|cool|top))(?: bien)?(?: de ta part)? (?:que tu |qu on |que vous |de )?)?(?:me |m |nous |lui )?/;

/** Le verbe de création en tête (après le préfixe). */
const VERBE = /^(modelis\w*|modelisation|fabriqu\w*|imprim\w*|dessin\w*|fais|fait|faire|fasses?|cree|crees|creer|creez|concois|concevoir|concoives?)\b/;

/** Un mot qui dit 3D ou impression 3D. */
const EN_3D = /\b(?:3d|stl|a imprimer|imprimable|imprimante|impression)\b/;
/** Des cotes : « 5 cm », « 80 mm », « 6 par 4 », « 3 x 2 », « 5 de haut ». */
const COTES =
  /\d+(?:\.\d+)? ?(?:mm|millimetres?|cm|centimetres?|metres?|m)\b|\d+(?:\.\d+)? ?(?:par|x|fois) ?\d|\d+(?:\.\d+)? (?:de |d )(?:haut|hauteur|large|largeur|long|longueur|diametre|cote|profondeur|epaisseur)\b/;
/** Un mot de pièce d'atelier. */
const MOT_PIECE =
  /\b(?:pieces?|boites?|boitiers?|supports?|socles?|cales?|equerres?|crochets?|entretoises?|bacs?|maquettes?|prototypes?|coques?|etuis?|caches?|clips?|adaptateurs?|chassis)\b/;
/** Du logiciel : pour l'équipe Code, jamais une pièce (sauf « en 3D », « STL »). */
const LOGICIEL =
  /\b(?:applis?|applications?|programmes?|scripts?|sites?|logiciels?|jeux?|jeu video|fonctions?|codes?|classes?|methodes?|api|bots?|extensions?|plugins?|modules? python|base de donnees|bases de donnees|donnees|algorithmes?|uml|diagrammes?|architectures?|requetes?|tables?|tableaux?|feuilles? de calcul|formules?|equations?|problemes?|systemes?|processus|reseaux? de neurones|modeles? de donnees|pages? web|commandes?|tests?|projets?|composants? react|interfaces?|courbes?|graphiques?|statistiques?)\b/;
/** Une image : pour Imager, jamais une pièce (sauf « en 3D », « STL »). */
const IMAGE =
  /\b(?:images?|photos?|illustrations?|dessins?|portraits?|logos?|affiches?|fonds? d ecran|wallpapers?|stickers?|autocollants?|tatouages?|bd|mangas?|animes?|peintures?|aquarelles?|croquis|pixels?|px|paysages?|scenes?)\b/;
/** Un papier à imprimer : « imprime-moi ce document ». */
const PAPIER =
  /\b(?:documents?|pdf|fichiers?|pages?|photos?|images?|factures?|billets?|tickets?|mails?|courriels?|lettres?|feuilles?|textes?|cv|rapports?|contrats?|gcode|g code|copies?|exemplaires?|recto|verso)\b/;
/** De la cuisine : « fais-moi une pâte à pizza de 30 cm ». */
const CUISINE = /\b(?:pizzas?|gateaux?|tartes?|recettes?|crepes?|pates?|pains?|omelettes?|cookies?|biscuits?|plats?|cafe|the)\b/;
/** Un texte à écrire : « fais-moi un résumé de 10 lignes », « un plan de 3 pages ». */
const ECRIT = /\b(?:resumes?|listes?|plans?|notes?|textes?|poemes?|histoires?|messages?|reponses?|traductions?|calculs?|minuteurs?|rappels?|alarmes?|playlists?)\b/;

/** « modélise une base de données » : du logiciel, pour l'équipe Code (texte plié). « En 3D » l'emporte. */
export function parleDeLogiciel(t: string): boolean {
  return LOGICIEL.test(t) && !EN_3D.test(t);
}

/**
 * « crée un jeu de morpion de 3 par 3 cases », « fais-moi un script… » : l'objet demandé est un
 * logiciel. Jamais pour l'atelier, même avec un mot de pièce dedans (« cases »), sauf « en 3D ».
 */
export function objetLogiciel(text: string): boolean {
  const t = corps(text);
  return (
    !EN_3D.test(t) &&
    /^[a-z]+(?: moi| nous)? (?:un|une|des|le|la|les|mon|ma|mes) (?:(?:petit|petite|nouveau|nouvelle|simple) )?(?:applis?|applications?|programmes?|scripts?|sites?|logiciels?|jeux?|fonctions?|classes?|base de donnees|bases de donnees|api|bots?|extensions?|plugins?|pages? web|algorithmes?|tableaux?|modules?|composants? react)\b/.test(t)
  );
}

/** La phrase, pliée, sans le préfixe : elle commence par le verbe s'il y en a un. */
function corps(text: string): string {
  return plier(text).replace(/^jarvis ,? ?/, '').replace(PREFIXE, '').trim();
}

/**
 * La phrase demande-t-elle une pièce 3D ? Une question (« comment modéliser… ? ») ne l'est pas :
 * le verbe doit être en tête, après la politesse.
 */
export function demandeModelisation(text: string): boolean {
  const t = corps(text);
  const verbe = VERBE.exec(t);
  if (!verbe) return false;
  const v = verbe[1]!;
  const reste = t.slice(verbe[0].length).trim();
  const en3d = EN_3D.test(reste);
  if (LOGICIEL.test(reste) && !en3d) return false;
  if (v.startsWith('modelis') || v.startsWith('fabriqu')) return reste.length > 0;
  const objet = /^(?:moi |nous |lui )?(?:en 3d )?(?:un|une|des|deux|trois|quatre|cinq|mon|ma|mes|le|la|les|l|ce|cette|ces)\b/.test(reste);
  if (v.startsWith('imprim')) {
    // « imprime-la » (la pièce à l'écran) et « imprime ce document » ne sont pas des demandes de pièce.
    if (!objet || PAPIER.test(reste) || /^(?:moi )?(?:la|le|les)$/.test(reste)) return false;
    return /^(?:moi |nous )?(?:en 3d )?(?:un|une|des|deux|trois|quatre|cinq|mon|ma)\b/.test(reste);
  }
  if (en3d) return objet || reste.startsWith('moi') || reste.startsWith('en 3d');
  if (IMAGE.test(reste)) return false;
  if (v.startsWith('dessin')) return objet && (COTES.test(reste) || MOT_PIECE.test(reste));
  // Fais, crée, conçois : seulement avec des cotes de longueur, et un objet (pas un plat, pas un écrit).
  return objet && COTES.test(reste) && !CUISINE.test(reste) && !ECRIT.test(reste);
}

/** Les cotes lues dans la phrase, en millimètres. */
export interface CotesLues {
  longueur?: number;
  largeur?: number;
  hauteur?: number;
  diametre?: number;
  /** Nombres sans nom (« 6 par 6 par 5 »), dans l'ordre. */
  libres: number[];
}

const UNITE_MM: Record<string, number> = { mm: 1, millimetre: 1, millimetres: 1, cm: 10, centimetre: 10, centimetres: 10, m: 1000, metre: 1000, metres: 1000 };
const NOM_COTE: [RegExp, keyof Omit<CotesLues, 'libres'> | 'cote' | 'rayon' | 'profondeur'][] = [
  [/^(?:haut|haute|hauteur|hauts|grand|grande)$/, 'hauteur'],
  [/^(?:large|largeur|larges)$/, 'largeur'],
  [/^(?:long|longue|longueur|longs)$/, 'longueur'],
  [/^(?:diametre|diam)$/, 'diametre'],
  [/^rayon$/, 'rayon'],
  [/^(?:cote|cotes)$/, 'cote'],
  [/^(?:profond|profonde|profondeur)$/, 'profondeur'],
  [/^(?:epais|epaisse|epaisseur)$/, 'hauteur'],
];
function nomCote(mot: string | undefined): (typeof NOM_COTE)[number][1] | null {
  if (!mot) return null;
  return NOM_COTE.find(([re]) => re.test(mot))?.[1] ?? null;
}

/**
 * « 5 cm de haut par 6 de large », « hauteur 30 cm », « 6 x 6 x 5 cm », « 4 cm de diamètre » :
 * l'unité dite vaut pour les nombres qui n'en ont pas (le plus proche d'abord) ; aucune unité = mm.
 */
export function lireCotes(text: string): CotesLues {
  const t = corps(text);
  const re = /(?:\b(hauteur|haut|haute|largeur|large|longueur|long|longue|diametre|rayon|cote|profondeur|epaisseur)(?: de| d| :| fait| fera| fait de| egale? a)? )?(\d+(?:\.\d+)?)(?!d\b)(?: ?(millimetres?|centimetres?|metres?|mm|cm|m\b))?(?: (?:de|d) (haut|hauteur|large|largeur|long|longueur|diametre|diam|rayon|cote|profondeur|profond|epaisseur|epais))?/g;
  const trouves: { valeur: number; unite?: string; nom: ReturnType<typeof nomCote>; index: number }[] = [];
  for (const m of t.matchAll(re)) {
    // Un nombre collé à un mot (« raspberry pi 5 », « m3 ») n'est pas une cote.
    const avant = t.slice(0, m.index).trimEnd().split(' ').at(-1) ?? '';
    if (!m[1] && /^(?:pi|esp|m|v|version|numero|n)$/.test(avant)) continue;
    trouves.push({ valeur: Number(m[2]), unite: m[3]?.trim(), nom: nomCote(m[1]) ?? nomCote(m[4]), index: m.index ?? 0 });
  }
  const cotes: CotesLues = { libres: [] };
  trouves.forEach((x, i) => {
    // L'unité : la sienne, sinon la plus proche dite après, sinon avant.
    const unite = x.unite ?? trouves.slice(i + 1).find((y) => y.unite)?.unite ?? trouves.slice(0, i).reverse().find((y) => y.unite)?.unite;
    const mm = x.valeur * (unite ? (UNITE_MM[unite] ?? 1) : 1);
    if (x.nom === 'rayon') cotes.diametre ??= mm * 2;
    else if (x.nom === 'cote') {
      cotes.longueur ??= mm;
      cotes.largeur ??= mm;
    } else if (x.nom === 'profondeur') {
      if (cotes.largeur === undefined) cotes.largeur = mm;
      else cotes.longueur ??= mm;
    } else if (x.nom) cotes[x.nom] ??= mm;
    else cotes.libres.push(mm);
  });
  return cotes;
}

/** Objets sans modèle qui ont une forme pleine proche. */
const OBJETS_PLEINS: { re: RegExp; nom: string; rond?: boolean; haut?: boolean; cube?: boolean; plat?: boolean }[] = [
  { re: /\btours?\b|\btourelles?\b|\bdonjons?\b/, nom: 'tour', haut: true },
  { re: /\bcolonnes?\b/, nom: 'colonne', haut: true, rond: true },
  { re: /\bpiliers?\b/, nom: 'pilier', haut: true },
  { re: /\bpoteaux?\b|\bpotelets?\b/, nom: 'poteau', haut: true },
  { re: /\btotems?\b|\bobelisques?\b/, nom: 'totem', haut: true },
  { re: /\bcylindres?\b/, nom: 'cylindre', rond: true },
  { re: /\bdisques?\b|\bpalets?\b|\bgalets?\b|\bjetons?\b|\bpastilles?\b/, nom: 'disque', rond: true, plat: true },
  { re: /\bcubes?\b|\bdes? a jouer\b/, nom: 'cube', cube: true },
  { re: /\bblocs?\b/, nom: 'bloc' },
  { re: /\bpaves?\b|\bparallelepipedes?\b/, nom: 'pavé' },
  { re: /\bbriques?\b|\blingots?\b/, nom: 'brique' },
  { re: /\bplots?\b/, nom: 'plot' },
  { re: /\bplaques?\b|\bplaquettes?\b|\bdalles?\b|\bplanches?\b|\bplateaux?\b/, nom: 'plaque', plat: true },
  { re: /\btasseaux?\b|\bbarres?\b|\bbaguettes?\b|\bregles?\b/, nom: 'barre' },
];

/** Ce que l'atelier propose pour un objet sans modèle. */
export type Approche =
  | {
      kind: 'forme';
      /** Nom de l'objet demandé (« tour »). */
      objet: string;
      gabarit: 'socle' | 'cale' | 'boite';
      valeurs: Valeurs;
      /** La forme proposée, dite : « un bloc plein de 6 × 6 × 5 cm ». */
      dit: string;
      /** Une cote manque : la mesure du gabarit à demander. */
      manque?: string;
      /** La forme pleine ne monte pas assez haut : une boîte creuse à la place, dite. */
      creuse?: boolean;
    }
  | { kind: 'aucune'; objet: string | null };

/** Hauteur la plus haute d'un bloc plein (socle et cale). */
export const PLEIN_HAUTEUR_MAX = 100;

function chiffre(x: number): string {
  return String(Math.round(x * 10) / 10).replace('.', ',');
}

/** « 6 × 6 × 5 cm » si toutes les cotes tombent au centimètre, sinon en millimètres. */
export function direCotes(valeurs: readonly number[]): string {
  if (valeurs.every((x) => Math.round(x) % 10 === 0 && Number.isInteger(x))) return `${valeurs.map((x) => chiffre(x / 10)).join(' × ')} cm`;
  return `${valeurs.map(chiffre).join(' × ')} mm`;
}

/** L'objet nommé après le verbe, tel que dit (accents gardés) : « tour », « vase ». */
export function objetNomme(text: string): string | null {
  const bas = text.toLowerCase().replace(/[’`]/g, "'");
  const m = /(?:mod[ée]lis\w*|fabriqu\w*|imprim\w*|dessin\w*|fai[st]|faire|fasses?|cr[ée]e[sz]?|cr[ée]er|con[çc]oi[st]|concevoir)(?:[- ](?:moi|nous|lui))?(?: en 3d)? (?:un |une |des |deux |trois |mon |ma |mes |le |la |les |l'|ce |cette |ces )([\p{L}][\p{L}'-]*(?: (?:de|d'|à|a) [\p{L}][\p{L}'-]*)?)/u.exec(bas);
  if (!m) return null;
  const mots = m[1]!.split(' ');
  // « une tour de 5 cm » : « de 5 » n'est pas dans le nom.
  return (mots.length === 3 && /^\p{L}/u.test(mots[2]!) ? mots.join(' ') : mots[0]!).replace(/'$/, '');
}

/**
 * La forme connue la plus proche d'un objet sans modèle, aux cotes dites. Rien n'est inventé :
 * une cote qui manque est demandée, une forme qui n'approche pas n'est pas proposée.
 */
export function formeApprochee(text: string): Approche {
  const t = corps(text);
  const objet = OBJETS_PLEINS.find((o) => o.re.test(t));
  if (!objet) return { kind: 'aucune', objet: objetNomme(text) };
  const c = lireCotes(text);
  const rond = Boolean(objet.rond) || c.diametre !== undefined || /\b(?:rond|ronde|ronds|rondes|cylindrique|circulaire)\b/.test(t);
  let { longueur: L, largeur: W, hauteur: H } = c;
  let D = c.diametre;
  const libres = [...c.libres];
  if (objet.cube && libres.length === 1 && L === undefined && W === undefined && H === undefined) {
    L = W = H = libres.shift();
  }
  // Nombres sans nom : « 6 par 6 par 5 » = longueur, largeur, hauteur ; pour une tour, « 6 par 20 »
  // = côté puis hauteur ; une seule cote pour une tour = sa hauteur, pour un disque = son diamètre.
  const ordre: ('L' | 'W' | 'H' | 'D')[] = rond
    ? objet.plat
      ? ['D', 'H']
      : libres.length === 1 && objet.haut
        ? ['H']
        : ['D', 'H']
    : objet.haut && libres.length <= 2
      ? libres.length === 1
        ? ['H']
        : ['W', 'H']
      : ['L', 'W', 'H'];
  for (const cle of ordre) {
    if (!libres.length) break;
    if (cle === 'L' && L === undefined) L = libres.shift();
    else if (cle === 'W' && W === undefined) W = libres.shift();
    else if (cle === 'H' && H === undefined) H = libres.shift();
    else if (cle === 'D' && D === undefined) D = libres.shift();
  }
  if (rond) {
    D ??= W ?? L;
    const valeurs: Valeurs = { forme: 'rond', logement: 0 };
    if (D !== undefined) valeurs.taille = D;
    if (H !== undefined) valeurs.hauteur = H;
    const dit = D !== undefined && H !== undefined ? `un cylindre plein de ${direCotes([D])} de diamètre et ${direCotes([H])} de haut` : 'un cylindre plein';
    return { kind: 'forme', objet: objet.nom, gabarit: 'socle', valeurs, dit, ...(H === undefined ? { manque: 'hauteur' } : D === undefined ? { manque: 'taille' } : {}) };
  }
  const carre = L === undefined || W === undefined || L === W;
  if (H !== undefined && H > PLEIN_HAUTEUR_MAX && (L !== undefined || W !== undefined)) {
    // Plein, l'atelier ne monte qu'à 10 cm : au-dessus, une boîte creuse ouverte dessus, dite telle.
    const l = L ?? W!;
    const w = W ?? L!;
    return { kind: 'forme', objet: objet.nom, gabarit: 'boite', valeurs: { longueur: l, largeur: w, hauteur: H }, dit: `une boîte creuse, ouverte dessus, de ${direCotes([l, w, H])}`, creuse: true };
  }
  if (carre) {
    const cote = W ?? L;
    const valeurs: Valeurs = { forme: 'carre', logement: 0 };
    if (cote !== undefined) valeurs.taille = cote;
    if (H !== undefined) valeurs.hauteur = H;
    const dit = cote !== undefined && H !== undefined ? `un bloc plein de ${direCotes([cote, cote, H])}` : 'un bloc plein, à base carrée';
    return { kind: 'forme', objet: objet.nom, gabarit: 'socle', valeurs, dit, ...(H === undefined ? { manque: 'hauteur' } : cote === undefined ? { manque: 'taille' } : {}) };
  }
  // Base rectangulaire : la cale, ses deux bouts à la même hauteur, est un pavé plein.
  const valeurs: Valeurs = { longueur: L!, largeur: W! };
  if (H !== undefined) {
    valeurs.haut = H;
    valeurs.bas = H;
  }
  const dit = H !== undefined ? `un bloc plein de ${direCotes([L!, W!, H])}` : 'un bloc plein';
  return { kind: 'forme', objet: objet.nom, gabarit: 'cale', valeurs, dit, ...(H === undefined ? { manque: 'haut' } : {}) };
}
