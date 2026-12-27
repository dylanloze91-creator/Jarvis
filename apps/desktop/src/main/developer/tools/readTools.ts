import { readFile, stat } from 'node:fs/promises';
import { z } from 'zod';
import { defineTool, protectedRepoPath, toolSuccess, type RegisteredTool } from '@jarvis/core';
import { GIT_SAFE, fail, guarded, type ReadToolDeps } from './common.js';
import { createGitReadTools } from './gitTools.js';
import { resolveInRepo } from './jail.js';
import { createPackageDocsTool } from './packageDocs.js';

function git(deps: ReadToolDeps, root: string, args: string[], display: string) {
  return deps.run({
    program: 'git',
    args: [...GIT_SAFE, ...args],
    cwd: root,
    timeoutMs: 20_000,
    display,
    maxBytes: 400_000,
  });
}

/** Des lignes entières, en `max` caractères au plus : le modèle sait où reprendre. */
function clipLines(
  lines: readonly string[],
  first: number,
  max: number,
): { text: string; last: number; cutLine: boolean } {
  let size = 0;
  let count = 0;
  for (const line of lines) {
    const next = size + line.length + (count ? 1 : 0);
    if (next > max) break;
    size = next;
    count += 1;
  }
  if (count === 0) return { text: (lines[0] ?? '').slice(0, max), last: first, cutLine: true };
  return { text: lines.slice(0, count).join('\n'), last: first + count - 1, cutLine: false };
}

const MAX_CONTEXT_BLOCKS = 20;

/** Les lignes autour de chaque résultat, relues dans le fichier ; les passages qui se touchent sont réunis. */
async function withContext(
  root: string,
  matches: ReadonlyArray<{ file: string; line: number }>,
  around: number,
): Promise<string> {
  const byFile = new Map<string, number[]>();
  for (const { file, line } of matches) byFile.set(file, [...(byFile.get(file) ?? []), line]);
  const blocks: string[] = [];
  let skipped = 0;
  for (const [name, hits] of byFile) {
    const spans: Array<[number, number]> = [];
    for (const line of hits) {
      const last = spans.at(-1);
      if (last && line - around <= last[1] + 1) last[1] = line + around;
      else spans.push([Math.max(1, line - around), line + around]);
    }
    const room = MAX_CONTEXT_BLOCKS - blocks.length;
    skipped += Math.max(0, spans.length - room);
    if (room <= 0) continue;
    let lines: string[];
    try {
      lines = (await readFile((await resolveInRepo(root, name)).absolute, 'utf8')).split(/\r?\n/);
    } catch {
      continue;
    }
    for (const [from, to] of spans.slice(0, room)) {
      const end = Math.min(to, lines.length);
      const text = lines.slice(from - 1, end).map((line) => line.slice(0, 300));
      blocks.push(`${name}, lignes ${from} à ${end} :\n${text.join('\n')}`);
    }
  }
  if (skipped) blocks.push(`[${skipped} autre(s) passage(s) non montré(s) : précise la recherche]`);
  return blocks.join('\n\n');
}

