/**
 * L'état de l'équipe (carte 11c), lu dans ses cartes et son rapport. Pur, sans modèle : les comptes viennent
 * d'ici. Une seule lecture, pour le topo, « où en est l'équipe ? » (11a) et le bureau (13).
 */

export type CardStatus = 'a-faire' | 'en-cours' | 'a-verifier' | 'a-corriger' | 'attend-dylan' | 'validee';
const STATUSES: readonly string[] = ['a-faire', 'en-cours', 'a-verifier', 'a-corriger', 'attend-dylan', 'validee'];

export interface TeamCard {
  /** « 03e ». */
  id: string;
  title: string;
  slug: string;
  status: CardStatus;
  for: string;
  /** Ligne d'en-tête facultative « missions: 2/8 » : réussies sur prévues. */
  missions: { done: number; planned: number } | null;
}

/** `null` : ce n'est pas une carte (nom de fichier ou en-tête inconnus). */
export function readTeamCard(file: string, text: string): TeamCard | null {
  const name = /^(\d{2}[a-z]?)-([\w-]+)\.md$/.exec(file);
  const clean = text.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '');
  const head = /^---\n([\s\S]*?)\n---/.exec(clean)?.[1];
  if (!name || head === undefined) return null;
  const field = (key: string): string => new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(head)?.[1]?.trim() ?? '';
  const status = field('statut');
  if (!STATUSES.includes(status)) return null;
  const missions = /^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(field('missions'));
  const [done, planned] = [Number(missions?.[1]), Number(missions?.[2])];
  return {
    id: name[1]!,
    slug: name[2]!,
    title: (/^# (.+)$/m.exec(clean)?.[1] ?? name[2]!).replace(/^\d{2}[a-z]?\s*[—–-]\s*/, '').trim(),
    status: status as CardStatus,
    for: field('pour'),
    missions: missions && planned > 0 && done <= planned ? { done, planned } : null,
  };
}

export const TEAM_MEMBERS = ['senior', 'testeur', 'verificateur', 'jarvis'] as const;
export type TeamMember = (typeof TEAM_MEMBERS)[number];
export const MEMBER_NAMES: Record<TeamMember, string> = { senior: 'Senior', testeur: 'Testeur', verificateur: 'Vérificateur', jarvis: 'Jarvis l’apprenti' };

