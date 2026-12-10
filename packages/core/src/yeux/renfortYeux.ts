/**
 * Claude en renfort pour les yeux (Jarvis Test, coupé par défaut ; décision de l'utilisateur du
 * 4 décembre 2026 : « automatique avec plafond »).
 *
 * Le petit modèle de vision local ne voit pas le détail d'une photo sombre ou d'un câblage, et il ne
 * sait pas qu'il se trompe (examen du 4 décembre : « la soudure semble isolée » alors qu'elle est à
 * nu). Ce n'est donc pas lui qui décide d'appeler Claude : ce sont des règles.
 * - une question de sécurité (soudure, câblage, fil dénudé, mise sous tension) part toujours ;
 * - le reste part seulement quand le modèle local dit lui-même qu'il ne voit pas ;
 * - « demande à Claude » part aussi.
 *
 * Par-dessus `developer/renfort/renfort.ts` : prix, plafond, appel compté et clé viennent de là.
 * Différence voulue avec le Développeur et le savoir : **pas de carte**, l'appel est automatique,
 * borné par un plafond par mois (2 € si rien n'est réglé). Jamais depuis une enceinte. La photo sort
 * du PC : la réponse le dit à chaque fois. Rien de ce que Claude écrit n'entre dans l'apprentissage.
 */
