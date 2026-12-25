/**
 * Les demandes évidentes sur les lumières du bureau (outils manquants, lot 4, 25 décembre 2026). Pur,
 * par règles, sans modèle. Sert à l'ordre direct (`directOrders.ts`), au choix de l'équipe
 * (`orchestra.ts`), aux suites (`suites.ts`) et aux outils (`tools/equipes/maison.ts`).
 *
 * « Les lumières du bureau », « la lumière », « les leds » : toutes les lampes reliées, ensemble. Jarvis
 * ne demande jamais laquelle. La lampe d'une autre pièce n'est jamais remplacée par celles du bureau
 * (`pasRelie.ts`). Phrases pour et contre dans `demande.test.ts`.
 */
import { A_BIT, amount, BY, DOWN, readSaid, SET, TO, UP, whole, type Said } from '../agent/said.js';
import { foldRequest } from '../agent/teamIntents.js';
import { COLOR_SAID, LIGHT_LOWEST, readLightColor, type LightAction } from './lumieres.js';

export const LIGHT_SET_TOOL = 'lumieres_regler';
export const LIGHT_STATE_TOOL = 'lumieres_etat';

export interface LightAsk {
  tool: string;
  arguments: { action?: LightAction; valeur?: number; couleur?: string };
}

/** « la lumière », « les leds », « le ruban led », et ce que la dictée écrit : « lumiaire », « lèdes ». */
export const LIGHT_WORD =
  '(?:lumi?(?:ere|er|aire|erre)s?|humieres?|lampes?|leds?|ledes?|laides?|eclairages?|neons?|(?:rubans?|bandes?|bandeaux?)(?: (?:a |de )?(?:leds?|lumineu(?:x|ses?)))?)(?= |$)';
const ARTICLE = '(?:(?:toutes? |tout )?(?:la |les |l |le |mes |ma |mon |ces |cette |nos |une |un |des |de la |de l )(?:deux |petites? |grandes? )?)';
/** « du bureau », « sur mon bureau », « du setup ». */
export const DESK = '(?: (?:du|au|de mon|de ton|a mon|dans le|dans mon|sur le|sur mon|pour le|cote|derriere le|autour du|sous le) (?:bureau|bureaux|buro|burau|bureo|setup))';
const HOME = '(?: (?:partout|de (?:la|ma) maison|dans (?:la|ma) maison|de l appart(?:ement)?|dans l appart(?:ement)?|chez moi))';
const LIGHT = `(${ARTICLE})?${LIGHT_WORD}`;
const LEVEL_OF = '(?:(?:la |l )?(?:luminosite|intensite|puissance) (?:de |du |des |d )?)?';

const ON = 'allume[rsz]?|alume[rsz]?|allumes?|alum|rallume[rsz]?|ralume[rsz]?';
const OFF = 'eteins?|eteint|eteind|eteindre|etteins?|etteint|et teins?|et teint|etaind?s?|etains?|ferme[rz]?|coupe[rz]?|coupes';
/** « mé lé led en rouge » : « me », tel que la dictée l'écrit parfois. */
const PUT = `${SET}|remets?|remettre|me`;
const MORE = '(?:un (?:tout )?(?:petit )?peu |beaucoup |legerement |bien |encore |encore un peu )?';
const ADVERB = `(?: (?:${A_BIT}|legerement|encore(?: ${A_BIT})?|beaucoup|doucement))?`;
const LOWEST = '(?: (?:au (?:minimum|mini|min|plus bas)|tout bas|a la limite|tres bas))';

