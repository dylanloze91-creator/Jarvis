/**
 * « Le 06 12… » que personne n'a donné (outils manquants, lot 5b bis, 25 décembre 2026). Pur, par
 * règles, sans modèle.
 *
 * Le petit modèle a inventé un numéro de téléphone et une adresse mail à « et celui de Dominique ? ».
 * Un numéro, une adresse mail ou web, un IBAN, un chemin de fichier ne se devinent pas : ils doivent
 * avoir été **sous les yeux du modèle** (résultat d'un outil de ce tour, discussion, fiches). Sinon la
 * phrase est retirée avant l'écran et la voix, et la vérité est dite à la place (`ClaimGuard`).
 *
 * Passent toujours : un numéro court connu de tous (15, 17, 18, 112, 3646), un exemple demandé ou
 * annoncé comme tel, un texte que l'utilisateur fait écrire, du code.
 */
import { KNOWN_SITES } from './webIntents.js';

export type ExactKind = 'telephone' | 'mail' | 'web' | 'iban' | 'chemin';

export interface ExactDatum {
  kind: ExactKind;
  value: string;
}

/** Une adresse sans « http » (« mairie-exemple.fr ») : jugée seulement si une adresse est demandée. */
export interface ReadOptions {
  bareSites?: boolean;
}

