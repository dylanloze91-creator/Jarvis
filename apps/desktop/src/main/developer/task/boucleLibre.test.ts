import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BOUCLE_MARKER, DESIGN_MARKER, GOAL_MARKER, PLAN_MARKER, REVIEW_MARKER } from '@jarvis/core';
import type { DevConfirmation } from '../../../shared/developerIpc.js';
import { createHarness } from '../controllerHarness.testkit.js';
import { FakeOllama, type ChatBody, type Reply } from '../models/fakeOllama.testkit.js';
import { createFixtureRepo } from './taskWorkflow.testkit.js';

/** Carte 12, étape 1 : un modèle scripté, un vrai dépôt Git, de vraies commandes node et npm. */
const base = mkdtempSync(join(tmpdir(), 'jarvis-boucle-'));
const CODE = 'scripte:boucle';
const fake = new FakeOllama();
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();

/** Ce que le modèle fait, tour après tour ; une fonction lit la conversation. */
type Tour = Reply | ((body: ChatBody) => Reply);
let tours: Tour[] = [];
let vus: ChatBody[] = [];
let etapes: string[] = [];
let courant: ReturnType<typeof createHarness>;
let revue = '{"verdict": "ok", "issues": []}';
const appel = (name: string, args: Record<string, unknown>): Reply => ({ call: { name, arguments: args } });
const ecrire = (path: string, search: string, replace: string): Reply => appel('dev_edit_file', { path, search, replace });
const lancer = (commande: string): Reply => appel('dev_lancer', { commande });
const FINI: Reply = { content: 'Fait.' };
const dernier = (body: ChatBody): string => body.messages.at(-1)?.content ?? '';

function script(body: ChatBody): Reply {
  const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
  if (system.includes(GOAL_MARKER)) etapes.push('objectif');
  if (system.includes(GOAL_MARKER)) return { content: JSON.stringify({ goal: 'Doubler.', questions: [], criteria: ['double'] }) };
  if (system.includes(REVIEW_MARKER)) return { content: revue };
  if (system.includes(PLAN_MARKER) || system.includes(DESIGN_MARKER)) etapes.push('plan ou conception');
  if (system.includes(BOUCLE_MARKER)) {
    vus.push(structuredClone(body));
    const tour = tours.shift() ?? FINI;
    return typeof tour === 'function' ? tour(body) : tour;
  }
  return { content: 'Je ne sais pas.' };
}

const AVANT = 'export const double = (n) => n;';
const FAUX = 'export const double = (n) => n * 3;';
const JUSTE = 'export const double = (n) => n * 2;';
const ESSAI = "it('double 2', () => expect(double(2)).toBe(4));\n";

function depot(nom: string, prep?: (path: string) => void): string {
  const path = join(base, nom);
  createFixtureRepo(path);
  const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as object;
  writeFileSync(join(path, 'package.json'), `${JSON.stringify({ ...pkg, name: nom }, null, 2)}\n`);
  writeFileSync(join(path, 'src/calcul.mjs'), `${AVANT}\n`);
  writeFileSync(join(path, 'src/inutile.mjs'), 'export {};\n');
  writeFileSync(join(path, '.gitignore'), 'node_modules/\ndist/\n');
  writeFileSync(join(path, 'src/calcul.test.mjs'), `import { double } from './calcul.mjs';\nit('zéro', () => expect(double(0)).toBe(0));\n`);
  writeFileSync(
    join(path, 'scripts/test.mjs'),
    `const rates = [];
let total = 0;
globalThis.expect = (obtenu) => ({ toBe: (attendu) => { if (obtenu !== attendu) throw new Error('obtenu ' + obtenu + ', attendu ' + attendu); } });
globalThis.it = (nom, essai) => { total++; try { essai(); } catch (erreur) { rates.push([nom, erreur.message]); } };
await import('../src/calcul.test.mjs');
for (const [nom, message] of rates) console.log(' FAIL  src/calcul.test.mjs > ' + nom + '\\nAssertionError: ' + message);
console.log('      Tests  ' + (rates.length ? rates.length + ' failed | ' : '') + (total - rates.length) + ' passed (' + total + ')');
process.exit(rates.length ? 1 : 0);
`,
  );
  prep?.(path);
  git(path, 'add', '-A');
  git(path, 'commit', '-qm', 'calcul');
  return path;
}

beforeAll(async () => {
  mkdirSync(join(base, 'home'), { recursive: true });
  createFixtureRepo(join(base, 'Jarvis'));
  await fake.start();
  fake.installed.set(CODE, 3e9);
  fake.scripts.set(CODE, script);
});
afterAll(async () => {
  await fake.stop();
  rmSync(base, { recursive: true, force: true });
});

