/**
 * Ce que des essais Vitest, Jest ou node:test vérifient vraiment (tâche 03o). Lu dans la forme du code, pas dans ses mots :
 * un commentaire, une constante ou un titre qui parle du bon résultat n'en est pas une vérification.
 */
export interface ReadTest {
  /** Titres des groupes, puis le sien. */
  title: string;
  /** La fonction dont vient le résultat (vide : pas trouvée), ce qui en est regardé (« .etat », ou vide) et la valeur attendue. */
  checks: { by: string; of: string; expected: string; equality: boolean }[];
  /** Attend une erreur. */
  throws: boolean;
  /** Joué sur plusieurs valeurs (table, boucle) avec un résultat attendu qui en dépend. */
  many: boolean;
}

/** Le même texte, à la même longueur, sans le contenu des chaînes, des commentaires et des expressions régulières. */
function mask(source: string): string {
  const out = source.split('');
  const blank = (from: number, to: number): void => {
    for (let i = from; i < to && i < out.length; i++) if (out[i] !== '\n') out[i] = ' ';
  };
  let last = '';
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    const start = i;
    if (c === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      blank(start, i);
    } else if (c === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end < 0 ? source.length : end + 1;
      blank(start, i + 1);
    } else if (c === "'" || c === '"' || c === '`' || (c === '/' && (!last || '(,=:[!&|?{};>'.includes(last)))) {
      let inside = false;
      for (i++; i < source.length; i++) {
        const d = source[i]!;
        if (d === '\\') i++;
        else if (c === '/' && d === '[') inside = true;
        else if (c === '/' && d === ']') inside = false;
        else if ((d === c && !inside) || (d === '\n' && c !== '`')) break;
      }
      blank(start, i + 1);
      last = 'x';
    } else if (c.trim()) last = c;
  }
  return out.join('');
}

/** La fermeture de la parenthèse ouverte en `at`, ou -1. */
function closing(masked: string, at: number): number {
  let depth = 0;
  for (let i = at; i < masked.length; i++) {
    if ('([{'.includes(masked[i]!)) depth++;
    else if (')]}'.includes(masked[i]!) && --depth === 0) return i;
  }
  return -1;
}

const nextIs = (masked: string, at: number, char: string): number => {
  const next = at + (/^\s*/.exec(masked.slice(at))?.[0].length ?? 0);
  return masked[next] === char ? next : -1;
};
const tidy = (text: string): string => text.replace(/\s+/g, ' ').replace(/,\s*$/, '').trim();
const TITLE = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/;
const EQUALITY = /^(?:toBe|toEqual|toStrictEqual|toMatchObject|equal|strictEqual|deepEqual|deepStrictEqual)$/;
/** Une valeur écrite telle quelle, sans variable (« { etat: 'neuve' } » en est une). */
const literal = (masked: string): boolean => !/[A-Za-z_$]/.test(masked.replace(/[\w$]+\s*:/g, '').replace(/\b(?:true|false|null|undefined)\b/g, ''));

/**
 * La dernière fonction appelée pour obtenir ce qui est vérifié : « reprendre(…).etat », ou la variable telle qu'elle vaut à
 * cet endroit. « D'abord écartée » vérifie l'étape d'avant, pas « reprendre ».
 */