const OFF_ORDER = whole(`(?:${OFF})(?: moi)?(?: (?:tout|toutes))? ${LIGHT}(.*)`);
const ON_ORDER = whole(`(?:${ON})(?: moi)? ${LIGHT}(.*)`);
const PUT_ORDER = whole(`(?:${PUT})(?: moi)? ${LEVEL_OF}${LIGHT}(.*)`);
const STEP_ORDER = whole(`(${UP}|${DOWN})(?: moi)?${ADVERB} ${LEVEL_OF}${LIGHT}(.*)`);
const DESK_ONLY_STEP = whole(`(${UP}|${DOWN})(?: moi)?${ADVERB} (?:la |l )?(?:luminosite|intensite|lumiere)(?: (?:du|de mon) (?:bureau|buro))(.*)`);
/** « Allume le bureau », « éteins tout au bureau » : la pièce, donc ses lumières. */
const DESK_ON = whole(`(?:${ON})(?: moi)? (?:tout )?(?:le |mon |au |dans le )bur(?:eau|o)`);
const DESK_OFF = whole('(?:eteins?|eteint|eteind|eteindre|etteins?|et teins?|etaind?s?|etains?)(?: moi)? (?:tout |toute? )?(?:(?:le|mon|au|dans le|dans mon|sur le|du) )bur(?:eau|o)');
const DIM = whole(`(?:tamise[rsz]?|tamis)(?: moi)?(?: un peu)? ${LIGHT}(.*)`);
const RECOLOR = whole(`(?:change|changer|modifie|colore|colorer|passe|mets|met) (?:moi )?(?:la )?(?:couleur )?(?:de |des |du |d )?${LIGHT}(.*)`);
/** « Les leds en bleu », « la lumière du bureau à 40 % » : sans verbe, il faut dire quoi. */
const NO_VERB = whole(`${LIGHT}(.*)`);
/** « Plus de lumière au bureau », « un peu moins de lumière ». */
const MORE_LIGHT = whole(`(?:(?:mets|met|donne|il me faut|je veux|je voudrais)(?: moi)? )?${MORE}(plus|moins) de (?:lumi?eres?|lumiaires?|luminosite)(?:${DESK})?`);

/** Ce qui suit la lumière : la pièce, la couleur, l'intensité. `null` : un mot n'est pas compris. */
interface Tail {
  desk: boolean;
  valeur?: number;
  /** Le nom de la couleur, tel que `readLightColor` le relit. */
  couleur?: string;
  way?: 'monter' | 'baisser';
  soft?: boolean;
  /** « de 10 » : un écart, pas un niveau. */
  by?: number;
}

const STARTS = (pattern: string): RegExp => new RegExp(`^(?:${pattern})(?= |$)`, 'u');
const T_DESK = STARTS(DESK);
const T_HOME = STARTS(HOME);
const T_TO = STARTS(TO);
const T_BY = STARTS(BY);
const T_LOW = STARTS(LOWEST);
const T_COLOR = STARTS(` (?:(?:de|dans) (?:la )?couleur |en couleur |en lumiere |en |au |a la couleur |sur )?(?:un |une |le |du )?(${COLOR_SAID})`);
const T_SOFT = STARTS(' (?:en )?(?:lumiere |mode |ambiance )?(?:douces?|tamisee?s?|d ambiance|ambiance|cosy|cocooning)');
const T_WAY = STARTS(` ${MORE}(?:(plus|moins) (forte?s?|haute?s?|intenses?|lumineu(?:x|ses?)|vives?|claires?|brillantes?|basses?|bas|sombres?|douces?|faibles?))`);
const T_ONLY_BIT = STARTS(` (?:${A_BIT}|encore(?: ${A_BIT})?|legerement|beaucoup|doucement)`);
const T_FILLER = STARTS(' (?:et|puis|avec|stp|toutes?|tous|les deux|ensemble)');
const LESS_LIGHT = /^(?:basses?|bas|sombres?|douces?|faibles?)$/u;

function readTail(words: string): Tail | null {
  const tail: Tail = { desk: false };
  let rest = words;
  const eat = (pattern: RegExp): RegExpExecArray | null => {
    const found = pattern.exec(rest);
    if (found) rest = rest.slice(found[0].length);
    return found;
  };
  for (let turn = 0; rest && turn < 6; turn += 1) {
    if (eat(T_DESK)) tail.desk = true;
    else if (eat(T_HOME)) continue;
    else if (T_WAY.test(rest)) {
      const [, more, what = ''] = eat(T_WAY)!;
      tail.way = (more === 'plus') === !LESS_LIGHT.test(what) ? 'monter' : 'baisser';
    } else if (T_TO.test(rest)) {
      const level = amount(eat(T_TO)![0]);
      if (level === null) return null;
      tail.valeur = level;
    } else if (T_BY.test(rest)) {
      const step = amount(eat(T_BY)![0]);
      if (step === null) return null;
      tail.by = step;
    } else if (eat(T_LOW)) tail.valeur = LIGHT_LOWEST;
    else if (eat(T_SOFT)) tail.soft = true;
    else if (T_COLOR.test(rest)) {
      const color = readLightColor(eat(T_COLOR)![1]!);
      if (!color || tail.couleur) return null;
      tail.couleur = color.name;
    } else if (!eat(T_ONLY_BIT) && !eat(T_FILLER)) return null;
  }
  return rest ? null : tail;
}

