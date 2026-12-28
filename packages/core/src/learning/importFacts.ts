import { sourceOf } from '../history/said.js';
import { foldRequest } from '../agent/teamIntents.js';
import { alreadySays, contradicts, MAX_RETAINED, sameAnswerWords, toldElsewhere } from './autoMemory.js';
import { contentTokens, relevantRecords, type LearningRecord } from './continuous.js';
import { STYLE_BUDGET } from './importRecall.js';
import { holdsSecret, readTelling, type SaidFact } from './saidFacts.js';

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
  /** Ce que la ligne affirme, dans les formes que les règles savent lire : pour repérer un contraire. */
  facts: SaidFact[];
}

export interface Preview {
  lines: ImportLine[];
  /** Gardé par le processus principal : la fenêtre ne renvoie que des numéros. */
  read: FileLine[];
}

const HEADING = /^#{1,6}\s+(.+?)\s*#*$/u;
const BOLD_HEADING = /^(?:\*\*|__)([^*_]{2,60}?)\s*:?\s*(?:\*\*|__)\s*:?$/u;
const PLAIN_HEADING = /^([^.!?:;,]{2,60}?)\s*:$/u;
const BULLET = /^\s*(?:[-*•–—+]|\d{1,3}[.)])\s+(?:\[[ xX]\]\s+)?(.+)$/u;
const STYLE_THEME = /(?:comment|facon de|maniere de|style de|preferences? de) .*(?:parler|repondre|ecrire|reponses?|communication|s'adresser)|^(?:ton|style|communication)(?![a-z])/u;
/** Une règle d'action ne vient jamais d'un fichier. */
const ACTION_RULE =
  /(?<![a-z])(?:confirm\w*|autoris\w*|permissions?|cartes? de confirmation|sans (?:(?:me|lui|te|rien|jamais|avoir a|le|la) )*(?:demander?|prevenir|verifi\w*|accord|poser)|(?:ne|n'|pas|plus|inutile|jamais|sans)[^.]{0,20} (?:verifi\w*|de carte)|outils?|run_command|jarvis (?:doit|peut|a le droit|ne doit|est autorise))(?![a-z])/u;
const STYLE_ACTION =
  /(?<![a-z])(?:lance|execute|supprime|efface|envoie|achete|commande|paie|installe|publie|imprime|telecharge|allume|eteins|ouvre|ferme|verifi)(?:s|r|nt|z|er|e|ez)?(?![a-z])/u;

const inline = (text: string): string =>
  text
    .replace(/<!--.*?-->/gu, ' ')
    .replace(/!?\[([^\]]+)\]\([^)]*\)/gu, '$1')
    .replace(/(\*\*|__|`)(.+?)\1/gu, '$2')
    .replace(/[[(]?\s*(?:auteur|author)\s*:\s*claude\s*[\])]?/giu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();

/** Les lignes du fichier, sous leur thème. */
function linesOf(raw: string): Pick<FileLine, 'theme' | 'text' | 'prose'>[] {
  const rows = raw.replace(/^\uFEFF/u, '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, '').replace(/<!--[\s\S]*?-->/gu, '').split(/\r?\n/u);
  const out: Pick<FileLine, 'theme' | 'text' | 'prose'>[] = [];
  let theme = '';
  let open = false;
  for (const [index, row] of rows.entries()) {
    const line = row.trim();
    if (!line) {
      open = false;
      continue;
    }
    if (/^(?:[-=*_]{3,}|```.*)$/u.test(line)) continue;
    const bullet = BULLET.exec(row);
    const underlined = /^\s*(?:={3,}|-{3,})\s*$/u.test(rows[index + 1] ?? '');
    const title = bullet ? null : (HEADING.exec(line)?.[1] ?? BOLD_HEADING.exec(line)?.[1] ?? PLAIN_HEADING.exec(line)?.[1] ?? (underlined ? line : null));
    if (title) {
      theme = inline(title).replace(/\s*:$/u, '').slice(0, 60);
      open = false;
      continue;
    }
    // La suite d'une puce, écrite en retrait sur la ligne d'après.
    if (!bullet && open && /^\s/u.test(row)) {
      const last = out.at(-1)!;
      last.text = inline(`${last.text} ${line}`);
      continue;
    }
    const text = inline(bullet?.[1] ?? line);
    if (!/\p{L}/u.test(text)) continue;
    out.push({ theme, text, prose: !bullet });
    open = bullet !== null;
  }
  // Un fichier sans une seule puce : chaque ligne est un fait.
  return out.some((line) => !line.prose) ? out : out.map((line) => ({ ...line, prose: false }));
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
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export function readMemoryFile(raw: string, names: readonly string[] = []): FileLine[] {
  const rows = linesOf(raw).map((line, index): FileLine => {
    const kind = STYLE_THEME.test(foldRequest(line.theme)) ? 'style' : 'fait';
    const theme = line.theme || 'Sans thème';
    const base = { ...line, id: String(index + 1), theme, kind } as const;
    if (kind === 'style') return { ...base, subject: 'Comment lui parler', value: line.text, free: true, facts: [] };
    const cut = /^([^:.]{2,60}?)\s*:\s+(.+)$/u.exec(line.text);
    const mine = asSaid(line.text, names);
    const { facts, rest } = readTelling(mine);
    if (cut && cut[1]!.split(' ').length <= 5) return { ...base, subject: cut[1]!, value: cut[2]!, free: false, facts: [{ subject: cut[1]!, value: cut[2]! }] };
    // Une seule chose dite, et rien d'autre : la fiche répond à sa question (« où j'habite ? »).
    if (facts.length === 1 && !rest.length && sameAnswerWords(`${facts[0]!.subject} ${facts[0]!.value}`, mine)) return { ...base, ...facts[0]!, free: false, facts };
    return { ...base, subject: theme, value: line.text, free: true, facts };
  });
  // « Voiture : A » et « Voiture : B » dans le même fichier sont vraies ensemble.
  const count = new Map<string, number>();
  for (const row of rows) if (!row.free) count.set(foldRequest(row.subject), (count.get(foldRequest(row.subject)) ?? 0) + 1);
  return rows.map((row) => (!row.free && count.get(foldRequest(row.subject))! > 1 ? { ...row, free: true, facts: [] } : row));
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
  reason?: string;
}