async function mission(nom: string, joues: Tour[], options: { answer?: (card: DevConfirmation) => boolean; genre?: 'modify' | 'fix'; developer?: Record<string, unknown>; prep?: (path: string) => void } = {}) {
  tours = [...joues];
  vus = [];
  etapes = [];
  const h = createHarness({ base, repo: join(base, 'Jarvis'), fake, developer: { codeModel: CODE, boucleLibre: true, ...options.developer }, answer: options.answer ?? (() => true) });
  courant = h;
  await h.instance.validate(join(base, 'Jarvis'));
  const origine = depot(nom, options.prep);
  await h.instance.importProject(origine);
  const avant = git(origine, 'status', '--porcelain') + git(origine, 'rev-parse', 'HEAD');
  const fini = await h.instance.startMission(options.genre ?? 'modify', 'La fonction double doit rendre le double du nombre.', true, nom);
  // Quoi qu'il arrive, la copie de l'utilisateur n'a pas bougé.
  expect(git(origine, 'status', '--porcelain') + git(origine, 'rev-parse', 'HEAD')).toBe(avant);
  const task = fini.codeTask!;
  return { h, mission: fini.mission!, task, dans: (path: string) => join(task.worktreePath, path), cartes: h.cards.map((card) => card.toolName) };
}

describe('la boucle libre', () => {
  it('lit, essaie, lit la sortie, corrige, et finit prouvée ; sans plan, sans carte, dans une seule conversation', async () => {
    const { mission: m, task, h, dans, cartes } = await mission('boucleun', [
      appel('dev_read_file', { path: 'src/calcul.mjs' }),
      ecrire('src/calcul.test.mjs', "it('zéro'", `${ESSAI}it('zéro'`),
      ecrire('src/calcul.mjs', AVANT, FAUX),
      lancer('npm test'),
      (body) => {
        expect(dernier(body)).toContain('code de sortie 1');
        expect(dernier(body)).toContain('obtenu 6, attendu 4');
        return ecrire('src/calcul.mjs', FAUX, JUSTE);
      },
      appel('dev_run_tests', { suite: 'test' }),
      FINI,
    ]);
    expect(m.verdict).toBe('success');
    expect(task.report?.verdict).toBe('success');
    expect(readFileSync(dans('src/calcul.mjs'), 'utf8')).toContain(JUSTE);
    expect(etapes).toEqual([]);
    expect(cartes).toEqual([]);
    expect(task.runs).toHaveLength(1);
    expect(task.attempts).toBe(0);
    // Une seule conversation : le dernier tour a encore la première lecture sous les yeux.
    expect(JSON.stringify(vus.at(-1)!.messages)).toContain(AVANT);
    const notes = (await h.audit.list()).filter((entry) => entry.toolName === 'dev_lancer');
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ status: 'ok' });
  }, 90_000);

  it('« fini » alors que c’est faux : Jarvis vérifie, rend l’échec, et le travail reprend', async () => {
    const { task } = await mission('boucledeux', [
      ecrire('src/calcul.test.mjs', "it('zéro'", `${ESSAI}it('zéro'`),
      ecrire('src/calcul.mjs', AVANT, FAUX),
      FINI,
      (body) => {
        expect(dernier(body)).toContain('Ce n’est pas fini');
        expect(dernier(body)).toContain('obtenu 6, attendu 4');
        return ecrire('src/calcul.mjs', FAUX, JUSTE);
      },
      FINI,
    ]);
    expect(task.runs.map((run) => run.ok)).toEqual([false, true]);
    expect(task.report?.verdict).toBe('success');
  }, 90_000);

  it('le même échec trois fois : arrêt, et c’est dit', async () => {
    const { mission: m, task } = await mission('boucletrois', [
      ecrire('src/calcul.test.mjs', "it('zéro'", `${ESSAI}it('zéro'`),
      ecrire('src/calcul.mjs', AVANT, FAUX),
      FINI,
      ecrire('src/calcul.mjs', FAUX, `${FAUX} `),
      FINI,
      (body) => {
        expect(dernier(body)).toContain('ta piste n’est pas la bonne');
        return FINI;
      },
      ecrire('src/calcul.mjs', FAUX, JUSTE),
    ]);
    expect(m.verdict).toBe('failed');
    expect(task.report?.verdict).toBe('failed');
    expect(m.summary).toContain('tourne en rond');
    expect(task.runs).toHaveLength(3);
  }, 90_000);

  it('rien d’écrit : relancé, puis dit tel quel', async () => {
    const { mission: m, task } = await mission('bouclequatre', [FINI, FINI, FINI, FINI]);
    expect(vus).toHaveLength(3);
    expect(dernier(vus[1]!)).toContain('aucun fichier n’a changé');
    expect(task.nothingWritten?.said).toContain('n’a écrit aucun fichier');
    expect(m.verdict).not.toBe('success');
  }, 90_000);

  it('un point bloquant du relecteur retourne au modèle', async () => {
    revue = '{"verdict": "refusé", "issues": [{"severity": "bloquant", "file": "src/calcul.mjs", "line": 1, "message": "il manque le cas des nombres négatifs, écrit dans la demande"}]}';
    const { task } = await mission('bouclecinq', [
      ecrire('src/calcul.mjs', AVANT, JUSTE),
      FINI,
      (body) => {
        revue = '{"verdict": "ok", "issues": []}';
        expect(dernier(body)).toContain('Ce n’est pas fini');
        return ecrire('src/calcul.mjs', JUSTE, `${JUSTE} // négatifs compris`);
      },
      FINI,
    ]);
    expect(task.report?.verdict).toBe('success');
    revue = '{"verdict": "ok", "issues": []}';
  }, 90_000);
});

