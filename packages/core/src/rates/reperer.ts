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
  /** La réponse finissait par une question (« Autre chose ? » n'en est pas une). */
  question: boolean;
  /** Il n'a fait que poser cette question : « non, c'est faux » y répond. */
  questionSeule?: true;
  /** Il s'était déjà plaint de cette réponse : le même raté, pas un autre. */
  redite?: true;
}

const AVANT = '(?:(?:mais|non|nan|euh|ah|oh|bah|ben|bon|jarvis|franchement|pff|et|la|attends|si) )*';
const TRES = '(?:(?:complet|total|absolu)ement |tout |carrement |encore |toujours |vraiment )?';
const CEST = '(?:c|(?:ca )?c est|c etait)';
const LOIN = '(?: (?:du tout|ca|jarvis|la|encore|non plus|une fois de plus))*';
const seul = (corps: string): RegExp => new RegExp(`^${AVANT}(?:${corps})${LOIN}$`, 'u');
const FORMES: readonly { genre: GenreRate; forme: RegExp; /** Peut aussi répondre à une question de Jarvis. */ reponse?: true; /** Seulement si un outil a servi. */ outil?: true; /** Suivi d'autre chose, ce n'est plus une critique. */ seule?: true }[] = [
  { genre: 'faux', reponse: true, forme: seul(`(?:${CEST} )?${TRES}(?:archi ?)?(?:faux|pas (?:du tout )?exact)|${CEST} pas bon|${CEST} (?:tout )?(?:l inverse|le contraire)|(?:${CEST} (?:une )?|tu (?:as|a) fait une |t as fait une )?erreur|c est ${TRES}n importe quoi|n importe quoi|c est (?:pas|jamais) (?:la bonne|le bon) (?:reponse|ville|date|heure|personne|chiffre|prix|nom|resultat|annee)|mauvaise reponse|(?:ta|la|cette) reponse est (?:fausse|mauvaise)`) },
  { genre: 'faux', forme: seul(`tu (?:te|t es|t) (?:encore )?(?:trompes?|plantes?|goures?)(?: completement| totalement)?|t(?:u)? (?:as|a) (?:tout )?(?:faux|tort)|(?:tu dis|tu racontes|tu me dis) (?:encore )?(?:n importe quoi|des betises)|tu inventes?|t(?:u)? (?:as|a) (?:tout )?invente`) },
  { genre: 'compris', reponse: true, forme: seul(`(?:${CEST} )?${TRES}(?:pas|jamais) (?:du tout )?ca(?: que (?:je|j|t) .{3,40})?|${CEST} ${TRES}pas (?:le bon|la bonne)`) },
  { genre: 'compris', forme: seul(`t(?:u)? (?:n )?(?:as|a) ${TRES}(?:rien|mal|pas) (?:bien |tout )?(?:compris?|entendu|ecoute)(?: (?:a |de )?(?:ma (?:demande|question)|ce que .{3,60}))?|t(?:u)? (?:ne |n )?(?:comprends|m ecoutes|ecoutes) (?:vraiment )?(?:rien|pas)(?: ce que .{3,60})?|tu m (?:as |a )(?:pas|mal|rien) (?:bien )?(?:compris|entendu|ecoute)|t(?:u)? (?:as|a) (?:tout )?compris de travers|${CEST} (?:pas|jamais) comme ca|${CEST} (?:encore )?(?:rate|loupe)|(?:t(?:u)? es )?(?:completement |totalement )?a cote de la plaque|t(?:u)? es (?:completement |totalement )?a cote`) },
  { genre: 'compris', seule: true, forme: seul('rien a voir|ca (?:n )?a rien a voir') },
  // « C'est pas vrai ! » seul est une surprise ; « non, c'est pas vrai » contredit.
  { genre: 'faux', reponse: true, seule: true, forme: /^(?:mais )?(?:non|nan) (?:mais )?(?:c est )?pas (?:du tout )?(?:vrai|juste|correct)(?: du tout| jarvis)*$/ },
  { genre: 'compris', forme: seul(`(?:${CEST} )?${TRES}(?:pas|jamais) (?:du tout )?ce que (?:j ai|je t ai|j avais|je t avais|je) (?:dit|demande|demandais|voulais|cherchais|cherche|t ai demande|veux)|j ai (?:pas|jamais) (?:dit|demande) ca|je (?:ne )?t ai (?:pas|jamais|rien) demande(?: ca)?|c est (?:pas|jamais) (?:la bonne|le bon) (?:chanson|musique|morceau|playlist|application|appli|fichier|dossier|piece|lampe|liste|site|artiste)`) },
  { genre: 'fait', forme: seul(`t(?:u)? (?:n )?(?:as|a) ${TRES}(?:rien|pas) (?:fait|lance|ouvert|mis|envoye|ajoute|trouve|change)(?: ce que .{3,60})?|(?:il (?:ne )?s est|ca (?:n )?a|rien (?:ne )?s est) (?:rien |pas )?(?:passe|fait)|ca (?:n )?a rien (?:fait|change|donne|lance|ouvert)`) },
  { genre: 'fait', outil: true, forme: seul('ca (?:ne )?(?:marche|fonctionne) (?:toujours )?pas|ca (?:n )?a pas (?:marche|fonctionne)') },
];
/** « Non, j'ai dit Lyon », « mais je t'ai demandé la météo » : il redit ce qu'il voulait. Pas « je voulais dire », son erreur à lui. */
const REDIT = /^(?:(?:mais|non|nan|jarvis|bah|ben|euh) )+(?:j(?:e)? (?:t )?(?:ai|avais) (?:dit|demande)|je (?:te )?(?:parlais|parle|demandais) (?:de |du |des |d )?)(?! (?:a|que|qu|pas|rien|jamais|oui|non|merci)(?: |$))(.+)$/;
/** « Mais j'ai dit la vérité », « j'ai dit la même chose à mon frère » : il raconte. */
const RACONTE = /^(?:la (?:verite|meme chose)|bonjour|au revoir)(?: |$)| a (?:mon|ma|mes|son|sa|ses|lui|elle|eux|tout le monde)(?: |$)/;
/** « Pas ça, l'autre » est une retouche ; « c'est faux, ce qu'il raconte » parle de quelqu'un. */
const AUTRE_SUJET = /^(?:(?:plutot )?(?:l autre|(?:la|le) (?:suivante?|precedente?|premiere?|derniere?)|celle? la|celui la)$|ce qu (?:il|elle|ils|elles|on) |m a dit |a dit )/;
/** Sans ponctuation, la suite d'une critique commence souvent ainsi. */
const SUITE = /\s+(?=(?:c['’ ]est|c['’ ]était|je|j['’ ]ai|il|elle|la bonne|le bon|mets|cherche|ouvre)\s)/iu;

export interface RateLu {
  genre: GenreRate;
  /** Ce qu'il voulait, s'il le dit tout de suite, avec ses mots. */
  voulu: string | null;
}

export function lireRate(text: string, avant: Pick<EchangeRate, 'outils' | 'question' | 'questionSeule'>): RateLu | null {
  if (!text.trim() || text.length > DIT_MAX || /\?\s*$/.test(text) || text.trimStart().startsWith('/')) return null;
  const redit = REDIT.exec(plainOf(text));
  // Après une question de Jarvis, « non, j'ai dit Lyon » y répond.
  if (redit && !avant.question && !RACONTE.test(redit[1]!.trim())) return { genre: 'compris', voulu: propre(text) };
  const morceaux = text.split(/[,.;:!…–—]+/).map((one) => one.trim()).filter(Boolean);
  // « Non. Mais. C'est faux » : les mots d'avant ne portent rien.
  const nie = /^(?:mais )?(?:non|nan)$/.test(plainOf(morceaux[0] ?? ''));
  while (morceaux.length > 1 && new RegExp(`^${AVANT}$`).test(`${plainOf(morceaux[0]!)} `)) morceaux.shift();
  const [debut, ...reste] = morceaux;
  if (!debut) return null;
  const essayer = (critique: string, suite: string): RateLu | null => {
    const dit = plainOf(critique);
    const avecNon = nie && !/^(?:mais )?(?:non|nan) /.test(dit) ? `non ${dit}` : dit;
    const trouve = FORMES.find((one) => (one.forme.test(dit) || one.forme.test(avecNon)) && !(one.seule && suite.trim()) && !AUTRE_SUJET.test(plainOf(suite)) && !(one.reponse && (one.genre === 'faux' ? avant.questionSeule : avant.question)) && !(one.outil && !avant.outils.length));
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
  // « Arrête la musique », « supprime le minuteur, merci » : un autre ordre sur la même chose.
  if (DEFAIT.test(plainOf(text)) && !DEFAIT.test(plainOf(demande))) return false;
  const [siens, dits] = [new Set(contentTokens(demande)), new Set(contentTokens(text))];
  const communs = [...dits].filter((mot) => siens.has(mot));
  // Le verbe seul ne suffit pas : « mets un minuteur » ne redit pas « mets de la musique ».
  const [verbe] = siens;
  return communs.length > Math.min(siens.size, dits.size) / 2 && (siens.size === 1 || communs.some((mot) => mot !== verbe));
}
const DEFAIT = /^(?:(?:non|mais|bon|jarvis|ok|allez) )*(?:arrete|stop|supprime|annule|coupe|enleve|efface|pause|mets (?:en |sur )?pause|merci|laisse|baisse|monte|remets|eteins|ferme)(?: |$)/;

/** « Voilà. Autre chose ? » : une politesse, pas une question à laquelle « c'est faux » répondrait. */
const POLITESSE = /(?:^|[.!\n])\s*(?:(?:est-ce que )?(?:tu as |as-tu |tu veux |veux-tu )?(?:besoin d['’])?autre chose|(?:je peux )?(?:t['’ ])?aider? à? ?autre chose|(?:tu )?(?:veux|voudrais)(?:-tu)? (?:savoir |que je fasse )?autre chose)[^.!?\n]{0,30}\?\s*$/iu;

/** Privé (presse-papiers, VX, Imager direct, photo) : jamais au journal. */
const prive = (tour: readonly ChatMessage[]): boolean => tour.some((one) => one.private || one.direct || one.yeux);
const ouvreTour = (one: ChatMessage): boolean => one.role === 'user' && !one.step;

/** Le tour où il vient de dire cette phrase peut-il entrer au journal ? Introuvable ou privé : non. */
export function tourPublic(messages: readonly ChatMessage[], dit: string): boolean {
  const debut = messages.findLastIndex((one) => ouvreTour(one) && one.content.trim() === dit.trim());
  if (debut < 0) return false;
  const suite = messages.findIndex((one, index) => index > debut && ouvreTour(one));
  return !prive(messages.slice(debut, suite < 0 ? undefined : suite));
}

/**
 * L'échange dont il se plaint. `null` : trop vieux, sans réponse, ou privé. `messageId` : cette réponse-là (le bouton), sinon
 * la dernière. Se plaindre de la réponse à une plainte vise la première demande : une erreur, un raté.
 */
export function echangeRate(messages: readonly ChatMessage[], now: number, messageId?: string): EchangeRate | null {
  const fin = messageId ? messages.findIndex((one) => one.id === messageId) : messages.length - 1;
  if (fin < 0) return null;
  const debuts = messages.flatMap((one, index) => (ouvreTour(one) ? [index] : []));
  const ici = debuts.findLastIndex((debut) => debut <= fin);
  if (ici < 0) return null;
  const lire = (rang: number): (EchangeRate & { at: number }) | null => {
    const tour = messages.slice(debuts[rang], debuts[rang + 1]);
    const reponses = tour.filter((one) => one.role === 'assistant' && !one.news && one.content.trim());
    if (prive(tour) || !reponses.length) return null;
    const reponse = reponses.map((one) => one.content.trim()).join('\n');
    return {
      demande: tour[0]!.content.trim().slice(0, DIT_MAX),
      reponse: reponse.slice(0, REPONSE_MAX),
      outils: tour.filter((one) => one.role === 'tool' && one.toolName).map((one) => ({ nom: one.toolName!, ok: one.toolStatus === 'ok' })).slice(0, 12),
      question: /\?\s*$/.test(reponse) && !POLITESSE.test(reponse),
      ...(/^[^.!\n]*\?\s*$/.test(reponse) ? { questionSeule: true as const } : {}),
      at: reponses.at(-1)!.createdAt,
    };
  };
  let vise = lire(ici);
  if (!vise || (!messageId && now - vise.at > RATE_MAX_MS)) return null;
  let redite = false;
  for (let rang = ici - 1; rang >= 0; rang -= 1) {
    const avant = lire(rang);
    const plainte = avant && lireRate(vise.demande, avant);
    // « C'est pas ça, mets la météo de Lyon » : une demande neuve, dont la réponse peut rater à son tour.
    if (!plainte || (plainte.voulu && !/^(?:c est|c etait|je |j ai|j avais|non|mais) ?/.test(plainOf(plainte.voulu)) && !redemande(plainte.voulu, avant.demande))) break;
    [vise, redite] = [avant, true];
  }
  const { at: _at, ...echange } = vise;
  return redite ? { ...echange, redite: true } : echange;
}
