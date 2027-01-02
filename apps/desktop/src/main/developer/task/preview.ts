import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { expliquerChangement, masquerSecrets, type DiffFile, type DiffHunk, type DiffLine, type Explication } from '@jarvis/core';
import { applyExactEdit } from '../tools/fileTools.js';
import { resolveForWrite } from './writeJail.js';

const MAX_PREVIEW_LINES = 200;

function lines(text: string): string[] {
  const parts = text.replace(/\r\n/g, '\n').split('\n');
  return parts.length > 1 && parts[parts.length - 1] === '' ? parts.slice(0, -1) : parts;
}

/** Au-delà, la comparaison ligne à ligne coûterait trop : le texte est d'abord coupé aux lignes uniques. */
const MAX_CELLS = 4_000_000;
const CONTEXT = 3;

/** Les lignes communes, par paires (rang avant, rang après), de `a` et `b`. */
function matches(a: string[], b: string[], [da, db]: [number, number], out: [number, number][]): void {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) out.push([da + start, db + start++]);
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  const x = a.slice(start, a.length - end);
  const y = b.slice(start, b.length - end);
  const [dx, dy] = [da + start, db + start];
  if (x.length && y.length) {
    if (x.length * y.length <= MAX_CELLS) {
      // Plus longue suite commune : `common[i][j]` pour ce qui reste à lire de chaque côté.
      const width = y.length + 1;
      const common = new Uint32Array((x.length + 1) * width);
      for (let i = x.length - 1; i >= 0; i -= 1)
        for (let j = y.length - 1; j >= 0; j -= 1)
          common[i * width + j] = x[i] === y[j] ? common[(i + 1) * width + j + 1]! + 1 : Math.max(common[(i + 1) * width + j]!, common[i * width + j + 1]!);
      for (let i = 0, j = 0; i < x.length && j < y.length; )
        if (x[i] === y[j]) out.push([dx + i++, dy + j++]);
        else if (common[(i + 1) * width + j]! >= common[i * width + j + 1]!) i += 1;
        else j += 1;
    } else {
      // Un long fichier (un verrou npm) : coupé aux lignes uniques des deux côtés, puis comparé morceau par morceau.
      let [fromA, fromB] = [0, 0];
      const anchors = uniqueInBoth(x, y);
      for (const [i, j] of [...anchors, ...(anchors.length ? [[x.length, y.length] as [number, number]] : [])]) {
        matches(x.slice(fromA, i), y.slice(fromB, j), [dx + fromA, dy + fromB], out);
        if (i < x.length) out.push([dx + i, dy + j]);
        [fromA, fromB] = [i + 1, j + 1];
      }
    }
  }
  for (let k = end; k > 0; k -= 1) out.push([da + a.length - k, db + b.length - k]);
}

/** Les lignes présentes une seule fois de chaque côté, dans le même ordre des deux côtés (la plus longue suite). */
function uniqueInBoth(a: string[], b: string[]): [number, number][] {
  const once = (all: string[]): Map<string, number> => {
    const seen = new Map<string, number>();
    all.forEach((line, at) => seen.set(line, seen.has(line) ? -1 : at));
    return seen;
  };
  const inB = once(b);
  const pairs = [...once(a)].flatMap(([line, at]): [number, number][] => (at >= 0 && (inB.get(line) ?? -1) >= 0 ? [[at, inB.get(line)!]] : [])).sort((p, q) => p[0] - q[0]);
  const tails: number[] = [];
  const previous: number[] = [];
  pairs.forEach(([, j], at) => {
    let [low, high] = [0, tails.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (pairs[tails[middle]!]![1] < j) low = middle + 1;
      else high = middle;
    }
    previous[at] = low > 0 ? tails[low - 1]! : -1;
    tails[low] = at;
  });
  const chain: [number, number][] = [];
  for (let at = tails.at(-1) ?? -1; at >= 0; at = previous[at]!) chain.push(pairs[at]!);
  return chain.reverse();
}

