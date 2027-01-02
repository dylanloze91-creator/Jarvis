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

/** Au-delà, la comparaison ligne à ligne coûterait trop : tout l'ancien milieu, puis tout le nouveau. */
const MAX_CELLS = 4_000_000;
const CONTEXT = 3;

/** Les deux textes, ligne à ligne : ce qui reste, ce qui part, ce qui arrive. */
function compare(old: string[], fresh: string[]): DiffLine[] {
  let start = 0;
  while (start < old.length && start < fresh.length && old[start] === fresh[start]) start += 1;
  let end = 0;
  while (end < old.length - start && end < fresh.length - start && old[old.length - 1 - end] === fresh[fresh.length - 1 - end]) end += 1;
  const a = old.slice(start, old.length - end);
  const b = fresh.slice(start, fresh.length - end);
  const body: DiffLine[] = [];
  let [o, n] = [1, 1];
  const keep = (text: string): void => void body.push({ kind: 'context', text, oldLine: o++, newLine: n++ });
  const del = (text: string): void => void body.push({ kind: 'del', text, oldLine: o++, newLine: null });
  const add = (text: string): void => void body.push({ kind: 'add', text, oldLine: null, newLine: n++ });
  old.slice(0, start).forEach(keep);
  if (a.length * b.length > MAX_CELLS) {
    a.forEach(del);
    b.forEach(add);
  } else {
    // Plus longue suite commune : `common[i][j]` pour ce qui reste à lire de chaque côté.
    const width = b.length + 1;
    const common = new Uint32Array((a.length + 1) * width);
    for (let i = a.length - 1; i >= 0; i -= 1)
      for (let j = b.length - 1; j >= 0; j -= 1)
        common[i * width + j] = a[i] === b[j] ? common[(i + 1) * width + j + 1]! + 1 : Math.max(common[(i + 1) * width + j]!, common[i * width + j + 1]!);
    let [i, j] = [0, 0];
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        keep(a[i]!);
        i += 1;
        j += 1;
      } else if (i < a.length && (j >= b.length || common[(i + 1) * width + j]! >= common[i * width + j + 1]!)) del(a[i++]!);
      else add(b[j++]!);
    }
  }
  old.slice(old.length - end).forEach(keep);
  return body;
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
      // Une clé ou un mot de passe ne s'affiche pas, même pour demander un accord.
      lines: part.slice(0, budget).map((line) => ({ ...line, text: masquerSecrets(line.text) })),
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
  const body = compare(before ? lines(before) : [], after ? lines(after) : []);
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
