import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { deliverFile } from './deliverFile.js';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'jarvis-livre-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

const git = (...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.test', ...args], {
    cwd: dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });

it('un fichier déjà posé par la fusion ne redevient pas « modifié » avec d’autres fins de ligne', async () => {
  git('init', '-q');
  git('config', 'core.autocrlf', 'true');
  const pose = join(dir, 'page.js');
  writeFileSync(pose, 'un\r\ndeux\r\n');
  git('add', 'page.js');
  git('commit', '-qm', 'fusion');
  const isole = mkdtempSync(join(tmpdir(), 'jarvis-isole-'));
  try {
    writeFileSync(join(isole, 'page.js'), 'un\ndeux\n');
    await deliverFile(join(isole, 'page.js'), pose);
    expect(git('status', '--porcelain')).toBe('');
    expect(readFileSync(pose, 'utf8')).toBe('un\r\ndeux\r\n');

    // Un vrai changement, ou un fichier absent, est toujours recopié.
    writeFileSync(join(isole, 'page.js'), 'un\ntrois\n');
    await deliverFile(join(isole, 'page.js'), pose);
    expect(readFileSync(pose, 'utf8')).toBe('un\ntrois\n');
    await deliverFile(join(isole, 'page.js'), join(dir, 'neuf', 'page.js'));
    expect(readFileSync(join(dir, 'neuf', 'page.js'), 'utf8')).toBe('un\ntrois\n');
  } finally {
    rmSync(isole, { recursive: true, force: true });
  }
});
