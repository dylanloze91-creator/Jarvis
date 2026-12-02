/**
 * Lire une page pour une question de savoir (`docs/specs/assistant-qui-sait.md`, § 2.4, point 5).
 *
 * Le modèle **propose**, page par page : `{ reponse, valeur?, unite?, extrait }`. Jarvis **vérifie**
 * que l'extrait est dans le texte lu et que la valeur est dans l'extrait (comme `verifierLectureCote`
 * de l'atelier). Sinon la proposition est jetée, jamais devinée.
 *
 * Pour les valeurs simples, le travail se fait aussi **sans modèle** (`lireParRegle`) : une ligne
 * qui porte les mots de la question et une seule valeur de la grandeur attendue.
 */
import type { QuestionSavoir } from './questions.js';
import type { FaitSavoir, SourceSavoir } from './sources.js';
import { dimensionDe, lireValeur, memeValeur, valeursDansTexte, type ValeurSavoir } from './valeurs.js';
import { aEcritureEtrangere, estNonReponse, lireObjetJson, sansAccents, texteComparable, verifierExtrait } from './verification.js';

/** Ce que le modèle propose pour une page. */
export interface PropositionSavoir {
  reponse: string;
  valeur?: string | number;
  unite?: string;
  extrait: string;
}

/** Racine d'un mot pour le retrouver dans une page (« fusibles » → « fusib », « climatisation » → « climat »). */
function racine(mot: string): string {
  const m = sansAccents(mot);
  return m.length > 6 ? m.slice(0, 6) : m.replace(/s$/, '');
}

function racinesDe(mots: readonly string[]): string[] {
  return [...new Set(mots.map(racine).filter((r) => r.length >= 2))];
}

/**
 * Le texte utile d'une page pour cette question : les lignes qui portent ses mots (ou une valeur de
 * la grandeur attendue), avec la ligne d'avant et les deux d'après, et le début de la page.
 */
export function passagesSavoir(texte: string, question: QuestionSavoir, max = 6000): string {
  const lignes = texte.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const racines = racinesDe(question.mots);
  const garder = new Set<number>();
  for (let j = 0; j < Math.min(3, lignes.length); j += 1) garder.add(j);
  const notes = lignes.map((l) => {
    const plie = sansAccents(l);
    return racines.filter((r) => plie.includes(r)).length;
  });
  const seuil = racines.length >= 3 ? 2 : 1;
  notes.forEach((n, i) => {
    if (n >= seuil) for (const j of [i - 1, i, i + 1, i + 2]) if (j >= 0 && j < lignes.length) garder.add(j);
  });
  // Si rien n'atteint le seuil, les lignes qui portent au moins un mot.
  if (garder.size <= 3) notes.forEach((n, i) => n >= 1 && garder.add(i));
  let out = '';
  for (const i of [...garder].sort((a, b) => a - b)) {
    const l = lignes[i]!.slice(0, 500);
    if (out.length + l.length + 1 > max) break;
    out += `${l}\n`;
  }
  return out.trim();
}

/** La page parle-t-elle de la question ? La moitié de ses mots au moins (un seul mot : celui-là). */
export function pageUtile(texte: string, question: QuestionSavoir, contexte = ''): boolean {
  const racines = racinesDe(question.mots);
  if (racines.length === 0) return true;
  const plie = sansAccents(texte);
  if (racines.filter((r) => plie.includes(r)).length < Math.ceil(racines.length / 2)) return false;
  // Avec un élément de la fiche : la page doit nommer son modèle (premier mot long du contexte après la marque).
  const modele = sansAccents(contexte).split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !/^\d+$/.test(m))[1];
  return !modele || plie.includes(modele);
}

/** La consigne du modèle qui lit (système). */
export function consigneLectureSavoir(): string {
  return [
    'You read an excerpt of a web page or a manual and answer ONE question from it.',
    'Rules:',
    '- Only report what is WRITTEN in the excerpt. Never guess, never use your own knowledge.',
    '- "extrait" must be copied character for character from the excerpt (10 to 300 characters) and must contain the value.',
    '- "valeur" and "unite": the number and its unit as written (15 and "A"), or the reference as written ("F23"). Leave them out if the answer is not a value.',
    '- "reponse": one short sentence in French that answers the question.',
    '- If the excerpt does not answer the question, answer {"faits":[]}.',
    'Answer with JSON only: {"faits":[{"reponse":"<phrase>","valeur":<number or string>,"unite":"<unit>","extrait":"<exact text>"}]}',
  ].join('\n');
}