export function createReadTools(deps: ReadToolDeps): RegisteredTool[] {
  return [
    defineTool({
      name: 'dev_read_file',
      description:
        'Lit un fichier de la copie de travail (chemin relatif). Gros fichier : fromLine et lineCount lisent seulement une partie ; dev_search_code donne les numéros de ligne. Jamais .git/, node_modules ni fichiers secrets.',
      risk: 'safe',
      schema: z.object({
        path: z.string().min(1).max(400),
        maxChars: z.number().int().min(200).max(100_000).default(20_000),
        fromLine: z.number().int().min(1).optional(),
        lineCount: z.number().int().min(1).max(5_000).optional(),
      }),
      execute: ({ path, maxChars, fromLine, lineCount }) =>
        guarded(deps.getRoot, async (root) => {
          const file = await resolveInRepo(root, path);
          const info = await stat(file.absolute);
          if (info.isDirectory()) return fail('definitive', `« ${file.relative} » est un dossier.`);
          if (info.size > 2_000_000)
            return fail('definitive', `« ${file.relative} » est trop gros (${info.size} octets).`);
          const raw = await readFile(file.absolute);
          if (raw.includes(0))
            return fail('definitive', `« ${file.relative} » est un fichier binaire.`);
          const text = raw.toString('utf8');
          const all = text.split('\n');
          const lines = all.length;
          const first = fromLine ?? 1;
          if (first > lines)
            return fail(
              'recoverable',
              `« ${file.relative} » n’a que ${lines} lignes : fromLine ne peut pas valoir ${first}.`,
            );
          const wanted = all.slice(first - 1, lineCount ? first - 1 + lineCount : undefined);
          const { text: shown, last, cutLine } = clipLines(wanted, first, maxChars);
          const clipped = last < lines;
          const partial = first > 1 || clipped;
          // Une ligne plus longue que la place : la suite se lit avec un maxChars plus grand.
          const next = cutLine
            ? `\n[ligne ${last} coupée à ${maxChars} caractères]`
            : clipped
              ? `\n[suite : fromLine=${last + 1}]`
              : '';
          return toolSuccess(
            `Fichier ${file.relative} (${lines} lignes)${partial ? `, lignes ${first} à ${last}` : ''} :\n${shown}${next}`,
            {
              path: file.relative,
              text: shown,
              lines,
              clipped: clipped || cutLine,
              fromLine: first,
              toLine: last,
            },
          );
        }),
    }),
    defineTool({
      name: 'dev_search_code',
      description:
        'Cherche un texte dans le code suivi par git (git grep). context : nombre de lignes montrées autour de chaque résultat (0 à 5). mode « count » : nombre de lignes par fichier.',
      risk: 'safe',
      schema: z.object({
        pattern: z.string().max(300).default(''),
        path: z.string().max(400).optional(),
        regex: z.boolean().default(false),
        ignoreCase: z.boolean().default(false),
        maxResults: z.number().int().min(1).max(2_000).default(200),
        mode: z.enum(['matches', 'count']).default('matches'),
        context: z.number().int().min(0).max(5).default(0),
      }),
      execute: ({ pattern, path, regex, ignoreCase, maxResults, mode, context }) =>
        guarded(deps.getRoot, async (root) => {
          const pathspec = path ? [(await resolveInRepo(root, path)).relative || '.'] : [];
          const args = [
            'grep',
            '-I',
            '--no-color',
            '--full-name',
            mode === 'count' ? '-c' : '-n',
            regex || mode === 'count' ? '-E' : '-F',
          ];
          if (ignoreCase) args.push('-i');
          args.push('-e', mode === 'count' && !pattern ? '' : pattern, '--', ...pathspec);
          if (mode === 'matches' && !pattern)
            return fail('definitive', 'Donne un texte à chercher.');
          const outcome = await git(deps, root, args, 'git grep');
          if (outcome.code !== 0 && outcome.code !== 1)
            return fail(
              'recoverable',
              `git grep a échoué : ${outcome.error ?? outcome.stderr.trim()}`,
            );
          const rows = outcome.stdout
            .split('\n')
            .map((line) => line.replace(/\r$/, ''))
            .filter((line) => line.trim());
          if (mode === 'count') {
            const counts: Record<string, number> = {};
            for (const row of rows) {
              const index = row.lastIndexOf(':');
              const file = row.slice(0, index);
              if (!protectedRepoPath(file)) counts[file] = Number(row.slice(index + 1)) || 0;
            }
            return toolSuccess(`${Object.keys(counts).length} fichiers comptés.`, { counts });
          }
          const matches = rows
            .map((row) => {
              const match = /^(.*?):(\d+):(.*)\r?$/.exec(row);
              return match
                ? { file: match[1]!, line: Number(match[2]), text: match[3]!.slice(0, 300) }
                : null;
            })
            .filter(
              (item): item is { file: string; line: number; text: string } =>
                item !== null && !protectedRepoPath(item.file),
            );
          const shown = matches.slice(0, maxResults);
          if (!shown.length)
            return toolSuccess(`Aucun résultat pour « ${pattern} ».`, { matches: [], total: 0 });
          const content = context
            ? await withContext(root, shown, context)
            : shown.map((m) => `${m.file}:${m.line}: ${m.text.trim()}`).join('\n');
          const more =
            matches.length > shown.length
              ? `\n[${shown.length} résultats montrés sur ${matches.length} : précise la recherche ou le dossier]`
              : '';
          return toolSuccess(`${content}${more}`, { matches: shown, total: rows.length });
        }),
    }),
    ...createGitReadTools(deps),
    createPackageDocsTool(deps),
  ];
}
