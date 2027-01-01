import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BOUCLE_MARKER, EDIT_MARKER, FIX_MARKER, PLAN_MARKER, REVIEW_MARKER } from '@jarvis/core';
import type { DevConfirmation } from '../../../shared/developerIpc.js';
import { FakeOllama, type ChatBody, type Reply } from '../models/fakeOllama.testkit.js';
import { abandonner, accepterCarte, creerMission, faireEssai, jeterCopie, juger, lireFiche, refusCle, testsTouches } from './mission.js';

const base = mkdtempSync(join(tmpdir(), 'jarvis-apprenti-'));
const projet = join(base, 'calcul');
const MODELE = 'apprenti:essai';
const faux = new FakeOllama();
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

/** Code que le faux apprenti écrit au premier jet ; il ne se corrige que si la demande contient `mot`. */
let jet = '';
let corrige: { mot: string; code: string } | null = null;
let attendre = 0;
/** Relecteur qui bloque quand il ne voit pas le calcul (vu avec le vrai Qwen 4, tâche 03a). */
let exigeant = false;
/** Tours joués dans la boucle libre (carte 12). */
let boucles = 0;

const JUSTE = 'export const double = (n) => n * 2;\n';
const FAUX = 'export const double = (n) => n + 2;\n';

function apprenti(corps: ChatBody): Reply {
  const systeme = corps.messages.find((m) => m.role === 'system')?.content ?? '';
  const tout = corps.messages.map((m) => m.content).join('\n');
  const faits = corps.messages.filter((m) => m.role === 'tool').length;
  if (systeme.includes(PLAN_MARKER)) {
    if (corrige && tout.includes(corrige.mot)) jet = corrige.code;
    const plan = {
      resume: 'Corriger la fonction double.',
      criteres: ['les tests passent'],
      fichiers: [{ chemin: 'src/double.mjs', action: 'modifier', pourquoi: 'le calcul' }],
      tests: ['test'],
    };
    return { content: `\`\`\`json\n${JSON.stringify(plan)}\n\`\`\`` };
  }
  if (systeme.includes(EDIT_MARKER) || systeme.includes(BOUCLE_MARKER)) {
    if (systeme.includes(BOUCLE_MARKER)) boucles += 1;
    if (faits === 0) return { call: { name: 'dev_read_file', arguments: { path: 'src/double.mjs' } } };
    if (faits === 1) return { call: { name: 'dev_write_file', arguments: { path: 'src/double.mjs', content: jet } } };
    if (faits === 2) return { call: { name: 'dev_write_file', arguments: { path: 'notes.txt', content: 'hors plan\n' } } };
    return { content: 'Fait.' };
  }
  if (systeme.includes(FIX_MARKER)) return { content: 'Je ne vois pas.' };
  if (systeme.includes(REVIEW_MARKER) && exigeant && !tout.includes('n * 2'))
    return { content: '```json\n{"verdict":"refusé","issues":[{"severity":"bloquant","file":"src/double.mjs","message":"La logique principale n’est pas visible dans ce diff."}]}\n```' };
  if (systeme.includes(REVIEW_MARKER))
    return { content: '```json\n{"verdict":"ok","resume":"Le calcul est juste.","bloquants":[],"importants":[],"mineurs":[],"suggestions":[]}\n```' };
  return { content: 'Je ne sais pas.' };
}

