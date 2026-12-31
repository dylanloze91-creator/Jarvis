import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { parseSettings } from '@jarvis/core';
import { createHarness, type Harness } from '../controllerHarness.testkit.js';
import { lireCorbeille, refusCorbeille, SCRIPT_CORBEILLE } from '../platform/corbeille.js';
import { devPlatform } from '../platform/index.js';
import { dossiersProteges } from '../platform/proteges.js';
import { createFixtureRepo } from '../task/taskWorkflow.testkit.js';
import { dossierDeLaPage, PageProjet, pageVieille } from './page.js';
import { runProcess } from '../runner.js';
import { refusDuDossier, verifier } from './suppression.js';

const base = mkdtempSync(join(tmpdir(), 'jarvis-supprimer-'));
afterAll(() => rmSync(base, { recursive: true, force: true }));

describe('les dossiers que « Supprimer » ne touche jamais (18c)', () => {
  const windows = devPlatform('win32');
  const proteges = dossiersProteges({
    home: 'C:\\Users\\essai',
    platform: 'win32',
    env: { SystemRoot: 'C:\\Windows', ProgramFiles: 'C:\\Program Files', OneDrive: 'C:\\Users\\essai\\OneDrive', APPDATA: 'C:\\Users\\essai\\AppData\\Roaming' },
    settings: parseSettings({ developer: { repoPath: 'D:\\code\\jarvis', projectsRoot: 'C:\\dev\\Projets' } }),
    getPath: (nom) => (nom === 'documents' ? 'E:\\Mes documents' : 'C:\\Users\\essai\\Desktop'),
    appPath: 'C:\\Users\\essai\\AppData\\Local\\Programs\\Jarvis\\resources\\app.asar',
    userData: 'C:\\Users\\essai\\AppData\\Roaming\\Jarvis',
  });
  // Sous Linux, `path.join` ne sait pas écrire un chemin Windows : les dossiers donnés par Windows suffisent ici.
  const refus = (chemin: string, plus: { reel?: string; lien?: boolean; autres?: Array<{ nom: string; chemin: string }> } = {}): string | null =>
    refusDuDossier({ chemin, reel: plus.reel ?? chemin, lien: plus.lien ?? false }, proteges, plus.autres ?? [], windows);

  it.each([
    'C:\\', 'D:\\', 'c:/', 'C:\\dev', 'c:\\DEV\\', 'C:\\dev\\Projets', 'C:\\dev\\Jarvis', 'c:\\dev\\jarvis\\apps', 'D:\\code\\jarvis', 'D:\\code', 'C:\\dev\\jarvis-data', 'C:\\dev\\jarvis-data\\equipe-messages',
    'C:\\Users', 'C:\\Users\\essai', 'C:\\Users\\essai\\', 'E:\\Mes documents', 'C:\\Users\\essai\\Desktop', 'C:\\Users\\essai\\OneDrive', 'C:\\Users\\essai\\AppData', 'C:\\Users\\essai\\AppData\\Roaming\\Jarvis\\developer',
    'C:\\Windows', 'C:\\Windows\\Temp\\x', 'C:\\Program Files\\Truc', '\\\\serveur\\projets\\x', '\\\\?\\C:\\dev\\Projets\\x',
  ])('refuse %s', (chemin) => expect(refus(chemin)).toBeTruthy());

  it.each(['C:\\dev\\Projets\\devis-rapide', 'C:\\dev\\jarvis-essai-de-theme', 'D:\\jeux\\pong', 'E:\\Mes documents\\projets\\site', 'C:\\Users\\essai\\Desktop\\minuteur'])('accepte %s', (chemin) => expect(refus(chemin)).toBeNull());

  it('refuse un lien, et un dossier qui en contient un autre de la liste ou qui est dedans', () => {
    expect(refus('C:\\dev\\Projets\\x', { lien: true, reel: 'D:\\ailleurs' })).toContain('D:\\ailleurs');
    expect(refus('C:\\dev\\Projets\\x', { reel: 'D:\\ailleurs\\x' })).toContain('lien');
    const autres = [{ nom: 'Minuteur', chemin: 'c:\\DEV\\projets\\tout\\minuteur' }];
    expect(refus('C:\\dev\\Projets\\tout', { autres })).toContain('Minuteur');
    expect(refus('C:\\dev\\Projets\\tout\\minuteur\\src', { autres })).toContain('Minuteur');
    expect(refus('C:\\dev\\Projets\\tout\\minuteur-2', { autres })).toBeNull();
  });
});

