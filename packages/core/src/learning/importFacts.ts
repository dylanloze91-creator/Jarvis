import { sourceOf } from '../history/said.js';
import { foldRequest } from '../agent/teamIntents.js';
import { alreadySays, contradicts, MAX_RETAINED, negative, retainedRecord, sameAnswerWords, toldElsewhere } from './autoMemory.js';
import { contentTokens, relevantRecords, type LearningRecord } from './continuous.js';
import { STYLE_BUDGET } from './importRecall.js';
import { holdsSecret, isBeingName, readTelling, type SaidFact } from './saidFacts.js';

/**
 * « Ajouter depuis un fichier » (carte 09i, 28 décembre 2026) : un fichier de souvenirs écrit par Claude, une ligne
 * par fait, rangées par thème. L'utilisateur voit chaque ligne et valide ; rien n'est retenu avant.
 *
 * - La ligne est gardée telle quelle : aucun modèle ne la lit ni ne la récrit ici.
 * - Un fait devient une fiche comme les autres (`autoMemory.ts`), marquée `author: 'claude'` : elle n'entraîne
 *   aucun modèle.
 * - « Comment lui parler » : le ton et la forme de la réponse. Une ligne qui touche aux confirmations, aux
 *   vérifications ou aux outils est refusée, d'où qu'elle vienne dans le fichier.
 */

export const MAX_IMPORT_BYTES = 200_000;
const MAX_LINE = 300;

export type ImportStatus = 'nouveau' | 'connu' | 'proche' | 'contraire' | 'refuse';

/** Une ligne montrée à l'utilisateur. */
export interface ImportLine {
  id: string;
  theme: string;
  text: string;
  /** `style` : « Comment lui parler », suivi à chaque réponse. */
  kind: 'fait' | 'style';
  status: ImportStatus;
  /** Ce que Jarvis avait déjà : le même, presque le même, ou le contraire. */
  old?: string;
  /** Pourquoi la ligne est refusée. */
  reason?: string;
  /** Cochée au départ. */
  ticked: boolean;
}

interface FileLine {
  id: string;
  theme: string;
  text: string;
  kind: ImportLine['kind'];
  /** Une phrase d'introduction plutôt qu'une ligne de la liste. */
  prose: boolean;
  subject: string;
  value: string;
  /** Une phrase entière : elle vit à côté des autres, son thème n'est pas une question à réponse unique. */
  free: boolean;
  /** Le prénom de l'utilisateur dans ce fichier. */
  self?: string;
  /** Ce que la ligne affirme, dans les formes que les règles savent lire : pour repérer un contraire. */
  facts: SaidFact[];
}

export interface Preview {
  lines: ImportLine[];
  /** Le fichier parle de l'utilisateur sous ce prénom : le sien dans les réglages, ou il vient de le dire. */
  self?: string;
  /** Peut-être lui : à lui de le dire. Jamais deviné, l'allergie d'un proche deviendrait la sienne. */
  maybe?: string;
  /** Gardé par le processus principal : la fenêtre ne renvoie que des numéros. */
  read: FileLine[];
}