import {
  claudeCostUsd,
  claudeModel,
  detectRenfortRequest,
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
import type { PhotoYeux } from './imprimante.js';
import { questionElectrique, RAPPEL_SECURITE, sansConseilDAgir, type LectureVision } from './regarder.js';

/** L'identifiant des yeux dans leur registre des dépenses (fichier à part). */
export const YEUX_RENFORT_ID = 'yeux';
export const YEUX_RENFORT_NOM = 'Yeux';
/** Plafond des yeux : 2 € par mois si rien n'est réglé (`yeux.claude.capPerMonthEur`). */
export const YEUX_CAP_DEFAUT_EUR = 2;
/** Jetons de sortie au plus : la réponse est courte, mais la réflexion du modèle compte dedans. */
export const YEUX_MAX_SORTIE = 2000;
/**
 * Jetons d'entrée comptés pour une photo, pour le plafond : compté large (une photo de 1 600 px en
 * coûte moins). Le coût réel vient ensuite des jetons rendus par l'API.
 */
export const YEUX_JETONS_PHOTO = 5000;
/** Au-delà, la photo ne part pas (limite de l'API par image, avec de la marge). */
export const YEUX_PHOTO_MAX_OCTETS = 3_500_000;

export function capsYeux(settings?: { capPerMonthEur?: number } | null): RenfortCaps {
  const cap = settings?.capPerMonthEur;
  const ok = typeof cap === 'number' && Number.isFinite(cap) && cap >= 0;
  return { parAppli: Number.POSITIVE_INFINITY, parMois: ok ? cap : YEUX_CAP_DEFAUT_EUR };
}

export type RaisonRenfortYeux = 'securite' | 'pas-vu' | 'demande';

const SECURITE =
  /\b(?:soud|isol|d[ée]nud|court[- ]?circuit|sous tension|c[âa]bl|branch|polarit|danger|risqu|cram|br[uû]l|grill|fum|chauff|invers)|(?:^|\s)[àa] nu\b|\b(?:je|on) peu[xt] (?:l['’ ]|la |le |les )?(?:allumer|alimenter|d[ée]marrer|mettre)/i;

/** La question touche-t-elle à la sécurité d'un montage (soudure, câblage, fil dénudé, mise sous tension) ? */
export function questionDeSecurite(texte: string): boolean {
  return SECURITE.test(texte);
}

const NE_VOIT_PAS =
  /\b(?:(?:pas|non|peu|difficilement) (?:clairement |bien |vraiment |assez )?(?:visibles?|lisibles?|nets?|nettes?|identifiables?|distinguables?)|ne (?:peux|vois|distingue|parviens|arrive|sais) pas|n['’]est pas possible|impossible (?:de|d['’]|à)|trop (?:sombres?|floue?s?|loin|petite?s?)|illisibles?|difficile (?:de|d['’]|à) (?:voir|lire|distinguer|dire|compter|identifier)|pas (?:sûre?|certaine?) (?:de|du|que)|je ne suis pas (?:sûre?|certaine?))/i;

/** Le modèle local dit-il lui-même qu'il ne voit pas (ou sa réponse est-elle vide, brute, coupée) ? */
export function yeuxNeVoientPas(vision: LectureVision): boolean {
  if (vision.brute || vision.coupee) return true;
  const reponse = vision.reponse.trim();
  if (!reponse && !vision.description.trim()) return true;
  return NE_VOIT_PAS.test(reponse || vision.description);
}

/**
 * Faut-il appeler Claude ? Décidé par règles, jamais par le modèle local. Sans `vision` (avant que le
 * modèle local ait regardé) : seulement la sécurité et la demande explicite.
 */
export function raisonRenfortYeux(input: { question: string; vision?: LectureVision }): RaisonRenfortYeux | null {
  if (detectRenfortRequest(input.question)) return 'demande';
  if (questionDeSecurite(input.question)) return 'securite';
  if (input.vision && yeuxNeVoientPas(input.vision)) return 'pas-vu';
  return null;
}

/** Sonnet : il faut voir un fil dénudé sur une photo sombre. Jamais Opus sans demande (règle du renfort). */
export function modeleYeux(): ClaudeModel {
  return claudeModel('sonnet')!;
}

export function consigneClaudeYeux(oral: boolean): string {
  return [
    "Tu regardes une photo pour Jarvis, l'assistant local de l'utilisateur, parce que son petit modèle de vision ne voit pas assez bien. L'utilisateur bricole de l'électronique et de l'impression 3D.",
    'Réponds en français simple, en tutoyant. Réponds d’abord à la question, en une phrase.',
    'Dis seulement ce que tu vois vraiment sur la photo. Ce que tu ne vois pas assez bien (flou, sombre, caché), dis-le franchement, et dis quoi photographier autrement.',
    'N’invente aucune référence, aucune valeur, aucun brochage. Recopie un texte lu seulement s’il est lisible.',
    'Sécurité : si tu vois un fil dénudé, une soudure à nu, un risque de court-circuit ou une polarité douteuse, dis-le clairement. Ne dis jamais qu’un montage peut être mis sous tension sans vérification : dis ce qu’il faut vérifier avant.',
    'Ne propose aucune action (achat, commande, impression).',
    oral ? 'Trois phrases au plus, sans liste.' : 'Court : 3 à 7 phrases, une petite liste si elle aide. Pas de titre.',
  ].join('\n');
}

export function demandeClaudeYeux(question: string): string {
  return `Question de l'utilisateur : ${question.trim()}`;
}

/** La dépense des yeux ce mois-ci, lue dans leur registre. */
export function depenseYeuxDuMois(ledger: RenfortLedger, now: number): { appels: number; eur: number } {
  const mois = renfortMonthKey(now);
  const appels = (ledger.applis[YEUX_RENFORT_ID]?.appels ?? []).filter((a) => renfortMonthKey(a.quand) === mois);
  return { appels: appels.length, eur: ledger.mois[mois] ?? 0 };
}

/** Ce qu'un appel peut coûter au plus (euros) : sert au contrôle d'avant et au plafond. */
export function coutAuPlusYeux(modele: ClaudeModel, chars: number, taux?: number): number {
  return claudeCostUsd(modele, { inputTokens: estimateClaudeTokens(chars) + 600 + YEUX_JETONS_PHOTO, outputTokens: YEUX_MAX_SORTIE }) * usdToEur(taux);
}

/**
 * Peut-on appeler ? Raison du non, en une phrase à dire, ou `null`. Dans l'ordre : enceinte, clé,
 * taille de la photo, plafond du mois. (Le plafond est revérifié juste avant l'appel.)
 */
export function empechementRenfortYeux(input: {
  enceinte: boolean;
  cle: boolean;
  photo: Pick<PhotoYeux, 'taille' | 'octets'>;
  ledger: RenfortLedger;
  caps: RenfortCaps;
  now: number;
  usdToEur?: number;
}): string | null {
  if (input.enceinte) return 'je ne lui envoie rien depuis l’enceinte';
  if (!input.cle) return 'aucune clé Anthropic n’est réglée (Réglages → Développeur → « Claude en renfort »)';
  if (Math.max(input.photo.taille, input.photo.octets.byteLength) > YEUX_PHOTO_MAX_OCTETS) return 'la photo est trop lourde pour lui être envoyée';
  const budget = checkRenfortBudget(input.ledger, YEUX_RENFORT_ID, coutAuPlusYeux(modeleYeux(), 2000, input.usdToEur), input.caps, input.now);
  if (!budget.ok) {
    const d = depenseYeuxDuMois(input.ledger, input.now);
    return `le plafond du mois est atteint (${direEuros(d.eur, false)} sur ${direEuros(input.caps.parMois ?? YEUX_CAP_DEFAUT_EUR, false)})`;
  }
  return null;
}

/** La phrase ajoutée à la réponse locale quand Claude aurait dû regarder mais ne l'a pas fait. */
export function noteSansClaude(raison: string): string {
  return `Je n’ai pas pu demander à Claude : ${raison}. C’est mon petit modèle local qui a regardé : méfie-toi de sa réponse.`;
}

export type ReponseClaudeYeux =
  | { ok: true; texte: string; modele: ClaudeModel; appel: RenfortCall; ledger: RenfortLedger }
  | { ok: false; raison: string; ledger: RenfortLedger };

/**
 * L'appel, compté : plafond revérifié juste avant, coût réel ajouté après (`meteredClaudeCall`).
 * `systeme` et `demande` : la consigne des yeux par défaut ; le câblage de l'enceinte passe les siens
 * (Claude lit les fils, le code compare à la référence).
 */
export async function regarderAvecClaude(input: {
  photo: PhotoYeux;
  systeme: string;
  demande: string;
  etape: string;
  ledger: RenfortLedger;
  caps: RenfortCaps;
  caller: ClaudeCaller;
  now: () => number;
  usdToEur?: number;
  signal?: AbortSignal;
}): Promise<ReponseClaudeYeux> {
  const modele = modeleYeux();
  try {
    const r = await meteredClaudeCall({
      appId: YEUX_RENFORT_ID,
      nom: YEUX_RENFORT_NOM,
      etape: input.etape,
      modele,
      system: input.systeme,
      prompt: input.demande,
      ledger: input.ledger,
      caps: input.caps,
      caller: input.caller,
      now: input.now,
      images: [{ mediaType: input.photo.type === 'image/png' ? 'image/png' : 'image/jpeg', data: base64(input.photo.octets) }],
      jetonsImages: YEUX_JETONS_PHOTO,
      maxTokens: YEUX_MAX_SORTIE,
      ...(input.usdToEur !== undefined ? { usdToEur: input.usdToEur } : {}),
      ...(input.signal ? { signal: input.signal } : {}),
    });
    const texte = r.text.trim().slice(0, 4000);
    // L'appel a eu lieu : il est compté, même si la réponse ne sert pas.
    if (r.stopReason === 'refusal') return { ok: false, raison: 'il a refusé cette demande', ledger: r.ledger };
    if (!texte) return { ok: false, raison: 'il n’a rien répondu', ledger: r.ledger };
    return { ok: true, texte, modele, appel: r.appel, ledger: r.ledger };
  } catch (error) {
    if (error instanceof RenfortCapError) return { ok: false, raison: 'le plafond du mois est atteint', ledger: input.ledger };
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, raison: message.replace(/\.$/, '').replace(/^Claude /, 'il ').slice(0, 240), ledger: input.ledger };
  }
}

function base64(octets: Uint8Array): string {
  let binaire = '';
  const pas = 0x8000;
  for (let i = 0; i < octets.length; i += pas) binaire += String.fromCharCode(...octets.subarray(i, i + pas));
  return btoa(binaire);
}

/** « Vu par Claude Sonnet 5.5 : la photo a été envoyée à Anthropic. Coût : 1 centime (ce mois-ci : 12 centimes sur 2,00 €). » */
export function mentionClaudeYeux(input: { modele: string; appel: RenfortCall; ledger: RenfortLedger; caps: RenfortCaps; now: number }): string {
  const d = depenseYeuxDuMois(input.ledger, input.now);
  const plafond = input.caps.parMois ?? YEUX_CAP_DEFAUT_EUR;
  return `_Vu par ${input.modele} : la photo a été envoyée à Anthropic. Coût : ${direEuros(input.appel.eur, false)} (ce mois-ci : ${direEuros(d.eur, false)} sur ${direEuros(plafond, false)}). Une photo peut tromper._`;
}

/**
 * La réponse de Claude, finie par du code : conseil d'agir retiré, rappel de sécurité pour une
 * question électrique, mention « vu par Claude » avec le coût (sauf à l'oral, où rien ne part).
 */
export function finirReponseClaudeYeux(input: { texte: string; question: string; mention: string; note?: string }): string {
  const propre = sansConseilDAgir(input.texte);
  const morceaux = [input.note ?? '', propre.texte].filter(Boolean);
  if ((questionElectrique(input.question) || questionDeSecurite(input.question)) && !propre.texte.includes(RAPPEL_SECURITE)) morceaux.push(RAPPEL_SECURITE);
  morceaux.push(input.mention);
  return morceaux.join('\n\n');
}
