/**
 * Claude en renfort pour « l'assistant qui sait », rarement (`docs/specs/assistant-qui-sait.md`, § 2.6).
 *
 * Par-dessus `developer/renfort/renfort.ts` (Développeur facile, étape 3) : la table des prix,
 * l'estimation, le plafond, le compte des dépenses et l'appel compté viennent de là, rien n'est
 * refait ici. La clé est la même (coffre, Réglages → Développeur → « Claude en renfort »).
 *
 * Ce module ajoute seulement ce qui est propre au savoir : quand le proposer (trois cas, pas un de
 * plus), le plafond du savoir (1 € par mois par défaut, à part de celui des applis), ce qui part
 * chez Claude (la question, l'élément de la fiche sans rien d'identifiant, les extraits lus), et le
 * compteur « Claude a été appelé N fois sur M questions ».
 */
import {
  claudeCostUsd,
  claudeModel,
  direEuros,
  estimateClaudeTokens,
  meteredClaudeCall,
  renfortMonthKey,
  RenfortCapError,
  usdToEur,
  checkRenfortBudget,
  type ClaudeCaller,
  type ClaudeModel,
  type RenfortCall,
  type RenfortCaps,
  type RenfortLedger,
} from '../developer/renfort/renfort.js';
import { redactSecrets } from '../security/redact.js';
import { texteInterdit, type ElementMonde } from './monde.js';
import type { IssueSavoir } from './recherche.js';

/** L'identifiant du savoir dans son registre des dépenses (fichier à part de celui des applis). */
export const SAVOIR_RENFORT_ID = 'savoir';
export const SAVOIR_RENFORT_NOM = 'Assistant qui sait';
/** Plafond du savoir : 1 € par mois par défaut, réglable (`savoir.claudeCapPerMonthEur`). */
export const SAVOIR_CAP_DEFAUT_EUR = 1;
/** Une réponse de savoir est courte : Claude n'écrit pas plus. */
export const SAVOIR_MAX_SORTIE = 900;
/** Extraits envoyés au plus, et longueur de chacun. */
export const SAVOIR_EXTRAITS_MAX = 8;
export const SAVOIR_EXTRAIT_MAX_CARACTERES = 400;

export const SAVOIR_ECRIT_PAR_CLAUDE = 'Réponse écrite par Claude, sans source lue par Jarvis : à vérifier.';
export const SAVOIR_SANS_CLE =
  'Je pourrais demander à Claude, mais aucune clé Anthropic n’est réglée. Pour l’ajouter : Réglages → Développeur → « Claude en renfort ».';
export const SAVOIR_DEPUIS_ENCEINTE = 'Je ne demande rien à Claude depuis l’enceinte : pose-moi la question sur le PC ou le téléphone.';

/** Le plafond du savoir : par mois seulement (pas de plafond « par appli »). */
export function capsSavoir(settings?: { claudeCapPerMonthEur?: number } | null): RenfortCaps {
  const cap = settings?.claudeCapPerMonthEur;
  const ok = typeof cap === 'number' && Number.isFinite(cap) && cap >= 0;
  return { parAppli: Number.POSITIVE_INFINITY, parMois: ok ? cap : SAVOIR_CAP_DEFAUT_EUR };
}

export type RaisonRenfortSavoir = 'rien-trouve' | 'desaccord-danger' | 'desaccord-depense' | 'demande';

export const TEXTE_RAISON_SAVOIR: Record<RaisonRenfortSavoir, string> = {
  'rien-trouve': 'je n’ai rien trouvé de sûr',
  'desaccord-danger': 'les sources ne sont pas d’accord, sur un sujet dangereux',
  'desaccord-depense': 'les sources ne sont pas d’accord, et il s’agit d’une dépense',
  demande: 'tu me l’as demandé',
};

/**
 * Faut-il proposer Claude ? Les **seuls** cas : rien trouvé ; désaccord sur un sujet dangereux ou
 * une dépense ; l'utilisateur dit « demande à Claude ». Jamais pour une question à laquelle le
 * carnet répond.
 */
export function raisonRenfortSavoir(input: {
  demande?: boolean;
  /** Le carnet a répondu : jamais de renfort, sauf demande explicite. */
  carnet?: boolean;
  issue?: IssueSavoir;
  desaccord?: boolean;
  dangereux?: boolean;
  prix?: boolean;
}): RaisonRenfortSavoir | null {
  if (input.demande) return 'demande';
  if (input.carnet) return null;
  if (input.issue && input.issue !== 'trouve') return 'rien-trouve';
  if (input.desaccord && input.dangereux) return 'desaccord-danger';
  if (input.desaccord && input.prix) return 'desaccord-depense';
  return null;
}

/** Haiku d'abord ; Sonnet pour un raisonnement (un désaccord à trancher, un « pourquoi »). */
export function modeleSavoir(raison: RaisonRenfortSavoir, raisonnement = false): ClaudeModel {
  const famille = raisonnement || raison === 'desaccord-danger' || raison === 'desaccord-depense' ? 'sonnet' : 'haiku';
  return claudeModel(famille)!;
}

