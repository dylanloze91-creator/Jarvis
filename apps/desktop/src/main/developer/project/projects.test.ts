import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DESIGN_MARKER,
  EDIT_MARKER,
  FACTORY_MARKER,
  GOAL_MARKER,
  PLAN_MARKER,
  REVIEW_MARKER,
} from '@jarvis/core';
import { createHarness, fakeOutcome } from '../controllerHarness.testkit.js';
import { FakeOllama, type ChatBody, type Reply } from '../models/fakeOllama.testkit.js';
import {
  codeBlock,
  createFixtureRepo,
  taskScript,
  writeRequest,
} from '../task/taskWorkflow.testkit.js';

const base = mkdtempSync(join(tmpdir(), 'jarvis-projets-'));
const jarvis = join(base, 'Jarvis');
const photos = join(base, 'photos');
const projectsRoot = join(base, 'Projets');
const CODE = 'scripte:projets';
const fake = new FakeOllama();
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const system = (body: ChatBody) => body.messages.find((m) => m.role === 'system')?.content ?? '';

const loop = taskScript();
function script(body: ChatBody): Reply {
  const text = system(body);
  if (text.includes(GOAL_MARKER))
    return {
      content: JSON.stringify({
        goal: 'Une constante VERSION exportée.',
        questions: [],
        criteria: ['aucun nouvel échec'],
      }),
    };
  if (text.includes(FACTORY_MARKER))
    return {
      content: JSON.stringify({
        template: 'cli',
        name: 'Photos par date',
        description: 'Renomme les photos par date.',
      }),
    };
  if (text.includes(DESIGN_MARKER))
    return {
      content: JSON.stringify({
        architecture: 'Un fichier src/version.ts.',
        modules: [{ name: 'version', files: ['src/version.ts'] }],
      }),
    };
  if (text.includes(REVIEW_MARKER)) return { content: '{"verdict": "ok", "issues": []}' };
  return loop(body);
}

/** Modèle de code du projet neuf : lit src/main.ts, planifie, le modifie. */
function factoryScript(body: ChatBody): Reply {
  const text = system(body);
  const write = writeRequest(body);
  if (write?.path === 'src/main.ts' && write.current)
    return codeBlock(write.current.replace("name: 'monde'", "name: 'le monde'"));
  const done = body.messages.filter((m) => m.role === 'tool').length;
  if (text.includes(PLAN_MARKER)) {
    if (done === 0) return { call: { name: 'dev_read_file', arguments: { path: 'src/main.ts' } } };
    return {
      content: JSON.stringify({
        resume: 'Saluer « le monde ».',
        fichiers: [{ chemin: 'src/main.ts', action: 'modifier', pourquoi: 'texte' }],
        tests: ['typecheck', 'test'],
      }),
    };
  }
  if (text.includes(EDIT_MARKER)) {
    const steps = [
      { name: 'dev_read_file', arguments: { path: 'src/main.ts' } },
      {
        name: 'dev_edit_file',
        arguments: { path: 'src/main.ts', search: "name: 'monde'", replace: "name: 'le monde'" },
      },
    ];
    return steps[done] ? { call: steps[done]! } : { content: 'Fait.' };
  }
  return script(body);
}

/** npm hors ligne : install crée package-lock.json, les tests du gabarit répondent comme Vitest. */
function offlineNpm(spec: { cwd: string }, display: string) {
  if (display.startsWith('npm install')) {
    writeFileSync(join(spec.cwd, 'package-lock.json'), '{"lockfileVersion": 3, "packages": {}}\n');
    return fakeOutcome(display, 'added 0 packages');
  }
  if (!existsSync(join(spec.cwd, 'src', 'main.ts'))) return null;
  if (display.startsWith('npm ci')) return fakeOutcome(display, 'added 0 packages');
  if (display === 'npm run typecheck') return fakeOutcome(display);
  if (display === 'npm test')
    return fakeOutcome(display, ' Test Files  1 passed (1)\n      Tests  2 passed (2)\n');
  return null;
}

