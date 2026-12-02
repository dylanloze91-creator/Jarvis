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
import { attendUneValeur, conformite, formeDeReponse } from './attendu.js';
import type { QuestionSavoir } from './questions.js';
import type { DomaineSavoir, FaitSavoir, SourceSavoir } from './sources.js';
import { dimensionDe, lireValeur, memeValeur, valeursDansTexte, type ValeurSavoir } from './valeurs.js';
import { aEcritureEtrangere, estLangueEtrangere, estNonReponse, lireObjetJson, sansAccents, texteComparable, verifierExtrait, EXTRAIT_MAL_TAILLE } from './verification.js';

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

/**
 * Le vocabulaire d'un domaine, en français et en anglais. Une page qui n'en porte presque rien ne
 * parle pas de ce domaine, même si elle porte le mot de la question : « buse » (l'oiseau), « pont »
 * (le génie civil), « régulateur » (de pression). Vu les 2 et 3 décembre 2026.
 */
const VOCABULAIRE: Record<DomaineSavoir, RegExp> = {
  voiture:
    /\b(?:voitures?|vehicules?|automobiles?|moteur|conducteur|garage|garagiste|fusibles?|tableau de bord|pneus?|diesel|essence|carrosserie|constructeur|capot|habitacle|volant|freins?|batterie|demarr\w+|alternateur|boite de vitesses?|embrayage|injection|turbo|kilometres?|km|controle technique|car|vehicle|engine|dashboard|fuse)\b/g,
  electronique:
    /\b(?:volts?|voltage|transistors?|resistances?|resistors?|condensateurs?|capacitors?|diodes?|broches?|pins?|gpio|microcontroleurs?|microcontrollers?|circuits?|datasheet|mosfets?|arduino|esp32|raspberry|ohms?|amperes?|ma|gnd|vcc|i2c|spi|pcb|leds?|electronique|electronics?|tension|courant|current|alimentation|power supply|relais|relay|soudure|composants?)\b/g,
  robotique:
    /\b(?:robots?|robotique|robotics|moteurs?|motors?|servos?|servomoteurs?|couple|torque|drivers?|encodeurs?|encoders?|stepper|pas a pas|arduino|pwm|reducteurs?|gearbox|roues?|wheels?|capteurs?|sensors?|actionneurs?|bras|volts?|tension|courant|current|controleur|controller)\b/g,
  machines:
    /\b(?:imprimantes?|impression|printers?|printing|filaments?|buses?|nozzles?|extrudeur|extruder|plateau|bed|pla|petg|slicer|couches?|layers?|traceurs?|decoupe|cutting|lames?|blades?|vinyle|vinyl|laser|gravure|engrav\w+|presse|transfert|sublimation|textile|tee-shirts?|t-shirts?|machines?|atelier|firmware|klipper|creality|silhouette|cricut)\b/g,
};

/** Mots différents du vocabulaire du domaine qu'une page longue doit porter pour en parler. */
export const MOTS_DU_DOMAINE_MIN = 3;

/** La page parle-t-elle du domaine de la question ? Sans domaine : oui. */
export function pageDuDomaine(texte: string, domaine: DomaineSavoir | null): boolean {
  if (!domaine) return true;
  // Une page courte porte peu de mots : on lui en demande moins.
  const besoin = texte.length < 800 ? 1 : texte.length < 3000 ? 2 : MOTS_DU_DOMAINE_MIN;
  const vus = new Set<string>();
  for (const m of sansAccents(texte.slice(0, 60_000)).matchAll(VOCABULAIRE[domaine])) {
    vus.add(m[0]);
    if (vus.size >= besoin) return true;
  }
  return false;
}

/**
 * La page nomme-t-elle les références précises de la question (« MG996R », « INMP441 », « 7805 ») ?
 * Une valeur lue sur la fiche d'un autre composant est vraie, et ne répond pas.
 */