/** Les deux textes, ligne à ligne : ce qui reste, ce qui part, ce qui arrive. `shown` : les mêmes lignes, secrets cachés. */
function compare(old: string[], fresh: string[], shown: { old: string[]; fresh: string[] }): DiffLine[] {
  const common: [number, number][] = [];
  matches(old, fresh, [0, 0], common);
  const body: DiffLine[] = [];
  let [o, n] = [0, 0];
  for (const [i, j] of [...common, [old.length, fresh.length] as [number, number]]) {
    for (; o < i; o += 1) body.push({ kind: 'del', text: shown.old[o]!, oldLine: o + 1, newLine: null });
    for (; n < j; n += 1) body.push({ kind: 'add', text: shown.fresh[n]!, oldLine: null, newLine: n + 1 });
    if (i < old.length) body.push({ kind: 'context', text: shown.fresh[n]!, oldLine: ++o, newLine: ++n });
  }
  return body;
}

// Un signe invisible, ou qui retourne le texte, ferait lire autre chose que ce qui sera écrit.
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
/** Les lignes telles que la carte les montre. Un secret peut commencer à la ligne d'avant : le texte est lu en entier. */
function shownLines(text: string, raw: string[]): string[] {
  const masked = lines(masquerSecrets(text));
  return (masked.length === raw.length ? masked : raw.map(masquerSecrets)).map((line) => line.replace(INVISIBLE, '\ufffd'));
}

/** Les lignes changées et trois lignes autour, en morceaux, comme Git. */
function hunksOf(body: DiffLine[]): DiffHunk[] {
  const near = new Set<number>();
  body.forEach((line, at) => {
    if (line.kind !== 'context') for (let k = Math.max(0, at - CONTEXT); k <= Math.min(body.length - 1, at + CONTEXT); k += 1) near.add(k);
  });
  const hunks: DiffHunk[] = [];
  let budget = MAX_PREVIEW_LINES;
  for (let at = 0; at < body.length && budget > 0; at += 1) {
    if (!near.has(at)) continue;
    const from = at;
    while (near.has(at + 1)) at += 1;
    const part = body.slice(from, at + 1);
    const first = (key: 'oldLine' | 'newLine'): number => part.find((line) => line[key] !== null)?.[key] ?? 0;
    const count = (kind: 'add' | 'del'): number => part.filter((line) => line.kind !== kind).length;
    hunks.push({
      header: `@@ -${first('oldLine')},${count('add')} +${first('newLine')},${count('del')} @@`,
      lines: part.slice(0, budget),
    });
    budget -= part.length;
  }
  return hunks;
}

export interface CardPreview {
  diff: DiffFile[];
  explication: Explication;
}

/**
 * Ce qu'une carte montre avant d'écrire ou de supprimer un fichier : ses vraies lignes, et ce qu'elles font, calculé
 * (carte 12b). Un chemin refusé ou un extrait introuvable ne montre aucune ligne, et la carte le dit.
 */
export async function previewCard(root: string, tool: string, args: Record<string, unknown>): Promise<CardPreview> {
  const path = typeof args.path === 'string' ? args.path : '';
  const nothing = (): CardPreview => ({ diff: [], explication: expliquerChangement({ path, avant: null, apres: null }) });
  let relative: string;
  let before: string | null;
  try {
    const target = await resolveForWrite(root, path);
    relative = target.relative;
    before = existsSync(target.absolute) ? await readFile(target.absolute, 'utf8') : null;
  } catch {
    return nothing();
  }
  let after: string | null = null;
  // Les mêmes refus que l'outil : il n'écrira rien.
  if (tool === 'dev_create_file' ? before !== null : before === null) return nothing();
  if (tool === 'dev_create_file' || tool === 'dev_write_file') after = String(args.content ?? '');
  else if (tool === 'dev_edit_file') {
    const edit = applyExactEdit(before!, String(args.search ?? ''), String(args.replace ?? ''));
    if (!edit.ok) return nothing();
    after = edit.text;
  } else if (tool !== 'dev_delete_file') return nothing();
  const [old, fresh] = [before ? lines(before) : [], after ? lines(after) : []];
  const body = compare(old, fresh, { old: shownLines(before ?? '', old), fresh: shownLines(after ?? '', fresh) });
  return {
    diff: [
      {
        path: relative,
        oldPath: null,
        status: before === null ? 'added' : after === null ? 'deleted' : 'modified',
        binary: false,
        additions: body.filter((line) => line.kind === 'add').length,
        deletions: body.filter((line) => line.kind === 'del').length,
        hunks: hunksOf(body),
      },
    ],
    explication: expliquerChangement({ path: relative, avant: before, apres: after }),
  };
}