beforeAll(async () => {
  mkdirSync(join(base, 'home'), { recursive: true });
  createFixtureRepo(jarvis);
  createFixtureRepo(photos);
  const pkg = JSON.parse(readFileSync(join(photos, 'package.json'), 'utf8'));
  writeFileSync(
    join(photos, 'package.json'),
    `${JSON.stringify({ ...pkg, name: 'photos', description: 'Tri de photos' }, null, 2)}\n`,
  );
  git(
    photos,
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@t',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qam',
    'nom',
  );
  await fake.start();
  fake.installed.set(CODE, 3e9);
  fake.scripts.set(CODE, script);
});
afterAll(async () => {
  await fake.stop();
  rmSync(base, { recursive: true, force: true });
});

describe('projets (0.5.3)', () => {
  it('importer : refus sans package-lock.json, puis liste, mémoire et retrait', async () => {
    const h = createHarness({ base, repo: jarvis, fake, developer: { codeModel: CODE } });
    await h.instance.validate(jarvis);
    const bare = join(base, 'sans-verrou');
    mkdirSync(bare);
    writeFileSync(join(bare, 'package.json'), '{"name": "x", "scripts": {"test": "x"}}\n');
    git(bare, 'init', '-q', '-b', 'main');
    git(bare, 'add', '-A');
    git(
      bare,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      'x',
    );
    expect((await h.instance.importProject(bare)).developerBulletin).toMatch(/« x » importé/);
    expect((await h.instance.importProject(jarvis)).developerBulletin).toMatch(/copie de Jarvis/);
    expect((await h.instance.importProject('relatif/x')).developerBulletin).toMatch(/chemin complet/);

    const imported = await h.instance.importProject(photos);
    expect(imported.developerBulletin).toMatch(/« photos » importé/);
    expect(imported.focusProjectId).toBe('photos');
    expect(imported.projects?.map((p) => `${p.id}:${p.kind}:${p.origin}:${p.ok}`)).toEqual([
      'jarvis:jarvis:jarvis:true',
      'x:node:imported:false',
      'photos:node:imported:true',
    ]);
    expect(imported.projects?.[0]?.memoryDefault).toBe(true);
    expect(imported.projects?.[0]?.memory).toContain('CLAUDE.md');
    expect((await h.instance.importProject(photos)).developerBulletin).toMatch(/Déjà dans la liste/);

    const saved = await h.instance.saveProjectMemory('photos', 'Note mémoire : jamais de réseau.');
    expect(saved.projects?.find((p) => p.id === 'photos')).toMatchObject({
      memory: 'Note mémoire : jamais de réseau.',
      memoryDefault: false,
    });
    expect(
      JSON.parse(
        readFileSync(
          join(base, 'userData', 'developer', 'projects', 'photos', 'memory.json'),
          'utf8',
        ),
      ).notes,
    ).toBe('Note mémoire : jamais de réseau.');
    expect(existsSync(join(photos, 'memory.json'))).toBe(false);
  }, 60_000);

  it('discussion de Jarvis : une demande de code propose une mission, même juste après un redémarrage (tâche 03g)', async () => {
    fake.installed.set('petit:chat', 2e9);
    // `validate` n'est pas appelé : la copie enregistrée est revérifiée toute seule.
    // Données à part : l'essai suivant compte les missions de Jarvis.
    const h = createHarness({ base: join(base, 'offre'), repo: jarvis, fake, developer: { codeModel: 'petit:chat', chatModel: 'petit:chat', repoPath: jarvis } });
    const say = async (text: string) => {
      const state = await h.instance.sendProjectChat('jarvis', text);
      return { state, last: state.projectChat?.messages.at(-1)?.content ?? '' };
    };
    const before = fake.requests.length;
    const asked = await say('Je veux un compteur de tasses dans Jarvis, avec une erreur claire si le nom est vide.');
    expect(asked.state.missionOffer).toEqual({ projectId: 'jarvis', kind: 'modify', request: 'Je veux un compteur de tasses dans Jarvis, avec une erreur claire si le nom est vide.', coder: await h.instance.plannedCoder('modify') });
    expect(asked.last).toContain('Lancer la mission');
    expect(asked.state.mission).toBeNull();
    // « réessaie » reprend la dernière demande.
    expect((await say('réessaie s’il te plaît')).state.missionOffer?.request).toContain('compteur de tasses');
    // Un jeu : un projet à part, et la suite est possible.
    const game = await say('Crée un jeu de plateforme 2D');
    expect(game.state.missionOffer?.kind).toBe('new-project');
    // Trop long pour une mission : c'est dit avant, avec la limite.
    const long = await say(`Ajoute un bouton. ${'Il est bleu. '.repeat(200)}`);
    expect(long.state.missionOffer).toBeNull();
    expect(long.last).toMatch(/2000/);
    // Aucun modèle n'a été dérangé pour proposer.
    expect(fake.requests.slice(before).filter((request) => JSON.stringify(request).includes('/api/chat'))).toEqual([]);
    // « Non merci » : un « ok » plus tard ne lance rien.
    await say('Je veux un compteur de tasses dans Jarvis.');
    expect(h.instance.declineMissionOffer().missionOffer).toBeNull();
    expect((await say('ok')).state.mission).toBeNull();
    // « non mais laisse tomber » retire la proposition ; « oui tant pis » fait demander.
    await say('Je veux un compteur de tasses dans Jarvis.');
    const unsure = await say('oui tant pis');
    expect(unsure.state.missionOffer?.request).toContain('compteur de tasses');
    expect(unsure.state.mission).toBeNull();
    expect(unsure.last).toMatch(/Je la lance, ou je la retire/);
    const dropped = await say('non mais laisse tomber');
    expect(dropped.state.missionOffer).toBeNull();
    expect(dropped.last).toMatch(/je retire la mission/);
    expect((await say('ok')).state.mission).toBeNull();
    // « Vas-y » ou « lance la mission » ne remontent jamais à une demande plus ancienne.
    fake.scripts.set('petit:chat', () => ({ content: 'Le journal garde les actions récentes.' }));
    for (const suite of ['vas-y', 'lance la mission']) {
      await say('Ajoute un compteur de tasses dans Jarvis');
      await say('Le journal est vraiment joli');
      const vague = await say(suite);
      expect(vague.state.missionOffer).toBeNull();
      expect(vague.last).toContain('Le journal est vraiment joli');
      expect(vague.state.mission).toBeNull();
    }
    await say('Quand je ferme la fenêtre, ajoute une confirmation');
    h.instance.declineMissionOffer();
    expect((await say('lance la mission')).state.missionOffer?.request).toBe('Quand je ferme la fenêtre, ajoute une confirmation');
    h.instance.declineMissionOffer();
    // Dites d'un trait, et même après une autre phrase : jamais au modèle, qui dirait « je lance » sans rien lancer.
    const talked = fake.requests.length;
    for (const suite of ['vas-y, lance la mission', 'oui lance ta mission maintenant']) {
      const again = await say(suite);
      expect(again.state.missionOffer?.request).toBe('Quand je ferme la fenêtre, ajoute une confirmation');
      expect(again.state.mission).toBeNull();
      h.instance.declineMissionOffer();
    }
    expect(fake.requests.slice(talked).filter((request) => JSON.stringify(request).includes('/api/chat'))).toEqual([]);
    // Une phrase sur la mission sans travail dedans : la proposition reste, ou la dernière demande revient ; jamais la phrase.
    const vert = 'Ajoute un bouton vert dans Jarvis';
    const calls = fake.requests.length;
    for (const phrase of ['Pour la mission de tout à l’heure, je voudrais la lancer', 'Pour la mission d’avant, je veux que tu la relances', 'lance la mission de tout à l’heure', 'tu peux lancer la mission ?', 'vas-y, relance la mission', 'ne lance pas la mission', 'tu as lancé la mission ?']) {
      await say(vert);
      const kept = await say(phrase);
      expect([phrase, kept.state.missionOffer?.request, kept.state.mission]).toEqual([phrase, vert, null]);
      expect(kept.last).toMatch(/Rien n’est lancé.*bouton vert.*Je la lance, ou je la retire/);
    }
    for (const phrase of ['lance la mission, vas-y', 'ok vas-y lance la mission merci beaucoup', 'lance la mission demain', 'vas-y, relance la mission']) {
      await say(vert);
      h.instance.declineMissionOffer();
      const back = await say(phrase);
      expect([phrase, back.state.missionOffer?.request, back.state.mission]).toEqual([phrase, vert, null]);
    }
    h.instance.declineMissionOffer();
    const no = await say('non, lance pas la mission');
    expect([no.state.missionOffer, no.last]).toEqual([null, 'D’accord, je ne lance rien.']);
    // Les réponses à « Je la lance, ou je la retire ? » : retirée, et c'est dit ; pas claire, la question revient.
    for (const phrase of ['retire la mission', 'oui retire la mission', 'retire-la s’il te plaît', 'supprime la mission', 'annule la mission', 'annule', 'non merci']) {
      await say(vert);
      const gone = await say(phrase);
      expect([phrase, gone.state.missionOffer, gone.last]).toEqual([phrase, null, 'D’accord, je retire la mission proposée. Rien n’est lancé.']);
    }
    expect((await say('retire la mission')).last).toMatch(/Aucune mission n’est proposée/);
    await say(vert);
    const later = await say('ok merci');
    expect([later.state.missionOffer?.request, later.state.mission]).toEqual([vert, null]);
    h.instance.declineMissionOffer();
    expect(fake.requests.slice(calls).filter((request) => JSON.stringify(request).includes('/api/chat'))).toEqual([]);
    // « vas-y » lance ce qui vient d'être proposé.
    await say('Je veux un compteur de tasses dans Jarvis.');
    fake.scripts.set('petit:chat', () => ({ content: 'Je ne sais pas.' }));
    const started = await say('oui, vas-y');
    expect(started.state.mission?.request).toContain('compteur de tasses');
    expect(started.state.missionOffer).toBeNull();
    await h.instance.discardTask();
    // Jarvis d'essai : la copie de la Live n'est ni trouvée, ni acceptée (tâche 03f).
    const essai = createHarness({ base: join(base, 'essai'), repo: jarvis, fake, developer: { repoPath: '' }, reservedRepo: () => true });
    expect((await essai.instance.validate(jarvis)).notice).toMatch(/Jarvis Live/);
    expect((await essai.instance.detect()).repo?.ok ?? false).toBe(false);
    // Le code de Jarvis ne s'importe pas une seconde fois, même sans copie choisie.
    const bare = createHarness({ base: join(base, 'autre'), repo: jarvis, fake, developer: { codeModel: 'petit:chat', repoPath: '' } });
    expect((await bare.instance.importProject(jarvis)).developerBulletin).toMatch(/ne s’importe pas/);
    fake.installed.delete('petit:chat');
  }, 60_000);

  it('question dans la discussion : jamais « vinfos », un fichier se retrouve, l’autre modèle prend la suite (tâche 03g)', async () => {
    for (const name of ['muet:chat', 'choisi:code']) fake.installed.set(name, 2e9);
    const prompts: string[] = [];
    fake.scripts.set('muet:chat', () => ({ content: 'vinfos\n\nUtilisateur : Je veux que le journal trie par date' }));
    fake.scripts.set('choisi:code', (body) => {
      prompts.push(body.messages.map((m) => m.content).join('\n'));
      return { content: 'Le journal garde les actions, l’historique garde les discussions.' };
    });
    const h = createHarness({ base: join(base, 'questions'), repo: jarvis, fake, developer: { codeModel: 'choisi:code', chatModel: 'muet:chat', repoPath: jarvis } });
    const say = async (text: string) => (await h.instance.sendProjectChat('jarvis', text)).projectChat?.messages.at(-1)?.content ?? '';
    const before = fake.requests.length;
    expect(await say('où est rangé le fichier index.ts ?')).toMatch(/src\/index\.ts/);
    expect(await say('où est rangé le fichier absent.ts ?')).toMatch(/ne trouve aucun fichier « absent\.ts »/);
    expect(fake.requests.slice(before).filter((request) => JSON.stringify(request).includes('/api/chat'))).toEqual([]);

    const reply = await say('c’est quoi la différence entre le journal et l’historique ?');
    expect(reply).toBe('« muet:chat » n’a pas su répondre, c’est « choisi:code » qui répond.\n\nLe journal garde les actions, l’historique garde les discussions.');
    // Le fichier nommé est donné au modèle avec son vrai chemin.
    await say('Que fait le fichier index.ts ?');
    expect(prompts.at(-1)).toMatch(/retrouvés dans le projet : .*src\/index\.ts/);
    // Personne ne sait répondre : c'est dit, avec quoi faire.
    fake.scripts.set('choisi:code', () => ({ content: 'Le fichier index.ts n’existe pas dans le projet.' }));
    const none = await say('Que fait le fichier index.ts ?');
    expect(none).toMatch(/^Je n’ai pas pu répondre/);
    expect(none).toContain('Modèle du chat');
    for (const name of ['muet:chat', 'choisi:code']) fake.installed.delete(name);
  }, 60_000);

  it('modification demandée en discutant : écrite par le modèle qui code, pas par celui qui discute (tâche 03e)', async () => {
    for (const name of ['choisi:code', 'petit:chat']) {
      fake.installed.set(name, 2e9);
      fake.scripts.set(name, () => ({ content: 'Je ne sais pas.' }));
    }
    const ask = async (coder: string) => {
      const h = createHarness({
        base,
        repo: jarvis,
        fake,
        developer: { codeModel: coder, chatModel: 'petit:chat', roleModels: { CODER: coder } },
        intercept: offlineNpm,
      });
      await h.instance.validate(jarvis);
      await h.instance.importProject(photos);
      return h.instance.sendProjectChat('photos', 'Ajoute une constante VERSION et exporte-la.');
    };
    expect((await ask('choisi:code')).codeTask?.model).toBe('choisi:code');
    const gone = await ask('parti:7b');
    expect(gone.codeTask?.model).toBe('petit:chat');
    expect(gone.projectChat?.messages.map((message) => message.content).join('\n')).toContain('« parti:7b », choisi pour coder, n’est plus dans Ollama. C’est « petit:chat » qui écrit le code.');
    for (const name of ['choisi:code', 'petit:chat']) fake.installed.delete(name);
  }, 60_000);

  it('mission sur un projet importé : sa copie isolée, ses tests, sa mémoire ; Jarvis intact', async () => {
    const h = createHarness({
      base,
      repo: jarvis,
      fake,
      developer: { codeModel: CODE },
      intercept: offlineNpm,
    });
    await h.instance.validate(jarvis);
    await h.instance.importProject(photos);
    const jarvisHead = git(jarvis, 'rev-parse', 'HEAD');
    const head = git(photos, 'rev-parse', 'HEAD');
    const before = fake.requests.length;
    const done = await h.instance.startMission(
      'modify',
      'Ajoute une constante VERSION et exporte-la.',
      true,
      'photos',
    );
    const mission = done.mission!;
    expect(done.codeTask?.report?.verdict).toBe('success');
    // Choix du responsable, 30/12, 7 h 12 (carte 03t) : l'inverse était attendu depuis octobre. Le seul essai rouge l'était
    // avant la mission, du même échec, dans un fichier qu'elle n'a pas touché.
    expect(mission.evidence?.status).toBe('success_verified');
    expect(mission.status, mission.summary ?? '').toBe('finished');
    expect(mission.summary).toContain('déjà rouge avant la mission');
    expect(mission.projectId).toBe('photos');
    const task = done.codeTask!;
    expect(task.projectId).toBe('photos');
    expect(task.worktreePath.startsWith(join(base, 'photos-taches'))).toBe(true);
    expect(task.plan?.tests).toEqual(['typecheck', 'test']);
    expect(task.plan?.files.find((f) => f.path === 'package.json')?.core).toBe(
      'dépendances et scripts npm',
    );

    const goal = fake.requests
      .slice(before)
      .map((r) => r.body as ChatBody | null)
      .find((b) => b?.messages && system(b).includes(GOAL_MARKER));
    expect(goal?.messages.find((m) => m.role === 'user')?.content).toContain(
      'Note mémoire : jamais de réseau.',
    );
    expect(system(goal!)).toContain('Dépôt : photos, projet Node.js');

    const applied = await h.instance.applyTask();
    expect(applied.task?.outcome, applied.task?.message).toBe('success');
    expect(git(photos, 'rev-parse', 'HEAD^1')).toBe(head);
    expect(existsSync(join(photos, 'src', 'version.ts'))).toBe(true);
    expect(git(jarvis, 'rev-parse', 'HEAD')).toBe(jarvisHead);
    expect(existsSync(join(jarvis, 'src', 'version.ts'))).toBe(false);

    const mine = (await h.audit.list()).filter((e) => e.missionId === mission.id);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((e) => e.projectId === 'photos')).toBe(true);
    expect((await h.instance.listMissions('photos')).missions?.[0]?.id).toBe(mission.id);
    expect((await h.instance.listMissions('jarvis')).missions ?? []).toEqual([]);
    await h.instance.discardTask();
  }, 180_000);

  it('nouveau projet : gabarit, carte, npm install, git init, puis la boucle sur le projet neuf', async () => {
    fake.scripts.set(CODE, factoryScript);
    const h = createHarness({
      base,
      repo: jarvis,
      fake,
      developer: { codeModel: CODE, projectsRoot },
      intercept: offlineNpm,
    });
    await h.instance.validate(jarvis);
    const done = await h.instance.startMission(
      'new-project',
      'Crée une petite CLI qui salue le monde.',
      true,
    );
    const mission = done.mission!;
    expect(mission.status, mission.summary ?? '').toBe('finished');
    const pid = mission.projectId;
    expect(pid).toBeTruthy();
    const dir = join(projectsRoot, pid);
    const early = mission.steps.slice(0, 7).map((s) => `${s.id}:${s.actor}:${s.status}`);
    expect(early.slice(0, 5)).toEqual([
      'supervisor:CODER:done',
      'web-research:JARVIS:skipped',
      'scaffold:JARVIS:done',
      'goal:JARVIS:done',
      'design:ARCHITECT:done',
    ]);
    expect(early[5]).toMatch(/^create:(USER|JARVIS):done$/);
    expect(early[6]).toMatch(/^plan-1:CODER:done$/);
    expect(h.cards.some((c) => c.toolName === 'dev_create_project')).toBe(false);

    const history = git(dir, 'log', '--format=%s');
    expect(history).toContain('Projet créé par Jarvis Développeur');
    expect(history.split('\n').length).toBeGreaterThan(1);
    expect(git(dir, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main');
    expect(git(dir, 'remote')).toBe('');
    expect(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name).toBe(pid);

    const task = done.codeTask!;
    expect(task.projectId).toBe(pid);
    expect(task.plan?.tests).toEqual(['typecheck', 'test']);
    expect(task.report?.verdict).toBe('success');
    const projects = (await h.instance.listProjects()).projects!;
    const view = projects.find((p) => p.id === pid)!;
    expect(readFileSync(join(view.path, 'src', 'main.ts'), 'utf8')).toContain("name: 'le monde'");
    expect(projects.find((p) => p.id === pid)).toMatchObject({
      origin: 'created',
      template: 'node-cli',
      ok: true,
    });
    const store = join(base, 'userData', 'developer', 'projects');
    expect(existsSync(join(store, pid, 'missions', `${mission.id}.json`))).toBe(true);
    expect(existsSync(join(store, 'nouveau', 'missions', `${mission.id}.json`))).toBe(false);

    if (!task.applied || task.applied.revertedAt !== null) {
      const applied = await h.instance.applyTask();
      expect(applied.task?.outcome, applied.task?.message).toBe('success');
    }
    expect(readFileSync(join(dir, 'src', 'main.ts'), 'utf8')).toContain("name: 'le monde'");
    await h.instance.discardTask();
  }, 180_000);

  it('nouveau projet : échec npm install, pas de Codeur, dossier repris au prochain essai', async () => {
    fake.scripts.set(CODE, factoryScript);
    const root = join(base, 'Projets-refus');
    const h = createHarness({
      base,
      repo: jarvis,
      fake,
      developer: { codeModel: CODE, projectsRoot: root },
      intercept: (spec, display) => {
        if (display.startsWith('npm install')) return fakeOutcome(display, 'npm ERR! réseau', 1);
        return offlineNpm(spec, display);
      },
    });
    await h.instance.validate(jarvis);
    const done = await h.instance.startMission('new-project', 'Crée une petite CLI.', true);
    expect(done.mission?.status).toBe('failed');
    expect(done.mission?.summary ?? '').toMatch(/npm install|échoué/i);
    expect(done.mission!.projectId).not.toBe('nouveau');
    const sub = existsSync(root) ? readdirSync(root) : [];
    expect(sub.length).toBeGreaterThanOrEqual(1);
    expect(
      sub.some((id) => existsSync(join(root, id, 'package.json'))),
    ).toBe(true);
    expect(done.codeTask).toBeNull();
    expect(
      (await h.instance.listMissions(done.mission!.projectId)).missions?.[0]?.id,
    ).toBe(done.mission!.id);
  }, 60_000);
});
