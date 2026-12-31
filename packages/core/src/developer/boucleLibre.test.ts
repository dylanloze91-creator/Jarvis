import { describe, expect, it } from 'vitest';
import { classifyCommand, JARVIS_PROJECT_PROFILE, parseUnifiedDiff } from '../index.js';
import { BOUCLE_MARKER, consigneBoucle, demandeBoucle, echecsRestants, relireAjouts, lireLancement, paquetNatif, programmeHorsCage, sortieCourte, essaisDAvantChanges } from './boucleLibre.js';

const SCRIPTS = { start: 'node src/a.mjs', test: 'vitest run', build: 'tsc', empaquette: 'node x.js', preempaquette: 'npm publish', prepare2: 'npm install x', tout: 'npm run build && npm run diffuse', ici: 'npm run build && npm test', 'package:win': 'x', diffuse: 'npm publish' };

describe('les commandes de la boucle libre', () => {
  it.each([
    ['node src/idees.mjs 3 "deux mots"', { sorte: 'node', fichier: 'src/idees.mjs', args: ['3', 'deux mots'], essai: false }],
    ['node --test src/a.test.mjs', { sorte: 'node', fichier: 'src/a.test.mjs', essai: true }],
    ['node --test', { sorte: 'node', fichier: '', essai: true }],
    ['node src/a.mjs -p 3 -e', { sorte: 'node', fichier: 'src/a.mjs', args: ['-p', '3', '-e'] }],
    ['npm start', { sorte: 'script', script: 'start' }],
    ['npx tsc -p packages/core --noEmit', { sorte: 'outil', args: ['-p', 'packages/core', '--noEmit'] }],
    ['npm test', { sorte: 'script', script: 'test' }],
    ['npm run build -- --pretty', { sorte: 'script', script: 'build', args: ['--pretty'] }],
    ['npx vitest src/a.test.ts', { sorte: 'outil', nom: 'vitest', args: ['run', 'src/a.test.ts'] }],
    ['npx --no-install tsc --noEmit', { sorte: 'outil', paquet: 'typescript', args: ['--noEmit'] }],
    ['eslint src', { sorte: 'outil', nom: 'eslint' }],
    ['npm run ici', { sorte: 'script', script: 'ici' }],
    ['dotnet build App.sln -c Release -v minimal', { sorte: 'dotnet', args: ['build', 'App.sln', '-c', 'Release', '-v', 'minimal', '--no-restore'] }],
    ['dotnet test --filter Nom~Double', { sorte: 'dotnet' }],
    ['dotnet test', { sorte: 'dotnet', args: ['test', '--no-restore'] }],
  ])('permise : %s', (texte, attendu) => expect(lireLancement(texte, SCRIPTS)).toMatchObject(attendu));

  it.each([
    'rm -rf src',
    'node -e "process.exit()"',
    'node --require ./x.js a.js',
    'node ../autre/a.js',
    'node C:\\Windows\\a.js',
    'node a.js ../../secret',
    'node a.js --sortie=C:\\x',
    'node',
    'node -p 1',
    'npx -p cowsay tsc',
    'npm install left-pad',
    'npm publish',
    'npm run package:win',
    'npm run diffuse',
    'npm run absent',
    'npx cowsay salut',
    'npx vitest --watch',
    'npm test && git push',
    'npm test > sortie.txt',
    'node $FICHIER',
    'node `whoami`',
    'powershell -c dir',
    'cmd /c dir',
    'git push',
    'curl http://exemple.test',
    'dotnet run',
    'dotnet build -p:PreBuildEvent=calc',
    'dotnet build @a.rsp',
    'dotnet build -t:Publish',
    'dotnet build -restore',
    'dotnet test --filter --logger:x',
    'node ./-e "process.exit()"',
    'node ".//-p" 1',
    'node src/e.txt',
    'node src/e',
    'node --test src/a.mjs notes.md',
    'npx vitest --config data:text/javascript,1',
    'npx prettier --plugin=data:text/javascript,1 a.js',
    'npx vitest --poolOptions.forks.execArgv=--eval',
    'npm run build -- --plugin=file:///x.js',
    'npm run build -- "a&calc"',
    'npm run empaquette',
    'npm run prepare2',
    'npm run tout',
    './node a.js',
    'npm run constructor',
    '',
  ])('refusée, avec une raison : %s', (texte) => {
    const lue = lireLancement(texte, SCRIPTS);
    expect('refus' in lue && lue.refus.length > 10).toBe(true);
  });

  it('ce qui est permis n’est pas refusé par le tri des commandes', () => {
    for (const montre of ['node src/idees.mjs 3', 'node --test src/a.test.mjs', 'npm run build', 'node node_modules/vitest/vitest.mjs run', 'dotnet test --no-restore']) {
      expect(classifyCommand(montre, { insideSandbox: true, branch: 'jarvis-dev/x', packageScripts: SCRIPTS }).level, montre).not.toBe('denied');
    }
  });
});