export function pageNommeLesReferences(texte: string, question: QuestionSavoir): boolean {
  const serre = (s: string): string => sansAccents(s).replace(/[\s_-]+/g, '');
  const references = question.mots.map(serre).filter((m) => /^(?:[a-z]+\d+[a-z0-9]*|\d{3,}[a-z0-9]*)$/.test(m) && m !== '3d');
  if (references.length === 0) return true;
  const page = serre(texte);
  return references.every((r) => page.includes(r));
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

/**
 * Le juge (3 décembre 2026) : une question oui/non au modèle local, sur la phrase **de la page** (pas
 * sur la phrase du modèle). Il ne sert qu'à jeter : un « non » clair écarte le fait ; tout le reste
 * (oui, réponse illisible, modèle muet, erreur) le garde.
 */
export const REJET_DU_JUGE = 'la phrase ne répond pas à la question (avis du modèle local)';

export function consigneJugeSavoir(): string {
  return [
    'You check whether a sentence taken from a web page answers a question.',
    'Answer "oui" only if the sentence itself gives what is asked: the value, the place, the cause, the explanation, the steps, or a clear yes or no.',
    'Answer "non" if the sentence talks about something else, about another product or model, or only mentions the subject without answering.',
    'Answer with JSON only: {"avis":"oui"} or {"avis":"non"}.',
  ].join('\n');
}

export function demandeJugeSavoir(questionDite: string, contexte: string, extrait: string): string {
  return `Question: ${questionDite}${contexte ? `\nAbout: ${contexte}` : ''}\nSentence: """${extrait}"""`;
}

/** `false` seulement pour un « non » clair. */
export function lireJugeSavoir(reponse: string): boolean | null {
  // Le modèle local répond en JSON (« {"avis":"non"} », parfois « {"answer": "non"} ») : le premier oui ou non écrit.
  const m = /\b(oui|yes|non|no)\b/.exec(sansAccents(reponse).replace(/[^a-z]+/g, ' '));
  if (!m) return null;
  return m[1] === 'oui' || m[1] === 'yes';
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
export const VALEUR_AUTRE_SORTE = 'valeur d’une autre sorte que celle demandée';
export const VALEUR_HORS_ORDRE = 'valeur hors de l’ordre de grandeur plausible';
export const SANS_VALEUR_ATTENDUE = 'la phrase ne porte pas la valeur demandée';
export const PRIX_AUTRE_MODELE = 'le prix cité est celui d’un autre modèle';

/**
 * Un prix : la ligne citée doit nommer les repères de modèle de la question (« V3 », « SE », « S3 »).
 * Le prix du modèle voisin, sur la même page, est vrai et ne répond pas.
 */
export function prixDuBonModele(extrait: string, question: QuestionSavoir): boolean {
  const jetons = question.mots.join(' ').split(/[\s,;:()]+/).filter(Boolean);
  const serre = (s: string): string => sansAccents(s).replace(/[\s_-]+/g, '');
  const page = serre(extrait);
  for (const j of jetons) {
    if (/^3d$/i.test(j)) continue;
    if (/^(?=.*\d)(?=.*[a-z])[a-z0-9-]{2,}$/i.test(j)) {
      if (!page.includes(serre(j))) return false;
    } else if (/^[A-Z]{2,3}$/.test(j)) {
      if (!new RegExp(`(?<![A-Za-z])${j}(?![A-Za-z])`).test(extrait)) return false;
    }
  }
  return true;
}

export const LANGUE_ETRANGERE = 'phrase en langue étrangère, sans phrase française sûre';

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
/**
 * Un extrait trop long (le modèle a recopié un paragraphe entier) : la phrase de ce paragraphe qui
 * répond à la question, ou `null`. Pour une valeur : la seule phrase qui porte une seule valeur de
 * la sorte attendue. Sinon : la phrase de la bonne forme qui porte le plus de mots de la question.
 */
export function resserrerExtrait(texteLu: string, extrait: string, question: QuestionSavoir): string | null {
  const sorte = question.sorte;
  if (!sorte || verifierExtrait(texteLu, extrait, { min: 10, max: 4000 })) return null;
  const morceaux = extrait
    .split(/\n+|(?<=[.!?])\s+/)
    .map((m) => m.trim())
    .filter((m) => !verifierExtrait(texteLu, m, { min: 10, max: 300 }) && !formeDeReponse(m, sorte));
  if (attendUneValeur(sorte)) {
    const bons = morceaux.filter((m) => valeursDansTexte(m).filter((v) => conformite(v, sorte) === 'ok').length === 1);
    return bons.length === 1 ? bons[0]! : null;
  }
  const racines = racinesDe(question.mots);
  let meilleur: string | null = null;
  let score = 0;
  for (const m of morceaux) {
    const plie = sansAccents(m);
    const n = racines.filter((r) => plie.includes(r)).length;
    if (n > score) {
      score = n;
      meilleur = m;
    }
  }
  return meilleur;
}

export function verifierProposition(texteLu: string, p: PropositionSavoir, source: SourceSavoir, question?: QuestionSavoir): { fait: FaitSavoir } | { rejet: string } {
  let rejet = verifierExtrait(texteLu, p.extrait, { min: 10, max: 300 });
  if (rejet === EXTRAIT_MAL_TAILLE && question?.sorte) {
    // Le modèle a recopié tout un paragraphe : on garde la phrase du paragraphe qui répond, s'il y en a une.
    const resserre = resserrerExtrait(texteLu, p.extrait, question);
    if (resserre) {
      p = { ...p, extrait: resserre };
      rejet = null;
    }
  }
  if (rejet) return { rejet };
  const sorteQ = question?.sorte;
  const attendValeur = sorteQ ? attendUneValeur(sorteQ) : null;
  const dansExtrait = valeursDansTexte(p.extrait);
  let valeur: ValeurSavoir | undefined;
  let annoncee = p.valeur !== undefined && String(p.valeur).trim() !== '';
  // Une question qui n'attend pas de valeur (« comment », « à quoi sert », « quelle ampoule ») : ce que
  // le modèle a mis dans « valeur » (« H7 », « GPIO21 », 4700 Ω) ne fait ni garder ni jeter la phrase.
  if (annoncee && sorteQ && attendValeur === false && sorteQ.genre !== 'lieu') annoncee = false;
  // Une valeur attendue mais écrite avec une unité illisible (« 22,99 $ ») : on la cherche dans la phrase
  // citée. Un nombre nu, sans unité, reste jeté comme avant.
  const avecUnite = Boolean(String(p.unite ?? '').trim()) || /[^\d.,\s]/.test(String(p.valeur ?? ''));
  if (annoncee && attendValeur && avecUnite && !lireValeur(p.valeur!, p.unite) && !(question && repereNu(p, dansExtrait, question))) annoncee = false;
  if (annoncee) {
    const lue = lireValeur(p.valeur!, p.unite);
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
  // La sorte de réponse attendue par la question (3 décembre 2026) : la phrase est bien dans la page,
  // reste à savoir si elle répond.
  const sorte = question?.sorte;
  if (sorte) {
    if (attendUneValeur(sorte)) {
      if (valeur) {
        const c = conformite(valeur, sorte);
        if (c !== 'ok') return { rejet: c === 'autre-sorte' ? VALEUR_AUTRE_SORTE : VALEUR_HORS_ORDRE };
      } else {
        // Pas de valeur annoncée : la phrase citée doit en porter une de la bonne sorte. Une seule : c'est elle.
        const bonnes = dansExtrait.filter((v) => conformite(v, sorte) === 'ok');
        if (bonnes.length === 0) return { rejet: SANS_VALEUR_ATTENDUE };
        if (bonnes.length === 1) valeur = bonnes[0];
      }
    } else if (valeur && (sorte.genre === 'explication' || sorte.genre === 'existence' || (sorte.genre === 'lieu' && valeur.genre !== 'repere'))) {
      // Une explication, un oui ou non, un endroit : un nombre trouvé au passage n'est pas la réponse.
      valeur = undefined;
    }
    const forme = formeDeReponse(p.extrait, sorte);
    if (forme) return { rejet: forme };
    if (sorte.genre === 'prix' && question && !prixDuBonModele(p.extrait, question)) return { rejet: PRIX_AUTRE_MODELE };
  }
  // Avec une valeur vérifiée : si la phrase du modèle porte un autre nombre que l'extrait n'a pas,
  // elle est remplacée par la valeur seule (le fait tient, sa phrase non).
  const phraseSure =
    Boolean(p.reponse) && !aEcritureEtrangere(p.reponse) && !estLangueEtrangere(p.reponse) && !estNonReponse(p.reponse) && !valeursDansTexte(p.reponse).some((v) => !dansExtrait.some((e) => memeValeur(e, v)));
  // Une phrase de page en langue étrangère n'est jamais montrée telle quelle : sans valeur ni phrase
  // française sûre, il ne reste rien à dire.
  if (!phraseSure && !valeur && estLangueEtrangere(p.extrait)) return { rejet: LANGUE_ETRANGERE };
  const reponse = (phraseSure && p.reponse) || (valeur ? valeur.affichage : p.extrait.trim());
  return { fait: { reponse, extrait: p.extrait.trim(), source, ...(valeur ? { valeur } : {}) } };
}

/**
 * Lecture **sans modèle**, pour les valeurs simples : une ligne qui porte tous les mots de la
 * question (ses deux premiers mots au moins) et **une seule** valeur de la grandeur attendue. Deux
 * valeurs possibles sur la ligne : rien, la règle ne choisit pas.
 */
export function lireParRegle(texteLu: string, question: QuestionSavoir, source: SourceSavoir): FaitSavoir[] {
  const sorte = question.sorte;
  // Une question qui n'attend pas de valeur (un endroit, une explication) : rien à lire par règle.
  if (sorte && !attendUneValeur(sorte)) return [];
  const attendus: string[] = sorte ? [...new Set([...question.attendu, ...Object.keys(sorte.grandeurs), ...(sorte.repere ? ['repere'] : [])])] : [...question.attendu];
  if (attendus.length === 0) return [];
  const racines = racinesDe(question.mots);
  if (racines.length === 0) return [];
  const besoin = Math.min(racines.length, Math.max(2, Math.ceil(racines.length * 0.6)));
  const faits: FaitSavoir[] = [];
  for (const brut of texteLu.split(/\r?\n/)) {
    const ligne = brut.replace(/\s+/g, ' ').trim();
    if (ligne.length < 10 || ligne.length > 300) continue;
    const plie = sansAccents(ligne);
    if (racines.filter((r) => plie.includes(r)).length < besoin) continue;
    if (sorte && formeDeReponse(ligne, sorte)) continue;
    const valeurs = valeursDansTexte(ligne).filter((v) => attendus.includes(dimensionDe(v)) && (!sorte || conformite(v, sorte) === 'ok'));
    // Une valeur par grandeur attendue, pas plus (« F23 » et « 15 A » ensemble : deux faits).
    for (const dimension of attendus) {
      const de = valeurs.filter((v) => dimensionDe(v) === dimension);
      if (de.length !== 1) continue;
      const v = de[0]!;
      if (faits.some((f) => f.valeur && f.valeur.cle === v.cle)) continue;
      faits.push({ reponse: v.affichage, valeur: v, extrait: ligne, source, parRegle: true });
    }
  }
  // Plusieurs lignes qui donnent des valeurs différentes pour la même grandeur : la page est un
  // tableau, la règle ne sait pas choisir sa ligne. Rien.
  for (const dimension of attendus) {
    const de = faits.filter((f) => f.valeur && dimensionDe(f.valeur) === dimension);
    if (new Set(de.map((f) => f.valeur!.cle)).size > 1) return faits.filter((f) => !de.includes(f));
  }
  return faits;
}
