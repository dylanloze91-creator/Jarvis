/**
 * Ce que des essais Vitest, Jest ou node:test vérifient vraiment (tâche 03o). Lu dans la forme du code, pas dans ses mots :
 * un commentaire, une constante ou un titre qui parle du bon résultat n'en est pas une vérification.
 */
export interface ReadTest {
  /** Où l'essai commence dans le fichier (« it », « test »). */
  at: number;
  /** Son propre titre, sans les groupes. */
  own: string;
  /** Ne vérifie rien : ni « expect(…). », ni « assert », ni « throw », ni dans une aide du même fichier. */
  bare: boolean;
  /** D'où vient ce dont il se sert, aides et préparations du fichier comprises. Texte vide : on ne sait pas (import à la volée). */
  from: string[];
  /** Vert ne veut alors rien dire : peut-être sauté sur cette machine, fichier chargé pour son seul effet, boucle sans fin possible. */
  unsure: boolean;
  /** Titres des groupes, puis le sien. */
  title: string;
  /** La fonction dont vient le résultat (vide : pas trouvée), ce qui en est regardé (« .etat », ou vide) et la valeur attendue. */
  checks: { by: string; of: string; expected: string; equality: boolean }[];
  /** Une vérification qui ne dit pas quel résultat est attendu (« toBeDefined »). */
  vague: boolean;
  /** Attend une erreur. */
  throws: boolean;
  /** Joué sur plusieurs valeurs (table, boucle) avec un résultat attendu qui en dépend. */
  many: boolean;
}