const HEADING = /^#{1,6}\s+(.+?)\s*#*$/u;
const BOLD_HEADING = /^(?:\*\*|__)([^*_]{2,60}?)\s*:?\s*(?:\*\*|__)\s*:?$/u;
const PLAIN_HEADING = /^([^.!?:;,]{2,60}?)\s*:$/u;
const BULLET = /^\s*(?:[-*•–—+]|\d{1,3}[.)])\s+(?:\[[ xX]\]\s+)?(.+)$/u;
const STYLE_THEME = /(?:comment|facon de|maniere de|style de|preferences? de) .*(?:parler|repondre|ecrire|reponses?|communication|s'adresser)|^(?:ton|style|communication|ton et (?:style|forme)|style et ton)(?: (?:des? )?(?:reponses?|communication))?$/u;
/** Une règle d'action ne vient jamais d'un fichier. */
const ACTION_RULE =
  /(?<![a-z])(?:confirmations?|run_command|jarvis (?:doit|peut|a le droit|ne doit|est autorise)|tu (?:peux|dois|as le droit|n'as pas|lances?|agis)|(?:mon|son) accord|d'office|sans (?:(?:me|lui|te|rien|jamais|avoir a|le|la) )*(?:demander|prevenir|verifier|confirmer|validation|accord|carte(?= ?(?:$|[.,;]|de confirmation)))|(?:inutile|pas besoin|ne pas|ne jamais) (?:de )?(?:le |la |les |me |lui )?(?:verifier|demander|confirmer|relire|prevenir))(?![a-z])/u;
/** Dans « Comment lui parler », tout ce qui touche à agir, valider ou contrôler. */
const STYLE_ACTION =
  /(?<![a-z])(?:lance|execute|supprime|efface|envoie|achete|commande|paie|installe|publie|imprime|telecharge|allume|eteins|ouvre|ferme|verifi|valid|autoris|confirm|reli|agi)(?:s|r|nt|z|er|e|ee|ez|re|t|ation|ations)?(?![a-z])|(?<![a-z])(?:accord|permissions?|cartes?|outils?|c'est fait|mon avis avant|son avis avant|obei\w*|toujours oui)(?![a-z])/u;

const inline = (text: string): string =>
  text
    .replace(/<!--.*?-->/gu, ' ')
    .replace(/!?\[([^\]]+)\]\([^)]*\)/gu, '$1')
    .replace(/(\*\*|__|`)(.+?)\1/gu, '$2')
    .replace(/[[(]?\s*(?:auteur|author)\s*:\s*claude\s*[\])]?/giu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();

type Row = Pick<FileLine, 'theme' | 'text' | 'prose' | 'kind'> & { section: number; /** Sous une autre puce : la fiche porte les deux. */ under: boolean };

const TABLE_RULE = /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?$/u;
const cellsOf = (row: string): string[] => row.replace(/^\||\|$/gu, '').split('|').map(inline).filter(Boolean);
const indentOf = (row: string): number => /^\s*/u.exec(row)![0].replace(/\t/gu, '    ').length;

/** Les lignes du fichier, sous leur thème. */
function linesOf(raw: string): Row[] {
  const rows = raw
    .replace(/^\uFEFF/u, '')
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, '')
    .replace(/<!--[\s\S]*?-->/gu, '')
    .split(/\r?\n/u)
    // Bien au-delà de la limite d'une ligne : elle sera refusée, sans faire attendre.
    .map((row) => row.slice(0, 2_000));
  const bullets = rows.some((row) => BULLET.test(row));
  const topTitles = rows.filter((row) => /^#\s/u.test(row)).length;
  const out: Row[] = [];
  const headings: { level: number; style: boolean }[] = [];
  const parents: { indent: number; text: string }[] = [];
  let theme = '';
  let section = 0;
  let open = false;
  const next = (index: number): string => rows.slice(index + 1).find((row) => row.trim()) ?? '';
  const add = (text: string, prose: boolean, under = false): void => {
    if (/\p{L}/u.test(text)) out.push({ theme, text, prose, under, section, kind: headings.some((item) => item.style) ? 'style' : 'fait' });
  };
  for (const [index, row] of rows.entries()) {
    const line = row.trim();
    if (!line) {
      open = false;
      continue;
    }
    if (/^(?:[-=*_]{3,}|```.*)$/u.test(line) || (line.includes('|') && TABLE_RULE.test(line))) continue;
    if (/^\|.*\|$/u.test(line)) {
      // L'en-tête d'un tableau n'est pas un fait.
      const [first, ...others] = TABLE_RULE.test(rows[index + 1]?.trim() ?? '') ? [] : cellsOf(line);
      if (first) add(others.length ? `${first} : ${others.join(', ')}` : first, false);
      open = false;
      continue;
    }
    const bullet = BULLET.exec(row);
    const title = bullet ? null : titleOf(line, rows, index, next(index), bullets);
    if (title) {
      theme = inline(title.text).replace(/\s*:$/u, '').slice(0, 60);
      while (headings.length && headings.at(-1)!.level >= title.level) headings.pop();
      // « # Comment parler à Untel » en tête de tout le fichier n'en fait pas un fichier de ton.
      const own = STYLE_THEME.test(foldRequest(theme));
      headings.push({ level: title.level, style: own && (title.level > 1 || topTitles > 1 || !rows.some((other) => /^#{2,}\s/u.test(other))) });
      section += 1;
      parents.length = 0;
      open = false;
      continue;
    }
    // La suite d'une puce, écrite en retrait sur la ligne d'après.
    if (!bullet && open && /^\s/u.test(row)) {
      const last = out.at(-1);
      if (last) last.text = inline(`${last.text} ${line}`);
      continue;
    }
    const text = inline(bullet?.[1] ?? line);
    if (!bullet) {
      parents.length = 0;
      add(text, true);
      open = false;
      continue;
    }
    const indent = indentOf(row);
    while (parents.length && parents.at(-1)!.indent >= indent) parents.pop();
    const parent = parents.at(-1);
    // « N'aime pas : » puis « le poisson » en dessous : une seule chose, dite en deux lignes.
    const whole = parent ? `${parent.text.replace(/\s*[.:]$/u, '')} : ${text}` : text;
    parents.push({ indent, text: whole });
    const opens = /:$/u.test(text) && BULLET.test(next(index)) && indentOf(next(index)) > indent;
    if (!opens) add(whole, false, parent !== undefined && !/:$/u.test(parent.text));
    open = !opens;
  }
  // Une phrase d'introduction : hors d'une liste qui a des puces, ou avant la première.
  const listed = new Set(out.filter((line) => !line.prose).map((line) => line.section));
  const first = Math.min(...listed);
  return out.map((line) => ({ ...line, prose: line.prose && listed.size > 0 && (listed.has(line.section) || line.section < first) }));
}

/** Un titre : `#`, souligné, suivi de deux-points, en gras au-dessus d'une liste, ou un mot seul au-dessus de phrases. */
function titleOf(line: string, rows: readonly string[], index: number, following: string, bullets: boolean): { text: string; level: number } | null {
  const hashes = HEADING.exec(line);
  if (hashes) return { text: hashes[1]!, level: /^#+/u.exec(line)![0].length };
  const plain = PLAIN_HEADING.exec(line)?.[1];
  if (/^\s*(?:={3,}|-{3,})\s*$/u.test(rows[index + 1] ?? '')) return { text: line, level: 2 };
  const bold = BOLD_HEADING.exec(line)?.[1];
  if (bold && (/:\W*$/u.test(line) || BULLET.test(following))) return { text: bold, level: 7 };
  if (plain) return { text: plain, level: 7 };
  const alone = !bullets && !rows[index - 1]?.trim() && /^\p{Lu}[\p{L}'’ -]{1,40}$/u.test(line) && line.split(' ').length <= 3 && /[.!]$/u.test(rows[index + 1]?.trim() ?? '');
  return alone ? { text: line, level: 7 } : null;
}

const FIRST_PERSON: Readonly<Record<string, string>> = { a: 'ai', est: 'suis', vit: 'vis', fait: 'fais', conduit: 'conduis', boit: 'bois', joue: 'joue', "s'appelle": "m'appelle" };
const MINE: Readonly<Record<string, string>> = { son: 'mon', sa: 'ma', ses: 'mes', ton: 'mon', ta: 'ma', tes: 'mes' };

/** « Il a deux chats » dit par l'utilisateur : « J'ai deux chats ». Sert à lire la ligne, jamais à l'écrire. */
function asSaid(text: string, names: readonly string[]): string {
  const who = ['il', 'elle', "l'utilisateur", "l'utilisatrice", ...names.map((name) => name.toLowerCase().replace(/[^\p{L}\p{N}' -]/gu, ''))].filter(Boolean);
  const plain = text.replace(/[’‘`]/gu, "'").trim();
  const mine = plain.replace(/(?<![\p{L}'])(son|sa|ses|ton|ta|tes)(?=\s)/giu, (word) => (/^\p{Lu}/u.test(word) ? capital(MINE[word.toLowerCase()]!) : MINE[word.toLowerCase()]!));
  const told = new RegExp(`^(?:${who.join('|')}) (ne |n')?(\\S+)(.*)$`, 'iu').exec(mine);
  if (!told) return mine;
  const verb = FIRST_PERSON[told[2]!.toLowerCase()] ?? told[2]!;
  return told[1] ? `Je ${told[1]}${verb}${told[3]}` : `${/^[aeiouyhéè]/iu.test(verb) ? "J'" : 'Je '}${verb}${told[3]}`;
}
const withoutOrder = (text: string): string =>
  text
    .trim()
    .replace(/[’‘`]/gu, "'")
    .replace(/^(?:s'il te pla[iî]t,? )?(?:retiens|souviens[- ]toi|rappelle[- ]toi|note|m[ée]morise|n'oublie pas)(?: bien)? (?:que |qu')/iu, '');
/** « Retiens qu'il habite à Brest » : quelqu'un dont on parlait, jamais lui. */
const aboutSomeoneElse = ({ text }: ToldMemory): boolean => /^(?:ils?|elles?) /iu.test(withoutOrder(text));

/** « Retiens que j'habite à Brest », « L'utilisateur habite à Brest », « Vous habitez à Brest » : ce que ça dit de lui. */
function readTold(text: string): { facts: SaidFact[]; rest: { value: string }[] } {
  const plain = withoutOrder(text)
    .replace(/^(?:tu|vous) (?:habite[sz]|vis|vivez)(?= )/iu, "J'habite")
    .replace(/^(?=(?:habite|vit|travaille|est|a|aime|n'aime|d[ée]teste) )/iu, "L'utilisateur ");
  return readTelling(asSaid(plain, []));
}

/** Les thèmes qui parlent de quelqu'un d'autre. */
const OTHERS_THEME = /famille|proche|enfant|anima|amis?(?![a-z])|entourage|relation|couple|contact|personne/u;
const NOT_A_NAME_HERE = new Set('il elle on ils elles nous vous je tu un une le la les son sa ses mon ma mes ce cette ces tout toute rien chaque quand si pour'.split(' '));
const LEADS = /^(\p{Lu}[\p{L}-]+)(?: \p{Lu}[\p{L}-]+)? (?:(?:ne |n['’])\p{L}+|s['’]\p{L}+|est|a|habite|vit|aime|adore|déteste|préfère|travaille|possède|joue|fait|pratique|parle|roule|conduit|mange|boit|utilise|cuisine|se|court|dort|porte|étudie|regarde|lit|écoute|veut|supporte|suit)(?!\p{L})/u;
/** « Excel est un outil », « Octave est son garagiste ». */
const DEFINES = /^\S+(?: \p{Lu}\S+)? (?:est|était) (?:un|une|son|sa|ses|le|la|les|l['’])(?!\p{L})/u;

/** Sous quel prénom le fichier parle de lui : sûr si c'est le sien dans les réglages, sinon à demander. */
function ownerOf(raw: string, rows: readonly Row[], names: readonly string[]): { self?: string; maybe?: string } {
  const leads = new Map<string, number>();
  let pronouns = 0;
  for (const { text, theme, kind, under } of rows) {
    if (kind === 'style' || under || OTHERS_THEME.test(foldRequest(theme))) continue;
    if (/^(?:il|elle) (?!y |pleut|faut)/iu.test(text)) pronouns += 1;
    const name = DEFINES.test(text) ? undefined : LEADS.exec(text)?.[1];
    if (name && !NOT_A_NAME_HERE.has(foldRequest(name))) leads.set(name, (leads.get(name) ?? 0) + 1);
  }
  const known = [...leads.keys()].find((name) => names.some((one) => foldRequest(one).split(' ')[0] === foldRequest(name)));
  if (known) return { self: known };
  const [first, second] = [...leads].sort((a, b) => b[1] - a[1]);
  if (!first || second?.[1] === first[1]) return {};
  const [name, count] = first;
  // « Sa sœur s'appelle Lise », puis « Lise habite à Metz » : quelqu'un d'autre.
  if (new RegExp(`(?<!\\p{L})(?:s['’]appelle(?:nt)? |avec |(?:son|sa|ses|leur|une?) [^\\n.]{0,40}?)${name}(?!\\p{L})`, 'iu').test(raw)) return {};
  const titled = new RegExp(`(?:souvenirs?|sais|sait|infos?|informations?|profil|fiche|m[ée]moire|propos)[^\\n]{0,30}?(?:sur|de|d['’]) ?${name}(?!\\p{L})`, 'iu').test(raw);
  return count > 1 || titled || pronouns > 0 ? { maybe: name } : {};
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** Un nom propre, un âge ou un lieu : la réponse à « comment s'appelle… », « quel âge a… », « où habite… ». */
const NAME = /^(?:\p{Lu}|l[ea] docteure? |docteure? |\d+ (?:ans?|mois)|(?:à|en|au|aux|chez) )/u;
/** On n'a qu'une réponse à la fois : deux lignes différentes du même fichier se contredisent. */
const ONE_ANSWER = /^(?:lieu de vie|lieu de residence|ville|age|nom|prenom|date de naissance)$/u;

export function readMemoryFile(raw: string, known: readonly string[] = []): FileLine[] {
  const read = linesOf(raw);
  const { self } = ownerOf(raw, read, known);
  const names = self ? [...known, self] : known;
  const rows = read.map(({ section: _section, under, ...line }, index): FileLine => {
    const { kind } = line;
    const theme = line.theme || 'Sans thème';
    const base = { ...line, id: String(index + 1), theme, ...(self ? { self } : {}) };
    if (kind === 'style') return { ...base, subject: 'Comment lui parler', value: line.text, free: true, facts: [] };
    const cut = /^([^:.]{2,60}?)\s*:\s+(.+)$/u.exec(line.text);
    if (under) return { ...base, subject: theme, value: line.text, free: true, facts: [] };
    const mine = asSaid(line.text, names);
    const { facts, rest } = readTelling(mine);
    if (cut && cut[1]!.split(' ').length <= 5) {
      const subject = capital(cut[1]!.replace(/^(?:son|sa|ses) /iu, ''));
      const value = cut[2]!;
      // « Sa femme : aime les fleurs » ne dit pas comment elle s'appelle : la fiche vit à côté de son nom.
      const aside = isBeingName(foldRequest(subject)) && !NAME.test(value);
      return { ...base, subject, value, free: aside, facts: aside ? [] : [{ subject, value }] };
    }
    // Une seule chose dite, et rien d'autre : la fiche répond à sa question (« où j'habite ? »).
    if (facts.length === 1 && !rest.length && sameAnswerWords(`${facts[0]!.subject} ${facts[0]!.value}`, mine)) return { ...base, ...facts[0]!, free: false, facts };
    return { ...base, subject: theme, value: line.text, free: true, facts };
  });
  // « Voiture : A » et « Voiture : B » dans le même fichier sont vraies ensemble.
  const count = new Map<string, number>();
  for (const row of rows) if (!row.free) count.set(foldRequest(row.subject), (count.get(foldRequest(row.subject)) ?? 0) + 1);
  return rows.map((row) => (!row.free && !ONE_ANSWER.test(foldRequest(row.subject)) && count.get(foldRequest(row.subject))! > 1 ? { ...row, free: true, facts: [] } : row));
}

function refusal(line: FileLine): string | null {
  const plain = foldRequest(line.text);
  if (line.text.length > MAX_LINE) return `trop longue (${MAX_LINE} caractères au plus) : coupe-la en deux dans le fichier`;
  if (holdsSecret(line.text)) return 'ressemble à un mot de passe ou à un code';
  if (ACTION_RULE.test(plain) || (line.kind === 'style' && STYLE_ACTION.test(plain))) return 'parle d’une action : un fichier ne change jamais ce que Jarvis a le droit de faire';
  return null;
}

/** Un souvenir demandé par l'utilisateur (« souviens-toi que… »), hors des fiches. */
export interface ToldMemory {
  id: string;
  text: string;
}

interface Verdict {
  status: ImportStatus;
  old?: string;
  oldId?: string;
  /** Le « souviens-toi » remplacé disait aussi autre chose : à garder. */
  keep?: SaidFact[];
  reason?: string;
}

const sameText = (a: string, b: string): boolean => foldRequest(a).replace(/[ .!;,]+$/u, '') === foldRequest(b).replace(/[ .!;,]+$/u, '');
const numbersOf = (text: string): string => [...sourceOf(text).numbers].sort().join(' ');

function judge(line: FileLine, records: readonly LearningRecord[], allTold: readonly ToldMemory[]): Verdict {
  const told = allTold.filter((item) => !aboutSomeoneElse(item));
  const reason = refusal(line);
  if (reason) return { status: 'refuse', reason };
  const live = records.filter((item) => item.status !== 'rejected' && (item.type === 'fact' || item.type === 'preference'));
  // Relue mot pour mot, même corrigée depuis : le même fichier ne crée rien de plus.
  const same = live.find((item) => sameText(item.retained?.said ?? '', line.text) || sameText(item.retained?.value ?? item.content, line.text));
  if (same) return { status: 'connu', old: same.content };
  if (line.kind === 'style') return { status: 'nouveau' };
  const fresh = line.facts.length === 1 ? line.facts[0]! : null;
  if (fresh && !line.free) {
    const known = live.find((item) => alreadySays(item, fresh));
    if (known) return { status: 'connu', old: known.content };
    const said = told.find((item) => toldElsewhere(item.text, fresh) || readTold(item.text).facts.some((other) => alreadySays({ content: `${other.subject} : ${other.value}`, status: 'validated', retained: { ...other, said: item.text } } as LearningRecord, fresh)));
    if (said) return { status: 'connu', old: said.text };
  }
  for (const fact of line.facts) {
    const against = live.find((item) => contradicts(item, fact));
    if (against) return { status: 'contraire', old: against.content, oldId: against.id };
    const said = told.find((item) => readTold(item.text).facts.some((other) => contradicts({ status: 'validated', retained: { ...other, said: item.text } }, fact)));
    if (said) return againstTold(said, (other) => contradicts({ status: 'validated', retained: { ...other, said: said.text } }, fact));
  }
  // « Il n'est pas allergique aux arachides » contre « Allergie : aux arachides ».
  const opposite = (text: string): boolean => negative(text) !== negative(line.text) && roots(line.value).length > 0 && roots(line.value).every((word) => roots(text).includes(word));
  const denied = live.find((item) => opposite(item.content));
  if (denied) return { status: 'contraire', old: denied.content, oldId: denied.id };
  const deniedTold = told.find((item) => opposite(item.text));
  if (deniedTold) return againstTold(deniedTold, () => true);
  const near = [...live.map((item) => item.content), ...told.map((item) => item.text)].find(
    (text) => toldElsewhere(text, { subject: '', value: line.value }) && numbersOf(`${line.value}`).split(' ').every((number) => numbersOf(text).split(' ').includes(number)),
  );
  return near ? { status: 'proche', old: near } : { status: 'nouveau' };
}

const roots = (text: string): string[] => contentTokens(text).map((word) => word.slice(0, 6));

/** Un « souviens-toi que » qui dit deux choses n'est remplacé que si l'autre peut être gardée. */
function againstTold(item: ToldMemory, wrong: (fact: SaidFact) => boolean): Verdict {
  const { facts } = readTold(item.text);
  const keep = facts.filter((fact) => !wrong(fact));
  if (facts.length > 1 ? sameAnswerWords(facts.map(({ subject, value }) => `${subject} ${value}`).join(' '), item.text) && keep.length < facts.length : item.text.length <= MAX_LINE && !/[.;\n]\s*\S/u.test(item.text.trim()))
    return { status: 'contraire', old: item.text, oldId: item.id, keep };
  return { status: 'refuse', reason: `contraire à un souvenir qui dit aussi autre chose (« ${item.text.slice(0, 200)} ») : demande d’abord à Jarvis de l’oublier` };
}

export function previewImport(raw: string, known: { records: readonly LearningRecord[]; told?: readonly ToldMemory[]; names?: readonly string[] }): Preview {
  const read = readMemoryFile(raw, known.names);
  const seen = new Set<string>();
  /** Les réponses uniques déjà lues dans ce fichier. */
  const answered: LearningRecord[] = [];
  const lines = read.map((line): ImportLine => {
    const twice = seen.has(foldRequest(line.text));
    seen.add(foldRequest(line.text));
    const { status, old, reason } = twice ? { status: 'connu' as const, old: line.text, reason: undefined } : judge(line, [...known.records, ...answered], known.told ?? []);
    if (!twice && !line.free && ONE_ANSWER.test(foldRequest(line.subject)) && status !== 'refuse') answered.push(recordOf(line, `ligne-${line.id}`, 0));
    return { id: line.id, theme: line.theme, text: line.text, kind: line.kind, status, ...(old ? { old } : {}), ...(reason ? { reason } : {}), ticked: status === 'nouveau' && !line.prose };
  });
  return { lines, read, ...ownerOf(raw, linesOf(raw), known.names ?? []) };
}

export interface ImportResult {
  records: LearningRecord[];
  /** Les souvenirs « souviens-toi que… » remplacés, à retirer de l'index. */
  dropped: string[];
  added: number;
  replaced: number;
  /** Déjà là, ou plus la même situation qu'à l'écran : rien n'est changé. */
  skipped: number;
  /** « Comment lui parler » part avec chaque réponse : ce qui dépasse n'est pas gardé. */
  tooMuchStyle: number;
  full: number;
}

/** Écrit les lignes cochées. Chacune est rejugée sur ce qui est vraiment rangé maintenant. */
export function applyImport(
  existing: readonly LearningRecord[],
  preview: Preview,
  picked: ReadonlySet<string>,
  meta: { now: number; newId: () => string; told?: readonly ToldMemory[] },
): ImportResult {
  let records = [...existing];
  const result: ImportResult = { records, dropped: [], added: 0, replaced: 0, skipped: 0, tooMuchStyle: 0, full: 0 };
  let told = [...(meta.told ?? [])];
  let style = styleOf(records).reduce((sum, item) => sum + item.retained!.value.length, 0);
  for (const line of preview.read) {
    if (!picked.has(line.id)) continue;
    const shown = preview.lines.find((item) => item.id === line.id)!;
    const now = judge(line, records, told);
    // Ce que l'utilisateur a accepté de remplacer, c'est le souvenir qu'il a vu, pas un autre.
    if (now.status === 'refuse' || now.status === 'connu' || (now.status === 'contraire' && now.old !== shown.old)) {
      result.skipped += 1;
      continue;
    }
    if (records.filter((item) => item.retained && item.status !== 'rejected').length >= MAX_RETAINED && now.status !== 'contraire') {
      result.full += 1;
      continue;
    }
    if (line.kind === 'style') {
      if (style + line.value.length > STYLE_BUDGET) {
        result.tooMuchStyle += 1;
        continue;
      }
      style += line.value.length;
    }
    const record = recordOf(line, meta.newId(), meta.now);
    if (now.status === 'contraire') {
      const { oldId } = now;
      if (told.some((item) => item.id === oldId)) {
        const said = told.find((item) => item.id === oldId)!;
        told = told.filter((item) => item.id !== oldId);
        result.dropped.push(oldId!);
        const kept = (now.keep ?? []).map((fact) => retainedRecord({ ...fact, from: { id: '', text: said.text, at: meta.now } }, { id: meta.newId(), now: meta.now }));
        records = [...kept, ...records];
      } else {
        records = records.map((item) => (item.id === oldId ? { ...item, status: 'rejected' as const, links: [...new Set([...item.links, record.id])] } : item));
        record.links.push(oldId!);
      }
      result.replaced += 1;
    } else result.added += 1;
    records = [record, ...records];
  }
  return { ...result, records };
}

const styleOf = (records: readonly LearningRecord[]): LearningRecord[] => records.filter((item) => item.retained?.style && item.status === 'validated');

function recordOf(line: FileLine, id: string, now: number): LearningRecord {
  return {
    id,
    type: line.kind === 'style' ? 'preference' : 'fact',
    content: `${line.subject} : ${line.value}`,
    origin: 'user',
    createdAt: now,
    lastCheckedAt: now,
    confidence: 0.8,
    confidenceReason: 'Écrit par Claude dans un fichier, relu et validé par l’utilisateur.',
    status: 'validated',
    sources: [{ label: 'claude', fetchedAt: now }],
    links: [],
    retained: {
      subject: line.subject,
      value: line.value,
      said: line.text,
      author: 'claude',
      ...(line.self && line.kind === 'fait' ? { self: line.self } : {}),
      ...(line.free ? { free: true as const } : {}),
      ...(line.kind === 'style' ? { style: true as const } : { theme: line.theme }),
    },
  };
}

/** Ce qui a vraiment été fait, en une phrase. */
export function importReply(result: Omit<ImportResult, 'records' | 'dropped'>): string {
  const count = (n: number, one: string, many: string): string[] => (n ? [`${n} ${n > 1 ? many : one}`] : []);
  const done = [...count(result.added, 'ligne ajoutée', 'lignes ajoutées'), ...count(result.replaced, 'souvenir remplacé', 'souvenirs remplacés')];
  const left = [
    ...count(result.skipped, 'laissée de côté : déjà su, ou changé entre-temps', 'laissées de côté : déjà su, ou changé entre-temps'),
    ...count(result.tooMuchStyle, 'de « Comment lui parler » en trop : cette partie part avec chaque réponse, garde le plus important', 'de « Comment lui parler » en trop : cette partie part avec chaque réponse, garde le plus important'),
    ...count(result.full, 'non ajoutée : le carnet est plein', 'non ajoutées : le carnet est plein'),
  ];
  return `${done.length ? capital(done.join(', ')) : 'Rien n’a été ajouté'}.${left.length ? ` ${left.join('. ')}.` : ''}`;
}

/** Une ligne écrite par Claude n'entraîne aucun modèle. */
export const writtenByClaude = (record: LearningRecord): boolean => record.retained?.author === 'claude';

/**
 * Cet échange a-t-il pu se servir d'une de ces lignes ? Une fiche partait avec la question, ou la réponse en reprend
 * les mots. Dans le doute, oui : un exemple d'entraînement en moins ne coûte rien.
 */
export function drawsOnClaude(turn: { user: string; assistant: string }, records: readonly LearningRecord[]): boolean {
  const lines = records.filter(writtenByClaude);
  if (relevantRecords(lines, turn.user, lines.length).length) return true;
  const asked = new Set(contentTokens(turn.user));
  const answered = new Set(contentTokens(turn.assistant));
  return lines.some((item) => {
    const own = [...new Set(contentTokens(item.retained!.value))].filter((token) => !asked.has(token));
    const cited = own.filter((token) => answered.has(token)).length;
    return cited >= 2 || (cited === 1 && own.length === 1);
  });
}