const PHONE = [
  // 06 12 34 56 78, 0 800 12 34 56.
  /(?<![\d+.,/-])0[\s-]?[1-9](?:[\s.-]?\d{2}){4}(?!\d)/gu,
  /(?<![\d+.,/-])0[\s-]?8\d{2}(?:[\s.-]?\d{3}){2}(?!\d)/gu,
  // +33 6 12 34 56 78, 0033 6…, +44 20 7946 0958.
  /(?<![\d.,/-])(?:\+|00)[1-9]\d{0,2}(?:[\s.-]?\(?\d{1,4}\)?){2,6}(?!\d)/gu,
  // 555-123-4567.
  /(?<![\d.,/-])\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/gu,
];
const MAIL = /[\p{L}\d._%+-]*@[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?(?:\.[\p{L}\d-]+)*\.\p{L}{2,}/gu;
const IBAN = /(?<![A-Z\d])[A-Z]{2}\d{2}(?:[ \u00a0\u202f]?[A-Z\d]{4}){3,7}(?:[ \u00a0\u202f]?[A-Z\d]{1,3})?(?![A-Z\d])/gu;
const LINK = /(?<![\p{L}\d])(?:https?:\/\/|www\.)[^\s«»"<>`)\]]+/giu;
const BARE_SITE =
  /(?<![@\p{L}\d./\\_-])(?:[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?\.)+(?:fr|com|org|net|io|eu|be|ch|ca|lu|de|uk|es|it|info|tv|shop|paris|bzh|co|store|online|gouv\.fr)(?![\p{L}\d-])(?:\/[^\s«»"<>`)\]]*)?/giu;
/** « C:\Notes\liste.txt », « \\serveur\partage » : jusqu'au guillemet, à la fin de ligne ou de phrase. */
const WINDOWS_PATH = /(?<![\p{L}\d])(?:[A-Za-z]:[\\/]|\\\\[\p{L}\d])[^\n«»"<>|*?`]*/gu;

const digits = (text: string): string => text.replace(/\D/gu, '');
const trimmed = (text: string): string => text.replace(/[.,;:!?)\]}'’…*_]+$/u, '');

/** Un chemin écrit au fil d'une phrase s'arrête à la ponctuation suivie d'un espace. */
function pathOnly(raw: string): string {
  const cut = /[.,;:!)](?=\s|$)/u.exec(raw);
  return trimmed(cut ? raw.slice(0, cut.index) : raw).trimEnd();
}

/** Les données exactes écrites dans un texte, dans l'ordre des sortes. */
export function exactDataIn(text: string, options: ReadOptions = {}): ExactDatum[] {
  const found: ExactDatum[] = [];
  const add = (kind: ExactKind, value: string): void => {
    if (value && !found.some((item) => item.kind === kind && item.value === value)) found.push({ kind, value });
  };
  for (const [value] of text.matchAll(IBAN)) if (digits(value).length >= 10) add('iban', value);
  for (const pattern of PHONE) {
    for (const [value] of text.matchAll(pattern)) {
      const count = digits(value).length;
      if (count >= 9 && count <= 15 && !found.some((item) => item.kind === 'iban' && item.value.includes(value))) add('telephone', value);
    }
  }
  for (const [value] of text.matchAll(MAIL)) add('mail', trimmed(value));
  for (const [value] of text.matchAll(LINK)) add('web', trimmed(value));
  if (options.bareSites) {
    for (const [value] of text.matchAll(BARE_SITE)) {
      const site = trimmed(value);
      if (!found.some((item) => (item.kind === 'web' || item.kind === 'mail') && item.value.includes(site))) add('web', site);
    }
  }
  for (const [value] of text.matchAll(WINDOWS_PATH)) add('chemin', pathOnly(value));
  return found;
}

const site = (address: string): string =>
  address
    .toLowerCase()
    .replace(/^[a-z]+:\/\//u, '')
    .replace(/^www\./u, '')
    .replace(/#.*$/u, '')
    .replace(/\/+$/u, '');
const KNOWN: ReadonlySet<string> = new Set(KNOWN_SITES.map((known) => site(known.url)));
const slashed = (text: string): string => text.toLowerCase().replace(/[\\/]+/gu, '/');

/** Les dossiers que tout PC a, et les mots mis à la place d'un vrai nom. */
const COMMON_PATH = /^[a-z]:\/(?:$|windows(?:\/|$)|program files|programdata(?:\/|$)|users\/?$)/u;
const PLACEHOLDER =
  /<|\[|\{|\.\.\.|…|%|(?<!\p{L})(?:x{2,}|(?:votre|ton|ta|mon|nom|nouveau)(?:[-_.]\p{L}+|(?:nom|fichier|dossier|document|utilisateur|site|projet|compte|depot)\p{L}*)|votre|nom|utilisateur|username|user|chemin|path|exemples?|example|depot|dépôt|repo|repository|domaine|domain|monsite|adresse)(?!\p{L})/u;
const PRIVATE_HOST = /^(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.0\.0\.0)/u;

/** Ce que le modèle a eu sous les yeux ce tour : la discussion, ses consignes, les résultats des outils. */
export class SeenData {
  private readonly text: string;
  private numbers: string | null = null;
  private paths: string | null = null;

  constructor(texts: readonly string[]) {
    this.text = texts.join('\n').toLowerCase();
  }

  has(datum: ExactDatum): boolean {
    switch (datum.kind) {
      case 'telephone':
        this.numbers ??= this.text.replace(/(?<=\d)[\s.()-]+(?=\d)/gu, '');
        return this.numbers.includes(digits(datum.value).slice(-9));
      case 'iban':
        return this.text.replace(/\s+/gu, '').includes(datum.value.toLowerCase().replace(/\s+/gu, ''));
      case 'mail':
        return this.text.includes(datum.value.toLowerCase());
      case 'web':
        return this.hasSite(site(datum.value));
      case 'chemin':
        return this.hasPath(slashed(datum.value));
    }
  }

  private hasSite(address: string): boolean {
    return !address || PRIVATE_HOST.test(address) || KNOWN.has(address) || this.text.includes(address);
  }

  private hasPath(path: string): boolean {
    if (COMMON_PATH.test(path)) return true;
    this.paths ??= slashed(this.text);
    // « C:\Notes\liste.txt dans ton dossier » : les mots d'après ne sont pas dans le chemin.
    const last = path.lastIndexOf('/') + 1;
    const ends = [path.length, ...[...path.slice(last).matchAll(/\s/gu)].map((space) => last + space.index)];
    if (ends.some((end) => this.paths!.includes(path.slice(0, end).replace(/\/$/u, '')))) return true;
    // L'outil a dit « « mesures.txt » dans Documents » : le même endroit, écrit en entier.
    const parts = path.split('/').filter(Boolean);
    const folder = parts.at(-2) ?? '';
    const name = path.slice(last);
    const names = [name, ...ends.slice(1).map((end) => path.slice(last, end))].filter((item) => item.length >= 3);
    return parts.length >= 3 && folder.length >= 3 && this.paths.includes(folder) && names.some((item) => this.paths!.includes(item));
  }
}

const word = (forms: string): RegExp => new RegExp(`(?<![\\p{L}\\d@.])(?:${forms})(?![\\p{L}\\d@])`, 'u');
/** La phrase annonce une donnée exacte : elle attend d'être entière avant de partir. */
const LEADS_TO_DATA = word(
  'numéros?|téléphones?|tél|portable|mobile|fixe|e-?mails?|mails?|courriels?|adresses?|sites?|liens?|url|iban|rib|chemin|emplacement|joindre|joignable|coordonnées|contacter?|appeler|écrire à',
);
const ASKS_FOR_DATA = word(
  "numéros?|num|téléphones?|tél|portable|mobile|(?:e-?)?mails?|courriels?|adresses?|sites?|liens?|url|iban|rib|chemin|coordonnées|contact|joindre|appeler|où (?:est|sont|se trouve|se trouvent|j'ai|je l'ai)|quel dossier",
);
/** « Et celui de Dominique ? » : la même chose que la demande d'avant. */
const GOES_ON = /^(?:et|non|celui|celle|ceux|ok et|puis)(?!\p{L})/u;
const EXAMPLE_ASKED = word(
  "exemples?|à quoi ressemble(?:nt)?|quel format|modèles? de (?:e-?mail|mail|lettre|message|adresse|numéro)|inventer?|inventé(?:e|s|es)?|fictif|fictive|fictifs|fictives|bidon|factices?|imaginer?|(?:un|une|de|des) (?:faux|fausses?)|au hasard|aléatoires?|de test",
);
const EXAMPLE_SAID = word(
  "par exemple|exemples?|ex|du (?:type|genre|style)|au format|sous (?:la|cette) forme|comme ceci|remplace[rz]?|à la place de|fictif|fictive|fictifs",
);
/** Un début de numéro, d'adresse ou de chemin en fin de texte : la suite n'est pas encore arrivée. */
const MAY_START_DATA =
  /(?:(?:^|[^\p{L}\d])(?:\+|\(?\d)[\d\s.()-]*|\S*@\S*|(?:^|[^\p{L}\d])[\p{L}\d-]+[._][\p{L}\d._-]*|\S*(?:https?|www)\S*|(?:^|[^\p{L}\d])[A-Za-z](?::(?:[\\/].*)?)?|\\\\?[^\n]*|(?:^|[^\p{L}\d])[A-Z]{2}(?:\d{1,2}[A-Z\d\s]*)?)$/u;

const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[’`]/gu, "'")
    .replace(/[\s\u00a0\u202f]+/gu, ' ');

/** La demande porte-t-elle sur une donnée exacte (« et celui de Dominique ? » après un numéro) ? */
export function asksForExactData(request: string, before: readonly string[] = []): boolean {
  const said = plain(request).trim();
  if (ASKS_FOR_DATA.test(said)) return true;
  return GOES_ON.test(said) && said.split(' ').length <= 9 && ASKS_FOR_DATA.test(plain(before.at(-1) ?? ''));
}

/** « Donne-moi un exemple d'adresse mail » : inventer est ce qui est demandé. */
export function asksForExample(request: string): boolean {
  return EXAMPLE_ASKED.test(plain(request));
}

/** La première donnée de cette phrase que personne n'a donnée. `null` : rien à redire. */
export function unseenIn(sentence: string, seen: SeenData, asked: boolean): ExactDatum | null {
  const data = exactDataIn(sentence, { bareSites: asked });
  if (data.length === 0) return null;
  let words = sentence;
  for (const { value } of data) words = words.split(value).join(' ');
  if (EXAMPLE_SAID.test(plain(words))) return null;
  // « C:\Users\<ton nom>\… », « github.com/utilisateur/depot » : un modèle à remplir, pas une information.
  const template = ({ kind, value }: ExactDatum): boolean => (kind === 'chemin' || (kind === 'web' && !asked)) && PLACEHOLDER.test(plain(value));
  // « Je l'enregistre dans D:\Sauvegardes ? » : une proposition.
  const offered = ({ kind }: ExactDatum): boolean => kind === 'chemin' && /\?\s*$/u.test(sentence);
  return data.find((datum) => !template(datum) && !offered(datum) && !seen.has(datum)) ?? null;
}

const REPLIES: Record<ExactKind, string> = {
  telephone: "Je n'ai pas ces coordonnées, et je préfère ne pas les inventer.",
  mail: "Je n'ai pas ces coordonnées, et je préfère ne pas les inventer.",
  web: "Je n'ai pas cette adresse web sous les yeux, et je préfère ne pas l'inventer.",
  iban: "Je n'ai pas cet IBAN, et je préfère ne pas l'inventer.",
  chemin: "Je n'ai pas vérifié où se trouve ce fichier, et je préfère ne pas inventer un chemin.",
};
export const UNSEEN_REPLIES: readonly string[] = [...new Set(Object.values(REPLIES))];

export function unseenReply(kind: ExactKind): string {
  return REPLIES[kind];
}

/** Consigne de la seule relance, quand une donnée exacte a été donnée sans avoir été lue. */
export const DATA_RETRY_NOTE =
  'ATTENTION : tu viens de donner un numéro, une adresse ou un chemin qu’aucun outil n’a lu : il est inventé. Appelle maintenant l’outil qui le lit, ou passe la demande à l’équipe qui l’a. Sinon, dis simplement que tu ne l’as pas, sans rien inventer.';

/** Fin de la phrase (point, retour à la ligne) à partir de `from`, ou -1 si elle n'est pas finie. */
export function sentenceEnd(text: string, from: number): number {
  for (let index = from; index < text.length; index += 1) {
    if (text[index] === '\n') return index;
    if (/[.!?…]/u.test(text[index]!) && index + 1 < text.length && /\s/u.test(text[index + 1]!)) return index + 1;
  }
  return -1;
}

const ends = (text: string): number => sentenceEnd(text, /^\s*/u.exec(text)![0].length);

/**
 * Le texte d'un message, avant tout autre contrôle : rend ce qui peut partir, et s'arrête à la
 * première phrase qui donne une donnée jamais vue (`found`). La suite est alors gardée jusqu'à la fin
 * du message, où l'on sait si un outil est appelé derrière.
 */
export class UnseenDataFilter {
  found: ExactDatum | null = null;
  /** Le début de la phrase fautive était déjà parti (« Tu peux l'appeler au… »). */
  begun = false;
  private held = '';
  /** Le début de la phrase en cours, déjà rendu. */
  private sent = '';
  private fenced = false;
  /** Un ou deux ` en fin de morceau : le bloc de code s'ouvre peut-être. */
  private ticks = '';
  private seen: SeenData | null = null;

  constructor(private readonly options: { asked: boolean; seen: () => SeenData }) {}

  push(delta: string, ended = false): string {
    this.held += delta;
    let out = '';
    while (this.held && !this.found) {
      const end = this.unitEnd(ended);
      const unit = end < 0 ? this.held : this.held.slice(0, end);
      if (end < 0 && !ended && this.mustWait(unit)) break;
      const datum = this.unseen(unit);
      if (datum) {
        this.found = datum;
        this.begun = /\p{L}/u.test(this.sent);
        break;
      }
      if (end < 0 && !ended) {
        // Rien n'annonce une donnée : le texte part au fil de l'eau.
        out += unit;
        this.held = '';
        this.sent += unit;
        this.toggle(unit);
        break;
      }
      this.toggle(unit);
      out += unit;
      this.held = this.held.slice(unit.length);
      this.sent = '';
    }
    return out;
  }

  /** Ce qui reste du message sans les phrases inventées, et ce qui vient avant la première. */
  withoutUnseen(): string {
    let out = '';
    let rest = this.held;
    let intro = '';
    while (rest) {
      const end = ends(rest);
      const sentence = end < 0 ? rest : rest.slice(0, end);
      rest = rest.slice(sentence.length);
      const bad = this.unseen(sentence) !== null;
      // « Voici ses coordonnées : » ne reste pas seul quand tout ce qu'il annonçait est retiré.
      if (/:\s*$/u.test(sentence)) {
        out += intro;
        intro = sentence;
        continue;
      }
      if (bad) continue;
      out += (sentence.trim() ? intro : '') + sentence;
      if (sentence.trim()) intro = '';
      this.toggle(sentence);
    }
    this.held = '';
    return out;
  }

  /** Le tour s'arrête là : le texte gardé part s'il ne contient rien d'inventé. */
  drain(): string {
    const rest = this.found || this.unseen(this.held) ? '' : this.held;
    this.held = '';
    return rest;
  }

  /** Une phrase ; « Voici ses coordonnées : » attend la ligne qui suit. */
  private unitEnd(ended: boolean): number {
    let end = ends(this.held);
    while (end >= 0 && /:\s*$/u.test(this.held.slice(0, end)) && this.waitsForData(this.held.slice(0, end))) {
      const next = ends(this.held.slice(end));
      if (next < 0) return ended ? this.held.length : -1;
      end += next;
    }
    return end;
  }

  private waitsForData(text: string): boolean {
    return this.options.asked || LEADS_TO_DATA.test(plain(text));
  }

  private mustWait(text: string): boolean {
    return (text.trim() !== '' && this.waitsForData(this.sent + text)) || MAY_START_DATA.test(text);
  }

  private unseen(text: string): ExactDatum | null {
    if (this.fenced && !this.options.asked) return null;
    // Dans la phrase où un bloc s'ouvre, ce qui suit les ``` est déjà du contenu.
    const outside = this.options.asked ? text : text.replace(/```[\s\S]*$/u, '');
    if (exactDataIn(outside, { bareSites: this.options.asked }).length === 0) return null;
    this.seen ??= this.options.seen();
    return unseenIn(outside, this.seen, this.options.asked);
  }

  private toggle(text: string): void {
    const joined = this.ticks + text;
    if ((joined.match(/```/gu)?.length ?? 0) % 2 === 1) this.fenced = !this.fenced;
    this.ticks = /(?<!`)`{1,2}$/u.exec(joined)?.[0] ?? '';
  }
}
