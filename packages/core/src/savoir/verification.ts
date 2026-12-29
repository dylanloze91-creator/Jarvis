/**
 * La vérification commune à toute recherche de Jarvis : le modèle **propose** une lecture avec la
 * phrase exacte de la page, et du code **retrouve** cette phrase dans le texte lu. Sinon, la
 * proposition est jetée, jamais devinée.
 *
 * Sortie de l'atelier (`atelier/rechercheCotes.ts`, cotes des composants) pour servir aussi à
 * « l'assistant qui sait » (`docs/specs/assistant-qui-sait.md`, § 1). L'atelier s'en sert tel quel :
 * mêmes règles, mêmes raisons de rejet.
 */

/**
 * Texte comparable : minuscules, espaces simples, « × » et « * » en « x », virgule décimale en point.
 * Apostrophes et guillemets courbes ramenés aux droits, césures et espaces invisibles retirés : un
 * modèle recopie « d'un » quand la page écrit « d’un » (2 décembre 2026, extrait exact jeté). Ce
 * n'est pas une reformulation : les mots et leur ordre doivent rester ceux de la page.
 */
export function texteComparable(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc\u0060\u00b4]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, '')
    .replace(/[×*]/g, 'x')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s+/g, ' ')
    // Une espace avant une ponctuation (lien retiré de la page : « dipôle . ») ne compte pas.
    .replace(/ +([.,;:!?)\]])/g, '$1')
    .replace(/([([]) +/g, '$1')
    .trim();
}

/**
 * Une phrase qui dit que la page ne répond pas (« n'est pas mentionné dans l'extrait », « les
 * informations fournies ne décrivent pas… ») : ce n'est pas une réponse. Vu le 2 décembre 2026 : un
 * modèle local écrit cette phrase au lieu de rendre une liste vide, et elle partait comme réponse.
 */
const NON_REPONSE = [
  // Seulement des verbes de parole : « le régulateur ne fournit pas assez de courant » reste une réponse.
  /\b(?:n['’ ]?est|ne sont) pas (?:mentionne|specifie|decrit|traite|precise|explique|aborde)/,
  /\bne (?:mentionne(?:nt)?|decri(?:t|vent)|precise(?:nt)?|specifie(?:nt)?|traite(?:nt)?|explique(?:nt)?) pas\b/,
  // « Les faits fournis ne concernent pas… », « la page ne parle pas de… ».
  /\b(?:les faits|les informations|les extraits|l['’ ]extrait|le texte|la page)\b[^.]{0,40}\bn[e'’ ][^.]{0,30}\b(?:pas|aucune?)\b/,
  /\b(?:pas|aucune) d['’ ]?informations?\b/,
  /\b(?:dans|d['’ ]apres) (?:l['’ ]extrait|cet extrait|ce texte|les faits|le texte fourni|les informations fournies)\b/,
  /\b(?:not (?:mentioned|specified|described|provided)|does not (?:mention|describe|specify|explain|say))\b/,
];

/** Écritures d'Asie (chinois, japonais, coréen) : un modèle local en glisse parfois dans une phrase française. */
const ECRITURE_ETRANGERE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

/** Toute écriture qui n'est pas latine (Asie, cyrillique, grec hors symboles d'unités, arabe, hébreu, thaï…). */
const ECRITURE_NON_LATINE = /[\p{Script=Cyrillic}\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Thai}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const MOTS_ANGLAIS = new Set(['the', 'of', 'and', 'is', 'are', 'to', 'for', 'with', 'in', 'it', 'can', 'that', 'this', 'by', 'from', 'be', 'at', 'which', 'when', 'will', 'has', 'have', 'your', 'you', 'not', 'up', 'its', 'if', 'was', 'were', 'should', 'must', 'may']);
const MOTS_FRANCAIS = new Set(['le', 'la', 'les', 'des', 'du', 'de', 'un', 'une', 'est', 'sont', 'et', 'pour', 'avec', 'dans', 'en', 'que', 'qui', 'sur', 'au', 'aux', 'ce', 'cette', 'pas', 'par', 'il', 'elle', 'se', 'ne', 'plus', 'ou', 'votre', 'vous', 'a', 'd', 'l', 'peut', 'doit', 'entre', 'son', 'sa', 'ses']);

/**
 * Le texte est-il écrit dans une autre langue que le français ? Une autre écriture, ou plus de mots
 * courants anglais que français (deux au moins). Une ligne de tableau sans mots courants
 * (« 17 Fusible allume cigare », « Stall torque 9.4 kg·cm ») n'est pas jugée étrangère : elle se lit.
 * 3 décembre 2026 : une phrase de page en chinois, puis une en anglais, montrées telles quelles.
 */
export function estLangueEtrangere(texte: string): boolean {
  if (ECRITURE_NON_LATINE.test(texte)) return true;
  let en = 0;
  let fr = 0;
  for (const mot of sansAccents(texte).split(/[^a-z]+/)) {
    if (MOTS_ANGLAIS.has(mot)) en += 1;
    else if (MOTS_FRANCAIS.has(mot)) fr += 1;
  }
  return en >= 2 && en > fr;
}

/** La phrase dit-elle que la page ne répond pas ? */
export function estNonReponse(phrase: string): boolean {
  const t = sansAccents(phrase);
  return NON_REPONSE.some((m) => m.test(t));
}

/** La phrase porte-t-elle des caractères d'une écriture d'Asie ? */
export function aEcritureEtrangere(phrase: string): boolean {
  return ECRITURE_ETRANGERE.test(phrase);
}

/** Raisons de rejet d'un extrait (les mêmes mots que l'atelier depuis le 24 novembre). */
export const EXTRAIT_MAL_TAILLE = 'extrait trop court ou trop long';
export const EXTRAIT_INTROUVABLE = 'extrait introuvable dans la page';

export interface BornesExtrait {
  /** Longueur comparable minimale (défaut 4). */
  min?: number;
  /** Longueur comparable maximale (défaut 300). */
  max?: number;
}

/**
 * L'extrait proposé est-il bien écrit dans le texte lu ? `null` : oui ; sinon la raison du rejet.
 * La comparaison ignore la casse, les espaces multiples et la virgule décimale, rien d'autre : un
 * extrait reformulé par le modèle ne passe pas.
 */
export function verifierExtrait(texteLu: string, extrait: string, bornes: BornesExtrait = {}): string | null {
  const e = texteComparable(extrait);
  if (e.length < (bornes.min ?? 4) || e.length > (bornes.max ?? 300)) return EXTRAIT_MAL_TAILLE;
  if (!texteComparable(texteLu).includes(e)) return EXTRAIT_INTROUVABLE;
  return null;
}

/** « º », « ˚ », « ℃ », « − » : des signes que les pages emploient pour « ° », « °C » et « - ». */
export function signesSimples(s: string): string {
  return s.replace(/\u2103/g, '°C').replace(/(\d\s?)[\u00ba\u02da](?=\s?[CF](?![\p{L}]))/gu, '$1°').replace(/\u2212/g, '-');
}

/** Sans espaces (sauf entre deux chiffres), sans barres de tableau ni gras, tirets ramenés au même. */
function serrer(s: string): string {
  return texteComparable(s.replace(/\*\*|\|/g, ' ').replace(/[\u2010-\u2015\u2212]/g, '-'))
    .replace(/(?<!\d) | (?!\d)/g, '');
}

/**
 * Comme `verifierExtrait`, à l'espacement près : une fiche en PDF écrit « 2.375V-3.46V », le modèle recopie
 * « 2.375 V – 3.46 V ». Les mots, les nombres et leur ordre restent ceux de la page, et « 3 V » n'est pas pris dans « 3.3 V ».
 */
export function extraitDansLaPage(texteLu: string, extrait: string, bornes: BornesExtrait = {}): string | null {
  const rejet = verifierExtrait(texteLu, extrait, bornes);
  if (rejet === EXTRAIT_MAL_TAILLE) return rejet;
  // « 500 mA » pris dans « 1 500 mA » : partout où la page l'écrit, un petit nombre est juste devant. « ESP32 240 MHz » n'en est pas un.
  const tete = /^\d{3}(?![\d.,])/.exec(texteComparable(extrait))?.[0];
  if (tete) {
    const ecrits = [...texteComparable(texteLu).matchAll(new RegExp(`(?<![\\d.,])${tete}(?!\\d)`, 'g'))].map((m) => m.input.slice(Math.max(0, m.index - 8), m.index));
    if (ecrits.length && ecrits.every((avant) => /(?<![a-z\d.,])\d{1,3} $/.test(avant))) return EXTRAIT_INTROUVABLE;
  }
  const [page, cherche] = [serrer(texteLu), serrer(extrait)];
  for (let i = page.indexOf(cherche); i >= 0; i = page.indexOf(cherche, i + 1)) {
    const coupeAvant = /^\d/.test(cherche) && /\d[.,]?$/.test(page.slice(Math.max(0, i - 2), i));
    const coupeApres = /\d$/.test(cherche) && /^(?:\d|[.,]\d)/.test(page.slice(i + cherche.length, i + cherche.length + 2));
    if (!coupeAvant && !coupeApres) return null;
  }
  return EXTRAIT_INTROUVABLE;
}

/**
 * L'objet JSON d'une réponse de modèle, lu avec tolérance (bloc ```json, texte autour). `null` :
 * rien de lisible. Jamais d'exception : une réponse illisible n'est qu'une réponse vide.
 */
export function lireObjetJson(texte: string): Record<string, unknown> | null {
  const debut = texte.indexOf('{');
  const fin = texte.lastIndexOf('}');
  if (debut < 0 || fin <= debut) return null;
  try {
    const data: unknown = JSON.parse(texte.slice(debut, fin + 1));
    return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Minuscules sans accents : pour comparer des mots, jamais pour vérifier un extrait. */
export function sansAccents(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}