const set = (action: LightAction, more: { valeur?: number; couleur?: string } = {}): LightAsk => ({
  tool: LIGHT_SET_TOOL,
  arguments: { action, ...(more.valeur !== undefined ? { valeur: more.valeur } : {}), ...(more.couleur ? { couleur: more.couleur } : {}) },
});

/** Une lumière tamisée : basse et chaude. */
const SOFT = { valeur: 30, couleur: 'blanc chaud' } as const;

/** Ce que la fin de la phrase demande, une fois la lumière nommée. */
function wanted(tail: Tail, otherwise: LightAction | null): LightAsk | null {
  if (tail.by !== undefined) return null;
  if (tail.way) return tail.couleur || tail.valeur !== undefined ? null : set(tail.way);
  if (tail.valeur === 0) return tail.couleur ? null : set('eteindre');
  if (tail.soft) return set('regler', { ...SOFT, ...(tail.couleur ? { couleur: tail.couleur } : {}), ...(tail.valeur !== undefined ? { valeur: tail.valeur } : {}) });
  if (tail.couleur) return set('couleur', { couleur: tail.couleur, ...(tail.valeur !== undefined ? { valeur: tail.valeur } : {}) });
  if (tail.valeur !== undefined) return set('regler', { valeur: tail.valeur });
  return otherwise ? set(otherwise) : null;
}

const ONLY_UP = whole(UP);

/** « Un peu » : un demi-cran ; « beaucoup » : deux. */
export function stepSize(words: string): number | undefined {
  if (/(?:^| )beaucoup(?: |$)/u.test(words)) return 40;
  return /(?:^| )(?:un (?:tout )?(?:petit )?peu|legerement|doucement)(?: |$)/u.test(words) ? 10 : undefined;
}

function stepped(verb: string, plain: string, tail: Tail): LightAsk | null {
  const action = ONLY_UP.test(verb) ? 'monter' : 'baisser';
  if (tail.couleur || tail.soft || tail.way) return null;
  if (tail.valeur !== undefined) return set('regler', { valeur: tail.valeur });
  const valeur = tail.by ?? stepSize(plain);
  return set(action, valeur !== undefined ? { valeur } : {});
}

/* ---- Où en sont-elles ? ---- */

const LIT = '(?:allumee?s?|eteinte?s?|en marche|en route)';
const ARE = '(?:(?:est|sont|es|et)(?: (?:elle|elles|t elle))?|elles? (?:est|sont)|c est)';
const STATE_ASKED = whole(
  [
    `(?:est ce que |est ce qu )?(?:il y a )?${ARTICLE}?${LIGHT_WORD}(?:${DESK})? ${ARE}(?: (?:encore|toujours|bien|restee?s?|deja))? ${LIT}(?:${DESK})?`,
    `(?:est ce que |est ce qu )?(?:j ai|on a|j aurais)(?: pas)? (?:laisse|oublie d eteindre|oublie)(?: ${LIT})? ${ARTICLE}?${LIGHT_WORD}(?:${DESK})?(?: ${LIT})?(?:${DESK})?`,
    `(?:quelles?|qu est ce que) (?:sont les )?${LIGHT_WORD}(?: (?:est|sont))? ${LIT}(?:${DESK})?`,
    `(?:c est quoi |quel est |quelle est |donne moi |dis moi )?(?:l |la |le )?(?:etat|couleur|luminosite|intensite|niveau) (?:de |du |des |d )${ARTICLE}?${LIGHT_WORD}(?:${DESK})?`,
    `${ARTICLE}?${LIGHT_WORD}(?:${DESK})? ${ARE} (?:a combien|a quel niveau|de quelle couleur|en quelle couleur|en quoi)`,
    `(?:a combien|a quel niveau|de quelle couleur|en quelle couleur) ${ARE} ${ARTICLE}?${LIGHT_WORD}(?:${DESK})?`,
  ].join('|'),
);

