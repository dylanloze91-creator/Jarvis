/**
 * Ce qui se dit à Jarvis sur VX, le logiciel de montage (`docs/specs/jarvis-et-vx.md`) : « VX est ouvert ? »,
 * « où en est mon montage ? », « dis à VX de raccourcir l'intro ». Lu par règles, avant tout modèle. Pur.
 *
 * Une demande ne part que si la phrase s'adresse à VX : « raccourcis l'intro » seul n'en est pas une.
 */
import { toPhrase, trimRequest, type Phrase } from '../pensebete/phrase.js';

export type VxOrder =
  | { kind: 'ouvert' }
  | { kind: 'etat' }
  /** `texte` : la demande telle qu'elle a été dite, sans « dis à VX de ». Vide : il n'a pas dit quoi. */
  | { kind: 'demande'; texte: string; /** « Demande à VX si… » : il attend une réponse, pas un changement. */ question?: true };

/** VX accepte 2 000 caractères dans sa discussion. */
export const VX_REQUEST_MAX = 2000;

/** « VX » comme la dictée l'écrit. */
const VX = '(?:v ?x|ve ?x|v ?ix|ve ?ixe?|v ?ixe|vee x)';
const NOW = '(?: (?:maintenant|en ce moment|la|actuellement|pour l instant))*';
const MONTAGE = `(?:(?:mon|le|ce|notre) montage(?: (?:video|automatique|auto|de la video))?(?: (?:dans|sur|de|avec) ${VX})?|l export(?: (?:du montage|de (?:mon|la) (?:montage|video)|(?:de|dans|sur) ${VX}))?|${VX})`;
const only = (body: string): RegExp => new RegExp(`^(?:${body})$`, 'u');

const OPEN = only(
  `(?:est ce que )?${VX} (?:il )?(?:est|tourne)(?: il| t il)?(?: (?:toujours|bien|deja|encore))*(?: (?:ouvert|ouverte|lance|demarre|allume|en marche|en route|ferme))?${NOW}`,
);
const STATE = only(
  [
    `(?:il |on |j )?(?:en est|en suis je|en sommes nous) (?:ou|a quoi) (?:avec |de |dans |sur )?${MONTAGE}`,
    `(?:(?:dis moi|me dire) )?ou (?:il |on |j )?en (?:est|es|et|ai|suis|sont)(?: on| il| je)? (?:avec |de |dans |sur )?${MONTAGE}`,
    `${MONTAGE} (?:il |on )?(?:en )?(?:est|es) (?:rendu )?(?:ou|a combien|a quel (?:stade|point))`,
    `${MONTAGE} (?:avance|avance t il|ca avance|ca donne quoi|progresse)(?: bien)?`,
    `(?:est ce que )?(?:ca|il) avance (?:avec |sur |dans )?${MONTAGE}`,
    `(?:qu est ce que|que|qu) (?:fait|fabrique) ${VX}|(?:qu est ce que )?${VX} (?:il )?(?:fait|fabrique)(?: quoi)?|${VX} (?:il )?en est ou`,
  ]
    .map((one) => `(?:${one})${NOW}`)
    .join('|'),
);
/** Une affirmation sans « ? » (« le montage est fini ») raconte, elle ne demande rien. */
const DONE = only(
  `(?:est ce que )?(?:${MONTAGE} (?:il )?(?:est|a)(?: il| t il)?(?: (?:deja|bientot|enfin|bien))*(?: (?:fini|finis|finit|termine|pret|exporte|fait))(?: (?:de (?:monter|travailler|bosser|exporter)|l export|l analyse|le montage))?)${NOW}`,
);
/** Le « dis » du début est parfois déjà retiré avec la politesse : « à VX de… ». */
const TO_VX = new RegExp(
  `^(?:(?:(?:re)?(?:dis|dit|di|dire|dises)|demandes?|demander|transmets|transmettre|transmettes) )?a ${VX}(?: ?:)?(?: (?:de|d|que|qu)(?= ))?(?: |$)`,
  'u',
);
/** « Demande à VX où il en est », « s'il a fini » : une question sur son état, que Jarvis lit lui-même. */
const HIS_STATE = only(
  `(?:ou (?:il |elle |ca )?en (?:est|es)(?: il)?(?: (?:avec |de )?(?:mon|le|ce) montage)?|(?:s il|si (?:le|mon) montage|si c) (?:a|est) (?:bientot |deja )?(?:fini|termine|pret)|ce qu il fait)${NOW}`,
);