const sameText = (a: string, b: string): boolean => foldRequest(a).replace(/[ .!;,]+$/u, '') === foldRequest(b).replace(/[ .!;,]+$/u, '');
const numbersOf = (text: string): string => [...sourceOf(text).numbers].sort().join(' ');

function judge(line: FileLine, records: readonly LearningRecord[], told: readonly ToldMemory[]): Verdict {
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
    const said = told.find((item) => toldElsewhere(item.text, fresh));
    if (said) return { status: 'connu', old: said.text };
  }
  for (const fact of line.facts) {
    const against = live.find((item) => contradicts(item, fact));
    if (against) return { status: 'contraire', old: against.content, oldId: against.id };
    const said = told.find((item) => readTelling(item.text).facts.some((other) => contradicts({ status: 'validated', retained: { ...other, said: item.text } }, fact)));
    if (said) return { status: 'contraire', old: said.text, oldId: said.id };
  }
  const near = [...live.map((item) => item.content), ...told.map((item) => item.text)].find(
    (text) => toldElsewhere(text, { subject: '', value: line.value }) && numbersOf(`${line.value}`).split(' ').every((number) => numbersOf(text).split(' ').includes(number)),
  );
  return near ? { status: 'proche', old: near } : { status: 'nouveau' };
}

export function previewImport(raw: string, known: { records: readonly LearningRecord[]; told?: readonly ToldMemory[]; names?: readonly string[] }): Preview {
  const read = readMemoryFile(raw, known.names);
  const seen = new Set<string>();
  const lines = read.map((line): ImportLine => {
    const twice = seen.has(foldRequest(line.text));
    seen.add(foldRequest(line.text));
    const { status, old, reason } = twice ? { status: 'connu' as const, old: line.text, reason: undefined } : judge(line, known.records, known.told ?? []);
    return { id: line.id, theme: line.theme, text: line.text, kind: line.kind, status, ...(old ? { old } : {}), ...(reason ? { reason } : {}), ticked: status === 'nouveau' && !line.prose };
  });
  return { lines, read };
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
        told = told.filter((item) => item.id !== oldId);
        result.dropped.push(oldId!);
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
