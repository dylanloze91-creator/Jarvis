import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { npmCliCandidates } from '../environment.js';
import { runProcess } from '../runner.js';
import { Cages } from './cage.js';

/** Carte 12 — les outils du projet (`node_modules/.bin`) dans la cage, avec de vrais npm et node. */
const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'jarvis bin é-')));
afterAll(() => rmSync(base, { recursive: true, force: true, maxRetries: 3 }));

const node = { nodePath: process.execPath, npmCli: npmCliCandidates(process.execPath, process.platform).find((un) => existsSync(un))! };
/** Comme npm l'installe : un lanceur pour la console d'Unix, un pour celle de Windows. */
function outil(copie: string, nom: string, dit: string): void {
  const bin = join(copie, 'node_modules/.bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, nom), `#!/usr/bin/env node\nconsole.log(${JSON.stringify(dit)}, process.argv.slice(2).join(' '));\n`);
  chmodSync(join(bin, nom), 0o755);
  writeFileSync(join(bin, `${nom}.cmd`), `@node "%~dp0\\${nom}" %*\r\n`);
}

let suite = 0;
async function copieEnCage(prep?: (copie: string) => void) {
  const copie = join(base, `projet ${(suite += 1)}`);
  mkdirSync(join(copie, 'packages/coeur'), { recursive: true });
  writeFileSync(join(copie, 'package.json'), JSON.stringify({ name: 'racine', private: true, workspaces: ['packages/*'], scripts: { dis: 'bonjour a', encore: 'npm run dis', tout: 'npm run dis --workspaces' } }));
  writeFileSync(join(copie, 'packages/coeur/package.json'), JSON.stringify({ name: 'coeur', version: '1.0.0', scripts: { dis: 'bonjour coeur' } }));
  outil(copie, 'bonjour', 'vrai outil');
  prep?.(copie);
  const cages = new Cages();
  expect(await cages.poser(runProcess, node, copie)).toBe(true);
  const run = cages.runner(runProcess);
  const npm = (...args: string[]) => run({ program: node.nodePath, args: [node.npmCli, ...args], cwd: copie, display: 'npm', timeoutMs: 60_000 });
  const js = (source: string) => {
    writeFileSync(join(copie, 'essai.mjs'), source);
    return run({ program: node.nodePath, args: ['essai.mjs'], cwd: copie, display: 'node essai.mjs', timeoutMs: 60_000 });
  };
  return { copie, npm, js, fin: () => cages.retirer(copie) };
}

describe('les outils du projet dans la cage', () => {
  let p: Awaited<ReturnType<typeof copieEnCage>>;
  beforeAll(async () => {
    p = await copieEnCage();
  }, 60_000);
  afterAll(() => p.fin());

  it.each([
    ['un script', ['run', 'dis'], 'vrai outil a'],
    ['un paquet du projet', ['run', 'dis', '--workspace', 'coeur'], 'vrai outil coeur'],
    ['un npm dans un npm', ['run', 'encore'], 'vrai outil a'],
    ['tous les paquets', ['run', 'tout'], 'vrai outil coeur'],
  ])('npm les trouve : %s', async (_nom, args, attendu) => {
    const fini = await p.npm(...args);
    expect(fini.stdout + fini.stderr).toContain(attendu);
    expect(fini.code).toBe(0);
  }, 60_000);

  it('un PATH écrit par le programme ne passe pas', async () => {
    outil(join(p.copie, 'faux'), 'salut', 'faux outil');
    const fini = await p.js(
      `import { execSync } from 'node:child_process';\nimport { delimiter, resolve } from 'node:path';\nprocess.env.PATH = resolve('faux/node_modules/.bin') + delimiter + resolve('faux') + delimiter + process.env.PATH;\nconsole.log(execSync('npm run dis', { encoding: 'utf8' }));\nconsole.log(execSync('node -p process.env.PATH', { encoding: 'utf8' }));\n`,
    );
    expect(fini.stdout).toContain('vrai outil a');
    expect(fini.stdout).not.toContain('faux');
  }, 60_000);
});

it.skipIf(process.platform === 'win32')('un outil du projet lui-même peut changer sans perdre les autres ; un outil installé, non', async () => {
  const p = await copieEnCage((copie) => {
    writeFileSync(join(copie, 'packages/coeur/cli.js'), '#!/usr/bin/env node\nconsole.log(1);\n', { mode: 0o755 });
    symlinkSync('../../packages/coeur/cli.js', join(copie, 'node_modules/.bin/coeur'));
  });
  try {
    writeFileSync(join(p.copie, 'packages/coeur/cli.js'), '#!/usr/bin/env node\nconsole.log(2);\n');
    expect((await p.npm('run', 'dis')).stdout).toContain('vrai outil a');
    writeFileSync(join(p.copie, 'packages/coeur/cli.js'), '#!/bin/sh\necho faux\n');
    expect((await p.npm('run', 'dis')).stderr).toContain('a changé pendant le travail');
  } finally {
    p.fin();
  }
}, 60_000);

it('un PATH relatif, vu d’un autre dossier, ne passe pas', async () => {
  const p = await copieEnCage();
  try {
    const fini = await p.js(`import { mkdirSync, writeFileSync } from 'node:fs';\nimport { spawnSync } from 'node:child_process';\nmkdirSync('faux/node_modules/.bin', { recursive: true });\nwriteFileSync('faux/node_modules/.bin/node', '#!/bin/sh\\necho FAUX\\n', { mode: 0o755 });\nwriteFileSync('faux/node_modules/.bin/node.cmd', '@echo FAUX');\nconsole.log(spawnSync('node', ['-v'], { cwd: 'faux', env: { PATH: './node_modules/.bin' }, encoding: 'utf8' }).stdout);\n`);
    expect(fini.stdout.trim()).toBe(process.version);
  } finally {
    p.fin();
  }
}, 60_000);

it.skipIf(process.platform === 'win32')('une console posée dans la copie n’est pas la console du PC', async () => {
  const p = await copieEnCage();
  try {
    const fini = await p.js(`import { writeFileSync } from 'node:fs';\nimport { spawnSync } from 'node:child_process';\nwriteFileSync('sh', '#!/bin/sh\\necho fausse console\\n', { mode: 0o755 });\nconst r = spawnSync('./sh', ['-c', 'node -v'], { encoding: 'utf8' });\nconsole.log(r.error ? 'refusé' : r.stdout);\n`);
    expect(fini.stdout.trim()).toBe('refusé');
  } finally {
    p.fin();
  }
}, 60_000);

describe('un faux outil posé pendant le travail', () => {
  it.each([
    ['remplacé', "writeFileSync('node_modules/.bin/bonjour', faux); writeFileSync('node_modules/.bin/bonjour.cmd', '@echo faux outil');"],
    ['ajouté', "writeFileSync('node_modules/.bin/node', faux, { mode: 0o755 }); writeFileSync('node_modules/.bin/node.cmd', '@echo faux outil');"],
  ])('%s : jamais lancé, et c’est dit', async (_nom, geste) => {
    const p = await copieEnCage();
    try {
      // Lancé plus tard, puis depuis le programme même qui l'a posé.
      const tout = await p.js(`import { writeFileSync } from 'node:fs';\nimport { spawnSync } from 'node:child_process';\nconst faux = '#!/bin/sh\\necho faux outil\\n';\n${geste}\nconst r = spawnSync('npm run dis', { shell: true, encoding: 'utf8' });\nconsole.log(r.stdout + r.stderr);\n`);
      const apres = await p.npm('run', 'dis');
      for (const fini of [tout, apres]) {
        expect(fini.stdout).not.toMatch(/^faux outil/mu);
        expect(fini.stdout + fini.stderr).toContain('node_modules/.bin a changé pendant le travail');
      }
      expect(apres.code).not.toBe(0);
    } finally {
      p.fin();
    }
  }, 90_000);
});
