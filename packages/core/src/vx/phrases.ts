/**
 * Ce qui se dit à Jarvis sur VX, le logiciel de montage (`docs/specs/jarvis-et-vx.md`) : « VX est ouvert ? »,
 * « où en est mon montage ? », « dis à VX de raccourcir l'intro ». Lu par règles, avant tout modèle. Pur.
 *
 * Une demande ne part que si la phrase s'adresse à VX : « raccourcis l'intro » seul n'en est pas une.
 */
import { originalSlice, toPhrase, trimRequest } from '../pensebete/phrase.js';

export type VxOrder =
  | { kind: 'ouvert' }
  | { kind: 'etat' }
  /** `texte` : la demande telle qu'elle a été dite, sans « dis à VX de ». Vide : il n'a pas dit quoi. */
  | { kind: 'demande'; texte: string };

/** VX accepte 2 000 caractères dans sa discussion. */
export const VX_REQUEST_MAX = 2000;

/** « VX » comme la dictée l'écrit. */
const VX = '(?:v ?x|ve ?x|v ?ix|ve ?ixe?|v ?ixe|vee x)';
const NOW = '(?: (?:maintenant|en ce moment|la|actuellement|pour l instant))*';
const MONTAGE = `(?:(?:mon|le|ce|notre) montage(?: (?:video|automatique|auto|de la video))?(?: (?:dans|sur|de|avec) ${VX})?|l export(?: (?:du montage|de (?:mon|la) (?:montage|video)|(?:de|dans|sur) ${VX}))|${VX})`;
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

export function readVx(text: string): VxOrder | null {
  // Un long texte collé n'est pas un ordre dit en une phrase.
  if (text.length > VX_REQUEST_MAX + 200) return null;
  const phrase = toPhrase(text);
  const { text: said, offset } = trimRequest(phrase);
  const asks = /\?\s*$/.test(text) || /^(?:.* )?est ce que /.test(phrase.plain);
  const to = TO_VX.exec(said);
  if (to) {
    const rest = said.slice(to[0].length);
    if (HIS_STATE.test(rest)) return { kind: 'etat' };
    return { kind: 'demande', texte: rest.trim() ? originalSlice(phrase, offset + to[0].length, offset + said.length) : '' };
  }
  if (OPEN.test(said) && (asks || /ouvert|lance|demarre|allume|tourne|marche|route|ferme/.test(said))) return { kind: 'ouvert' };
  if (STATE.test(said) || (asks && DONE.test(said))) return { kind: 'etat' };
  return null;
}