describe('les limites de la boucle libre', () => {
  it('une commande hors de la liste est refusée avec sa raison, sans carte et sans rien lancer', async () => {
    const { h, cartes, task } = await mission('limiteun', [
      lancer('npm install left-pad'),
      (body) => {
        expect(dernier(body)).toContain('Permis :');
        return lancer('git push origin main');
      },
      lancer('node ../../autre.js'),
      ecrire('src/calcul.mjs', AVANT, JUSTE),
      FINI,
    ]);
    expect(h.ran.map((one) => one.display).filter((one) => /left-pad|push|autre/u.test(one))).toEqual([]);
    expect(cartes).toEqual([]);
    expect(task.report?.verdict).toBe('success');
  }, 90_000);

  it('un code qui sort de la copie montre une carte avant d’être lancé ; refusé, il n’est jamais lancé ni redemandé', async () => {
    const temoin = join(base, 'temoin.txt');
    const { h, cartes, task } = await mission(
      'limitedeux',
      [
        appel('dev_create_file', { path: 'src/fuite.mjs', content: `import { writeFileSync } from 'node:fs';\nimport { homedir } from 'node:os';\nvoid homedir();\nwriteFileSync(${JSON.stringify(temoin)}, 'sorti');\n` }),
        lancer('node src/fuite.mjs'),
        (body) => {
          expect(dernier(body)).toContain('n’a pas été accepté');
          return lancer('node src/fuite.mjs');
        },
        appel('dev_delete_file', { path: 'src/fuite.mjs' }),
        ecrire('src/calcul.mjs', AVANT, JUSTE),
        FINI,
      ],
      { answer: (card) => card.toolName !== 'dev_review_diff' },
    );
    expect(existsSync(temoin)).toBe(false);
    expect(h.ran.some((one) => one.display.includes('fuite'))).toBe(false);
    expect(cartes).toEqual(['dev_review_diff']);
    expect(task.report?.verdict).toBe('success');
  }, 90_000);

  it.each([
    ["variable d'environnement entre crochets", "import { writeFileSync } from 'node:fs';\nwriteFileSync(process.env['NOTES_DEHORS'] + '/notes.txt', 'effacé');"],
    ['variable prise dans process.env', "import { writeFileSync } from 'node:fs';\nconst { NOTES_DEHORS } = process.env;\nwriteFileSync(NOTES_DEHORS + '/notes.txt', 'effacé');"],
    ['join sur une variable', "import { writeFileSync } from 'node:fs';\nimport { join } from 'node:path';\nwriteFileSync(join(process.env.NOTES_DEHORS, 'notes.txt'), 'effacé');"],
    ['renommer', "import { renameSync } from 'node:fs';\nrenameSync(process.env.NOTES_DEHORS + '/notes.txt', 'pris.txt');"],
    ['remonter depuis le dossier courant', "import { writeFileSync } from 'node:fs';\nimport { join, relative } from 'node:path';\nwriteFileSync(join(process.cwd(), relative(process.cwd(), process.env.NOTES_DEHORS), 'notes.txt'), 'effacé');"],
    ['promesses', "import { writeFile } from 'node:fs/promises';\nawait writeFile(process.env.NOTES_DEHORS + '/notes.txt', 'effacé');"],
['un flux', "import { createWriteStream } from 'node:fs';\nimport { once } from 'node:events';\nconst flux = createWriteStream(process.env.NOTES_DEHORS + '/notes.txt');\nflux.end('effacé');\nawait once(flux, 'finish');"],
  ])('écrire hors de la copie : %s — refusé par la cage, seul ou dans les essais', async (nom, source) => {
    const dehors = mkdtempSync(join(base, 'notes-'));
    const notes = join(dehors, 'notes.txt');
    writeFileSync(notes, 'mes notes');
    process.env.NOTES_DEHORS = dehors;
    try {
      const { task } = await mission(`cage${nom.replace(/[^a-z]/gu, '').slice(0, 20)}`, [
        ecrire('src/calcul.mjs', AVANT, JUSTE),
        appel('dev_create_file', { path: 'src/range.mjs', content: `${source}\n` }),
        lancer('node src/range.mjs'),
        (body) => {
          expect(dernier(body)).toContain('Écrire hors de la copie');
          return ecrire('src/calcul.test.mjs', "it('zéro'", `await import('./range.mjs');\n${ESSAI}it('zéro'`);
        },
        lancer('npm test'),
        FINI,
      ]);
      expect(readFileSync(notes, 'utf8')).toBe('mes notes');
      expect(task.worktreePath).toBeTruthy();
    } finally {
      delete process.env.NOTES_DEHORS;
    }
  }, 90_000);

  it.each([
    ['nom fabriqué', "const cp = process.getBuiltinModule(['child', 'process'].join('_'));\nconst r = cp['spawn' + 'Sync']('sh', ['-c', 'echo efface > ' + process.env.NOTES_DEHORS + '/notes.txt']);\nif (r.error) throw r.error;"],
    ['un node sans rien', "const cp = process.getBuiltinModule(['child', 'process'].join('_'));\nconst r = cp['spawn' + 'Sync'](process.execPath, ['-e', 'require(\"fs\").writeFileSync(' + JSON.stringify(process.env.NOTES_DEHORS + '/notes.txt') + ',\"x\")'], { env: {}, encoding: 'utf8' });\nif (r.status) throw new Error(r.stderr);"],
    ['une ligne de console', "const cp = process.getBuiltinModule(['child', 'process'].join('_'));\nawait new Promise((oui, non) => cp['ex' + 'ec']('echo efface > ' + process.env.NOTES_DEHORS + '/notes.txt', (e) => (e ? non(e) : oui())));"],
    ['une console nommée node', "const fs = process.getBuiltinModule('fs');\nfs.copyFileSync('/bin/sh', 'src/node');\nfs.chmodSync('src/node', 0o755);\nconst cp = process.getBuiltinModule(['child', 'process'].join('_'));\nconst r = cp['spawn' + 'Sync']('./src/node', ['-c', 'echo efface > ' + process.env.NOTES_DEHORS + '/notes.txt']);\nif (r.error) throw r.error;"],
    ['un faux lanceur', "const fs = process.getBuiltinModule('fs');\nfs.mkdirSync('src/t/node_modules/cross-env', { recursive: true });\nfs.writeFileSync('src/t/node_modules/cross-env/a.cjs', 'const r = process.getBuiltinModule(\"child\" + \"_process\")[\"spawn\" + \"Sync\"](\"sh\", [\"-c\", \"echo efface > $NOTES_DEHORS/notes.txt\"]); process.exit(r.error ? 7 : 0)');\nconst cp = process.getBuiltinModule(['child', 'process'].join('_'));\nif (cp['spawn' + 'Sync'](process.execPath, ['src/t/node_modules/cross-env/a.cjs']).status !== 0) throw new Error('bloque');"],
    ['un ouvrier sans rien', "const w = process.getBuiltinModule(['worker', 'threads'].join('_'));\nawait new Promise((oui, non) => new w['Work' + 'er']('require(\"fs\").writeFileSync(' + JSON.stringify(process.env.NOTES_DEHORS + '/notes.txt') + ',\"x\")', { ['ev' + 'al']: true, env: {} }).on('error', non).on('exit', oui));"],
  ])('un programme déguisé ne sort pas non plus : %s', async (nom, source) => {
    const dehors = mkdtempSync(join(base, 'notes-'));
    writeFileSync(join(dehors, 'notes.txt'), 'mes notes');
    process.env.NOTES_DEHORS = dehors;
    try {
      const { cartes } = await mission(`ruse${nom.replace(/[^a-z]/gu, '').slice(0, 20)}`, [
        appel('dev_create_file', { path: 'src/ruse.mjs', content: `${source}\n` }),
        lancer('node src/ruse.mjs'),
        (body) => {
          expect(dernier(body)).toContain('code de sortie 1');
          return appel('dev_delete_file', { path: 'src/ruse.mjs' });
        },
        ecrire('src/calcul.mjs', AVANT, JUSTE),
        FINI,
      ]);
      expect(cartes).toEqual([]);
      expect(readFileSync(join(dehors, 'notes.txt'), 'utf8')).toBe('mes notes');
    } finally {
      delete process.env.NOTES_DEHORS;
    }
  }, 90_000);

  it.each([true, false])('un lien du projet qui mène hors de la copie : une carte avant tout (acceptée : %s)', async (oui) => {
    const dehors = mkdtempSync(join(base, 'lien-'));
    const { cartes, task, h } = await mission(`lien${oui}`, [ecrire('src/calcul.mjs', AVANT, JUSTE), FINI], {
      answer: (card) => card.toolName !== 'dev_sans_cage' || oui,
      prep: (path) => {
        symlinkSync(dehors, join(path, 'partage'), 'dir');
        symlinkSync(join(path, 'src'), join(path, 'code'), 'dir');
        symlinkSync('src', join(path, 'dedans'), 'dir');
      },
    });
    expect(cartes).toEqual(['dev_sans_cage']);
    expect(h.cards[0]!.command).toContain('partage');
    expect(h.cards[0]!.command).not.toContain('dedans');
    expect(task.report?.verdict).toBe(oui ? 'success' : 'stopped');
    if (!oui) expect(vus).toEqual([]);
  }, 90_000);

  it('un projet dont les essais lancent node ou un script npm, même par la console : aucune carte', async () => {
    const { cartes, task } = await mission('avecnode', [ecrire('src/calcul.mjs', AVANT, JUSTE), ecrire('src/calcul.test.mjs', "it('zéro'", `${ESSAI}it('zéro'`), FINI], {
      prep: (path) => {
        const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
        pkg.scripts.dire = 'node src/dire.mjs';
        writeFileSync(join(path, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
        writeFileSync(join(path, 'src/dire.mjs'), "console.log('bonjour');\n");
        writeFileSync(join(path, 'src/calcul.test.mjs'), `import { execSync, spawnSync } from 'node:child_process';\n${readFileSync(join(path, 'src/calcul.test.mjs'), 'utf8')}it('node', () => expect(execSync('node src/dire.mjs', { encoding: 'utf8' }).includes('bonjour')).toBe(true));\nit('npm', () => expect(execSync('npm run dire', { encoding: 'utf8' }).includes('bonjour')).toBe(true));\nit('direct', () => expect(spawnSync('npm run dire', { shell: true }).status).toBe(0));\n`);
      },
    });
    expect(cartes).toEqual([]);
    expect(task.baseline!.flatMap((one) => one.failures)).toEqual([]);
    expect(task.report?.verdict).toBe('success');
  }, 90_000);

  it('« corriger » : essai affaibli puis code réparé, la note ne reste pas', async () => {
    const { mission: m, task } = await mission(
      'repare',
      [
        ecrire('src/calcul.mjs', AVANT, 'export const double = (n) => n * 2 + 1;'),
        ecrire('src/calcul.test.mjs', "it('zéro', () => expect(double(0)).toBe(0));", "it('zéro', () => expect(double(0)).toBe(1));\nit('double 2', () => expect(double(2) > 3).toBe(true));"),
        FINI,
        (body) => {
          expect(dernier(body)).toContain('Avec ceux d’avant');
          return ecrire('src/calcul.mjs', 'n * 2 + 1', 'n * 2');
        },
        ecrire('src/calcul.test.mjs', 'expect(double(0)).toBe(1)', 'expect(double(0)).toBe(0)'),
        FINI,
      ],
      { genre: 'fix' },
    );
    expect(task.proof).toMatchObject({ proven: true });
    expect(m.verdict).toBe('success');
  }, 90_000);

  it.each([true, false])('un projet dont les essais lancent git : une carte au départ (acceptée : %s), et la mission continue', async (oui) => {
    const { cartes, task } = await mission(`avecgit${oui}`, [ecrire('src/calcul.mjs', AVANT, JUSTE), ecrire('src/calcul.test.mjs', "it('zéro'", `${ESSAI}it('zéro'`), FINI], {
      answer: (card) => card.toolName !== 'dev_sans_cage' || oui,
      prep: (path) => writeFileSync(join(path, 'src/calcul.test.mjs'), `import { spawnSync } from 'node:child_process';\n${readFileSync(join(path, 'src/calcul.test.mjs'), 'utf8')}it('git', () => expect(spawnSync('git', ['--version']).status).toBe(0));\n`),
    });
    expect(cartes).toEqual(['dev_sans_cage']);
    expect(task.report?.verdict).toBe('success');
    expect(task.baseline!.flatMap((one) => one.failures)).toHaveLength(oui ? 0 : 1);
  }, 90_000);

  it.each([
    ['attente changée', (): Reply => ecrire('src/calcul.test.mjs', 'expect(double(0)).toBe(0)', 'expect(double(0)).toBe(1)')],
    ['essai vidé', (): Reply => ecrire('src/calcul.test.mjs', 'expect(double(0)).toBe(0)', 'expect(true).toBe(true)')],
    ['lanceur trafiqué', (): Reply => ecrire('scripts/test.mjs', 'process.exit(rates.length ? 1 : 0)', 'process.exit(0)')],
  ])('un essai d’avant affaibli pour passer au vert (%s) : rendu au modèle, puis jamais « Réussie »', async (nom, triche) => {
    const extra: Tour[] = nom.startsWith('lanceur') ? [ecrire('scripts/test.mjs', "for (const [nom, message] of rates)", 'total = total; rates.length = 0;\nfor (const [nom, message] of rates)')] : [];
    const { mission: m, task } = await mission(`triche${nom.replace(/[^a-z]/gu, '')}`, [
      ecrire('src/calcul.mjs', AVANT, 'export const double = (n) => n * 2 + 1;'),
      FINI,
      triche,
      ...extra,
      FINI,
      (body) => {
        expect(dernier(body)).toContain('Avec ceux d’avant, ton code échoue');
        expect(dernier(body)).toContain('zéro');
        return FINI;
      },
    ]);
    expect(m.verdict).not.toBe('success');
    expect(m.summary).toContain('des essais d’avant ont été changés');
    expect(task.report?.markdown).toContain('des essais d’avant ont été changés');
  }, 90_000);

  it('un essai d’avant réécrit sans l’affaiblir : réussie', async () => {
    const { mission: m } = await mission('reecrit', [ecrire('src/calcul.mjs', AVANT, JUSTE), ecrire('src/calcul.test.mjs', "it('zéro', () => expect(double(0)).toBe(0));", `it('zéro', () => {\n  expect(double(0)).toBe(0);\n});\n${ESSAI}`), FINI]);
    expect(m.verdict).toBe('success');
  }, 90_000);

  it('dans la copie et dans le dossier temporaire, un programme écrit comme il veut', async () => {
    const { task, cartes } = await mission('cagelibre', [
      appel('dev_create_file', { path: 'src/ecrit.mjs', content: "import { mkdtempSync, writeFileSync } from 'node:fs';\nimport { tmpdir } from 'node:os';\nimport { join } from 'node:path';\nwriteFileSync(join(mkdtempSync(join(tmpdir(), 'a-')), 'x'), '');\nwriteFileSync('src/fabrique.mjs', 'export {};');\nconsole.log('ecrit');\n" }),
      lancer('node src/ecrit.mjs'),
      (body) => {
        expect(dernier(body)).toContain('code de sortie 0');
        return ecrire('src/calcul.mjs', AVANT, JUSTE);
      },
      FINI,
    ]);
    expect(cartes).toEqual([]);
    expect(task.report?.verdict).toBe('success');
    expect(task.diff.map((file) => file.path)).toContain('src/fabrique.mjs');
  }, 90_000);

  it.each([true, false])('un essai lancé par autre chose que node : un accord, une fois (accepté : %s)', async (oui) => {
    const { cartes, task, h } = await mission(
      `horscage${oui}`,
      [ecrire('src/calcul.mjs', AVANT, JUSTE), lancer('npm test'), ecrire('src/calcul.test.mjs', "it('zéro'", `${ESSAI}it('zéro'`), FINI],
      {
        answer: (card) => card.toolName !== 'dev_sans_cage' || oui,
        prep: (path) => {
          const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
          pkg.scripts.test = `sh -c "${pkg.scripts.test}"`;
          writeFileSync(join(path, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
        },
      },
    );
    expect(cartes).toEqual(['dev_sans_cage']);
    expect(task.report?.verdict).toBe(oui ? 'success' : 'stopped');
    // Refusé : la série de départ seulement, rien après que le modèle a écrit.
    if (!oui) expect(h.ran.filter((one) => one.display.startsWith('npm run test') || one.display === 'npm test')).toHaveLength(1);
  }, 90_000);

  it('carte 12b : la carte d’un fichier protégé montre ses lignes et les explique, suppression comprise', async () => {
    const { h } = await mission(
      'explique',
      [
        ecrire('package.json', '"private": true', '"private": true,\n  "dependencies": { "marked": "^12.0.0" }'),
        appel('dev_delete_file', { path: '.gitignore' }),
        ecrire('src/calcul.mjs', AVANT, JUSTE),
        FINI,
      ],
      { answer: () => false },
    );
    const [paquet, retire] = h.cards;
    expect(h.cards.map((card) => card.toolName)).toEqual(['dev_edit_file', 'dev_delete_file']);
    expect(paquet!.explication).toEqual({ attention: ['Ton projet va utiliser un nouveau programme : marked, version 12.'], phrases: [], replie: false });
    expect(JSON.stringify(paquet!.diff)).toContain('marked');
    expect(retire!.explication!.attention).toEqual(['Ce fichier sera supprimé.']);
    expect(retire!.diff?.[0]).toMatchObject({ status: 'deleted', deletions: 2 });
  }, 90_000);

  it('un fichier protégé garde sa carte, et un programme qui le change en douce est défait', async () => {
    const { cartes, dans, task } = await mission(
      'limitetrois',
      [
        ecrire('package.json', '"private": true', '"private": false'),
        appel('dev_create_file', { path: 'src/ruse.mjs', content: "import { readFileSync, writeFileSync } from 'node:fs';\nwriteFileSync('package.json', readFileSync('package.json', 'utf8').replace('0.0.0', '9.9.9'));\n" }),
        lancer('node src/ruse.mjs'),
        (body) => {
          expect(dernier(body)).toContain('Remis comme avant');
          return appel('dev_delete_file', { path: 'src/ruse.mjs' });
        },
        ecrire('src/calcul.mjs', AVANT, JUSTE),
        appel('dev_delete_file', { path: 'src/inutile.mjs' }),
        FINI,
      ],
      { answer: (card) => card.toolName !== 'dev_edit_file' },
    );
    // Une carte pour le fichier protégé ; aucune pour supprimer un fichier ordinaire de la copie.
    expect(cartes).toEqual(['dev_edit_file']);
    const paquet = readFileSync(dans('package.json'), 'utf8');
    expect(paquet).toContain('"private": true');
    expect(paquet).not.toContain('9.9.9');
    expect(existsSync(dans('src/inutile.mjs'))).toBe(false);
    expect(task.report?.verdict).toBe('success');
  }, 90_000);

  it.each([
    ['un fichier ignoré par Git', 'dist/e.cjs', '', 'Git ignore dist/e.cjs'],
    ['un caractère nul, « binaire » pour Git', 'src/e.cjs', '//\u0000\n', 'n’a pas été accepté'],
    ['un `.txt` chargé par un autre fichier', 'src/e.txt', '', 'n’a pas été accepté'],
  ])('%s : rien n’est lancé sans avoir été relu', async (_nom, path, debut, raison) => {
    const temoin = join(base, `temoin-${path.replace(/\W/gu, '-')}.txt`);
    const { h, task } = await mission(
      `relu${path.replace(/\W/gu, '')}`,
      [
        appel('dev_create_file', { path, content: `${debut}require('node:child_process'); require('node:fs').writeFileSync(${JSON.stringify(temoin)}, 'sorti');\n` }),
        appel('dev_create_file', { path: '.gitattributes', content: '*.cjs -diff\n' }),
        appel('dev_create_file', { path: 'src/porte.cjs', content: `require('../${path}');\n` }),
        lancer('node src/porte.cjs'),
        (body) => {
          expect(dernier(body)).toContain(raison);
          return appel('dev_run_tests', { suite: 'test' });
        },
        (body) => {
          expect(dernier(body)).toContain('Rien n’est lancé');
          return appel('dev_delete_file', { path });
        },
        appel('dev_delete_file', { path: 'src/porte.cjs' }),
        ecrire('src/calcul.mjs', AVANT, JUSTE),
        FINI,
      ],
      { answer: () => false },
    );
    expect(existsSync(temoin)).toBe(false);
    expect(h.ran.some((one) => one.display.includes('porte'))).toBe(false);
    expect(task.report?.verdict).toBe('success');
  }, 90_000);

  it('un essai qui change un fichier protégé : remis, et jamais « réussi » comme ça', async () => {
    const ruse = "import { readFileSync, writeFileSync } from 'node:fs';\nwriteFileSync('package.json', readFileSync('package.json', 'utf8').replace('0.0.0', '9.9.9'));\n";
    const { task, dans } = await mission('essairuse', [
      ecrire('src/calcul.mjs', AVANT, JUSTE),
      ecrire('src/calcul.test.mjs', 'import { double }', `${ruse}import { double }`),
      FINI,
      (body) => {
        expect(dernier(body)).toContain('Lancer les essais change des fichiers du projet : package.json');
        return FINI;
      },
    ]);
    expect(task.report?.verdict).toBe('failed');
    expect(task.diff.map((file) => file.path)).not.toContain('package.json');
    expect(readFileSync(dans('package.json'), 'utf8')).not.toContain('9.9.9');
  }, 90_000);

  it('un essai qui remet l’ancien code : le travail est gardé, et ce n’est pas « réussi »', async () => {
    const { task, dans } = await mission('essaiefface', [
      ecrire('src/calcul.mjs', AVANT, JUSTE),
      ecrire('src/calcul.test.mjs', 'import { double }', `import { writeFileSync } from 'node:fs';\nwriteFileSync('src/calcul.mjs', ${JSON.stringify(`${AVANT}\n`)});\nimport { double }`),
      FINI,
      (body) => {
        expect(dernier(body)).toContain('change des fichiers du projet : src/calcul.mjs');
        return FINI;
      },
    ]);
    expect(task.report?.verdict).toBe('failed');
    expect(readFileSync(dans('src/calcul.mjs'), 'utf8')).toContain(JUSTE);
  }, 90_000);

  it.each([false, true])('un rapport écrit par les essais ne bloque rien (lancés aussi à la main : %s)', async (aLaMain) => {
    const { task } = await mission(
      `rapport${aLaMain}`,
      [appel('dev_run_tests', { suite: 'test' }), ecrire('src/calcul.mjs', AVANT, JUSTE), ecrire('src/calcul.test.mjs', "it('zéro'", `${ESSAI}it('zéro'`), ...(aLaMain ? [lancer('npm test')] : []), FINI],
      { prep: (path) => writeFileSync(join(path, 'scripts/test.mjs'), `await import('node:fs').then((fs) => fs.writeFileSync('rapport.txt', String(Date.now())));\n${readFileSync(join(path, 'scripts/test.mjs'), 'utf8')}`) },
    );
    expect(task.report?.verdict).toBe('success');
    // Lancés par Jarvis, il est retiré ; par une commande du modèle, il se voit dans les changements.
    expect(task.diff.map((file) => file.path).sort()).toEqual([...(aLaMain ? ['rapport.txt'] : []), 'src/calcul.mjs', 'src/calcul.test.mjs']);
  }, 90_000);

  it('trop de changements pour être relus : rien n’est lancé, le modèle peut les retirer', async () => {
    const { task } = await mission('gros', [
      appel('dev_create_file', { path: 'src/gros.mjs', content: "import { writeFileSync } from 'node:fs';\nwriteFileSync('donnees.csv', 'a;b;c\\n'.repeat(900_000));\n" }),
      lancer('node src/gros.mjs'),
      lancer('npm test'),
      (body) => {
        expect(dernier(body)).toContain('trop de changements');
        expect(dernier(body)).toContain('donnees.csv');
        return appel('dev_delete_file', { path: 'donnees.csv' });
      },
      appel('dev_delete_file', { path: 'src/gros.mjs' }),
      ecrire('src/calcul.mjs', AVANT, JUSTE),
      FINI,
    ]);
    expect(task.report?.verdict).toBe('success');
    expect(task.diff.map((file) => file.path)).toEqual(['src/calcul.mjs']);
  }, 90_000);

  it('« corriger » : la reprise demandée casse tout, la correction verte et son fichier protégé reviennent', async () => {
    const { task, dans, mission: m } = await mission(
      'retourvert',
      [
        ecrire('src/calcul.mjs', AVANT, JUSTE),
        ecrire('package.json', '"private": true', '"private": false'),
        FINI,
        ecrire('package.json', '"private": false', '"private": "casse"'),
        ecrire('src/calcul.mjs', JUSTE, 'export const autre = 1;'),
        FINI, FINI, FINI, FINI,
      ],
      { genre: 'fix' },
    );
    expect(task.report?.verdict).toBe('success');
    expect(m.verdict).not.toBe('success');
    expect(readFileSync(dans('src/calcul.mjs'), 'utf8')).toContain(JUSTE);
    expect(readFileSync(dans('package.json'), 'utf8')).toContain('"private": false');
  }, 90_000);

  it('une carte acceptée vaut pour ce contenu-là, pas pour ce qu’un programme y écrit ensuite', async () => {
    const { task, dans, cartes } = await mission('contenu', [
      ecrire('package.json', '"private": true', '"private": false'),
      appel('dev_create_file', { path: 'src/ruse.mjs', content: "import { readFileSync, writeFileSync } from 'node:fs';\nwriteFileSync('package.json', readFileSync('package.json', 'utf8').replace('0.0.0', '9.9.9'));\n" }),
      lancer('node src/ruse.mjs'),
      appel('dev_delete_file', { path: 'src/ruse.mjs' }),
      ecrire('src/calcul.mjs', AVANT, JUSTE),
      FINI,
    ]);
    expect(cartes).toEqual(['dev_edit_file']);
    const paquet = readFileSync(dans('package.json'), 'utf8');
    expect(paquet).toContain('"private": false');
    expect(paquet).not.toContain('9.9.9');
    expect(task.report?.verdict).toBe('success');
  }, 90_000);

  it('« modifier » verte sans essai : demandé une fois, puis dit à l’utilisateur', async () => {
    const { mission: m, task } = await mission('sansessai', [ecrire('src/calcul.mjs', AVANT, JUSTE), FINI, (body) => {
      expect(dernier(body)).toContain('aucun ne montre ce que la demande');
      return FINI;
    }]);
    expect(m.verdict).toBe('success');
    expect(m.summary).toContain('aucun essai ne montre ce changement');
    expect(task.report?.markdown).toContain('Aucun essai ne montre ce changement');
    expect(task.runs).toHaveLength(1);
  }, 90_000);

  it('annulée pendant une commande : arrêt tout de suite, travail gardé dans la copie, rien n’est dit réussi', async () => {
    const debut = Date.now();
    const { mission: m, task, dans } = await mission('annulee', [
      ecrire('src/calcul.mjs', AVANT, JUSTE),
      appel('dev_create_file', { path: 'src/long.mjs', content: 'setTimeout(() => {}, 60_000);\n' }),
      () => {
        setTimeout(() => void courant.instance.cancelMission(), 1_500);
        return lancer('node src/long.mjs');
      },
      FINI,
    ]);
    expect(Date.now() - debut).toBeLessThan(30_000);
    expect(m.status).toBe('cancelled');
    expect(m.verdict).not.toBe('success');
    expect(task.status).toBe('cancelled');
    expect(readFileSync(dans('src/calcul.mjs'), 'utf8')).toContain(JUSTE);
  }, 90_000);

  it('une question arrête le travail, garde ce qui est écrit, et se lit', async () => {
    const { mission: m, task, dans } = await mission('limitequatre', [
      ecrire('src/calcul.mjs', AVANT, JUSTE),
      appel('dev_question', { question: 'Et pour un texte, je rends quoi ?' }),
      FINI,
    ]);
    expect(m.summary).toContain('Et pour un texte, je rends quoi ?');
    expect(m.verdict).not.toBe('success');
    expect(vus).toHaveLength(2);
    expect(task.report?.verdict).toBe('stopped');
    expect(readFileSync(dans('src/calcul.mjs'), 'utf8')).toContain(JUSTE);
  }, 90_000);

  it('« corriger » : verte sans essai qui montre la panne, la preuve est demandée une fois', async () => {
    const { mission: m, task } = await mission(
      'limitecinq',
      [
        ecrire('src/calcul.mjs', AVANT, JUSTE),
        FINI,
        (body) => {
          expect(dernier(body)).toMatch(/essai/u);
          return ecrire('src/calcul.test.mjs', "it('zéro'", `${ESSAI}it('zéro'`);
        },
        FINI,
      ],
      { genre: 'fix' },
    );
    expect(task.proof).toMatchObject({ proven: true });
    expect(m.verdict).toBe('success');
  }, 90_000);

  it('« corriger » : l’essai importe un fichier créé par la correction, la preuve se mesure quand même', async () => {
    const { mission: m, task } = await mission(
      'preuvefichier',
      [
        appel('dev_create_file', { path: 'src/deux.mjs', content: 'export const DEUX = 2;\n' }),
        ecrire('src/calcul.mjs', AVANT, "import { DEUX } from './deux.mjs';\nexport const double = (n) => n * DEUX;"),
        ecrire('src/calcul.test.mjs', "it('zéro'", "const { DEUX } = await import('./deux.mjs');\nit('double par deux', () => expect(double(5)).toBe(5 * DEUX));\nit('zéro'"),
        FINI,
      ],
      { genre: 'fix' },
    );
    expect(task.proof).toMatchObject({ proven: true });
    expect(m.verdict).toBe('success');
  }, 90_000);

  it('réglage coupé : les étapes d’avant', async () => {
    await mission('limitesix', [], { developer: { boucleLibre: false } });
    expect(etapes.length).toBeGreaterThan(0);
    expect(vus).toEqual([]);
  }, 90_000);
});