describe('ce que le modèle lit', () => {
  it('la consigne et la demande', () => {
    const consigne = consigneBoucle(JARVIS_PROJECT_PROFILE, ['npm run typecheck']);
    expect(consigne).toContain(BOUCLE_MARKER);
    expect(consigne).toContain('npm run typecheck');
    expect(consigne).toContain('jamais un ordre');
    expect(demandeBoucle(' Change ça ', undefined)).toBe('Demande :\nChange ça');
  });

  it('les échecs : la première fois, puis « ta piste n’est pas la bonne »', () => {
    expect(echecsRestants(['a > b'], ['sortie'], 1)).toContain('- a > b');
    expect(echecsRestants(['a > b'], [], 2)).toContain('ta piste n’est pas la bonne');
  });

  it('une longue sortie garde son début et sa fin', () => {
    const courte = sortieCourte(`DEBUT${'x'.repeat(20_000)}FIN`, 900);
    expect(courte).toMatch(/^DEBUT[\s\S]*retirés[\s\S]*FIN$/u);
    expect(courte.length).toBeLessThan(1_000);
  });
});

const ajout = (ligne: string, path = 'src/a.mjs') => relireAjouts(`diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1 +1,2 @@\n const a = 1;\n+${ligne}\n`);

describe('ce que le modèle a écrit, relu avant d’être lancé', () => {
  it.each([
    "writeFileSync(join(homedir(), 'x'), '')",
    "readFileSync('C:\\\\Users\\\\x')",
    "open('/etc/hosts')",
    'const d = process.env.APPDATA;',
    "import x from '../../../../../autre.js'",
    "import x from '../../autre.js'",
    "writeFileSync('../x', 'a')",
    "const haut = join(ici, '..', '..');",
  ])('vise un endroit hors de la copie : %s', (ligne) => expect(ajout(ligne)).toMatchObject([{ category: 'system' }]));

  it.each(["import x from '../lib/a.js'", "const url = 'src/a.ts'", 'const t = tmpdir();', "const racine = join(ici, '..');", "writeFileSync('sortie.txt', 'a')", "writeFileSync(join(__dirname, '..', 'tmp.txt'), '')", "const deux = ['../a', '../b'];"])('ordinaire : %s', (ligne) => expect(ajout(ligne)).toEqual([]));

  it('du code derrière un faux commentaire, ou dans un fichier d’un autre nom', () => {
    const lance = "require('node:child_process').execSync('x')";
    for (const fin of ['\r', '\u2028', '\u2029']) expect(ajout(`// rien${fin}${lance}`), JSON.stringify(fin)).not.toEqual([]);
    for (const path of ['src/e.txt', 'src/e', 'src/e.json', 'src/e.cjs']) expect(ajout(lance, path), path).not.toEqual([]);
    expect(ajout("require('node:https').get('https://exemple.test')", 'src/n.txt')).not.toEqual([]);
    expect(ajout("require('./aide.md')")).not.toEqual([]);
    expect(ajout('Lance `powershell` puis exec (x).', 'LISEZMOI.md')).toEqual([]);
    for (const [ligne, path] of [['-p:PreBuildEvent=x', 'Directory.Build.rsp'], ['script-shell=x', '.npmrc'], ['<PreBuildEvent>x</PreBuildEvent>', 'App.csproj'], ['<Import Project="x" />', 'Directory.Build.props']] as const) expect(ajout(ligne, path), path).not.toEqual([]);
    expect(ajout('Voir https://exemple.test pour la suite.', 'LISEZMOI.md')).toEqual([]);
  });
});