describe('la corbeille de Windows (18c)', () => {
  const disque = { genre: 3, taille: 500e9, placeMo: 1000, eteinte: false };
  it('refuse ce que Windows effacerait pour de bon', () => {
    expect(refusCorbeille(disque, 10e6)).toBeNull();
    expect(refusCorbeille(disque, 2000e6)).toContain('trop gros');
    expect(refusCorbeille({ ...disque, placeMo: null }, 10e9)).toBeNull();
    expect(refusCorbeille({ ...disque, placeMo: null }, 60e9)).toContain('trop gros');
    expect(refusCorbeille({ ...disque, eteinte: true }, 1)).toContain('éteinte');
    expect(refusCorbeille({ genre: 2 }, 1)).toContain('amovible');
    expect(refusCorbeille({ genre: 0 }, 1)).toContain('disque du PC');
    expect(refusCorbeille(null, 1)).toBeTruthy();
  });

  it('passe le chemin en argument d’un script constant, et une réponse illisible ne vaut pas un oui', async () => {
    let vu: string[] = [];
    const rendre = (stdout: string, code = 0) => async (script: string, args: string[]) => {
      vu = args;
      expect(readFileSync(script, 'utf8')).toBe(`\uFEFF${SCRIPT_CORBEILLE.replace(/\r?\n/g, '\r\n')}`);
      return { code, signal: null, stdout, stderr: '', timedOut: false, truncated: false };
    };
    expect(await lireCorbeille('C:\\dev\\$(calc)', rendre('{"genre":3,"taille":1,"placeMo":2,"eteinte":false}'))).toMatchObject({ genre: 3 });
    expect(vu).toEqual(['-Chemin', 'C:\\dev\\$(calc)']);
    expect(await lireCorbeille('C:\\x', rendre('bonjour'))).toBeNull();
    expect(await lireCorbeille('C:\\x', rendre('{"genre":3}', 1))).toBeNull();
  });
});