/** « Mets Lumière de Céline », « lumière » tout court : sans article ni bureau, ce peut être un titre. */
const named = (article: string | undefined, tail: Tail): boolean => Boolean(article) || tail.desk;

/**
 * L'ordre ou la question, complet et sans ambiguïté ; `null` : au modèle de l'équipe, ou à personne ici.
 * Toute la phrase doit être comprise : « éteins la lumière dans dix minutes » n'est pas pour cette règle.
 */
export function lightRequest(said: Said): LightAsk | null {
  const { plain } = said;
  if (plain.length > 140) return null;
  if (STATE_ASKED.test(plain)) return { tool: LIGHT_STATE_TOOL, arguments: {} };
  if (DESK_ON.test(plain)) return set('allumer');
  if (DESK_OFF.test(plain)) return set('eteindre');
  const more = MORE_LIGHT.exec(plain);
  if (more) {
    const valeur = stepSize(plain);
    return set(more[1] === 'plus' ? 'monter' : 'baisser', valeur !== undefined ? { valeur } : {});
  }
  const off = OFF_ORDER.exec(plain);
  if (off) {
    const tail = readTail(off[2]!);
    return tail && !tail.couleur && !tail.way && !tail.soft && tail.valeur === undefined && tail.by === undefined ? set('eteindre') : null;
  }
  const on = ON_ORDER.exec(plain);
  if (on) {
    const tail = readTail(on[2]!);
    return tail && wanted(tail, 'allumer');
  }
  const dim = DIM.exec(plain);
  if (dim) {
    const tail = readTail(dim[2]!);
    return tail && !tail.way && tail.by === undefined ? set('regler', { ...SOFT, ...(tail.couleur ? { couleur: tail.couleur } : {}), ...(tail.valeur !== undefined ? { valeur: tail.valeur } : {}) }) : null;
  }
  const step = STEP_ORDER.exec(plain) ?? null;
  if (step) {
    const tail = readTail(step[3]!);
    return tail && stepped(step[1]!, plain, tail);
  }
  const deskStep = DESK_ONLY_STEP.exec(plain);
  if (deskStep) {
    const tail = readTail(deskStep[2]!);
    return tail && stepped(deskStep[1]!, plain, tail);
  }
  const put = PUT_ORDER.exec(plain) ?? RECOLOR.exec(plain);
  if (put) {
    const tail = readTail(put[2]!);
    const recolors = /^(?:change|modifie|colore)/u.test(plain);
    return tail && (recolors || named(put[1], tail)) ? withStep(wanted(tail, recolors ? null : 'allumer'), plain) : null;
  }
  const bare = NO_VERB.exec(plain);
  const tail = bare ? readTail(bare[2]!) : null;
  // « La lumière bleue » n'est pas un ordre ; « la lumière en bleu », si.
  return bare && tail && named(bare[1], tail) && / (?:en|a|au) /u.test(bare[2]!) ? withStep(wanted(tail, null), plain) : null;
}

/** « Mets la lumière un peu moins forte » : un petit cran. */
function withStep(ask: LightAsk | null, plain: string): LightAsk | null {
  const { action } = ask?.arguments ?? {};
  const valeur = stepSize(plain);
  return ask && (action === 'monter' || action === 'baisser') && valeur !== undefined ? { ...ask, arguments: { ...ask.arguments, valeur } } : ask;
}

/** « Dans dix minutes », « à 19 h », « demain » : les lumières changent tout de suite, rien n'est programmé. */
const LATER = /\b(?:dans (?:\d+|une?|deux|trois|cinq|dix|quinze|vingt|trente|quelques) ?(?:s|sec|secondes?|mn|min|minutes?|h|heures?)|dans (?:un quart|une demi)|a (?:\d{1,2} ?(?:h|heures?)|minuit|midi)|demain|quand (?:je|il|on|la nuit|le soleil)|des que|tous les (?:soirs|matins|jours))\b/u;
export const lightsLater = (text: string): boolean => LATER.test(foldRequest(text));

/** « Toutes les lumières », « de la maison », « partout » : Jarvis dit qu'il n'a que celles du bureau. */
export const lightsEverywhere = (text: string): boolean => /\b(?:toutes les (?:lumieres?|lampes?|leds?)|maison|appart(?:ement)?|partout|chez moi)\b/u.test(foldRequest(text));