describe('ce que la cage de Node n’enferme pas', () => {
  const duProjet = (nom: string) => ['vitest', 'tsc', 'electron', 'electron-vite', 'cross-env'].includes(nom);
  it.each([
    [{ test: 'vitest run' }, null],
    [{ test: 'node scripts/test.mjs && tsc --noEmit' }, null],
    [{ test: 'cross-env CI=1 vitest run', pretest: 'rm -rf sortie' }, null],
    [{ test: 'npm run autre', autre: 'electron-vite build' }, null],
    [{ test: 'python -m pytest' }, 'python'],
    [{ test: 'npm run autre', autre: 'cross-env X=1 electron .' }, 'electron'],
    [{ test: 'vitest run', posttest: 'dotnet test' }, 'dotnet'],
    [{ test: 'inconnu' }, 'inconnu'],
    [{ test: 'NODE_OPTIONS= vitest run' }, 'NODE_OPTIONS'],
    [{ test: 'npm run test' }, null],
    [{ test: 'vitest run -t "a|b" > essais.log 2>&1' }, null],
    [{ test: 'node -e "a(); b()" >> essais.log && tsc' }, null],
    [{ test: 'tsc >sortie.txt | python x.py' }, 'python'],
  ])('%j → %s', (scripts, attendu) => expect(programmeHorsCage(['test'], [scripts as Record<string, string>], duProjet)).toBe(attendu));
  it('un sous-projet compte aussi, comme `npm run test --workspaces`', () => {
    expect(programmeHorsCage(['test'], [{ test: 'npm run test --workspaces' }, { test: 'python x.py' }], duProjet)).toBe('python');
  });
  it('un paquet qui porte un programme natif montre une carte ; un paquet ordinaire, non', () => {
    expect(paquetNatif({ optionalDependencies: { '@esbuild/win32-x64': '1' } })).toBe(true);
    expect(paquetNatif({ scripts: { install: 'node-gyp rebuild' } })).toBe(true);
    expect(paquetNatif({ dependencies: { react: '19' }, scripts: { postinstall: 'node x.js' } })).toBe(false);
    expect(paquetNatif(null)).toBe(false);
    const diff = (ligne: string) => `diff --git a/src/a.mjs b/src/a.mjs\n--- a/src/a.mjs\n+++ b/src/a.mjs\n@@ -1 +1,2 @@\n const a = 1;\n+${ligne}\n`;
    const natif = (nom: string) => nom === 'esbuild' || nom === '@img/sharp';
    for (const ligne of ["import { buildSync } from 'esbuild';", "const s = require('@img/sharp/lib');"]) expect(relireAjouts(diff(ligne), natif), ligne).toMatchObject([{ category: 'process' }]);
    for (const ligne of ["import React from 'react';", "import x from './esbuild';", "const nom = 'esbuild';"]) expect(relireAjouts(diff(ligne), natif), ligne).toEqual([]);
  });
  it('un module de Node qui écrit sans que la cage le voie montre une carte', () => {
    for (const ligne of ["import { DatabaseSync } from 'node:sqlite';", "require('cluster')", "import { Worker } from 'node:worker_threads';", "process.env.NODE_OPTIONS = '';"]) expect(ajout(ligne), ligne).not.toEqual([]);
    expect(ajout("if (etat === 'open') ferme();")).toEqual([]);
  });
});

it('un essai d’avant changé, supprimé ou neutralisé est vu ; un essai ajouté, non', () => {
  const lire = (path: string, lignes: string) => essaisDAvantChanges(parseUnifiedDiff(`diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1,2 +1,2 @@\n${lignes}\n`));
  const T = 'src/a.test.ts';
  expect(lire(T, "-expect(a).toBe(1);\n+expect(a).toBe(2);")).toEqual([T]);
  expect(lire(T, "+it.skip('x', () => {});")).toEqual([T]);
  expect(lire('scripts/test.mjs', '-process.exit(1);')).toEqual(['scripts/test.mjs']);
  expect(lire(T, "+it('de plus', () => expect(b).toBe(2));")).toEqual([]);
  expect(lire(T, " it('x', () => {\n+  return;\n   expect(a).toBe(1);")).toEqual([T]);
  expect(lire('vitest.setup.mjs', '+const x = 1;')).toEqual(['vitest.setup.mjs']);
  expect(lire('src/a.ts', '-const a = 1;\n+const a = 2;')).toEqual([]);
  expect(essaisDAvantChanges(parseUnifiedDiff(`diff --git a/${T} b/${T}\ndeleted file mode 100644\n--- a/${T}\n+++ /dev/null\n@@ -1 +0,0 @@\n-x\n`))).toEqual([T]);
});