const SYSTEME_SAVOIR = [
  'Tu aides Jarvis, un assistant local, à répondre à une question pratique (voiture, électronique, robotique, machines d’atelier).',
  'Réponds en français simple, en quatre phrases au plus, sans leçon et sans question.',
  'Dis franchement ce dont tu n’es pas sûr. Si des extraits de pages te sont donnés, dis lequel tu crois et pourquoi.',
  'N’invente ni référence de pièce, ni valeur : si tu ne sais pas, dis-le.',
].join('\n');

export interface ColisSavoir {
  system: string;
  prompt: string;
  /** Caractères qui partent. */
  chars: number;
  /** Ce qui part, en clair, pour la carte. */
  resume: string;
}

/**
 * Ce qui part chez Claude : la question, l'élément de la fiche (son contexte de recherche, jamais
 * sa note libre) et les extraits lus. Rien d'autre. `null` : la question porte un identifiant
 * (plaque, VIN, numéro de série), rien ne part.
 */
export function colisSavoir(input: { question: string; element?: ElementMonde | null; extraits?: readonly string[] }): ColisSavoir | null {
  if (texteInterdit(input.question)) return null;
  const question = redactSecrets(input.question).replace(/\s+/g, ' ').trim().slice(0, 600);
  const extraits = (input.extraits ?? []).slice(0, SAVOIR_EXTRAITS_MAX).map((e) => redactSecrets(e).replace(/\s+/g, ' ').trim().slice(0, SAVOIR_EXTRAIT_MAX_CARACTERES));
  const element = input.element?.contexte ? redactSecrets(input.element.contexte).slice(0, 160) : '';
  const prompt = [
    `Question : ${question}`,
    element ? `Il s’agit de : ${element}` : '',
    extraits.length ? `Extraits lus sur des pages (pas tous d’accord) :\n${extraits.map((e) => `- « ${e} »`).join('\n')}` : 'Aucune page lue n’a donné de réponse.',
  ]
    .filter(Boolean)
    .join('\n');
  return {
    system: SYSTEME_SAVOIR,
    prompt,
    chars: SYSTEME_SAVOIR.length + prompt.length,
    resume: `ta question${element ? `, « ${element} »` : ''}${extraits.length ? ` et ${extraits.length} extrait${extraits.length > 1 ? 's' : ''} de pages` : ''}`,
  };
}

export interface CarteRenfortSavoir {
  etat: 'propose' | 'sans-cle' | 'plafond' | 'refuse-identifiant';
  /** Le texte de la carte (ou la phrase à dire quand rien n'est proposé). */
  texte: string;
  modele: { id: string; nom: string };
  estimationEur: number;
  depenseMoisEur: number;
  plafondEur: number;
}

/** Les appels et la dépense du mois, lus dans le registre. */
export function depenseDuMois(ledger: RenfortLedger, now: number): { appels: number; eur: number } {
  const mois = renfortMonthKey(now);
  const appels = (ledger.applis[SAVOIR_RENFORT_ID]?.appels ?? []).filter((a) => renfortMonthKey(a.quand) === mois);
  return { appels: appels.length, eur: ledger.mois[mois] ?? 0 };
}

/**
 * La carte : pourquoi, quel modèle, combien ça coûte environ, ce qui est déjà dépensé ce mois-ci.
 * Rien n'est envoyé. Sans clé : la phrase qui dit où la mettre. Plafond atteint : la phrase du plafond.
 */
export function carteRenfortSavoir(input: {
  raison: RaisonRenfortSavoir;
  modele: ClaudeModel;
  colis: ColisSavoir | null;
  ledger: RenfortLedger;
  caps: RenfortCaps;
  now: number;
  cle: boolean;
  usdToEur?: number;
}): CarteRenfortSavoir {
  const depense = depenseDuMois(input.ledger, input.now);
  const plafondEur = input.caps.parMois ?? SAVOIR_CAP_DEFAUT_EUR;
  const base = { modele: { id: input.modele.id, nom: input.modele.nom }, depenseMoisEur: depense.eur, plafondEur };
  if (!input.colis) {
    return { ...base, etat: 'refuse-identifiant', estimationEur: 0, texte: 'Ta question contient un identifiant (plaque, numéro de série) : je ne l’envoie pas à Claude.' };
  }
  const estimationEur =
    claudeCostUsd(input.modele, { inputTokens: estimateClaudeTokens(input.colis.chars) + 200, outputTokens: SAVOIR_MAX_SORTIE }) * usdToEur(input.usdToEur);
  if (!input.cle) return { ...base, etat: 'sans-cle', estimationEur, texte: SAVOIR_SANS_CLE };
  const budget = checkRenfortBudget(input.ledger, SAVOIR_RENFORT_ID, estimationEur, input.caps, input.now);
  if (!budget.ok) {
    return { ...base, etat: 'plafond', estimationEur, texte: `Je ne demande pas à Claude : le plafond du mois pour le savoir est atteint (${direEuros(depense.eur, false)} sur ${direEuros(plafondEur, false)}).` };
  }
  const texte = [
    `Demander à Claude ? Pourquoi : ${TEXTE_RAISON_SAVOIR[input.raison]}.`,
    `Modèle : ${input.modele.nom}. Coût : ${direEuros(estimationEur)}.`,
    `Ce mois-ci : ${depense.appels} appel${depense.appels > 1 ? 's' : ''}, ${direEuros(depense.eur, false)} dépensés sur ${direEuros(plafondEur, false)}.`,
    `Ce qui part chez Claude : ${input.colis.resume}. Rien d’autre.`,
  ].join('\n');
  return { ...base, etat: 'propose', estimationEur, texte };
}

