/**
 * La **sorte de réponse** qu'une question attend, tirée de la question par des règles
 * (3 décembre 2026, `rapports/2026-12-03-assistant-qui-sait-qualite.md`).
 *
 * Constat du 2 décembre : Jarvis vérifiait que la phrase était bien dans la page, pas qu'elle
 * répondait à la question. Une question de consommation recevait une tension, une question « où »
 * recevait une phrase qui ne disait aucun endroit, et le tout pouvait sortir « Sûr ».
 *
 * Ici, rien que des règles :
 * - le **genre** de la question (une valeur, un prix, un fusible, un endroit, une explication,
 *   une existence, un choix) ;
 * - pour une valeur : les **grandeurs** acceptées et un **ordre de grandeur plausible** pour chacune.
 *   Ce sont des bornes larges de bon sens (un pneu de voiture ne se gonfle pas à 0,2 bar), jamais la
 *   réponse elle-même ;
 * - pour un fusible : le **circuit** que la ligne citée doit nommer ;
 * - pour le reste : ce que la phrase citée doit porter pour être une réponse (un endroit, le sujet,
 *   les deux choses comparées).
 */
import { MARQUEE } from './piece.js';
import type { DomaineSavoir } from './sources.js';
import type { Grandeur, ValeurSavoir } from './valeurs.js';
import { estLangueEtrangere, sansAccents } from './verification.js';

export type GenreQuestion = 'valeur' | 'prix' | 'fusible' | 'lieu' | 'explication' | 'existence' | 'choix';

export interface SorteAttendue {
  genre: GenreQuestion;
  /** Grandeurs acceptées et leurs bornes plausibles, dans l'unité de base (`valeurs.ts`). */
  grandeurs: Partial<Record<Grandeur, readonly [number, number]>>;
  /** Un repère de fusible ou de relais (« F23 ») est une réponse. */
  repere: boolean;
  /** Fusible : les mots du circuit (pliés) dont un au moins doit être dans la ligne citée. */
  circuit: string[];
  /** « À quoi sert… » : la phrase citée doit dire un usage. */
  usage: boolean;
  /** « Différence entre A et B » : les deux choses comparées (pliées). */
  compare: string[];
  /** Le sujet de la question (mots pliés, les plus longs d'abord) : la phrase citée doit le nommer. */
  sujet: string[];
  /** « Pourquoi… » : une cause est demandée. */
  cause: boolean;
  /**
   * Question générale (« à quoi sert la vanne EGR », « c'est quoi un calculateur », « comment marche un
   * alternateur »), sans « mon / ma / mes » : la réponse ne dépend pas du modèle de la fiche, et la
   * recherche se fait sans lui (avec lui, les moteurs rendent des pages de vente du modèle).
   */
  generale: boolean;
  /** Comme on le dit dans un rejet (« une puissance ou un courant »). */
  dit: string;
}

/**
 * Les questions que le juge (question oui/non au modèle local) relit : celles où aucune règle ne dit
 * si la phrase répond — « comment… », « c'est quoi… », « est-ce que ça existe… ». Mesuré le 3 décembre
 * 2026 : ailleurs (valeur, fusible, endroit, usage, différence, cause), il jette plus de bonnes réponses
 * que de fausses.
 */
const GENERALE = /\ba quoi (?:ca |ça )?sert\b|\bsert a quoi\b|\bc'est quoi\b|\bqu'est[- ]ce qu|\bcomment (?:ca |ça )?(?:marche|fonctionne)\b/;

export function aJuger(sorte: SorteAttendue): boolean {
  if (sorte.genre === 'existence') return true;
  return sorte.genre === 'explication' && !sorte.usage && sorte.compare.length === 0 && !sorte.cause;
}

function plier(texte: string): string {
  return sansAccents(texte).replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
}

const NOM_GRANDEUR: Record<Grandeur, string> = {
  courant: 'un courant',
  tension: 'une tension',
  puissance: 'une puissance',
  resistance: 'une résistance',
  section: 'une section',
  longueur: 'une longueur',
  couple: 'un couple',
  charge: 'une capacité de batterie',
  energie: 'une énergie',
  frequence: 'une fréquence',
  temperature: 'une température',
  pression: 'une pression',
  prix: 'un prix',
  masse: 'une masse',
  'vitesse-rotation': 'une vitesse de rotation',
  capacite: 'une capacité',
  memoire: 'une taille de mémoire',
  densite: 'une densité',
};

