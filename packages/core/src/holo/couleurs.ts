/**
 * Lecture pure des consignes de coloriage à la voix pour le Holo desk.
 *
 * Aucun import, aucun modèle, aucun Electron : seulement des règles sur la phrase.
 * `lireCouleurs` rend la liste des zones à colorier dans l'ordre de la phrase,
 * le mot « enlever » pour un retrait des couleurs, ou null quand la phrase ne
 * parle pas de coloriage de la pièce.
 */

export type ZoneHolo = 'interieur' | 'exterieur' | 'support';

export type CouleurHolo = 'jaune' | 'rouge' | 'bleu' | 'vert' | 'orange' | 'violet' | 'rose' | 'blanc' | 'noir' | 'gris';

export type ZoneCouleeHolo = { zone: ZoneHolo; couleur: CouleurHolo };

/** Zones, avec leurs synonymes. L'ordre des alternatives compte : « parois intérieures » d'abord. */
const ZONES: Array<[RegExp, ZoneHolo]> = [
  [/\b(?:parois?\s+interieures?|interieur|dedans)\b/, 'interieur'],
  [/\b(?:parois?\s+exterieures?|exterieur|dehors)\b/, 'exterieur'],
  [/\b(?:supports?|ou\s+il\s+faudra\s+un\s+support)\b/, 'support'],
];

/** Couleurs normalisées, avec leurs formes fléchies (« bleue », « verts », « rougeâtre »…). */
const COULEURS: Array<[RegExp, CouleurHolo]> = [
  [/\bjaune(?:s|atre)?\b/, 'jaune'],
  [/\brouge(?:s|atre)?\b/, 'rouge'],
  [/\bbleu(?:e|es|s)?\b/, 'bleu'],
  [/\bvert(?:e|es|s)?\b/, 'vert'],
  [/\borange(?:s)?\b/, 'orange'],
  [/\bviolet(?:te|tes)?\b/, 'violet'],
  [/\brose(?:s)?\b/, 'rose'],
  [/\bblanc(?:he|hes|s)?\b/, 'blanc'],
  [/\bnoir(?:e|es|s)?\b/, 'noir'],
  [/\bgris\b/, 'gris'],
];

/**
 * Prépositions qui introduisent le lieu d'autre chose : la zone qui les suit ne compte pas.
 * « à » et « sur » sont retirés : ils introduisent au contraire une zone cible
 * (« mets du jaune à l'intérieur », « mets du rouge sur les supports »).
 */
const PREPOSITIONS = new Set(['de', 'des', 'du', 'au', 'aux', 'vers', 'sous', 'dans', 'chez']);
const ARTICLES = new Set(['l', 'le', 'la', 'les', 'un', 'une']);

/** Sujet hors pièce (lumière, lampe, maison, chambre, voiture) : la phrase ne colore pas la pièce. */
const SUJET_NON_PIECE = /\b(?:lumieres?|lampes?|maisons?|chambres?|voitures?)\b/;

/** Minuscules, NFD sans accents, apostrophes et ponctuation → espaces, espaces réduits. */
function normaliser(phrase: string): string {
  return phrase
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** « enlève les couleurs », « retire les couleurs », « remets sans couleur ». */
function demandeRetrait(texte: string): boolean {
  if (/\bsans couleurs?\b/.test(texte)) return true;
  return /\b(?:enleve|retire|supprime)\b/.test(texte) && /\bcouleurs?\b/.test(texte);
}

type Marquage =
  | { type: 'zone'; debut: number; zone: ZoneHolo }
  | { type: 'couleur'; debut: number; couleur: CouleurHolo };

/** Le dernier mot avant une position, puis éventuellement celui d'avant (après un article). */
function motsAvant(texte: string, debut: number): [string, string] {
  const parties = texte.slice(0, debut).trimEnd().split(' ');
  // `noUncheckedIndexedAccess` : tout accès par index est `string | undefined` ; `?? ''` ramène à `string`.
  const dernier: string = parties.length > 0 ? parties[parties.length - 1] ?? '' : '';
  const avantDernier: string = parties.length > 1 ? parties[parties.length - 2] ?? '' : '';
  return [dernier, avantDernier];
}

/**
 * Une zone précédée d'une préposition bloquante (directe ou via un article) décrit un lieu,
 * pas une cible de coloriage. « à » et « sur » ne bloquent plus.
 */
function zoneDeLieu(texte: string, debut: number): boolean {
  const [dernier, avantDernier] = motsAvant(texte, debut);
  return PREPOSITIONS.has(dernier) || (ARTICLES.has(dernier) && PREPOSITIONS.has(avantDernier));
}

function releverMarquages(texte: string): Marquage[] {
  const marquages: Marquage[] = [];
  for (const [motif, zone] of ZONES) {
    const global = new RegExp(motif.source, 'g');
    let trouve: RegExpExecArray | null;
    while ((trouve = global.exec(texte)) !== null) {
      if (!zoneDeLieu(texte, trouve.index)) {
        marquages.push({ type: 'zone', debut: trouve.index, zone });
      }
    }
  }
  for (const [motif, couleur] of COULEURS) {
    const global = new RegExp(motif.source, 'g');
    let trouve: RegExpExecArray | null;
    while ((trouve = global.exec(texte)) !== null) {
      marquages.push({ type: 'couleur', debut: trouve.index, couleur });
    }
  }
  marquages.sort((a, b) => a.debut - b.debut);
  return marquages;
}

/**
 * Lit une phrase de coloriage. Rend les zones dans l'ordre de la phrase, « enlever »
 * pour un retrait, ou null si la phrase ne parle pas du coloriage de la pièce.
 * Une zone citée deux fois ne garde que sa dernière couleur.
 */
export function lireCouleurs(phrase: string): ZoneCouleeHolo[] | 'enlever' | null {
  const texte = normaliser(phrase);
  if (demandeRetrait(texte)) return 'enlever';
  // La pièce est le seul sujet : une lampe, une maison… rend null, zone et couleur comprises.
  if (SUJET_NON_PIECE.test(texte)) return null;

  const entrees: ZoneCouleeHolo[] = [];
  // Couleur dite avant sa zone : « en orange là où il faudra un support ».
  let couleurDevant: CouleurHolo | null = null;
  // Zones dites avant leur couleur commune : « l'intérieur et l'extérieur en rouge ».
  let zonesAttendant: ZoneHolo[] = [];

  for (const marquage of releverMarquages(texte)) {
    if (marquage.type === 'zone') {
      if (couleurDevant !== null) {
        entrees.push({ zone: marquage.zone, couleur: couleurDevant });
        couleurDevant = null;
      } else {
        zonesAttendant.push(marquage.zone);
      }
    } else if (zonesAttendant.length > 0) {
      for (const zone of zonesAttendant) {
        entrees.push({ zone, couleur: marquage.couleur });
      }
      zonesAttendant = [];
    } else {
      couleurDevant = marquage.couleur;
    }
  }

  if (entrees.length === 0) return null;

  // Une seule entrée par zone, avec la dernière couleur dite, dans l'ordre de la première mention.
  const dernieres = new Map<ZoneHolo, CouleurHolo>();
  for (const entree of entrees) {
    dernieres.set(entree.zone, entree.couleur);
  }
  return [...dernieres].map(([zone, couleur]) => ({ zone, couleur }));
}