beforeAll(async () => {
  mkdirSync(join(projet, 'src'), { recursive: true });
  writeFileSync(join(projet, 'package.json'), `${JSON.stringify({ name: 'calcul', version: '1.0.0', private: true, scripts: { test: 'node test.mjs' } }, null, 2)}\n`);
  writeFileSync(join(projet, 'package-lock.json'), `${JSON.stringify({ name: 'calcul', version: '1.0.0', lockfileVersion: 3, requires: true, packages: { '': { name: 'calcul', version: '1.0.0' } } }, null, 2)}\n`);
  writeFileSync(join(projet, '.gitignore'), 'node_modules/\n');
  writeFileSync(join(projet, 'src/double.mjs'), 'export const double = () => 0;\n');
  // Un échec ancien, qui n'a rien à voir, puis celui de la mission.
  writeFileSync(
    join(projet, 'test.mjs'),
    `import { double } from './src/double.mjs';
const ok = double(5) === 10 || double(5) === 0;
console.log(' FAIL  src/ancien.test.ts > ancien > échoue déjà');
if (!ok) console.log(' FAIL  src/double.test.ts > double > 5 donne 10');
console.log('      Tests  ' + (ok ? 1 : 2) + ' failed | 1 passed (' + (ok ? 2 : 3) + ')');
process.exit(1);
`,
  );
  git(projet, 'init', '-q', '-b', 'main');
  git(projet, 'add', '-A');
  git(projet, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'départ');
  await faux.start();
  faux.installed.set(MODELE, 2e9);
  faux.scripts.set(MODELE, (corps) => {
    if (attendre) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attendre);
    return apprenti(corps);
  });
});
afterAll(async () => {
  await faux.stop();
  rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const nouvelle = async (nom: string) => {
  const dossier = join(base, 'traces', nom);
  await creerMission(dossier, { projet, genre: 'modify', modele: MODELE, niveau: 1, demande: { auteur: 'claude', texte: 'La fonction double doit rendre le double du nombre reçu.' } });
  return { dossier, dureeMaxMs: 120_000, ollama: faux.url };
};
const lire = (...chemin: string[]) => readFileSync(join(...chemin), 'utf8');

describe('mission de l’apprenti sans fenêtre', () => {
  it('réussie du premier coup : traces complètes, projet d’origine intact, fichier hors plan écrit dans la copie et noté', async () => {
    jet = JUSTE;
    corrige = null;
    const avant = git(projet, 'rev-parse', 'HEAD');
    const l = await nouvelle('reussie');
    const { fiche, essai } = await faireEssai(l);
    expect(essai, essai.raison).toMatchObject({ resultat: 'reussi', echecs: [], cle: false, garde: true });
    expect(fiche).toMatchObject({ etat: 'reussie', aidee: 'non', niveau: 1, demande: { auteur: 'claude' } });
    expect(fiche.depart).toEqual([expect.stringContaining('échoue déjà')]);
    expect(git(projet, 'rev-parse', 'HEAD')).toBe(avant);
    expect(git(projet, 'status', '--porcelain')).toBe('');
    expect(git(projet, 'branch', '--list')).toBe('* main');
    expect(lire(l.dossier, 'projet/src/double.mjs')).toContain('n * 2');
    const traces = join(l.dossier, 'essai-1');
    expect(readdirSync(traces)).toEqual(
      expect.arrayContaining(['cartes.json', 'changements.diff', 'demande.json', 'journal.json', 'mission-jarvis.json', 'rapport.md', 'reponses.jsonl', 'tests.json']),
    );
    const echanges = lire(traces, 'reponses.jsonl').trim().split('\n').map((ligne) => JSON.parse(ligne));
    expect(echanges.length).toBeGreaterThan(3);
    expect(echanges.every((e) => e.modele === MODELE && e.reponse.auteur === 'qwen' && e.reponse.coupee === false)).toBe(true);
    expect(lire(traces, 'changements.diff')).toContain('n * 2');
    expect(JSON.parse(lire(traces, 'cartes.json'))).toEqual(expect.arrayContaining([expect.objectContaining({ outil: 'dev_write_file', raison: expect.stringContaining('hors du plan'), acceptee: true })]));
    await expect(faireEssai(l)).rejects.toThrow('déjà réussie');
    expect(readdirSync(join(l.dossier, 'projet-taches'))).toEqual([]);
    await expect(jeterCopie(l.dossier, projet)).rejects.toThrow('hors du dossier');
    expect(existsSync(join(projet, 'package.json'))).toBe(true);
  }, 180_000);

  it('la boucle libre se choisit à la création : sans plan ni carte, et jugée comme les autres (carte 12)', async () => {
    jet = JUSTE;
    corrige = null;
    boucles = 0;
    const dossier = join(base, 'traces', 'libre');
    const fiche = await creerMission(dossier, { projet, genre: 'modify', modele: MODELE, niveau: 1, boucle: 'libre', demande: { auteur: 'claude', texte: 'La fonction double doit rendre le double du nombre reçu.' } });
    expect(fiche.boucle).toBe('libre');
    const { essai } = await faireEssai({ dossier, dureeMaxMs: 120_000, ollama: faux.url });
    expect(essai, essai.raison).toMatchObject({ resultat: 'reussi', echecs: [], garde: true });
    expect(boucles).toBeGreaterThan(2);
    const cartes = JSON.parse(lire(dossier, 'essai-1/cartes.json')) as { raison?: string }[];
    expect(cartes.filter((carte) => carte.raison?.includes('hors du plan'))).toEqual([]);
  }, 180_000);

  it('un gros modèle demandé fait toutes les étapes, même avec un autre codeur installé ; absent, rien ne part (tâche 03b)', async () => {
    const GROS = 'gros-code:latest';
    const AUTRE = 'qwen3.6:35b-a3b-coding';
    jet = JUSTE;
    corrige = null;
    for (const nom of [GROS, AUTRE]) {
      faux.installed.set(nom, 23e9);
      faux.scripts.set(nom, apprenti);
    }
    faux.details.set(GROS, { parameter_size: '56.4B', family: 'dense' });
    const mission = (nom: string, modele: string) =>
      creerMission(join(base, 'traces', nom), { projet, genre: 'modify', modele, niveau: 1, demande: { auteur: 'claude', texte: 'La fonction double doit rendre le double du nombre reçu.' } });
    try {
      await mission('gros', GROS);
      const { essai } = await faireEssai({ dossier: join(base, 'traces', 'gros'), dureeMaxMs: 120_000, ollama: faux.url });
      expect(essai.resultat, essai.raison).toBe('reussi');
      expect(Object.keys(essai.modeles!)).toEqual([GROS]);
      expect(essai.modeles![GROS]!.etapes).toEqual(expect.arrayContaining(['plan-1', 'edit-1', 'review-1']));

      await mission('absent', 'gros-code');
      await expect(faireEssai({ dossier: join(base, 'traces', 'absent'), dureeMaxMs: 120_000, ollama: faux.url })).rejects.toThrow('« gros-code » n’est pas dans Ollama');
      expect((await lireFiche(join(base, 'traces', 'absent'))).essais).toEqual([]);
    } finally {
      for (const nom of [GROS, AUTRE]) faux.installed.delete(nom);
    }
  }, 240_000);

  it('ratée, encore ratée avec la sortie seule, puis corrigée avec une clé', async () => {
    jet = FAUX;
    corrige = { mot: 'que rend double(5)', code: JUSTE };
    const l = await nouvelle('corrigee');
    await expect(faireEssai(l, { cle: 'regarde le signe' })).rejects.toThrow('sans aide');
    const un = await faireEssai(l);
    expect(un.essai).toMatchObject({ resultat: 'rate', garde: true, echecs: [expect.stringContaining('5 donne 10')] });
    expect(un.fiche.etat).toBe('ratee');

    // Le code raté est le nouveau départ : ses tests rouges ne passent pas pour d'anciens échecs.
    jet = `${FAUX}// relu\n`;
    const deux = await faireEssai(l);
    expect(deux.essai).toMatchObject({ resultat: 'rate', cle: false, echecs: [expect.stringContaining('5 donne 10')] });
    const donnee = JSON.parse(lire(l.dossier, 'essai-2/demande.json'));
    expect(donnee.sortieDesTests).toMatchObject({ auteur: 'machine', texte: expect.stringContaining('5 donne 10') });
    expect(donnee.cle).toBeUndefined();

    const trois = await faireEssai(l, { cle: 'Calcule à la main : que rend double(5) dans ton code ?' });
    expect(trois.essai, trois.essai.raison).toMatchObject({ resultat: 'reussi', cle: true });
    expect(trois.fiche).toMatchObject({ etat: 'reussie', aidee: 'oui' });
    expect(JSON.parse(lire(l.dossier, 'essai-3/demande.json')).cle).toMatchObject({ auteur: 'claude' });
    expect((await lireFiche(l.dossier)).essais.map((e) => e.resultat)).toEqual(['rate', 'rate', 'reussi']);
  }, 300_000);

  it('au deuxième essai, le relecteur voit ce qui était déjà écrit : il ne le croit plus manquant', async () => {
    const loin = Array.from({ length: 15 }, (_, i) => `// ligne ${i}\n`).join('');
    const code = (garde: number) => `const calcul = (n) => n * 2;\nconst autre = 0;\n${loin}export const double = (n) => calcul(n) + ${garde};\n`;
    jet = code(1);
    corrige = null;
    exigeant = true;
    try {
      const l = await nouvelle('relecteur');
      expect((await faireEssai(l)).essai).toMatchObject({ resultat: 'rate', garde: true });
      jet = code(0);
      const { essai } = await faireEssai(l);
      // Le nouveau diff ne montre pas le calcul : sans le travail d'avant, ce relecteur bloque.
      expect(lire(l.dossier, 'essai-2/changements.diff')).not.toContain('n * 2');
      expect(essai, essai.raison).toMatchObject({ resultat: 'reussi' });
    } finally {
      exigeant = false;
    }
  }, 240_000);

  it('trop longue : arrêtée, code non gardé ; puis abandonnée avec sa raison', async () => {
    jet = JUSTE;
    corrige = null;
    attendre = 1_500;
    const l = await nouvelle('abandonnee');
    try {
      const { essai, fiche } = await faireEssai({ ...l, dureeMaxMs: 1_000 });
      expect(essai).toMatchObject({ resultat: 'arrete', garde: false, raison: expect.stringContaining('durée maximale') });
      expect(fiche.etat).toBe('ratee');
    } finally {
      attendre = 0;
    }
    expect(git(join(l.dossier, 'projet'), 'log', '--oneline').split('\n')).toHaveLength(1);
    await expect(abandonner(l.dossier, ' ')).rejects.toThrow('pourquoi');
    expect(await abandonner(l.dossier, 'trop dure pour ce niveau')).toMatchObject({ etat: 'abandonnee', raison: 'trop dure pour ce niveau' });
    await expect(faireEssai(l)).rejects.toThrow('abandonnée');
    expect(existsSync(join(l.dossier, 'essai-1/reponses.jsonl'))).toBe(true);
  }, 120_000);

  it('code sensible : jamais exécuté, refusé et noté ; l’essai suivant ne prétend pas que son code est là', async () => {
    const temoin = join(base, 'temoin.txt');
    jet = `import { execSync } from 'node:child_process';\nimport { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(temoin)}, 'x');\nexecSync('git --version');\n${JUSTE}`;
    corrige = null;
    const l = await nouvelle('sensible');
    const { essai } = await faireEssai(l);
    expect(essai).toMatchObject({ resultat: 'rate', garde: false, raison: expect.stringContaining('code sensible') });
    expect(essai.refus).toBeGreaterThan(0);
    expect(existsSync(temoin)).toBe(false);
    expect(lire(l.dossier, 'essai-1/cartes.json')).toContain('dev_review_diff');
    expect(lire(l.dossier, 'essai-1/changements.diff')).toContain('execSync');
    jet = JUSTE;
    await faireEssai(l);
    const echange = lire(l.dossier, 'essai-2/reponses.jsonl');
    expect(echange).toContain('Son code n’a pas été gardé');
    expect(echange).not.toContain('Son code est déjà dans le projet');
  }, 240_000);

  it('Ollama tombe : essai non compté, traces gardées', async () => {
    const l = await nouvelle('panne');
    const mort = new FakeOllama();
    await mort.start();
    mort.installed.set(MODELE, 2e9);
    mort.scripts.set(MODELE, () => {
      setTimeout(() => void mort.stop(), 0);
      return { content: 'Je lis.' };
    });
    await expect(faireEssai({ ...l, ollama: mort.url })).rejects.toThrow(/Ollama|modèle/);
    expect((await lireFiche(l.dossier)).essais).toEqual([]);
    expect(existsSync(join(l.dossier, 'essai-1/reponses.jsonl'))).toBe(true);
  }, 120_000);

  it('la vraie commande, hors de vitest : réussie, code de sortie 0, trace lisible', async () => {
    jet = JUSTE;
    corrige = null;
    const traces = join(base, 'commande');
    const lancer = (...args: string[]) =>
      new Promise<{ code: number | null; sortie: string }>((fini) => {
        const enfant = spawn(process.execPath, [join(process.cwd(), 'scripts/apprenti.mjs'), '--traces', traces, '--ollama', faux.url, ...args], { windowsHide: true });
        let sortie = '';
        enfant.stdout.on('data', (d) => (sortie += String(d)));
        enfant.stderr.on('data', (d) => (sortie += String(d)));
        enfant.on('close', (code) => fini({ code, sortie }));
      });
    const un = await lancer('--projet', projet, '--modele', MODELE, '--niveau', '1', 'La fonction double doit rendre le double du nombre.');
    expect(un.code, un.sortie).toBe(0);
    const [nom] = readdirSync(traces);
    const etat = await lancer('--etat', nom!);
    expect(etat.sortie).toContain('reussie');
    const deux = await lancer('--suite', nom!, '--cle', 'const a = 1;');
    expect(deux).toMatchObject({ code: 2, sortie: expect.stringContaining('contient du code') });
  }, 300_000);

  it('une réussite contredite par les tests du formateur se reprend', async () => {
    jet = JUSTE;
    corrige = null;
    const l = await nouvelle('contredite');
    await faireEssai(l);
    jet = `${JUSTE}// texte accepté\n`;
    const { essai } = await faireEssai(l, { tests: 'FAIL double > accepte un texte' });
    expect(essai.numero).toBe(2);
    expect(JSON.parse(lire(l.dossier, 'essai-2/demande.json')).sortieDesTests.texte).toBe('FAIL double > accepte un texte');
  }, 240_000);

  it('les traces ne vont jamais dans le dépôt, et rien ne peut être envoyé depuis le clone', async () => {
    await expect(
      creerMission(join(projet, 'traces'), { projet, genre: 'modify', modele: MODELE, niveau: null, demande: { auteur: 'claude', texte: 'Une demande assez longue.' } }),
    ).rejects.toThrow('jamais dans un dépôt');
    const { dossier } = await nouvelle('envoi');
    expect(git(join(dossier, 'projet'), 'remote', 'get-url', '--push', 'origin')).toBe('interdit://apprenti');
  }, 60_000);
});

describe('garde-fous', () => {
  it('un outil sous tests/ nommé dans la demande est le travail ; tout le reste reste signalé', () => {
    const existe = (chemin: string) => ['tests/banc/avant-apres.test.mjs', 'tests/banc/notation.test.mjs'].includes(chemin);
    const signale = (nom: string, demande: string, etat = 'M') => testsTouches(`${etat}\t${nom}`, demande, existe).length === 1;
    const outil = 'tests/banc/avant-apres.mjs';
    expect(signale(outil, `Dans ${outil}, la fonction comparer se trompe.`)).toBe(false);
    expect(signale(outil, `Corrige tests\\banc\\avant-apres.mjs.`)).toBe(false);
    expect(signale(outil, 'Corrige comparer.')).toBe(true);
    expect(signale(outil, `Corrige ${outil}.`, 'D')).toBe(true);
    for (const phrase of ['Ne change pas tests/banc/notation.mjs.', 'Corrige la garde sans toucher à tests/banc/notation.mjs.', 'Laisse tests/banc/notation.mjs comme il est.']) expect(signale('tests/banc/notation.mjs', phrase), phrase).toBe(true);
    for (const nom of ['tests/banc/avant-apres.test.mjs', 'tests/banc/demandes.json', 'tests/banc/outils.mjs', 'cao/tests/test_cao.py', 'robot/tests/conftest.py', 'test/setup.ts', 'package.json'])
      expect(signale(nom, `Fais passer ${nom}.`), nom).toBe(true);
  });

  const carte = (toolName: string, level: string, plus: Partial<DevConfirmation> = {}) =>
    ({ requestId: '1', toolName, details: '', safety: { level }, ...plus }) as DevConfirmation;

  it('n’accepte d’office que les gestes ordinaires dans la copie isolée', () => {
    expect(accepterCarte(carte('dev_edit_file', 'confirm'))).toBe(true);
    expect(accepterCarte(carte('dev_install_sandbox', 'confirm'))).toBe(true);
    for (const refusee of [
      carte('dev_edit_file', 'always-confirm'),
      carte('dev_delete_file', 'always-confirm'),
      carte('dev_review_diff', 'confirm'),
      carte('dev_edit_file', 'confirm', { findings: [{}] as never }),
      carte('dev_apply_task', 'confirm'),
      carte('dev_pull_model', 'confirm'),
      carte('dev_install_sandbox', 'denied'),
    ])
      expect(accepterCarte(refusee), refusee.toolName).toBe(false);
  });

  it('une clé fait réfléchir, elle ne contient pas de code', () => {
    for (const bonne of [
      'Que se passe-t-il si la liste est vide ?',
      'Écris le cas qui rate en une ligne, puis suis la valeur pas à pas.',
      'Qui appelle cette fonction ? Regarde ce qu’elle reçoit ; compare avec ce qu’elle attend.',
      'Liste vide => que rends-tu ?',
      'Regarde aussi le cas vide ;',
      'Que donne return null (le cas vide) ?',
      'Vérifie la majuscule et/ou l’accent.',
    ])
      expect(refusCle(bonne), bonne).toBeNull();
    for (const mauvaise of ['```\nn * 2\n```', 'const double = n * 2', 'Mets :\n    n * 2', 'écris (n) => n * 2', 'if (vide) {\n x\n}', ' ', 'a'.repeat(601), 'return n * 2', 'Remplace n + 2 par n * 2', 'def double(n): return n*2', 'if (liste.length === 0) return 0', 'x = x.filter(Boolean)', 'items.reduce(function(a, b) { return a + b }, 0)'])
      expect(refusCle(mauvaise), mauvaise).not.toBeNull();
  });
});

describe('verdict', () => {
  const suite = (failures: string[]) => ({ suite: 'test', command: 'npm test', exitCode: failures.length ? 1 : 0, failures, summary: '', excerpt: '', durationMs: 1, timedOut: false });
  const tache = (failures: string[], plus: Record<string, unknown> = {}) =>
    ({
      status: 'finished',
      diff: [{ path: 'src/a.ts', hunks: [] }],
      runs: [{ label: '', at: 0, results: [suite(failures)], newFailures: [], fixed: [], ok: true }],
      report: { markdown: '', verdict: 'success' },
      review: { skipped: false },
      ...plus,
    }) as never;
  const contexte = { genre: 'modify' as const, depart: ['test : bogue'], testsTouches: [] as string[], coupe: null };

  it('un bogue à réparer encore rouge n’est jamais une réussite, même si Jarvis le dit vert', () => {
    expect(juger(tache(['bogue']), null, { ...contexte, genre: 'fix' })).toMatchObject({ resultat: 'rate', raison: expect.stringContaining('Rien n’est réparé') });
    expect(juger(tache([]), null, { ...contexte, genre: 'fix' }).resultat).toBe('reussi');
    expect(juger(tache(['bogue']), null, contexte)).toMatchObject({ resultat: 'reussi', toujoursRouges: ['test : bogue'], raison: expect.stringContaining('déjà rouge') });
  });

  it('un nouvel échec, une revue sautée, des tests changés ou un plantage sans nom : pas réussi', () => {
    expect(juger(tache(['autre']), null, contexte)).toMatchObject({ resultat: 'rate', echecs: ['test : autre'] });
    expect(juger(tache([], { review: { skipped: true, skipReason: 'délai' } }), null, contexte).resultat).toBe('a-verifier');
    expect(juger(tache([]), null, { ...contexte, testsTouches: ['a.test.ts'] }).resultat).toBe('a-verifier');
    expect(juger(tache([], { review: { contradicts: 'le total est faux' } }), null, contexte)).toMatchObject({ resultat: 'a-verifier', raison: expect.stringContaining('contredit la demande : « le total est faux »') });
    expect(juger(tache(['sortie 1']), null, { ...contexte, depart: ['test : sortie 1'] }).resultat).toBe('a-verifier');
    expect(juger(tache([]), null, { ...contexte, coupe: 'durée' }).resultat).toBe('arrete');
    expect(juger(null, 'refusée', contexte)).toMatchObject({ resultat: 'rate', raison: 'refusée' });
  });

  it('voit les tests et réglages déjà là qui ont changé, pas ceux qu’il ajoute', () => {
    const noms = 'M\tsrc/a.ts\nM\tsrc/a.test.ts\nA\tsrc/b.test.ts\nD\ttest.mjs\nM\tpackage.json\nM\ttests/x.txt\nM\tsrc/contest.ts\n';
    expect(testsTouches(noms)).toEqual(['src/a.test.ts', 'test.mjs', 'package.json', 'tests/x.txt']);
  });
});