/** Ce que la question demande, par mots : la première règle qui prend gagne ses grandeurs. */
const DEMANDES: readonly [RegExp, Grandeur[]][] = [
  // « La tension de la mémoire DDR4 » demande une tension, « la puissance d'un flash » des watts.
  [/^(?!.*\b(?:tension|volts?|voltage|courant|amperes?|consomm\w*|temperature|frequence|puissance|watts?|vitesse|duree|adresse|portee|godox|photo)\b).*\b(?:memoire|s?ram|flash|eeprom)\b/, ['memoire']],
  [/\bdensite\b|\bmasse volumique\b/, ['densite']],
  [/\bquel(?: est le)? pas\b(?=.*\b(?:vis|filet\w*|ecrou|tige|m\d{1,2})\b)|\b(?:vis|filet\w*|ecrou|tige|m\d{1,2})\b.*\bquel(?: est le)? pas\b/, ['longueur']],
  [/\bconsomm(?:e|ent|ation)\b/, ['puissance', 'courant', 'energie']],
  [/\btension\b|\bvolts?\b|\bvoltage\b/, ['tension']],
  [/\bcouple\b/, ['couple']],
  [/\bcourant\b|\bamperage\b|\bintensite\b|\bamperes?\b/, ['courant']],
  [/\bsection\b/, ['section']],
  [/\bquelle (?:est la )?(?:valeur de )?resistance\b|\bohms?\b/, ['resistance']],
  [/\bpuissance\b|\bwatts?\b/, ['puissance']],
  [/\btemperature\b/, ['temperature']],
  [/\bpression\b/, ['pression']],
  [/\bportee\b(?! utile)|\bjeu (?:aux |des |de )?soupapes?\b|\bdiametre\b|\bperc(?:e|er|es|age)\b|\bavant-trou\b|\bquelle (?:est la )?(?:taille|dimension)\b/, ['longueur']],
  [/\bcondensateur\b.*\b(?:marque|code)/, ['capacite']],
  [/\bresistance\b.*\b(?:marquee?|codee?)\b/, ['resistance']],
  [/\bfrequence\b/, ['frequence']],
  [/\bcapacite\b/, ['charge', 'capacite']],
  [/\bquel(?:le)? (?:est le |est la )?disjoncteur\b/, ['courant']],
  [/\bquelle (?:est l')?alimentation\b/, ['tension', 'courant', 'puissance']],
  [/\bquelle (?:est la )?buse\b/, ['longueur']],
];

const TOUT: readonly [number, number] = [-Infinity, Infinity];

/** L'ordre de grandeur plausible d'une grandeur pour cette question (bornes larges, unité de base). */
function bornes(g: Grandeur, t: string, domaine: DomaineSavoir | null): readonly [number, number] {
  switch (g) {
    case 'tension':
      if (/\b(?:230|220|240)\b|\bsecteur\b|\bprises?\b|\bdisjoncteur\b/.test(t)) return [1, 1000];
      if (/\b(?:gpio|broches?|pins?|logique|esp32\S*|esp8266|arduino|raspberry|micro(?:phone)?|capteurs?|servos?|leds?|i2c|spi|inmp\d+|sg90|mg\d+\w*|ws28\d+\w*)\b/.test(t)) return [0.8, 30];
      return domaine === 'voiture' ? [1, 60] : [0.5, 1000];
    case 'courant':
      if (/\b(?:broches?|gpio|pins?)\b/.test(t)) return [0.0005, 0.2];
      if (/\bnema ?17\b/.test(t)) return [0.2, 3];
      if (/\b(?:fusibles?|disjoncteurs?|relais)\b/.test(t)) return [1, 150];
      return [1e-6, 600];
    case 'puissance':
      if (/\b(?:raspberry|esp32\S*|esp8266|arduino|pico)\b/.test(t)) return [0.01, 50];
      return [0.001, 20000];
    case 'energie':
      return [0.001, 100000];
    case 'couple':
      if (/\b(?:servos?|servomoteurs?|sg90|mg\d+\w*)\b/.test(t)) return [0.01, 10];
      return [0.001, 2000];
    case 'pression':
      if (/\bpneus?\b/.test(t)) return [1.2, 5];
      return [0.01, 1000];
    case 'temperature':
      // La tenue du plastique ou son séchage, pas l'impression.
      if (/\bramolli\w*|\btransition vitreuse\b|\bdeform\w*|\bse(?:che|chage|cher)\b|\betuv\w*|\brecui\w*|\btient\b|\bresiste\w*|\b(?:caisson|enceinte|chambre)\b/.test(t)) return [20, 330];
      if (/\b(?:plateau|lit chauffant|bed)\b/.test(t)) return [20, 130];
      if (/\b(?:buses?|filaments?|pla|petg|abs|tpu|extrudeur|hotend)\b/.test(t)) return [150, 330];
      return [-60, 2500];
    case 'longueur':
      if (/\bbuses?\b/.test(t)) return [0.1, 2];
      if (/\bsoupapes?\b/.test(t)) return [0.01, 3];
      return [0.01, 1e6];
    case 'section':
      return [0.05, 400];
    case 'resistance':
      return [0.001, 1e8];
    case 'prix':
      // Des prix de particulier : pas une machine d'usine pour une question d'atelier.
      if (domaine === 'machines') return [15, 4000];
      if (domaine === 'electronique' || domaine === 'robotique') return [0.3, 1500];
      return [1, 60000];
    default:
      return TOUT;
  }
}

/** Mots qui ne sont jamais le sujet : la grandeur demandée, les mots de la forme, les mots creux. */
const PAS_UN_SUJET = new Set([
  'fusible', 'fusibles', 'relais', 'tension', 'courant', 'couple', 'prix', 'section', 'puissance', 'temperature', 'pression', 'consommation',
  'consomme', 'maximum', 'maximale', 'maximal', 'minimum', 'max', 'min', 'type', 'sorte', 'genre', 'difference', 'marche', 'sert', 'quoi',
  'quel', 'quelle', 'quels', 'quelles', 'comment', 'pourquoi', 'combien', 'coute', 'existe', 'pour', 'avec', 'sans', 'dans', 'entre', 'mon',
  'ma', 'mes', 'une', 'des', 'les', 'est', 'sont', 'que', 'qui', 'plus', 'pas', 'voiture', 'imprimante', 'peux', 'peut', 'faire', 'fait',
]);

/** Mots courts d'une page qui disent la même chose qu'un mot de la question. */
const SYNONYMES: Record<string, string[]> = {
  climatisation: ['climat', 'clim', 'air conditionne', 'conditionnement', 'a/c', 'hvac', 'air conditioning'],
  clim: ['climat', 'clim', 'air conditionne', 'conditionnement', 'a/c', 'hvac', 'air conditioning'],
  'allume-cigare': ['allume', 'cigare', 'prise accessoire', 'prise 12', 'cigar', 'lighter', 'power outlet'],
  'leve-vitres': ['leve-vitre', 'leve vitre', 'vitres electriques', 'vitre electrique', 'leves-vitres', 'power window', 'window'],
  'essuie-glaces': ['essuie', 'wiper'],
  phares: ['phare', 'feux', 'projecteur', 'headlamp', 'headlight'],
  feux: ['feu', 'phare', 'projecteur', 'eclairage', 'lamp', 'light'],
  autoradio: ['radio', 'audio', 'multimedia'],
  klaxon: ['klaxon', 'avertisseur', 'horn'],
};

function racineLongue(mot: string): string {
  const m = plier(mot);
  if (/\s/.test(m)) return m;
  return m.length > 8 ? m.slice(0, 8) : m.replace(/s$/, '');
}

/** Les mots du sujet d'une question, tels qu'on les cherche dans une phrase citée. */
function sujetDe(mots: readonly string[]): string[] {
  const out: string[] = [];
  for (const mot of mots) {
    const m = plier(mot);
    if (m.length < 3 || PAS_UN_SUJET.has(m)) continue;
    const r = racineLongue(mot);
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

/**
 * La sorte de réponse attendue. `mots` : les mots qui portent la question (`motsDeLaQuestion`).
 * L'ordre des règles compte : « où est le relais » est un endroit, « comment tester un fusible »
 * une explication, « est-ce que ça existe à moins de 500 € » une existence et pas un prix.
 */
export function sorteAttendue(texte: string, domaine: DomaineSavoir | null, mots: readonly string[] = []): SorteAttendue {
  const t = plier(texte);
  const sujet = sujetDe(mots);
  const vide = { grandeurs: {}, repere: false, circuit: [] as string[], usage: false, compare: [] as string[], sujet, cause: false, generale: GENERALE.test(t) && !/\b(?:mon|ma|mes|notre|nos)\b/.test(t) };
  if (/\bou (?:est|se trouve|se situe|sont|se trouvent|poser|placer|mettre|brancher|trouver)\b/.test(t)) {
    return { ...vide, genre: 'lieu', repere: /\b(?:fusibles?|relais)\b/.test(t), dit: 'un endroit' };
  }
  const difference = /\bdifference entre (.+?) et (.+?)\s*\??$/.exec(t);
  if (difference) {
    const nettoyer = (x: string): string => x.replace(/^(?:le|la|les|l'|un|une|des|du|de la|de l')\s*/, '').replace(/[?.!]+$/, '').trim();
    return { ...vide, genre: 'explication', compare: [nettoyer(difference[1]!), nettoyer(difference[2]!)], dit: 'ce qui les distingue' };
  }
  if (/\ba quoi (?:ca |ça )?sert\b|\bsert a quoi\b/.test(t)) return { ...vide, genre: 'explication', usage: true, dit: 'à quoi ça sert' };
  if (/\bcomment\b|\bpourquoi\b|\bc'est quoi\b|\bqu'est[- ]ce qu/.test(t)) return { ...vide, genre: 'explication', cause: /\bpourquoi\b/.test(t), dit: 'une explication' };
  if (/\bexiste\b|\by a-t-il\b|\best[- ]ce (?:que je peux|qu'on peut)\b|\bpeut-on\b|\bpuis-je\b/.test(t)) return { ...vide, genre: 'existence', dit: 'oui ou non' };
  if (/\bcombien (?:(?:ca |ça )?coute(?:nt)?|vaut|valent)\b|\bprix\b|\btarifs?\b|\bcoute(?:nt)? combien\b/.test(t) && !MARQUEE.test(t)) {
    return { ...vide, genre: 'prix', grandeurs: { prix: bornes('prix', t, domaine) }, dit: 'un prix' };
  }
  if (/\bquel(?:le)?s? (?:est |sont )?(?:le |la |les )?(?:fusibles?|relais)\b|\bfusible\b/.test(t)) {
    const circuit = [...new Set(mots.map((m) => plier(m)).filter((m) => m.length >= 3 && !PAS_UN_SUJET.has(m)).flatMap((m) => [racineLongue(m), ...(SYNONYMES[m] ?? [])]))];
    return { ...vide, genre: 'fusible', grandeurs: { courant: bornes('courant', t, domaine) }, repere: true, circuit, dit: 'un repère de fusible ou des ampères' };
  }
  for (const [motif, grandeurs] of DEMANDES) {
    if (!motif.test(t)) continue;
    const g: SorteAttendue['grandeurs'] = {};
    for (const x of grandeurs) g[x] = bornes(x, t, domaine);
    return { ...vide, genre: 'valeur', grandeurs: g, dit: grandeurs.map((x) => NOM_GRANDEUR[x]).join(' ou ') };
  }
  return { ...vide, genre: 'choix', dit: 'un choix' };
}

/** La question attend-elle une valeur (mesure, prix, repère) ? */
export function attendUneValeur(sorte: SorteAttendue): boolean {
  return sorte.genre === 'valeur' || sorte.genre === 'prix' || sorte.genre === 'fusible';
}

export type Conformite = 'ok' | 'autre-sorte' | 'hors-ordre';

/** Cette valeur est-elle de la sorte attendue, et dans l'ordre de grandeur plausible ? */
export function conformite(v: ValeurSavoir, sorte: SorteAttendue): Conformite {
  if (!attendUneValeur(sorte)) return 'ok';
  if (v.genre === 'repere') return sorte.repere ? 'ok' : 'autre-sorte';
  if (v.genre !== 'mesure' || !v.grandeur || v.nombre === undefined) return 'autre-sorte';
  const b = sorte.grandeurs[v.grandeur];
  if (!b) return 'autre-sorte';
  return v.nombre >= b[0] && v.nombre <= b[1] ? 'ok' : 'hors-ordre';
}

const ENDROIT =
  /\b(?:sous|derriere|devant|dessous|dessus|au-dessus|au-dessous|a gauche|a droite|gauche|droite|cote|pres|proche|a cote|dans|sur|entre|au bas|en bas|en haut|au niveau|compartiment|habitacle|tableau de bord|capot|coffre|volant|pedales?|boite a gants|console|portiere|aile|passage de roue|bas de caisse|longeron|trappe|under|behind|below|above|beneath|next to|near|left|right|inside|located|dashboard|glove ?box|engine bay|sill)\b/;
const USAGE =
  /\b(?:sert|servent|permet|permettent|utilise[es]?|utilises|employe[es]?|pour|protege(?:nt|r)?|evite(?:nt|r)?|empeche(?:nt|r)?|assure(?:nt|r)?|role|fonction|but|destine[es]?|maintien(?:t|nent)|maintenir|fourni(?:t|ssent|ssant)|mesure(?:nt|r)?|detecte(?:nt|r)?|controle(?:nt|r)?|commande(?:nt|r)?|garanti(?:t|ssent|r)|reduit|reduire|reduisent|limite(?:nt|r)?|used|allows?|prevents?|protects?|purpose|ensures?|guarantees?|keeps?|provid(?:es?|ing)|monitor(?:s|ed)?|enables?|lets?|reduces?|limits?|filtre(?:nt|r)?|absorbe(?:nt|r)?|stabilise(?:nt|r)?|lisse(?:nt|r)?|transforme(?:nt|r)?|converti(?:t|ssent|r)|inverse(?:nt|r)?|renvoi(?:e|ent)|amplifie(?:nt|r)?|transmet(?:tent|tre)?|entraine(?:nt|r)?|adapte(?:nt|r)?|relie(?:nt|r)?|isole(?:nt|r)?|coupe(?:nt|r)?|alimente(?:nt|r)?|stocke(?:nt|r)?|filters?|converts?|smooths?|stabilizes?|drives?)\b/;

export const PAS_UN_ENDROIT = 'la phrase ne dit pas où';
export const PAS_UN_USAGE = 'la phrase ne dit pas à quoi ça sert';
export const PAS_LES_DEUX = 'la phrase ne parle pas des deux choses comparées';
export const PAS_LE_SUJET = 'la phrase ne nomme pas le sujet de la question';
export const PAS_LE_CIRCUIT = 'la ligne ne nomme pas le circuit demandé';

function porte(texte: string, mot: string): boolean {
  if (!mot) return true;
  // Un nombre seul (« 17 » de NEMA 17) : en mot entier.
  if (/^\d+$/.test(mot)) return new RegExp(`(?<![0-9])${mot}(?![0-9])`).test(texte);
  return texte.includes(mot);
}

/**
 * La phrase citée a-t-elle la **forme** d'une réponse à cette question ? `null` : oui ; sinon la
 * raison du rejet. La phrase du modèle ne compte pas : seule la page fait preuve.
 * - un endroit : un mot de lieu ;
 * - « à quoi sert » : un mot d'usage ;
 * - une différence : les deux choses comparées ;
 * - un fusible : le circuit demandé ;
 * - une explication (« c'est quoi », « comment marche ») : le sujet de la question.
 */
export function formeDeReponse(extrait: string, sorte: SorteAttendue): string | null {
  const e = plier(extrait);
  if (sorte.genre === 'lieu') return ENDROIT.test(e) ? null : PAS_UN_ENDROIT;
  if (sorte.genre === 'fusible') return sorte.circuit.length === 0 || sorte.circuit.some((c) => porte(e, c)) ? null : PAS_LE_CIRCUIT;
  if (sorte.genre !== 'explication') return null;
  if (sorte.compare.length === 2) {
    const les = sorte.compare.map((c) => c.split(/[^a-z0-9]+/).filter((m) => m.length >= 2 && !PAS_UN_SUJET.has(m)).map(racineLongue));
    // Ce qui distingue les deux noms (« 17 » et « 23 » de NEMA 17 et NEMA 23) doit y être des deux côtés.
    const propres = les.map((mots, i) => mots.filter((m) => !les[1 - i]!.includes(m)));
    return propres.every((mots) => mots.length === 0 || mots.some((m) => porte(e, m))) ? null : PAS_LES_DEUX;
  }
  if (sorte.usage && !USAGE.test(e)) return PAS_UN_USAGE;
  // Le sujet est écrit en français : sur une phrase en langue étrangère, ce contrôle ne dit rien.
  if (sorte.sujet.length && !estLangueEtrangere(extrait) && !sorte.sujet.some((s) => porte(e, s))) return PAS_LE_SUJET;
  return null;
}
