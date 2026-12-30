/**
 * Repérer un raté de Jarvis (carte 11b) : « non, c'est faux », « t'as rien compris », « c'est pas ce que j'ai demandé ».
 * Par règles, sans modèle et sans question. Pur.
 *
 * La phrase doit dire que Jarvis s'est trompé. « Non, en jaune », « plutôt à 19 heures » ou « finalement non » sont des
 * retouches ou un changement d'avis : jamais un raté. Dans le doute, rien n'est noté.
 */
import { contentTokens } from '../learning/continuous.js';
import { plainOf } from '../pensebete/phrase.js';
import type { ChatMessage } from '../types.js';

/** Au-delà, « c'est faux » ne parle plus de la dernière réponse. */
export const RATE_MAX_MS = 10 * 60_000;
const DIT_MAX = 500;
const REPONSE_MAX = 1_500;

export type GenreRate = 'faux' | 'compris' | 'fait';
export const NOM_DU_GENRE: Record<GenreRate, string> = { faux: 'réponse fausse', compris: 'demande mal comprise', fait: 'rien ne s’est passé' };

export interface EchangeRate {
  demande: string;
  reponse: string;
  outils: { nom: string; ok: boolean }[];
  /** La réponse finissait par une question. */
  question: boolean;
}

const AVANT = '(?:(?:mais|non|nan|euh|ah|oh|bah|ben|bon|jarvis|franchement|pff|et|la|attends|si) )*';
const TRES = '(?:(?:complet|total|absolu)ement |tout |carrement |encore |toujours |vraiment )?';
const LOIN = '(?: (?:du tout|jarvis|la|encore|non plus|une fois de plus))*';
const seul = (corps: string): RegExp => new RegExp(`^${AVANT}(?:${corps})${LOIN}$`, 'u');
const FORMES: readonly { genre: GenreRate; forme: RegExp; /** Peut aussi répondre à une question de Jarvis. */ reponse?: true; /** Seulement si un outil a servi. */ outil?: true }[] = [
  { genre: 'faux', reponse: true, forme: seul(`(?:(?:ca )?(?:c est|c etait) )?${TRES}(?:faux|pas (?:du tout )?(?:vrai|juste|correct|exact))|c est ${TRES}n importe quoi|n importe quoi|c est (?:pas|jamais) (?:la bonne|le bon) (?:reponse|ville|date|heure|personne|chiffre|prix|nom|resultat|annee)|mauvaise reponse|(?:ta|la|cette) reponse est (?:fausse|mauvaise)`) },
  { genre: 'faux', forme: seul(`tu (?:te|t es|t) (?:encore )?(?:trompes?|trompe|plantes?|plante)|(?:tu dis|tu racontes|tu me dis) (?:encore )?(?:n importe quoi|des betises)|tu inventes?|t(?:u)? (?:as|a) (?:tout )?invente`) },
  { genre: 'compris', reponse: true, forme: seul(`(?:c est|c etait) ${TRES}(?:pas|jamais) (?:du tout )?ca|pas (?:du tout )?ca`) },
  { genre: 'compris', forme: seul(`t(?:u)? (?:n )?(?:as|a) ${TRES}(?:rien|mal|pas) (?:bien |tout )?(?:compris?|entendu|ecoute)(?: (?:a |de )?(?:ma (?:demande|question)|ce que .{3,60}))?|tu (?:ne )?(?:comprends|m ecoutes|ecoutes) (?:rien|pas)|t(?:u)? es (?:completement |totalement )?a cote(?: de la plaque)?|(?:mais )?rien a voir|ca (?:n )?a rien a voir`) },
  { genre: 'compris', forme: seul('(?:(?:c est|c etait) )?(?:pas|jamais) (?:du tout )?ce que (?:j ai|je t ai|j avais|je t avais|je) (?:dit|demande|demandais|voulais|t ai demande|veux)|j ai (?:pas|jamais) (?:dit|demande) ca|je (?:ne )?t ai (?:pas|jamais|rien) demande(?: ca)?|c est (?:pas|jamais) (?:la bonne|le bon) (?:chanson|musique|morceau|playlist|application|appli|fichier|dossier|piece|lampe|liste|site|artiste)') },
  { genre: 'fait', forme: seul(`t(?:u)? (?:n )?(?:as|a) ${TRES}(?:rien|pas) fait(?: ce que .{3,60})?|(?:il (?:ne )?s est|ca (?:n )?a|rien (?:ne )?s est) (?:rien |pas )?(?:passe|fait)|ca (?:n )?a rien (?:fait|change)`) },
  { genre: 'fait', outil: true, forme: seul('ca (?:ne )?(?:marche|fonctionne) (?:toujours )?pas|ca (?:n )?a pas (?:marche|fonctionne)') },
];
/** « Non, j'ai dit Lyon », « mais je t'ai demandé la météo » : il redit ce qu'il voulait. Pas « je voulais dire », son erreur à lui. */
const REDIT = /^(?:(?:mais|non|nan|jarvis|bah|ben|euh) )+(?:j(?:e)? (?:t )?(?:ai|avais) (?:dit|demande)|je (?:te )?(?:parlais|parle|demandais) (?:de |du |des |d )?)(?! (?:a|que|qu|pas|rien|jamais|oui|non|merci)(?: |$))(.+)$/;
/** Sans ponctuation, la suite d'une critique commence souvent ainsi. */
const SUITE = /\s+(?=(?:c['’ ]est|c['’ ]était|je|j['’ ]ai|il|elle|la bonne|le bon|mets|cherche|ouvre)\s)/iu;

export interface RateLu {
  genre: GenreRate;
  /** Ce qu'il voulait, s'il le dit tout de suite, avec ses mots. */
  voulu: string | null;
}

export function lireRate(text: string, avant: Pick<EchangeRate, 'outils' | 'question'>): RateLu | null {
  if (!text.trim() || text.length > DIT_MAX || /\?\s*$/.test(text) || text.trimStart().startsWith('/')) return null;
  const redit = REDIT.exec(plainOf(text));
  // Après une question de Jarvis, « non, j'ai dit Lyon » y répond.
  if (redit && !avant.question) return { genre: 'compris', voulu: propre(text) };
  const morceaux = text.split(/[,.;:!…–—]+/).map((one) => one.trim()).filter(Boolean);
  // « Non. Mais. C'est faux » : les mots d'avant ne portent rien.
  while (morceaux.length > 1 && new RegExp(`^${AVANT}$`).test(`${plainOf(morceaux[0]!)} `)) morceaux.shift();
  const [debut, ...reste] = morceaux;
  if (!debut) return null;
  const essayer = (critique: string, suite: string): RateLu | null => {
    const dit = plainOf(critique);
    const trouve = FORMES.find((one) => one.forme.test(dit) && !(avant.question && one.reponse) && !(one.outil && !avant.outils.length));
    return trouve ? { genre: trouve.genre, voulu: propre(suite) } : null;
  };
  const net = essayer(debut, reste.join(', '));
  if (net) return net;
  // Dictée sans ponctuation : « non c'est faux c'est Canberra ».
  for (const coupe of [...debut.matchAll(new RegExp(SUITE.source, 'giu'))].reverse()) {
    const lu = essayer(debut.slice(0, coupe.index), [debut.slice(coupe.index).trim(), ...reste].join(', '));
    if (lu?.voulu) return lu;
  }
  return null;
}

const propre = (text: string): string | null => {
  const net = text.replace(/\s+/g, ' ').trim().slice(0, DIT_MAX);
  // « … t'es nul » ou « réessaie » ne disent pas ce qu'il voulait.
  return contentTokens(net).length && !/^(?:reessaie|recommence|essaie encore|refais|t es nul|tu es nul|laisse tomber|merci)/.test(plainOf(net)) ? net : null;
};

/** La phrase d'après dit-elle ce qu'il voulait ? Elle redit la demande autrement, ou commence par « je voulais ». */
export function redemande(text: string, demande: string): boolean {
  if (!text.trim() || text.length > DIT_MAX) return false;
  if (/^(?:(?:non|mais|bon|jarvis) )*(?:je (?:voulais|te demandais|parlais)|ce que je (?:voulais|veux)|j ai dit)(?: |$)/.test(plainOf(text))) return true;
  const mots = new Set(contentTokens(demande));
  return contentTokens(text).some((mot) => mots.has(mot));
}

/**
 * L'échange dont il se plaint. `null` : trop vieux, sans réponse, ou privé (presse-papiers, VX, Imager direct, photo) : un tour
 * privé n'entre jamais au journal. `messageId` : cette réponse-là (le bouton), sinon la dernière.
 */
export function echangeRate(messages: readonly ChatMessage[], now: number, messageId?: string): EchangeRate | null {
  const fin = messageId ? messages.findIndex((one) => one.id === messageId) : messages.length - 1;
  if (fin < 0) return null;
  let debut = fin;
  while (debut >= 0 && !(messages[debut]!.role === 'user' && !messages[debut]!.step)) debut -= 1;
  if (debut < 0) return null;
  const suite = messages.findIndex((one, index) => index > debut && one.role === 'user' && !one.step);
  const tour = messages.slice(debut, suite < 0 ? undefined : suite);
  if (tour.some((one) => one.private || one.direct || one.yeux)) return null;
  const reponses = tour.filter((one) => one.role === 'assistant' && !one.news && one.content.trim());
  const reponse = reponses.map((one) => one.content.trim()).join('\n');
  if (!reponse || (!messageId && now - reponses.at(-1)!.createdAt > RATE_MAX_MS)) return null;
  return {
    demande: tour[0]!.content.trim().slice(0, DIT_MAX),
    reponse: reponse.slice(0, REPONSE_MAX),
    outils: tour.filter((one) => one.role === 'tool' && one.toolName).map((one) => ({ nom: one.toolName!, ok: one.toolStatus === 'ok' })).slice(0, 12),
    question: /\?\s*$/.test(reponse),
  };
}