describe('fermer, rouvrir et supprimer un projet (18c)', () => {
  let n = 0;
  let racine = '';
  let corbeille = '';
  let jette = 0;
  let h: Harness;
  let refusWindows = false;
  let trop: string | null = null;
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });
  const projet = (nom: string): string => {
    const dir = join(racine, 'Projets', nom);
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: nom, version: '1.0.0', scripts: { test: 'node -e 0' } }));
    writeFileSync(join(dir, 'package-lock.json'), '{"lockfileVersion": 3, "packages": {}}');
    writeFileSync(join(dir, 'src', 'main.js'), 'export {};');
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'départ');
    return dir;
  };
  const importer = async (dir: string): Promise<string> => (await h.instance.importProject(dir)).focusProjectId!;
  const liste = () => h.instance.state().projects!;

  beforeEach(() => {
    n += 1;
    racine = join(base, String(n));
    corbeille = join(racine, 'corbeille');
    mkdirSync(corbeille, { recursive: true });
    mkdirSync(join(racine, 'home'), { recursive: true });
    createFixtureRepo(join(racine, 'Jarvis'));
    jette = 0;
    refusWindows = false;
    trop = null;
    h = createHarness({
      base: racine,
      repo: join(racine, 'Jarvis'),
      fake: { url: 'http://127.0.0.1:9' } as never,
      developer: { projectsRoot: join(racine, 'Projets') },
      bureau: {
        ouvrir: async () => '',
        corbeille: async () => trop,
        jeter: async (chemin) => {
          jette += 1;
          if (refusWindows) throw new Error('EBUSY');
          renameSync(chemin, join(corbeille, 'pris'));
        },
      },
    });
  });

  it('« Fermer » range et rouvre sans rien bouger, et survit à un redémarrage', async () => {
    const dir = projet('devis');
    const id = await importer(dir);
    const avant = readdirSync(dir);
    await h.instance.closeProject(id, true);
    expect(liste().find((one) => one.id === id)?.fermeLe).toBeTypeOf('number');
    expect(readdirSync(dir)).toEqual(avant);
    expect(readFileSync(join(racine, 'userData', 'developer', 'projects', 'registry.json'), 'utf8')).toContain('fermeLe');
    await h.instance.closeProject(id, false);
    expect(liste().find((one) => one.id === id)?.fermeLe).toBeUndefined();
    // Réimporté alors qu'il est fermé : il se rouvre.
    await h.instance.closeProject(id, true);
    await importer(dir);
    expect(liste().find((one) => one.id === id)?.fermeLe).toBeUndefined();
  });

  it('montre le nom, le chemin et le nombre exact, dit ce qui serait perdu, et n’agit qu’au bouton', async () => {
    const dir = projet('devis');
    const id = await importer(dir);
    writeFileSync(join(dir, 'brouillon.txt'), 'x');
    const fiche = (await h.instance.askProjectRemoval(id)).suppression!;
    const compte = (d: string): number => readdirSync(d, { withFileTypes: true }).reduce((s, one) => s + (one.isDirectory() ? compte(join(d, one.name)) : 1), 0);
    expect(fiche).toMatchObject({ chemin: dir, refus: null, absent: false, fichiers: compte(dir) });
    expect(fiche.aSavoir.join(' ')).toMatch(/1 fichier changé.*que sur ce PC/);
    expect(jette).toBe(0);
    // Une vieille carte ne vaut rien.
    await h.instance.answerProjectRemoval('autre', 'supprimer');
    expect(jette).toBe(0);
    await h.instance.answerProjectRemoval(fiche.id, 'annuler');
    expect(h.instance.state().suppression).toBeNull();
    await h.instance.answerProjectRemoval(fiche.id, 'supprimer');
    expect(jette).toBe(0);
    expect(existsSync(dir)).toBe(true);
  });

  it('supprime : dossier dans la corbeille, projet hors de la liste, et le dit après l’avoir vérifié', async () => {
    const dir = projet('devis');
    const id = await importer(dir);
    const fiche = (await h.instance.askProjectRemoval(id)).suppression!;
    const fin = await h.instance.answerProjectRemoval(fiche.id, 'supprimer');
    expect(existsSync(dir)).toBe(false);
    expect(existsSync(join(corbeille, 'pris', 'package.json'))).toBe(true);
    expect(fin.projects!.some((one) => one.id === id)).toBe(false);
    expect(fin.notice).toContain('corbeille de Windows');
    expect(fin.suppression).toBeNull();
    expect(JSON.stringify(await h.audit.list())).toContain('dev_delete_project');
  });

  it('montre la carte de nouveau si le dossier a changé, et ne supprime rien', async () => {
    const dir = projet('devis');
    const id = await importer(dir);
    const fiche = (await h.instance.askProjectRemoval(id)).suppression!;
    writeFileSync(join(dir, 'arrivé-entre-temps.txt'), 'x');
    const apres = (await h.instance.answerProjectRemoval(fiche.id, 'supprimer')).suppression!;
    expect(jette).toBe(0);
    expect(apres).toMatchObject({ change: true, fichiers: fiche.fichiers + 1 });
    expect((await h.instance.answerProjectRemoval(apres.id, 'supprimer')).suppression).toBeNull();
    expect(existsSync(dir)).toBe(false);
  });

  it('Windows refuse : rien n’est dit « supprimé », le projet reste', async () => {
    const dir = projet('devis');
    const id = await importer(dir);
    refusWindows = true;
    const fiche = (await h.instance.askProjectRemoval(id)).suppression!;
    const apres = await h.instance.answerProjectRemoval(fiche.id, 'supprimer');
    expect(existsSync(dir)).toBe(true);
    expect(apres.suppression?.refus).toContain('ouvert dans un autre programme');
    expect(apres.projects!.some((one) => one.id === id)).toBe(true);
    expect(apres.notice ?? '').not.toContain('supprimé :');
  }, 15_000);

  it('trop gros pour la corbeille, lien, dossier qui en contient un autre : refusés, rien ne bouge', async () => {
    const dir = projet('devis');
    const id = await importer(dir);
    trop = 'Ce dossier est trop gros.';
    let fiche = (await h.instance.askProjectRemoval(id)).suppression!;
    expect(fiche.refus).toBe(trop);
    await h.instance.answerProjectRemoval(fiche.id, 'supprimer');
    trop = null;

    const lien = join(racine, 'Projets', 'lien');
    symlinkSync(dir, lien);
    const store = join(racine, 'userData', 'developer', 'projects', 'registry.json');
    const registre = JSON.parse(readFileSync(store, 'utf8'));
    const ajout = (nom: string, path: string) => registre.projects.push({ ...registre.projects[0], id: nom, name: nom, path });
    ajout('lien', lien);
    ajout('tout', join(racine, 'Projets'));
    ajout('disque', '/');
    ajout('jarvis-dedans', join(racine, 'Jarvis', 'src'));
    writeFileSync(store, JSON.stringify(registre));
    for (const un of ['lien', 'tout', 'disque', 'jarvis-dedans']) {
      fiche = (await h.instance.askProjectRemoval(un)).suppression!;
      expect(fiche.refus, un).toBeTruthy();
      await h.instance.answerProjectRemoval(fiche.id, 'supprimer');
    }
    registre.projects = registre.projects.filter((un: { id: string }) => un.id === id);
    // Une copie du code de Jarvis, rangée ailleurs sous un autre nom.
    createFixtureRepo(join(racine, 'copie'));
    ajout('copie', join(racine, 'copie'));
    writeFileSync(store, JSON.stringify(registre));
    expect((await h.instance.askProjectRemoval('copie')).suppression!.refus).toContain('code de Jarvis');
    expect((await h.instance.askProjectRemoval('jarvis')).notice).toContain('Jarvis');
    expect(jette).toBe(0);
    expect(existsSync(dir)).toBe(true);
  });

  it('refusé pendant une mission sur ce projet', async () => {
    const dir = projet('devis');
    const fiche = await verifier(
      { run: runProcess, proteges: () => [], projets: async () => [{ id: 'devis', nom: 'Devis', chemin: dir }], occupe: () => 'Jarvis travaille sur ce projet.', estJarvis: async () => false, corbeille: async () => null, jeter: async () => undefined, parti: async () => false },
      'devis',
      'x',
    );
    expect(fiche?.refus).toContain('travaille');
  });

  it('refuse aussi le vrai emplacement d’un dossier protégé qui est un lien', async () => {
    const vrai = projet('vrai');
    const lien = join(racine, 'Documents');
    symlinkSync(vrai, lien);
    const deps = { run: runProcess, proteges: () => [{ chemin: lien, nom: 'ton dossier Documents' }], projets: async () => [{ id: 'devis', nom: 'Devis', chemin: vrai }], occupe: () => null, estJarvis: async () => false, corbeille: async () => null, jeter: async () => undefined, parti: async () => false };
    expect((await verifier(deps, 'devis', 'x'))?.refus).toContain('Documents');
  });

  it('« Seulement fermer » range le projet, et un projet neuf du même nom repart de zéro', async () => {
    const dir = projet('devis');
    const id = await importer(dir);
    await h.instance.saveProjectMemory(id, 'ancienne mémoire');
    let fiche = (await h.instance.askProjectRemoval(id)).suppression!;
    const ferme = await h.instance.answerProjectRemoval(fiche.id, 'fermer');
    expect(ferme).toMatchObject({ suppression: null, focusProjectId: null });
    expect(ferme.projects!.find((one) => one.id === id)?.fermeLe).toBeTypeOf('number');
    expect(existsSync(dir)).toBe(true);
    fiche = (await h.instance.askProjectRemoval(id)).suppression!;
    await h.instance.answerProjectRemoval(fiche.id, 'supprimer');
    expect(await importer(projet('devis'))).toBe(id);
    expect(liste().find((one) => one.id === id)?.memory).toBe('');
    // Mise de côté, pas effacée.
    expect(readdirSync(join(racine, 'userData', 'developer', 'projects')).some((nom) => nom.startsWith(`${id}-supprime-`))).toBe(true);
  });

  it('dossier déjà parti : proposé hors de la liste seulement', async () => {
    const dir = projet('devis');
    const id = await importer(dir);
    rmSync(dir, { recursive: true });
    const fiche = (await h.instance.askProjectRemoval(id)).suppression!;
    expect(fiche.absent).toBe(true);
    const fin = await h.instance.answerProjectRemoval(fiche.id, 'supprimer');
    expect(jette).toBe(0);
    expect(fin.notice).toContain('retiré de la liste');
  });

  it('dit les travaux pas envoyés et pas appliqués', async () => {
    const dir = projet('devis');
    const id = await importer(dir);
    execFileSync('git', ['init', '-q', '--bare', join(racine, 'en-ligne.git')]);
    git(dir, 'remote', 'add', 'origin', join(racine, 'en-ligne.git'));
    git(dir, 'push', '-q', 'origin', 'HEAD');
    expect((await h.instance.askProjectRemoval(id)).suppression!.aSavoir).toEqual([]);
    git(dir, 'checkout', '-qb', 'jarvis-dev/minuteur');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'essai');
    git(dir, 'checkout', '-q', '-');
    expect((await h.instance.askProjectRemoval(id)).suppression!.aSavoir).toEqual(['1 changement pas encore envoyé en ligne.', 'Un travail de Jarvis pas appliqué à ton projet.']);
  });

  it('montre la page d’un projet au seul PC, et la ferme', async () => {
    const dir = projet('site');
    writeFileSync(join(dir, 'index.html'), '<h1>Bonjour</h1><script src="main.js"></script>');
    const id = await importer(dir);
    expect(liste().find((one) => one.id === id)?.essai).toBe('page');
    const page = (await h.instance.tryProject(id)).page!;
    expect(page).toMatchObject({ projetId: id, travail: false });
    expect(page.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
    expect(await (await fetch(page.url)).text()).toContain('Bonjour');
    await h.instance.showProjectPage(null);
    expect(h.instance.state().page).toBeNull();
    await expect(fetch(page.url)).rejects.toThrow();
  });
});

