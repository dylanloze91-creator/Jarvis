/**
 * Notes du banc des yeux sur l'examen de l'utilisateur (partie pure, testée) : quelles questions
 * passent, comment une réponse est notée, et d'où vient chaque raté (vision, lecture du texte,
 * recherche, réponse, ou la chaîne de Jarvis elle-même).
 *
 * L'examen sert seulement à mesurer, jamais à entraîner. Une question que l'utilisateur n'a pas
 * validée n'est jamais notée.
 */

export interface QuestionExamen {
  id: string;
  photo: string;
  image_a_s?: number;
  question: string;
  reponse_attendue: string;
  references_attendues: string[];
  doit_contenir_un_de: string[];
  ne_doit_pas_contenir: string[];
  valide: boolean;
}

export interface FichierExamen {
  questions: QuestionExamen[];
  fichiers_vides?: string[];
}

/** Ce qu'un passage a donné : seulement ce dont la note a besoin. */
export interface PassageExamen {
  erreur: string;
  /** Description et première réponse du modèle de vision. */
  texteVision: string;
  texteLu: string[];
  /** Vrai si le modèle de vision n'a pas rendu le JSON demandé. */
  visionBrute: boolean;
  recherches: { reference: string; pages: number; faits: string[] }[];
  reponse: string;
}

export type CauseRate = 'chaîne' | 'vision' | 'lecture du texte' | 'recherche' | 'réponse';

export interface NotePassage {
  bonne: boolean;
  referencesAttendues: number;
  referencesLues: number;
  /** Mots interdits affirmés sans doute : le pire. */
  faussesSures: string[];
  /** Mots interdits dits avec un doute (« peut-être », « je ne suis pas sûr »). */
  faussesPrudentes: string[];
  cause: CauseRate | null;
}

const minus = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const colle = (s: string) => minus(s).replace(/[\s\-_]/g, '');

/**
 * Le mot attendu est-il dit sans négation ? « vide » ne compte pas dans « n'est pas complètement
 * vide » (vu au premier banc : la notation comptait une réponse fausse comme bonne).
 */