const ASKS_VX = /^(?:s il|s ils|s elle|si|ce que|ce qu|quel|quelle|quels|quelles|combien|ou|pourquoi|comment|quand|est ce que)(?: |$)/u;

/** Tout ce qui suit « à VX de », tel quel : « merci » ou des guillemets à la fin font partie de la demande. */
function requestAfter(phrase: Phrase, end: number, asked: boolean): string {
  const last = phrase.map[end - 1];
  if (last === undefined) return '';
  const rest = phrase.original
    .slice(last + 1)
    .replace(/^[\s,;:.'’-]+/u, '')
    .replace(/[\s,]*(?:s['’ ]il (?:te|vous) pla[iî]t|stp|svp)[\s.!?]*$/iu, '')
    .replace(/[\s.]+$/u, '');
  // « Tu peux dire à VX de… ? » : le point d'interrogation est pour Jarvis.
  return asked ? rest.replace(/[\s?]+$/u, '') : rest;
}

/** « Mets du jazz » est pour Spotify ; « mets du flou », « mets une musique plus calme » peuvent être pour le montage. */
const PLAYS = /^(?:mets|met|joue|lance)(?: moi)? (?:(?:du|de la|de l|un peu de) )?(?:jazz|rock|rap|pop|metal|funk|soul|blues|reggae|techno|house|electro|classique|lofi|lo fi|disco|rnb|r n b|variete)$|\bspotify\b/u;

/**
 * « Dis à VX de raccourcir l'intro, puis mets du jazz » : la suite est pour Jarvis quand elle vient après
 * « puis » et qu'il la connaît (`known`). « … puis coupe à 12 s » reste une seule demande, pour VX.
 */
export function splitVx(text: string, known: (piece: string) => boolean): string[] | null {
  for (const link of text.matchAll(/[\s,.;]+(?:et\s+)?(?:puis|ensuite|apr[eè]s [cç]a)[\s,]+/giu)) {
    const rest = text.slice(link.index + link[0].length).trim();
    if (link.index > 0 && rest && (PLAYS.test(toPhrase(rest).plain) || known(rest))) return [text.slice(0, link.index).trim(), rest];
  }
  return null;
}

export function readVx(text: string): VxOrder | null {
  // Un long texte collé n'est pas un ordre dit en une phrase.
  if (text.length > VX_REQUEST_MAX + 200) return null;
  const phrase = toPhrase(text);
  const { text: said, offset, asked } = trimRequest(phrase);
  const asks = /\?\s*$/.test(text) || /^(?:.* )?est ce que /.test(phrase.plain);
  const to = TO_VX.exec(said);
  if (to) {
    const rest = said.slice(to[0].length);
    if (HIS_STATE.test(rest)) return { kind: 'etat' };
    const texte = rest.trim() ? requestAfter(phrase, offset + to[0].length, asked) : '';
    return { kind: 'demande', texte, ...(ASKS_VX.test(rest) ? { question: true as const } : {}) };
  }
  if (OPEN.test(said) && (asks || /ouvert|lance|demarre|allume|tourne|marche|route|ferme/.test(said))) return { kind: /ferme/.test(said) ? 'etat' : 'ouvert' };
  if (STATE.test(said) || (asks && DONE.test(said))) return { kind: 'etat' };
  return null;
}