function calledFor(subject: string, before: string): string {
  const [, name, call] = /^(?:await\s+)?([\w$]+(?:\.[\w$]+(?=\s*\())*)\s*(\()?/.exec(subject.trim()) ?? [];
  if (!name || call) return name ?? '';
  const given = [...before.matchAll(new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}\\s*(?::[^=;\\n]*)?=\\s*(?:await\\s+)?([\\w$.]+)\\s*(\\()?`, 'g'))].at(-1);
  return given?.[2] ? given[1]! : '';
}

function splitArgs(source: string, masked: string, from: number, to: number): string[] {
  const args: string[] = [];
  let start = from;
  for (let i = from; i < to; i++) {
    if ('([{'.includes(masked[i]!)) i = Math.max(i, closing(masked, i));
    else if (masked[i] === ',') {
      args.push(source.slice(start, i));
      start = i + 1;
    }
  }
  return [...args, source.slice(start, to)].map(tidy).filter(Boolean);
}

export function readTests(source: string): ReadTest[] {
  const masked = mask(source);
  const groups: { from: number; to: number; title: string; off: boolean; many: boolean }[] = [];
  const found: ReadTest[] = [];
  for (const call of masked.matchAll(/(?<![\w$.])(describe|it|test)((?:\.\w+)*)\s*\(/g)) {
    let open = call.index + call[0].length - 1;
    let close = closing(masked, open);
    const each = /\.each\b/.test(call[2]!);
    if (close >= 0 && /\.(?:each|skipIf|runIf)\b/.test(call[2]!)) {
      // « it.each([…])('titre', …) » : la seconde parenthèse porte le titre.
      const second = nextIs(masked, close + 1, '(');
      if (second >= 0) {
        open = second;
        close = closing(masked, open);
      }
    }
    if (close < 0) continue;
    const around = groups.filter((group) => group.from < call.index && group.to > close);
    const text = TITLE.exec(source.slice(open + 1, close));
    const title = [...around.map((group) => group.title), text ? (text[1] ?? text[2] ?? text[3])! : ''].join(' ').trim();
    const off = /\.(?:skip|todo|fails)\b/.test(call[2]!) || around.some((group) => group.off);
    if (call[1] === 'describe') {
      groups.push({ from: call.index, to: close, title: text ? (text[1] ?? text[2] ?? text[3])! : '', off, many: each });
      continue;
    }
    if (off) continue;
    const test: ReadTest = { title, checks: [], throws: false, many: false };
    const body = masked.slice(open, close);
    const loops = each || around.some((group) => group.many) || /\bfor\s*\(|\.forEach\s*\(/.test(body);
    for (const one of body.matchAll(/(?<![\w$.])(expect|assert)((?:\.\w+)?)\s*\(/g)) {
      const at = open + one.index + one[0].length - 1;
      const end = closing(masked, at);
      if (end < 0) continue;
      let subject = source.slice(at + 1, end);
      let matcher = one[2]!.slice(1);
      let expected = '';
      let plain = true;
      if (one[1] === 'expect') {
        const after = /^((?:\s*\.\s*\w+)+)\s*(\()?/.exec(masked.slice(end + 1));
        if (!after) continue;
        const chain = after[1]!.replace(/\s/g, '').slice(1).split('.');
        matcher = chain.at(-1)!;
        if (after[2]) {
          const from = end + after[0].length;
          const to = closing(masked, from);
          if (to < 0) continue;
          expected = tidy(source.slice(from + 1, to));
          plain = literal(masked.slice(from + 1, to));
        }
        if (chain.includes('not')) expected = `pas ${expected}`;
        if (chain.includes('rejects')) test.throws = true;
      } else {
        const args = splitArgs(source, masked, at + 1, end);
        subject = args[0] ?? '';
        expected = args[1] ?? '';
        plain = literal(mask(expected));
      }
      if (/^(?:toThrow\w*|throws|rejects)$/.test(matcher)) test.throws = true;
      if (!plain && loops) test.many = true;
      const equality = EQUALITY.test(matcher);
      // Une variable vaut autre chose d'un essai à l'autre : elle compte par essai.
      test.checks.push({ by: calledFor(subject, body.slice(0, one.index)), of: /\.([\w$]+)\s*$/.exec(subject)?.[1] ?? '', expected: `${equality ? '' : `${matcher} `}${expected}${plain ? '' : ` #${call.index}`}`.trim(), equality });
    }
    found.push(test);
  }
  return found;
}

/**
 * Tous ces essais attendent-ils la même chose ? Rend ce résultat unique, `null` s'il y en a deux pour la même chose
 * regardée, ou si on ne sait pas lire.
 */
export function onlyResult(tests: readonly ReadTest[]): string | null {
  const checks = tests.flatMap((test) => test.checks);
  if (!checks.length || tests.some((test) => test.throws || test.many)) return null;
  for (const { by, of } of checks) {
    // L'objet entier et l'une de ses propriétés parlent de la même chose.
    const same = checks.filter((check) => check.by === by && (check.of === of || (!check.of && check.equality)));
    if (new Set(same.map((check) => check.expected)).size > 1) return null;
  }
  return checks.at(-1)!.expected.replace(/ #\d+$/, '');
}