/** Le même texte, à la même longueur, sans le contenu des chaînes, des commentaires et des expressions régulières. */
export function mask(source: string): string {
  const out = source.split('');
  const blank = (from: number, to: number): void => {
    for (let i = from; i < to && i < out.length; i++) if (out[i] !== '\n') out[i] = ' ';
  };
  let last = '';
  /** Une barre oblique ouvre-t-elle une expression régulière ? Après « } » ou « > », c'est du JSX, sauf « => ». */
  const opensRegex = (at: number): boolean => !last || '(,=:[!&|?{;'.includes(last) || /(?:=>|\breturn)\s*$/.test(source.slice(Math.max(0, at - 20), at));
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
    } else if ((c === "'" && !/[\p{L}\p{N}]/u.test(source[i - 1] ?? '')) || c === '"' || c === '`' || (c === '/' && opensRegex(i))) {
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
export function closing(masked: string, at: number): number {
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
/** Dit seulement qu'il y a quelque chose, ou ce que ce n'est pas : jamais un résultat de plus. */
const VAGUE = /^(?:toBeDefined|toBeInstanceOf|toBeTypeOf|toHaveProperty|notEqual|notStrictEqual|notDeepEqual|notDeepStrictEqual)$/;
/** « screen.getByText('neuve') » : ce qui est attendu est dans la recherche. */
const QUERY = /\b(?:getBy|getAllBy|findBy|findAllBy|queryBy|queryAllBy|querySelector|getElementBy|locator)\w*\s*\(/;
/** Le corps définit une fonction d'aide qui vérifie. */
const HELPER = /(?:=\s*(?:async\s*)?(?:\([^()]*\)|\w+)\s*(?::[^=]+)?=>|\bfunction\s+\w+)/;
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

/** Ce morceau de code vérifie-t-il quelque chose ? « expect(f()); » sans rien derrière ne vérifie rien, une variable « attendu » non plus. */
function verifies(masked: string): boolean {
  if (/\bthrow\b|(?<![\w$])(?:assert\w*|expect\w+|fail|done)\s*[.(]|\bexpect\s*\.|\.should\b|(?<![\w$.])t\s*\.\s*\w+\s*\(/.test(masked)) return true;
  return [...masked.matchAll(/(?<![\w$.])expect\s*\(/g)].some((one) => {
    const end = closing(masked, one.index + one[0].length - 1);
    return end < 0 || nextIs(masked, end + 1, '.') >= 0;
  });
}

/** Ce qui vient de là vérifie. */
const ASSERTS = /^(?:(?:node:)?assert(?:\/strict)?|chai|expect|should|@jest\/expect)$/;

/** Un fichier de code qui vérifie pour les essais (une aide écrite par la mission) ; « throw » seul est du code ordinaire. */
export const checksForTests = (source: string): boolean => /(?<![\w$.])(?:assert\w*|expect)\s*[.(]/.test(mask(source));

interface Outside {
  /** Ce qui est écrit dans le fichier hors des essais : aides, départs. */
  written: Map<string, string>;
  /** Nom importé → d'où. */
  brought: Map<string, string>;
  /** Les préparations communes : chaque essai passe par elles. */
  hooks: string[];
}

function outside(source: string, masked: string, spans: readonly { from: number; to: number }[]): Outside {
  const written = new Map<string, string>();
  for (const one of masked.matchAll(/(?<![\w$.])(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*|\{[^}]*\})/g)) {
    if (spans.some((span) => span.from < one.index && one.index < span.to)) continue;
    let i = one.index;
    for (let depth = 0; i < masked.length; i++) {
      if ('([{'.includes(masked[i]!)) depth++;
      else if (')]}'.includes(masked[i]!)) depth--;
      if (depth < 0 || (depth === 0 && (masked[i] === ';' || (masked[i] === '\n' && /^[^\s)\]}=.?:&|]/.test(masked.slice(i + 1, i + 2)))))) break;
    }
    for (const name of one[1]!.match(/[A-Za-z_$][\w$]*/g) ?? []) written.set(name, `${written.get(name) ?? ''} ${masked.slice(one.index + one[0].length, i)}`);
  }
  const brought = new Map<string, string>();
  for (const one of source.matchAll(/^import\s+(?!type\b)([^'"]*?)\s+from\s+['"]([^'"]*)['"]/gm)) {
    if (/^(?:vitest|node:test|@jest\/globals)$/.test(one[2]!)) continue;
    for (const name of one[1]!.replace(/(?:[\w$]+|\*)\s+as\s+|\btype\s+/g, '').match(/[A-Za-z_$][\w$]*/g) ?? []) brought.set(name, one[2]!);
  }
  return { written, brought, hooks: [...masked.matchAll(/(?<![\w$.])(?:before|after)(?:Each|All)?\s*\(/g)].map((one) => {
      const end = closing(masked, one.index + one[0].length - 1);
      return masked.slice(one.index, end < 0 ? undefined : end);
    }) };
}

/** Ce que l'essai touche, de proche en proche. */
function reach(body: string, { written, brought, hooks }: Outside): { bare: boolean; from: string[] } {
  const seen = new Set<string>();
  const from = new Set<string>();
  let bare = true;
  for (const todo = [body, ...hooks]; todo.length; ) {
    const text = todo.pop()!;
    if (verifies(text)) bare = false;
    if (/(?<![\w$.])(?:import|require)\s*\(/.test(text)) from.add('');
    for (const [name] of text.matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/g)) {
      if (seen.has(name)) continue;
      seen.add(name);
      const source = brought.get(name);
      if (source !== undefined && ASSERTS.test(source)) bare = false;
      else if (source !== undefined) from.add(source);
      if (written.has(name)) todo.push(written.get(name)!);
    }
  }
  return { bare, from: [...from] };
}

export function readTests(source: string): ReadTest[] {
  // Un fichier démesuré n'est pas un essai écrit pour la demande.
  if (source.length > 500_000) return [];
  const masked = mask(source);
  const loopsAround = [...masked.matchAll(/(?<![\w$.])for\s*\(|\.forEach\s*\(/g)].map((loop) => {
    const open = loop.index + loop[0].length - 1;
    const end = closing(masked, open);
    const block = loop[0].startsWith('for') && end >= 0 ? nextIs(masked, end + 1, '{') : -1;
    return { from: loop.index, to: block >= 0 ? closing(masked, block) : end };
  });
  let unclosed = 0;
  const groups: { from: number; to: number; title: string; off: boolean; many: boolean; maybe: boolean }[] = [];
  const found: ReadTest[] = [];
  const spans: { from: number; to: number }[] = [];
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
    if (close < 0) {
      if (++unclosed > 20) return [];
      continue;
    }
    const around = groups.filter((group) => group.from < call.index && group.to > close);
    const text = TITLE.exec(source.slice(open + 1, close));
    const title = [...around.map((group) => group.title), text ? (text[1] ?? text[2] ?? text[3])! : ''].join(' ').trim();
    const off = /\.(?:skip|todo|fails)\b/.test(call[2]!) || around.some((group) => group.off);
    if (call[1] === 'describe') {
      groups.push({ from: call.index, to: close, title: text ? (text[1] ?? text[2] ?? text[3])! : '', off, many: each, maybe: /\.(?:skipIf|runIf)\b/.test(call[2]!) });
      continue;
    }
    spans.push({ from: call.index, to: close });
    if (off) continue;
    const test: ReadTest = { at: call.index, own: text ? (text[1] ?? text[2] ?? text[3])! : '', bare: false, from: [], unsure: /\.(?:skipIf|runIf)\b/.test(call[2]!) || around.some((group) => group.maybe) || /\bdescribe\.only\b|\.skip\s*\(\s*\)/.test(masked) || /^import\s+['"]\.[^'"]*(?<!css)['"]/m.test(source) || /(?<![\w$.])while\s*\(|(?<![\w$.])for\s*\(\s*;\s*;/.test(masked.slice(call.index, close)), title, checks: [], vague: false, throws: false, many: false };
    const body = masked.slice(open, close);
    const loops = each || around.some((group) => group.many) || /\bfor\s*\(|\.forEach\s*\(/.test(body) || HELPER.test(body.slice(body.indexOf('{') + 1)) || loopsAround.some((loop) => loop.from < call.index && loop.to > close);
    /** Le texte de l'essai sans son titre : deux essais au même texte partent de la même chose. */
    const same = tidy(source.slice(open + 1, close).replace(text?.[0] ?? '', ''));
    for (const one of body.matchAll(/(?<![\w$.])(expect|assert)((?:\.\w+)?)\s*\(/g)) {
      const at = open + one.index + one[0].length - 1;
      const end = closing(masked, at);
      if (end < 0) continue;
      let subject = source.slice(at + 1, end);
      let matcher = one[2]!.slice(1);
      let expected = '';
      let plain = true;
      let minus = '';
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
        const not = chain.includes('not');
        if ((chain.includes('rejects') || /^toThrow/.test(matcher)) && !not) test.throws = true;
        if (/^toThrow/.test(matcher) && not) continue;
        if (QUERY.test(subject)) {
          expected = `${not ? 'sauf ' : ''}${matcher} ${expected} ${tidy(subject)}`;
          subject = '';
          matcher = 'toBe';
        } else if (VAGUE.test(matcher)) {
          test.vague = true;
          continue;
        } else if (not) minus = 'pas ';
      } else {
        const args = splitArgs(source, masked, at + 1, end);
        subject = args[0] ?? '';
        expected = args[1] ?? '';
        plain = literal(mask(expected));
        if (/^(?:throws|rejects)$/.test(matcher)) test.throws = true;
        if (VAGUE.test(matcher) || /^(?:doesNotThrow|doesNotReject)$/.test(matcher)) {
          test.vague ||= VAGUE.test(matcher);
          continue;
        }
      }
      // « assert.ok(x === 'neuve') », « expect(x === 'neuve').toBe(true) » : le résultat attendu est dans la condition.
      const condition = /^(?:ok|)$/.test(matcher) || /^(?:true|)$/.test(expected) ? /^([^=!]+?)\s*={2,3}\s*([^=].*)$/s.exec(subject) : null;
      if (condition) {
        subject = condition[1]!;
        expected = tidy(condition[2]!);
        plain = literal(mask(expected));
        matcher = 'toBe';
      }
      expected = expected.replace(/"([^"'\\]*)"/g, "'$1'");
      if (!plain && loops) test.many = true;
      const equality = EQUALITY.test(matcher);
      // Une variable vaut autre chose d'un essai à l'autre : elle compte par essai au texte différent.
      test.checks.push({ by: calledFor(subject, body.slice(0, one.index)), of: /\.([\w$]+)\s*$/.exec(subject)?.[1] ?? '', expected: `${minus}${equality ? '' : `${matcher} `}${expected}${plain ? '' : ` #${same}`}`.trim(), equality });
    }
    found.push(test);
  }
  const around = outside(source, masked, spans);
  for (const test of found) Object.assign(test, reach(masked.slice(test.at, spans.find((span) => span.from === test.at)!.to), around));
  return found;
}

/**
 * Tous ces essais attendent-ils la même chose ? Rend ce résultat unique, `null` s'il y en a deux pour la même chose
 * regardée, ou si on ne sait pas lire.
 */
export function onlyResult(tests: readonly ReadTest[]): string | null {
  const checks = tests.flatMap((test) => test.checks);
  if (tests.some((test) => test.throws || test.many)) return null;
  if (!checks.length) return tests.some((test) => test.vague) ? '' : null;
  for (const { by, of } of checks) {
    // L'objet entier et l'une de ses propriétés parlent de la même chose.
    const values = checks
      .filter((check) => check.by === by && (check.of === of || (!check.of && check.equality)))
      .flatMap((check) => {
        if (check.of === of) return [check.expected];
        const inside = new RegExp(`\\b${of.replace(/\$/g, '\\$')}\\s*:\\s*([^,}]+)`).exec(check.expected);
        return inside ? [inside[1]!.trim()] : [];
      });
    // « Pas 'ecartee' » à côté de « 'neuve' » ne dit rien de plus ; « contient a » et « ne contient pas a », si.
    if (new Set(values.filter((value) => !value.startsWith('pas ') || values.includes(value.slice(4)))).size > 1) return null;
  }
  return checks.at(-1)!.expected.replace(/ #.*$/s, '');
}