/* ------------------------------------------------------------------ */
/* L'équipe                                                            */
/* ------------------------------------------------------------------ */

const TALKS_LIGHT = /\b(?:lumi(?:ere|aire)s?|lampes?|leds?|ledes?|eclairages?|neons?|rubans? (?:leds?|lumineux)|luminosite)\b/u;
const ACTS_ON_LIGHT =
  /\b(?:allum\w*|rallum\w*|alume\w*|eteins?|eteint\w*|eteindre|etteins?|tamise\w*|baisse[rsz]?|monte[rsz]?|augmente[rsz]?|diminue[rsz]?|reduis|luminosite|intensite|couleur|plus (?:forte?|douce|vive|claire|sombre)|moins (?:forte?|vive|claire)|ferme|coupe)\b/u;
const PUTS_LIGHT = new RegExp(`\\b(?:mets|met|mettre|passe|regle|change)\\b.{0,60}\\b(?:en|a|au) (?:${COLOR_SAID}|\\d+)(?![a-z])|\\b(?:lumi(?:ere|aire)s?|lampes?|leds?)\\b.{0,20} en ${COLOR_SAID}(?![a-z])`, 'u');
/** « Une lumière bien chaude au bureau pour lire, tu peux me mettre ça ? » */
const WANTS_AT_DESK = /\b(?:mets|met|mettre|veux|voudrais|faudrait|donne|fais)\b(?=.*\b(?:bureau|buro|setup)\b)|\b(?:bureau|buro|setup)\b.*\b(?:mets|met|mettre|veux|voudrais|faudrait|donne|fais)\b/u;
/** Une autre lumière que celles de la maison, ou une phrase qui parle d'autre chose. */
const OTHER_LIGHT =
  /\b(?:ecrans?|moniteurs?|pc|ordi\w*|clavier|souris|telephone|iphone|enceintes?|imprimante|robot|rover|voiture|moto|velo|soleil|du (?:soir|matin|jour)|annees?[- ]lumieres?|vitesse|siecle|electricite|facture|acheter|achat|prix|coute|compare|meilleure?s?|comment|pourquoi|c'est quoi|explique|invente|photos?|images?|dessine|genere|logo|miniature|affiche|film|serie|livre|chansons?|musiques?|morceau|playlist|spotify|liste|rappelle|rappel|note|mail|message|agenda|raconte|poeme|led zeppelin)\b/u;

/** Vrai : la demande va à l'équipe Maison sans demander au cerveau (le modèle choisit l'outil). */
export function looksLikeLightIntent(text: string): boolean {
  const folded = foldRequest(text);
  if (folded.length > 200) return false;
  if (lightRequest(readSaid(text))) return true;
  if (!TALKS_LIGHT.test(folded) || OTHER_LIGHT.test(folded)) return false;
  return ACTS_ON_LIGHT.test(folded) || PUTS_LIGHT.test(folded) || WANTS_AT_DESK.test(folded);
}

const ASKS_HOW_LIGHTS_ARE = /\b(?:allumee?s?|allumer|eteinte?s?|en marche|couleur|combien|niveau|etat|luminosite)\b/u;
const ASKING = /\?\s*$|^(?:dis(?:[- ]moi)?|est[- ]ce|quel(?:le)?s?|c'est quoi|a combien|a quel|tu sais|regarde|verifie|il reste|j'ai laisse)\b/u;
const LIGHT_ORDER_WORD = /\b(?:allume|rallume|eteins|eteindre|tamise|baisse|monte|augmente|diminue|mets|regle|change|passe|peux|pourrais)\b/u;

/** Une question sur les lumières du bureau : leur état est lu avant de répondre. */
export function asksLightState(text: string): boolean {
  if (lightRequest(readSaid(text))?.tool === LIGHT_STATE_TOOL) return true;
  const folded = foldRequest(text).trim();
  return folded.length <= 200 && TALKS_LIGHT.test(folded) && !OTHER_LIGHT.test(folded) && ASKS_HOW_LIGHTS_ARE.test(folded) && ASKING.test(folded) && !LIGHT_ORDER_WORD.test(folded);
}