export function demandeLectureSavoir(questionDite: string, contexte: string, url: string, passages: string): string {
  return `Question: ${questionDite}${contexte ? `\nAbout: ${contexte}` : ''}\nPage: ${url}\n\nExcerpt:\n"""\n${passages}\n"""`;
}

function texteDe(x: unknown): string {
  return typeof x === 'string' ? x.trim() : typeof x === 'number' && Number.isFinite(x) ? String(x) : '';
}

/** Lecture tolérante de la réponse du modèle : `{faits:[…]}`, `{facts:[…]}` ou un seul objet. */
export function lireReponseLecture(texte: string): PropositionSavoir[] {
  const o = lireObjetJson(texte);
  if (!o) return [];
  const liste: unknown[] = Array.isArray(o.faits) ? o.faits : Array.isArray(o.facts) ? o.facts : 'extrait' in o ? [o] : [];
  const out: PropositionSavoir[] = [];
  for (const x of liste) {
    if (!x || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    const reponse = texteDe(r.reponse ?? r.answer).slice(0, 400);
    const extrait = texteDe(r.extrait ?? r.excerpt ?? r.quote).slice(0, 600);
    if (!extrait) continue;
    const valeur = texteDe(r.valeur ?? r.value);
    const unite = texteDe(r.unite ?? r.unit);
    out.push({ reponse, extrait, ...(valeur ? { valeur } : {}), ...(unite ? { unite } : {}) });
  }
  return out.slice(0, 6);
}

/**
 * Un numéro de fusible ou de relais donné seul (« 30 », sans unité) par le modèle. Rendu comme repère
 * seulement si la question en attend un, et si l'extrait l'écrit comme repère ou en tête de ligne
 * sans qu'il y soit une mesure (« 30 A » reste un courant, jamais un repère).
 */
function repereNu(p: PropositionSavoir, dansExtrait: ValeurSavoir[], question: QuestionSavoir): ValeurSavoir | null {
  if (!question.attendu.includes('repere') || (p.unite ?? '').trim()) return null;
  const numero = /^\s*(?:n°\s*)?(\d{1,3})\s*$/.exec(String(p.valeur))?.[1];
  if (!numero) return null;
  const n = String(Number(numero));
  const ecrit = dansExtrait.filter((v) => v.genre === 'repere' && v.cle.slice('repere:'.length + 1) === n);
  if (ecrit.length === 1) return ecrit[0]!;
  if (ecrit.length > 1) return null;
  // En tête de ligne d'un tableau : « 30 | Climatisation », « 30. Climatisation », « 30 Climatisation ».
  const tete = new RegExp(`^\\s*0*${n}[\\s.|:)-]+(?=\\p{L})`, 'u').test(p.extrait);
  if (!tete || dansExtrait.some((v) => v.genre === 'mesure' && v.nombre === Number(n))) return null;
  const lettre = question.mots.some((m) => sansAccents(m).startsWith('relais')) ? 'R' : 'F';
  // Même clé et même écriture que « F30 » lu ailleurs : deux pages qui écrivent « 30 » et « fusible 30 » s'accordent.
  return { genre: 'repere', cle: `repere:${lettre}${n}`, affichage: `${lettre}${n}` };
}

export const REPONSE_VIDE = 'le modèle dit que la page ne répond pas';
export const EXTRAIT_TITRE = 'l’extrait n’est que le titre de la page';
export const VALEUR_ABSENTE = 'valeur absente de l’extrait';
export const VALEUR_ILLISIBLE = 'valeur illisible';

/**
 * Vérifie une proposition contre le texte lu. Rend le fait retenu, ou la raison du rejet.
 * - l'extrait doit être dans la page (10 à 300 caractères) ;
 * - une valeur proposée doit se lire (nombre + unité, ou repère) **et être écrite dans l'extrait** ;
 * - sans valeur, la réponse ne doit porter aucun nombre absent de l'extrait ;
 * - `question` (facultative) : quand elle attend un repère de fusible ou de relais, un numéro donné
 *   **sans unité** est accepté s'il est écrit comme repère dans l'extrait (« fusible 30 ») ou s'il
 *   ouvre une ligne de tableau (« 30 | Climatisation ») sans y être une mesure. Vu le 2 décembre 2026 :
 *   les pages de fusibles écrivent le numéro seul, et toutes les propositions étaient jetées.
 */
export function verifierProposition(texteLu: string, p: PropositionSavoir, source: SourceSavoir, question?: QuestionSavoir): { fait: FaitSavoir } | { rejet: string } {
  const rejet = verifierExtrait(texteLu, p.extrait, { min: 10, max: 300 });
  if (rejet) return { rejet };
  const dansExtrait = valeursDansTexte(p.extrait);
  let valeur: ValeurSavoir | undefined;
  if (p.valeur !== undefined && String(p.valeur).trim() !== '') {
    const lue = lireValeur(p.valeur, p.unite);
    const nu = !lue && question ? repereNu(p, dansExtrait, question) : null;
    if (nu) valeur = nu;
    else if (!lue) {
      // Un nom de pièce (« relais de pompe ») : il doit être écrit tel quel dans l'extrait.
      const nom = sansAccents(String(p.valeur)).replace(/\s+/g, ' ').trim();
      if (/\d/.test(nom) || nom.length < 3) return { rejet: VALEUR_ILLISIBLE };
      if (!sansAccents(p.extrait).replace(/\s+/g, ' ').includes(nom)) return { rejet: VALEUR_ABSENTE };
      valeur = { genre: 'nom', cle: `nom:${nom}`, affichage: String(p.valeur).trim() };
    } else {
      const ecrite = dansExtrait.find((v) => memeValeur(v, lue));
      if (!ecrite) return { rejet: VALEUR_ABSENTE };
      valeur = ecrite;
    }
  } else {
    // Pas de valeur annoncée. Une phrase qui dit « la page ne le dit pas » n'est pas une réponse, et
    // le titre de la page n'est pas une preuve (2 décembre 2026 : « X au meilleur prix » gardé comme fait).
    if (estNonReponse(p.reponse)) return { rejet: REPONSE_VIDE };
    const titre = texteComparable(texteLu.split(/\r?\n/).find((l) => l.trim()) ?? '');
    if (titre.includes(texteComparable(p.extrait))) return { rejet: EXTRAIT_TITRE };
    // La réponse ne doit pas glisser une valeur que l'extrait ne porte pas.
    const glissee = valeursDansTexte(p.reponse).find((v) => !dansExtrait.some((e) => memeValeur(e, v)));
    if (glissee) return { rejet: VALEUR_ABSENTE };
  }
  // Avec une valeur vérifiée : si la phrase du modèle porte un autre nombre que l'extrait n'a pas,
  // elle est remplacée par la valeur seule (le fait tient, sa phrase non).
  const phraseSure = !aEcritureEtrangere(p.reponse) && !estNonReponse(p.reponse) && !valeursDansTexte(p.reponse).some((v) => !dansExtrait.some((e) => memeValeur(e, v)));
  const reponse = (phraseSure && p.reponse) || (valeur ? valeur.affichage : p.extrait.trim());
  return { fait: { reponse, extrait: p.extrait.trim(), source, ...(valeur ? { valeur } : {}) } };
}

/**
 * Lecture **sans modèle**, pour les valeurs simples : une ligne qui porte tous les mots de la
 * question (ses deux premiers mots au moins) et **une seule** valeur de la grandeur attendue. Deux
 * valeurs possibles sur la ligne : rien, la règle ne choisit pas.
 */
export function lireParRegle(texteLu: string, question: QuestionSavoir, source: SourceSavoir): FaitSavoir[] {
  if (question.attendu.length === 0) return [];
  const racines = racinesDe(question.mots);
  if (racines.length === 0) return [];
  const besoin = Math.min(racines.length, Math.max(2, Math.ceil(racines.length * 0.6)));
  const faits: FaitSavoir[] = [];
  for (const brut of texteLu.split(/\r?\n/)) {
    const ligne = brut.replace(/\s+/g, ' ').trim();
    if (ligne.length < 10 || ligne.length > 300) continue;
    const plie = sansAccents(ligne);
    if (racines.filter((r) => plie.includes(r)).length < besoin) continue;
    const valeurs = valeursDansTexte(ligne).filter((v) => question.attendu.includes(dimensionDe(v) as QuestionSavoir['attendu'][number]));
    // Une valeur par grandeur attendue, pas plus (« F23 » et « 15 A » ensemble : deux faits).
    for (const dimension of question.attendu) {
      const de = valeurs.filter((v) => dimensionDe(v) === dimension);
      if (de.length !== 1) continue;
      const v = de[0]!;
      if (faits.some((f) => f.valeur && f.valeur.cle === v.cle)) continue;
      faits.push({ reponse: v.affichage, valeur: v, extrait: ligne, source, parRegle: true });
    }
  }
  // Plusieurs lignes qui donnent des valeurs différentes pour la même grandeur : la page est un
  // tableau, la règle ne sait pas choisir sa ligne. Rien.
  for (const dimension of question.attendu) {
    const de = faits.filter((f) => f.valeur && dimensionDe(f.valeur) === dimension);
    if (new Set(de.map((f) => f.valeur!.cle)).size > 1) return faits.filter((f) => !de.includes(f));
  }
  return faits;
}