describe('la page qui s’affiche (18c)', () => {
  it('deux demandes d’un coup : un seul serveur, celui de la dernière', async () => {
    const dir = join(base, 'deux');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), 'ok');
    const page = new PageProjet();
    await Promise.all([page.montrer('a', dir, false), page.montrer('b', dir, false)]);
    expect(page.view()?.projetId).toBe('b');
    const { url } = page.view()!;
    await Promise.all([page.montrer('c', dir, false), page.fermer()]);
    expect(page.view()).toBeNull();
    await expect(fetch(url)).rejects.toThrow();
  });

  it('la version construite, une page simple, jamais du code à traduire', async () => {
    const dir = join(base, 'page');
    mkdirSync(join(dir, 'src'), { recursive: true });
    expect(await dossierDeLaPage(dir)).toBeNull();
    writeFileSync(join(dir, 'index.html'), '<script type="module" src="/src/main.ts"></script>');
    expect(await dossierDeLaPage(dir)).toBeNull();
    mkdirSync(join(dir, 'dist'));
    writeFileSync(join(dir, 'dist', 'index.html'), 'ok');
    expect(await dossierDeLaPage(dir)).toBe(join(dir, 'dist'));
    expect(await pageVieille(dir)).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    writeFileSync(join(dir, 'src', 'main.ts'), 'neuf');
    expect(await pageVieille(dir)).toBe(true);
  });
});