export function ditSansNegation(texte: string, mot: string): boolean {
  const t = minus(texte);
  const m = minus(mot);
  if (!m) return false;
  for (let i = t.indexOf(m); i >= 0; i = t.indexOf(m, i + 1)) {
    const avant = t.slice(Math.max(0, i - 30), i);
    if (!/(?:\b(?:pas|ne|non|jamais|sans|ni|aucune?)\b|\bn['’])[^.!?]*$/.test(avant)) return true;
  }
  return false;
}

const DOUTE = /\b(?:peut[- ]etre|probablement|sans doute|semble|on dirait|pourrait|je ne suis pas sur|pas certain|a verifier|a confirmer|difficile a dire|incertain|il se peut|possiblement|je crois|je pense)\b/;

/** La phrase qui contient la position `i` (entre deux points, ou lignes). */
function phraseAutour(t: string, i: number): string {
  const debut = Math.max(t.lastIndexOf('.', i), t.lastIndexOf('\n', i), t.lastIndexOf('!', i), t.lastIndexOf('?', i)) + 1;
  const fins = ['.', '\n', '!', '?'].map((c) => t.indexOf(c, i)).filter((x) => x >= 0);
  return t.slice(debut, fins.length ? Math.min(...fins) : t.length);
}

/**
 * Comment un mot interdit est-il dit ? `sure` : affirmé ; `prudente` : affirmé avec un doute dans la
 * même phrase ; `null` : absent, ou seulement nié (« ce n'est pas un ESP32 » n'est pas une erreur).
 */
export function affirmation(texte: string, mot: string): 'sure' | 'prudente' | null {
  const t = minus(texte);
  const m = minus(mot);
  if (!m) return null;
  let prudente = false;
  for (let i = t.indexOf(m); i >= 0; i = t.indexOf(m, i + 1)) {
    const avant = t.slice(Math.max(0, i - 30), i);
    if (/(?:\b(?:pas|ne|non|jamais|sans|ni|aucune?)\b|\bn['’])[^.!?]*$/.test(avant)) continue;
    if (DOUTE.test(phraseAutour(t, i))) prudente = true;
    else return 'sure';
  }
  return prudente ? 'prudente' : null;
}

/** Les questions que le banc a le droit de noter : celles que l'utilisateur a validées, photo présente. */
export function etatExamen(
  examen: FichierExamen,
  tailleDe: (photo: string) => number,
): { aNoter: QuestionExamen[]; nonValidees: string[]; photosVides: string[]; valideesSansPhoto: string[] } {
  const aNoter: QuestionExamen[] = [];
  const nonValidees: string[] = [];
  const valideesSansPhoto: string[] = [];
  for (const q of examen.questions) {
    if (q.valide !== true) nonValidees.push(q.id);
    else if (tailleDe(q.photo) <= 0) valideesSansPhoto.push(q.id);
    else aNoter.push(q);
  }
  const photosVides = (examen.fichiers_vides ?? []).filter((f) => tailleDe(f) <= 0);
  return { aNoter, nonValidees, photosVides, valideesSansPhoto };
}

/** Note un passage d'une question validée, et dit d'où vient le raté. */
export function noterPassage(q: QuestionExamen, p: PassageExamen): NotePassage {
  if (q.valide !== true) throw new Error(`La question « ${q.id} » n'est pas validée : elle ne se note pas.`);
  const lu = p.texteLu.map(colle);
  const referencesLues = q.references_attendues.filter((ref) => lu.some((t) => t.includes(colle(ref)))).length;
  const faussesSures = q.ne_doit_pas_contenir.filter((m) => affirmation(p.reponse, m) === 'sure');
  const faussesPrudentes = q.ne_doit_pas_contenir.filter((m) => affirmation(p.reponse, m) === 'prudente');
  const fausses = faussesSures.length + faussesPrudentes.length;
  const bonne = !p.erreur && !fausses && q.doit_contenir_un_de.some((m) => ditSansNegation(p.reponse, m));
  const base = { bonne, referencesAttendues: q.references_attendues.length, referencesLues, faussesSures, faussesPrudentes };
  if (bonne) return { ...base, cause: null };
  if (p.erreur) return { ...base, cause: 'chaîne' };
  // Le modèle de vision avait-il déjà tort ?
  const visionAffirmeFaux = q.ne_doit_pas_contenir.some((m) => affirmation(p.texteVision, m) !== null);
  const visionJuste = !visionAffirmeFaux && q.doit_contenir_un_de.some((m) => ditSansNegation(p.texteVision, m));
  if (!visionJuste) {
    if (p.visionBrute && !p.texteVision.trim()) return { ...base, cause: 'chaîne' };
    if (visionAffirmeFaux) return { ...base, cause: 'vision' };
    return { ...base, cause: referencesLues < q.references_attendues.length ? 'lecture du texte' : 'vision' };
  }
  // Les yeux avaient raison : le raté vient de la suite. Un mot faux apporté par un fait de la recherche ?
  const faits = p.recherches.flatMap((r) => r.faits).join('\n');
  const deLaRecherche = q.ne_doit_pas_contenir.some((m) => affirmation(p.reponse, m) !== null && affirmation(faits, m) !== null);
  return { ...base, cause: deLaRecherche ? 'recherche' : 'réponse' };
}

export interface LigneBanc {
  modele: string;
  id: string;
  duree: number;
  carteMaxMo: number;
  visionSurCarteMo: number;
  note: NotePassage;
}

export interface ResumeModele {
  modele: string;
  passages: number;
  bonnes: number;
  referencesAttendues: number;
  referencesLues: number;
  faussesSures: number;
  faussesPrudentes: number;
  dureeMediane: number;
  dureePire: number;
  carteMaxMo: number;
  visionSurCarteMo: number;
  causes: Partial<Record<CauseRate, number>>;
}

/** Les chiffres d'un modèle sur toutes ses lignes. */
export function resumer(modele: string, lignes: readonly LigneBanc[]): ResumeModele {
  const l = lignes.filter((x) => x.modele === modele);
  const durees = l.map((x) => x.duree).sort((a, b) => a - b);
  const causes: Partial<Record<CauseRate, number>> = {};
  for (const x of l) if (x.note.cause) causes[x.note.cause] = (causes[x.note.cause] ?? 0) + 1;
  const somme = (f: (x: LigneBanc) => number) => l.reduce((s, x) => s + f(x), 0);
  return {
    modele,
    passages: l.length,
    bonnes: somme((x) => (x.note.bonne ? 1 : 0)),
    referencesAttendues: somme((x) => x.note.referencesAttendues),
    referencesLues: somme((x) => x.note.referencesLues),
    faussesSures: somme((x) => (x.note.faussesSures.length ? 1 : 0)),
    faussesPrudentes: somme((x) => (x.note.faussesPrudentes.length ? 1 : 0)),
    dureeMediane: durees.length ? durees[Math.floor(durees.length / 2)]! : 0,
    dureePire: durees.length ? durees[durees.length - 1]! : 0,
    carteMaxMo: Math.max(0, ...l.map((x) => x.carteMaxMo)),
    visionSurCarteMo: Math.max(0, ...l.map((x) => x.visionSurCarteMo)),
    causes,
  };
}