export type ReponseClaude =
  | { ok: true; texte: string; modele: string; appel: RenfortCall; ledger: RenfortLedger }
  | { ok: false; raison: string; ledger: RenfortLedger };

/**
 * L'appel, compté : plafond revérifié juste avant, coût réel ajouté après (`meteredClaudeCall`).
 * La réponse est du texte libre, rangée au niveau `ia` par l'appelant.
 */
export async function demanderClaude(input: {
  colis: ColisSavoir;
  modele: ClaudeModel;
  ledger: RenfortLedger;
  caps: RenfortCaps;
  caller: ClaudeCaller;
  now: () => number;
  usdToEur?: number;
  signal?: AbortSignal;
}): Promise<ReponseClaude> {
  try {
    const r = await meteredClaudeCall({
      appId: SAVOIR_RENFORT_ID,
      nom: SAVOIR_RENFORT_NOM,
      etape: 'question de savoir',
      modele: input.modele,
      system: input.colis.system,
      prompt: input.colis.prompt,
      ledger: input.ledger,
      caps: input.caps,
      // Une réponse de savoir est courte : la sortie est bornée ici, quoi que demande l'appel compté.
      caller: (appel) => input.caller({ ...appel, maxTokens: Math.min(appel.maxTokens, SAVOIR_MAX_SORTIE) }),
      now: input.now,
      ...(input.usdToEur !== undefined ? { usdToEur: input.usdToEur } : {}),
      ...(input.signal ? { signal: input.signal } : {}),
    });
    const texte = r.text.replace(/\s+\n/g, '\n').trim().slice(0, 1500);
    if (!texte) return { ok: false, raison: 'Claude n’a rien répondu.', ledger: r.ledger };
    return { ok: true, texte, modele: r.appel.modele, appel: r.appel, ledger: r.ledger };
  } catch (error) {
    if (error instanceof RenfortCapError) return { ok: false, raison: error.message, ledger: input.ledger };
    return { ok: false, raison: error instanceof Error ? error.message : String(error), ledger: input.ledger };
  }
}

// ---------------------------------------------------------------------------------------------
// Le compteur visible

/** Questions de savoir posées, par mois (« 2026-11 »). Écrit par le bureau, hors des réglages. */
export interface StatsSavoir {
  version: 1;
  mois: Record<string, { questions: number }>;
}

export function statsVides(): StatsSavoir {
  return { version: 1, mois: {} };
}

export function lireStatsSavoir(text: string): StatsSavoir {
  const data = JSON.parse(text) as { mois?: unknown };
  if (!data || typeof data !== 'object') throw new Error('compteur illisible');
  const out = statsVides();
  for (const [m, v] of Object.entries((data.mois as Record<string, unknown>) ?? {})) {
    const n = (v as { questions?: unknown })?.questions;
    if (/^\d{4}-\d{2}$/.test(m) && typeof n === 'number' && n >= 0) out.mois[m] = { questions: Math.floor(n) };
  }
  return out;
}

export function noterQuestion(stats: StatsSavoir, now: number): StatsSavoir {
  const mois = renfortMonthKey(now);
  return { version: 1, mois: { ...stats.mois, [mois]: { questions: (stats.mois[mois]?.questions ?? 0) + 1 } } };
}

export interface CompteurSavoir {
  appels: number;
  questions: number;
  eur: number;
  plafondEur: number;
  /** « Ce mois-ci, Claude a été appelé N fois sur M questions (X €). » */
  texte: string;
}

/** Le compteur de Réglages → Moi : l'utilisateur doit pouvoir voir si ça dérape. */
export function compteurSavoir(ledger: RenfortLedger, stats: StatsSavoir, caps: RenfortCaps, now: number): CompteurSavoir {
  const d = depenseDuMois(ledger, now);
  const questions = Math.max(stats.mois[renfortMonthKey(now)]?.questions ?? 0, d.appels);
  const plafondEur = caps.parMois ?? SAVOIR_CAP_DEFAUT_EUR;
  return {
    appels: d.appels,
    questions,
    eur: d.eur,
    plafondEur,
    texte: `Ce mois-ci, Claude a été appelé ${d.appels} fois sur ${questions} question${questions > 1 ? 's' : ''} (${direEuros(d.eur, false)} sur ${direEuros(plafondEur, false)}).`,
  };
}