export interface TeamReport {
  /** La partie de chacun ; absente si rien n'est écrit. L'apprenti n'écrit pas : ce que les autres disent de lui est retiré de leur partie et mis dans la sienne. */
  parts: Partial<Record<TeamMember, string>>;
  /** Les parties de postes que le topo ne connaît pas (Bureau, Correcteur, le prochain) : leur nom et leur texte. */
  others?: { name: string; text: string }[];
  /** Ce que l'équipe demande à Dylan, une question par entrée. */
  questions: string[];
}

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const ASKED = /^[\s>*#-]*(?:[aà]|ce qu.il faut) demander [aà] dylan[\s*]*:?[\s*]*(.*)$/iu;
const LABEL = /^\s*(?:[-*]\s+)?\*\*[^*]+\*\*|^\s*#/;
/** « Rien, sauf ton accord pour… » est une question. */
const NOTHING = /^(?:rien|aucune?(?: question)?|neant|non|pas de question|-|—)(?: (?:pour l.instant|pour le moment|de neuf|de plus|du tout|a demander|aujourd.hui))*[\s.!]*$/;

/** « Rien. Il cochera lui-même la case. » : une précision. Tout autre ajout reste une demande : mieux vaut une ligne de trop qu'une demande perdue. */
const nothingAsked = (said: string): boolean => NOTHING.test(said) || (/^(?:rien|aucune?(?: question)?)\s*\.\s/.test(said) && !/\?/.test(said) && /\b(?:il|dylan)\b[^.]*\blui-meme\b/.test(said));

export function readTeamReport(text: string): TeamReport {
  const parts: TeamReport['parts'] = {};
  const others: { name: string; text: string }[] = [];
  const questions: string[] = [];
  for (const block of text.replace(/\r\n/g, '\n').split(/^## /m).slice(1)) {
    const [title = '', ...rest] = block.split('\n');
    const who = plain(title).trim();
    const member = TEAM_MEMBERS.find((one) => who.startsWith(one));
    const body = rest.join('\n').trim();
    if (!body || /^_?pas encore rempli/i.test(body)) continue;
    if (member) {
      const { own, apprentice } = splitApprentice(body, member !== 'senior');
      if (own) parts[member] = own;
      if (apprentice) parts.jarvis = [parts.jarvis, apprentice].filter(Boolean).join('\n');
    } else others.push({ name: title.trim(), text: body });
    // Une question compte, qui que ce soit qui la pose (le bureau, un futur poste).
    questions.push(...askedIn(body));
  }
  return { parts, ...(others.length ? { others } : {}), questions };
}

const HIM = "(?:jarvis\\s+)?(?:l.)?(?:qwen 4|apprenti)(?![\\p{L}\\d])";
/** Une phrase sur son travail : elle commence par lui, ou parle de sa mission. */
const ABOUT_HIM = new RegExp(`^(?:\\*\\*)?${HIM}|(?<!\\p{L})(?:missions?|essais?)(?!\\p{L})[^.!?]{0,30}(?:de |\\()${HIM}`, 'iu');
/** Le modèle choisi dans les réglages porte le même nom. */
const THE_MODEL = /(?:qwen 4|apprenti)(?:\*\*)?\s*:?\s*(?:pour (?:coder|discuter|répondre)|peut |se (?:choisit|règle)|est (?:choisi|proposé|le modèle)|et |ou )/iu;
/** « Les trois premiers ont raté. Il recommence. » : la suite de ce qui est dit de lui. */
const GOES_ON = /^(?:il|elle|ses|son|sa|lui|encore|(?:(?:les?|la|une?|l.)\s*)?(?:(?:deux|trois|quatre|cinq|\d+)\s+)?(?:premi|deuxi|second|troisi|quatri|cinqui|derni|autre|suivant))/iu;
const ITS_LABEL = /^\s*(?:[-*]\s+)?(?:\*\*[^*\n]+\*\*\s*:?\s*)?/;

/** `sentences` : ses phrases au milieu d'un point aussi. Non pour le senior : chez lui, « Qwen 4 » est le modèle qu'il branche. */
function splitApprentice(body: string, sentences: boolean): { own: string; apprentice: string } {
  const own: string[] = [];
  const apprentice: string[] = [];
  // Un point et ses lignes de suite.
  for (const item of body.split(/\n(?=[-*]\s|\s*$)/)) {
    const label = ITS_LABEL.exec(item)![0];
    if (ASKED.test(item.split('\n')[0]!)) own.push(item);
    else if (new RegExp(`\\*\\*${HIM}`, 'iu').test(label) && !THE_MODEL.test(item)) apprentice.push(item.trim());
    else if (!sentences) own.push(item);
    else {
      const [his, others]: [string[], string[]] = [[], []];
      let before = false;
      for (const sentence of item.slice(label.length).split(/(?<=[.!?])\s+(?=[\p{Lu}«])/u)) {
        before = THE_MODEL.test(sentence) ? false : ABOUT_HIM.test(sentence) || (before && GOES_ON.test(sentence));
        (before ? his : others).push(sentence);
      }
      if (his.length) apprentice.push(`${label}${his.join(' ')}`.trim());
      if (others.length) own.push(his.length ? `${label}${others.join(' ')}` : item);
    }
  }
  return { own: own.join('\n').trim(), apprentice: apprentice.join('\n') };
}

const POINT_MAX = 240;

/** Un titre seul sur sa ligne : « **Fini** », « ### Fini », « Pas fait : ». Une puce toute en gras qui n'annonce rien est un point. */
function headingOf(item: string): string | null {
  if (item.includes('\n')) return null;
  const said = item.replace(/^\s*(?:[-*]\s+|#+\s*)/, '').replace(/\*\*/g, '').trim();
  if (/^\s*#/.test(item) || (said.length <= 60 && /:$/.test(said))) return said.replace(/\s*:$/, '');
  return /^\s*\*\*[^*]+\*\*\s*$/.test(item) && !/[.!?…]$/.test(said) ? said : null;
}

/**
 * Les points d'une partie du rapport, un par entrée, avec les mots de l'équipe : titre gardé (« Raté : … »), demandes à
 * Dylan et points vides retirés. Trop long : coupé à une fin de phrase, et « … » le dit.
 */
export function reportPoints(part: string): string[] {
  const points: string[] = [];
  let heading = '';
  /** `list` : la demande est un titre, ses puces sont des demandes. */
  let asking: 'no' | 'line' | 'list' = 'no';
  for (const item of part.split(/\n\s*\n|\n(?=[-*]\s|\*\*|#)|\n(?=[^\n]{1,60}:[ \t]*(?:\n|$))/)) {
    const bullet = /^\s*[-*]\s/.test(item);
    const asked = ASKED.exec(item.trim().split('\n')[0]!);
    if (asked) {
      asking = !asked[1]?.trim() && !bullet ? 'list' : 'line';
      continue;
    }
    if (asking === 'list' && bullet) continue;
    asking = 'no';
    const alone = headingOf(item.trim());
    if (alone !== null) {
      heading = alone;
      continue;
    }
    if (LABEL.test(item.trimStart())) heading = '';
    const said = item
      .replace(/(?:^|\n)\s*\|[^\n]*(?:\n\s*\|[^\n]*)*/g, ' (un tableau, dans le rapport)')
      .replace(/^\s*[-*]\s+/, '')
      .replace(/\*\*|`/g, '')
      .replace(/\s*\(\d{2}[a-z]\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!said || /^_?(?:Écrit|Mis à jour) le /iu.test(said)) continue;
    const content = plain(said.replace(/^[^:]{1,60} : /, '')).trim();
    // « Testé en vrai : non » est une nouvelle ; « Ce qui coince : rien » n'en est pas une.
    if (NOTHING.test(content) && !/^non/.test(content)) continue;
    points.push(shorten(heading ? `${heading} : ${said}` : said));
  }
  return points;
}

function shorten(text: string): string {
  if (text.length <= POINT_MAX) return text;
  let kept = '';
  for (const sentence of text.split(/(?<=[.!?])\s+(?=[\p{Lu}«])/u)) {
    if (kept.length + sentence.length + 1 > POINT_MAX) break;
    kept += `${kept ? ' ' : ''}${sentence}`;
  }
  return `${kept || text.slice(0, POINT_MAX).replace(/\s+\S*$/, '')} …`;
}

function askedIn(body: string): string[] {
  const found: string[] = [];
  let open = false;
  /** Un titre seul : même une puce qui a son titre en gras est une demande. */
  let list = false;
  for (const line of body.split('\n')) {
    const asked = ASKED.exec(line);
    if (asked) {
      open = true;
      list = !asked[1]?.trim() && !/^\s*[-*]\s/.test(line);
      if (asked[1]?.trim()) found.push(asked[1]);
    } else if (LABEL.test(line) && !(list && /^\s*[-*]\s/.test(line))) open = false;
    else if (open && line.trim()) found.push(line);
  }
  // « … ; et, une photo » : deux demandes sur une ligne. Un bout trop court reste avec celle d'avant.
  const each: string[] = [];
  for (const piece of found.flatMap((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '').split(/\s;\s/))) {
    const said = piece.replace(/\*\*/g, '').trim();
    if (!said) continue;
    if (each.length && keyWords(said).size < 3) each[each.length - 1] += ` ; ${said}`;
    else each.push(said);
  }
  return each.filter((said) => !nothingAsked(plain(said).trim()));
}

const EMPTY = new Set('dans avec pour sans plus moins cette cela elle elles nous vous leur leurs mais donc quand comme tout tous toute toutes etre avoir fait faire sont sera etait deja encore aussi apres avant dylan jarvis oui'.split(' '));

/** Les mots qui portent le sens, ramenés à leurs cinq premières lettres. */
function keyWords(text: string): Set<string> {
  return new Set((plain(text).match(/[a-z0-9]{4,}/g) ?? []).filter((word) => !EMPTY.has(word)).map((word) => word.slice(0, 5)));
}

export interface MemberCount {
  percent: number;
  /** De quoi : « 54 tâches rendues sur 66 ». */
  what: string;
}

export interface TeamCounts {
  total: number;
  done: number;
  toCheck: number;
  toFix: number;
  waiting: number;
  members: Partial<Record<TeamMember, MemberCount>>;
}

/** Rien à compter pour quelqu'un : pas de pourcentage. Le travail du vérificateur ne se lit sur aucune carte. */
export function countTeam(cards: readonly TeamCard[]): TeamCounts {
  const having = (...statuses: CardStatus[]): number => cards.filter((card) => statuses.includes(card.status)).length;
  const [done, toCheck, toFix, waiting] = [having('validee'), having('a-verifier'), having('a-corriger'), having('attend-dylan')];
  // Une tâche rendue passe « pour: testeur » : elle reste celle du senior. Celles du testeur ne sont ni l'un ni l'autre.
  const built = cards.filter((card) => card.status !== 'attend-dylan' && (card.for === 'senior' || card.status === 'a-verifier' || card.status === 'a-corriger'));
  const handed = built.filter((card) => card.status === 'validee' || card.status === 'a-verifier').length;
  const missions = cards.reduce((sum, card) => ({ done: sum.done + (card.missions?.done ?? 0), planned: sum.planned + (card.missions?.planned ?? 0) }), { done: 0, planned: 0 });
  const count = (part: number, whole: number, what: string): MemberCount | undefined => (whole ? { percent: Math.floor((100 * part) / whole), what: `${what} sur ${whole}` } : undefined);
  const senior = count(handed, built.length, `${handed} tâche${handed > 1 ? 's' : ''} rendue${handed > 1 ? 's' : ''}`);
  const testeur = count(done, done + toCheck, `${done} tâche${done > 1 ? 's' : ''} validée${done > 1 ? 's' : ''}`);
  const jarvis = count(missions.done, missions.planned, `${missions.done} mission${missions.done > 1 ? 's' : ''} réussie${missions.done > 1 ? 's' : ''}`);
  return { total: cards.length, done, toCheck, toFix, waiting, members: { ...(senior ? { senior } : {}), ...(testeur ? { testeur } : {}), ...(jarvis ? { jarvis } : {}) } };
}
