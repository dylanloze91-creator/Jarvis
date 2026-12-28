/**
 * « Suis Airbus », « ne suis plus le bitcoin », « qu'est-ce que je suis ? », « fais-moi le point bourse » :
 * lu par règles, sans modèle.
 */
import { knownValues } from './connues.js';
import { knownCrypto, type Crypto } from './cryptos.js';

export type BourseOrder =
  /** `sure` : la phrase parle clairement de bourse. Sinon, seul un nom connu (`connues.ts`) est accepté, sans réseau. */
  | { kind: 'suivre'; name: string; sure: boolean }
  | { kind: 'oublier'; name: string; sure: boolean }
  | { kind: 'liste' }
  | { kind: 'point' }
  /** « Combien vaut le bitcoin ? » : les cryptos connues seulement, les actions ont déjà leur règle. */
  | { kind: 'cours'; crypto: Crypto };

const START = /^(?:(?:dis |ok |hey )?jarvis[ ,:!]+)?(?:(?:alors|bon|ok|et|s'il te plait|stp)[ ,]+)*(?:(?:est-ce que )?tu (?:peux|pourrais) |(?:peux|pourrais)-tu |(?:je veux|je voudrais|j'aimerais) que tu |merci de )?/;
const END = /(?:[ ,]+(?:s'il te plait|stp|merci|jarvis|pour moi))*[ .?!]*$/;
const FOLLOW = /^(suis|suivre|suives|surveille|surveiller|surveilles)(?: |-moi )(?:moi )?(?:aussi |egalement )?(.+?)(?: aussi| egalement)?$/;
const FORGET = /^(?:(?:ne |n')?(?:suis|suivre|suives|surveille|surveiller|surveilles) plus |ne plus (?:suivre|surveiller) |(?:(?:je )?(?:ne )?veux plus (?:suivre|que tu suives) )|(?:arrete|arreter|arretes|cesse) de (?:suivre|surveiller) )(.+)$/;
const ADD = /^(?:ajoute|ajouter|ajoutes|mets|mettre) (.+?) (?:a|dans|sur) (?:mes (?:actions|valeurs|cryptos)|ma liste (?:de |d')?(?:bourse|actions|valeurs|cryptos))$/;
const REMOVE = /^(?:enleve|enlever|retire|retirer|supprime|supprimer) (.+?) (?:de|dans) (?:mes (?:actions|valeurs|cryptos)|ma liste (?:de |d')?(?:bourse|actions|valeurs|cryptos))$/;
/** « Ma liste » tout court est celle des courses, sauf pour une crypto. */
const PLAIN_LIST = /^(ajoute|mets|enleve|retire|supprime) (.+?) (?:a|dans|sur|de) (?:ma|la) liste$/;
const MARKET = "(?:actions?|valeurs?|cryptos?|entreprises?|titres?|cours)";
const LIST = new RegExp(
  `^(?:qu[' ]est[- ]ce que je suis(?: (?:en bourse|comme ${MARKET}))?|(?:quelles?|quels?) ${MARKET} (?:est-ce que )?(?:je suis|suis-je|tu suis|suis-tu)(?: (?:pour moi|en bourse))?|(?:montre|dis|donne|liste)(?:-moi)? (?:mes (?:valeurs|actions|cryptos)(?: suivies)?|les ${MARKET} que je suis)|(?:c'est quoi|quelles sont) (?:mes (?:valeurs|actions|cryptos)(?: suivies)?|les ${MARKET} que je suis))$`,
);
const POINT = new RegExp(
  `^(?:(?:fais|fait|faire|fasses|donne|donner|donnes|lis|dis)(?:-moi| moi)? |me (?:faire|donner|fasses|donnes) |je veux |c'est quoi )?(?:(?:le|mon|un|petit) )*(?:point|rapport|bilan|resume) (?:(?:de |de la |sur la |sur ma |en )?bourse|bourse et cryptos?|(?:sur (?:les |mes )?)?cryptos?|(?:de |sur )(?:mes|les) (?:actions|valeurs|cryptos))(?: (?:de la|cette) semaine)?$|^comment (?:vont|se portent) mes (?:actions|valeurs|cryptos)(?: cette semaine)?$|^quoi de (?:neuf|nouveau) (?:en|a la) bourse$`,
);
const PRICE = /^(?:(?:c'est quoi|quel est|donne(?:-moi)?|dis-moi) )?(?:le )?(?:cours|prix|valeur) (?:actuel )?(?:de la crypto |de la |de l'|de |du |d')(.+?)$|^(?:(?:ca )?(?:vaut|coute) combien|combien (?:vaut|coute)|(?:c'est |il est )?a combien(?: est)?|ca vaut combien|ou en est|comment va) (.+?)$|^(.+?) (?:est a combien|vaut combien|il est a combien|ca vaut combien)$/;
const WHEN = / (?:aujourd'hui|maintenant|en ce moment|actuellement|en euros?|la)$/;
const CLUE = /\b(?:en bourse|bourse|l'action|l'entreprise|la crypto|la cryptomonnaie|l'indice|euronext|nasdaq|cac ?40|dow jones|dax|s&p)/;
const STRIP = /^(?:(?:le |au )?cours (?:de l'action |de la crypto |de l'entreprise |de la |de l'|de |du |d')|l'action (?:de |d')?|les actions (?:de |d')?|l'entreprise |la crypto(?:monnaie)? |(?:l'indice |les? (?=cac|nasdaq|dow|dax|s&p)))/;
/** Bien plus souvent autre chose qu'une valeur, même avec une majuscule. */
const NOT_A_VALUE = /^(?:je|tu|il|elle|on|moi|nous|le|la|les|l'|un|une|des|du|mon|ma|mes|ton|ta|tes|son|sa|ses|ce|cet|cette|ces|ca|cela|tout|bien|toujours|desole|pret|en|sur|dans|a|au|aux|chez|pas|plus|d'accord|content|fatigue|malade|rentre|la-bas|ici)(?: |$|')/;

function flat(text: string): string {
  return text.replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
}

/** Même longueur que l'original : une lettre accentuée devient une lettre simple. */
function plainOf(text: string): string {
  return [...text].map((letter) => letter.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()).join('');
}

function named(raw: string, plain: string, sentence: string): { name: string; sure: boolean } | null {
  const sure = CLUE.test(sentence);
  let cut = STRIP.exec(plain)?.[0].length ?? 0;
  // « le cours de L'Oréal » : ce « L' » fait partie du nom.
  if (raw.slice(cut - 2, cut) === "L'") cut -= 2;
  const name = raw.slice(cut).replace(/ (?:en|à la|a la|sur la) bourse$/i, '').trim();
  const bare = plainOf(name);
  const crypto = knownCrypto(bare);
  if (crypto) return { name: crypto.name, sure: true };
  // « Airbus, LVMH et le bitcoin » : chaque nom est court.
  const parts = bare.split(/ et |, */);
  if (parts.length > 10 || !/\p{L}/u.test(bare) || parts.some((part) => part.length < 2 || part.length > 40 || part.split(' ').length > 4)) return null;
  if (NOT_A_VALUE.test(bare)) return null;
  // « Le cours de maths » : il faut un nom connu.
  return { name, sure: sure || (/\bcours (?:de |du |d')/.test(sentence) && knownValues(name).length > 0) };
}

export function readBourse(text: string): BourseOrder | null {
  const original = flat(text).normalize('NFC');
  if (original.length > 140) return null;
  const whole = plainOf(original);
  if (whole.length !== original.length) return null;
  const start = START.exec(whole)?.[0].length ?? 0;
  const end = END.exec(whole)?.index ?? whole.length;
  if (end <= start) return null;
  const plain = whole.slice(start, end);
  const raw = original.slice(start, end);
  if (LIST.test(plain)) return { kind: 'liste' };
  if (POINT.test(plain)) return { kind: 'point' };
  const priced = PRICE.exec(plain.replace(WHEN, '').replace(WHEN, ''));
  const coin = priced ? knownCrypto(priced[1] ?? priced[2] ?? priced[3] ?? '') : null;
  if (coin) return { kind: 'cours', crypto: coin };
  /** « Surveille Spotify » : le programme, peut-être. Il faut un indice de bourse. */
  const watching = /^(?:arrete[rs]? de |ne )?surveill/.test(plain);
  const take = (match: RegExpExecArray | null, kind: 'suivre' | 'oublier', sure: boolean): BourseOrder | null => {
    if (!match?.[1]) return null;
    const at = plain.endsWith(match[1]) ? plain.length - match[1].length : plain.indexOf(match[1]);
    const found = named(raw.slice(at, at + match[1].length), match[1], plain);
    if (found && watching && !sure && !found.sure) return null;
    return found ? { kind, name: found.name, sure: sure || found.sure } : null;
  };
  const forget = take(FORGET.exec(plain), 'oublier', false) ?? take(REMOVE.exec(plain), 'oublier', true);
  if (forget || FORGET.test(plain)) return forget;
  const listed = PLAIN_LIST.exec(plain);
  if (listed) {
    const coinSaid = knownCrypto(listed[2]!);
    return coinSaid ? { kind: /^(?:ajoute|mets)$/.test(listed[1]!) ? 'suivre' : 'oublier', name: coinSaid.name, sure: true } : null;
  }
  const follow = FOLLOW.exec(plain);
  // Le nom est la seconde partie de l'expression.
  return take(ADD.exec(plain), 'suivre', true) ?? take(follow ? Object.assign(follow, { 1: follow[2] }) : null, 'suivre', false);
}
