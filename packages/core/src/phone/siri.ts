import { z } from 'zod';
import { PHONE_MAX_TEXT } from './phone.js';
import { SIRI_DETAIL, shortSpeech } from '../speaker/shortSpeech.js';
import { speechTextForSpeaker } from '../speaker/speaker.js';

/**
 * Parler à Jarvis sans ouvrir la page : un raccourci de l'iPhone (« Dis Siri, Jarvis ») dicte une
 * phrase, l'envoie au PC et dit la réponse. Tout passe par le serveur du téléphone (Tailscale), sur
 * une seule route, avec une clé à part créée depuis un téléphone déjà relié.
 *
 * Ce fichier ne contient que les règles pures : phrases dites, lecture de la demande, choix de ce
 * qui est dit. Le serveur est dans `apps/desktop/src/main/phone/`.
 */

/** La seule route ouverte à une clé de raccourci. */
export const SIRI_PATH = '/api/siri';
/** Passé ce délai sans réponse, Siri dit que Jarvis travaille encore ; le tour continue sur le PC. */
export const SIRI_REPLY_DEADLINE_MS = 25_000;
/** Une discussion continue tant que les demandes s'enchaînent ; nouvelle après ce silence. */
export const SIRI_SESSION_IDLE_MS = 10 * 60_000;
/** Ce que Siri dit d'une traite, au plus (le reste se lit dans Jarvis). */
export const SIRI_MAX_SPEECH_CHARS = 900;
/** Préfixe du titre de la discussion dans l'historique du PC. */
export const SIRI_TITLE_PREFIX = 'Siri · ';

export const SIRI_STILL_WORKING = 'Je travaille encore dessus, la réponse sera dans Jarvis sur ton téléphone.';
export const SIRI_CONFIRMATION_REFUSAL = 'Pour ça, il me faut ton accord : ouvre Jarvis sur le téléphone ou le PC.';
export const SIRI_MISSION_PROPOSAL = 'Je peux lancer une mission pour ça : valide-la dans Jarvis, sur le PC ou le téléphone.';
export const SIRI_BUSY = 'Je travaille encore sur ta demande d’avant. Réessaie dans un instant.';
export const SIRI_NOTHING_HEARD = 'Je n’ai rien entendu. Tu peux répéter ?';
export const SIRI_TOO_LONG = 'C’est trop long pour moi d’un seul coup. Dis-le en plus court.';
export const SIRI_EMPTY_REPLY = 'Je n’ai pas de réponse à te donner.';
export const SIRI_FAILED = 'Je n’ai pas pu répondre. Réessaie dans un instant.';
export const SIRI_BAD_KEY = 'La clé du raccourci n’est plus valable. Crée-en une nouvelle dans Jarvis, sur ton téléphone.';
export const SIRI_LATE_READY = 'La réponse à ta demande est prête.';
export const SIRI_LATE_FAILED = 'Je n’ai pas pu répondre à ta demande.';

/** Ce que la page du téléphone demande pour sa clé de raccourci. */
export const phoneShortcutRequestSchema = z.object({ action: z.enum(['create', 'remove', 'seen']) });

/**
 * Ce que le raccourci reçoit. `continuer` est un mot (« oui » ou « non ») et pas un booléen : dans
 * l'app Raccourcis, une condition « Si … est oui » se règle sans piège.
 */
export interface SiriAnswer {
  dire: string;
  continuer: 'oui' | 'non';
  /** Présent quand Jarvis n'a pas fini à temps : la réponse arrivera dans la discussion. */
  enCours?: true;
}

export type SiriRequest = { ok: true; text: string } | { ok: false; status: 400 | 413; dire: string };

/** La phrase dictée : clé `texte` (ou `text`) du corps JSON. */
export function siriRequestText(body: unknown): SiriRequest {
  const data = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const raw = typeof data.texte === 'string' ? data.texte : typeof data.text === 'string' ? data.text : '';
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, status: 400, dire: SIRI_NOTHING_HEARD };
  if (text.length > PHONE_MAX_TEXT) return { ok: false, status: 413, dire: SIRI_TOO_LONG };
  return { ok: true, text };
}

/** Texte pour l'oreille : sans code, sans sources, sans Markdown, borné. */
export function siriSpeech(text: string): string {
  return speechTextForSpeaker(text, SIRI_MAX_SPEECH_CHARS);
}

/** Jarvis pose une question : le raccourci peut réécouter tout de suite. */
export function siriContinues(said: string): boolean {
  return /\?\s*$/.test(said.trim());
}

export interface SiriOutcome {
  /** Texte de la réponse (chemins du PC déjà retirés). */
  reply: string;
  /** Une carte de confirmation est arrivée : refusée d'office. */
  refused: boolean;
  /** Une mission a été proposée : jamais lancée d'ici. */
  missionProposal: boolean;
  /** Réponse déjà faite pour l'oral (une règle, la fin d'un plan, « dis-m'en plus ») : dite en entier. */
  whole?: boolean;
  /** Erreur du tour, en français, ou `null`. */
  error: string | null;
}

/** Ce que Siri dit à la fin d'un tour. */
export function siriAnswer(outcome: SiriOutcome): SiriAnswer {
  // Après une carte refusée, le texte du modèle (« tu as refusé… ») ne s'adresse pas à celui qui parle.
  if (outcome.refused) return { dire: SIRI_CONFIRMATION_REFUSAL, continuer: 'non' };
  // Une ou deux phrases ; le reste se lit dans Jarvis, ou se demande (« dis-m'en plus »).
  const said = siriSpeech(outcome.whole ? outcome.reply : shortSpeech(outcome.reply, SIRI_DETAIL));
  if (outcome.missionProposal) return { dire: SIRI_MISSION_PROPOSAL, continuer: 'non' };
  if (said) return { dire: said, continuer: siriContinues(said) ? 'oui' : 'non' };
  if (outcome.error) {
    const reason = siriSpeech(outcome.error);
    return { dire: reason && reason.length <= 240 ? reason : SIRI_FAILED, continuer: 'non' };
  }
  return { dire: SIRI_EMPTY_REPLY, continuer: 'non' };
}

/** Adresse à recopier dans le raccourci, à partir de l'adresse de la page. */
export function siriEndpoint(origin: string): string {
  return `${origin.replace(/\/+$/, '')}${SIRI_PATH}`;
}
