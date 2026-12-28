import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import {
  InMemoryAuditLogStore,
  SPECIALIST_ROLES,
  createDefaultRegistry,
  createDefaultSearchRegistry,
  isLocalMemoryEndpoint,
  parseSettings,
  type TestRunSummary,
} from '@jarvis/core';
import type { CodeTaskState, DevConfirmation, DeveloperState } from '../../../shared/developerIpc.js';
import { DeveloperController } from '../controller.js';
import type { Runner } from '../runner.js';
import { Relais } from './relais.js';

/**
 * Une mission de l'apprenti, sans fenêtre : le vrai contrôleur de Jarvis Développeur, un clone du
 * projet dans le dossier de la mission, et des traces complètes. Aucune boucle de code n'est écrite
 * ici ; le projet d'origine n'est que lu (`git clone`).
 */

const git = promisify(execFile);
const LONGUEUR_DEMANDE = 2_000;
const LONGUEUR_CLE = 600;
const SORTIE_MAX = 12_000;

export type Auteur = 'claude' | 'dylan';
export type Etat = 'en-cours' | 'reussie' | 'ratee' | 'abandonnee';

export interface Essai {
  numero: number;
  debut: string;
  dureeMs: number;
  /** `sans-revue` : tests verts, mais le relecteur de Jarvis n'a pas pu relire. */
  resultat: 'reussi' | 'sans-revue' | 'rate' | 'arrete';
  raison: string;
  /** Échecs qui n'existaient pas au tout premier départ. */
  echecs: string[];
  corrections: number;
  fichiers: string[];
  cle: boolean;
  refus: number;
  /** Son code est la base de l'essai suivant (faux : coupé en route, on repart d'avant). */
  garde: boolean;
}

export interface FicheMission {
  version: 1;
  id: string;
  projet: string;
  commit: string;
  jarvis: boolean;
  genre: 'modify' | 'fix';
  modele: string;
  niveau: number | null;
  demande: { auteur: Auteur; texte: string };
  etat: Etat;
  raison: string | null;
  aidee: 'oui' | 'non';
  dureeMs: number;
  /** Échecs du projet avant la première ligne de l'apprenti ; `null` : pas encore mesurés. */
  depart: string[] | null;
  essais: Essai[];
}

export interface Lancement {
  /** Dossier de la mission (traces et clone), hors de tout dépôt. */
  dossier: string;
  dureeMaxMs: number;
  ollama: string;
  dire?: (ligne: string) => void;
  /** Essais automatiques : remplace les commandes. */
  run?: Runner;
}

/** Ce qui se fait dans la copie isolée, et rien d'autre. */
const DANS_LA_COPIE = new Set([
  'dev_create_branch',
  'dev_install_sandbox',
  'dev_run_tests',
  'dev_create_file',
  'dev_edit_file',
  'dev_write_file',
  'dev_rollback',
]);

/**
 * Personne n'est devant l'écran : une carte n'est acceptée que pour un geste ordinaire dans la copie
 * isolée. Fichier du cœur, suppression, code sensible trouvé à la relecture, application au projet,
 * téléchargement : refusés, et notés.
 */
export function accepterCarte(carte: DevConfirmation): boolean {
  if (carte.findings?.length || !DANS_LA_COPIE.has(carte.toolName)) return false;
  if (carte.toolName === 'dev_install_sandbox' || carte.toolName === 'dev_create_branch') return carte.safety.level !== 'denied';
  return carte.safety.level === 'auto' || carte.safety.level === 'confirm';
}

/** Une clé fait réfléchir, elle ne donne pas la réponse : pas de code dedans. `null` : elle convient. */
export function refusCle(cle: string): string | null {
  const texte = cle.trim();
  if (!texte) return 'La clé est vide.';
  if (texte.length > LONGUEUR_CLE) return `La clé est trop longue (${LONGUEUR_CLE} caractères au plus) : une question ou une méthode suffit.`;
  const code =
    /```|~~~/.test(texte) ||
    texte.split('\n').some((ligne) => /^(?: {4}|\t)\S/.test(ligne) || /[;{]\s*$/.test(ligne) || /^\s*[}\])]+[;,]?\s*$/.test(ligne)) ||
    /=>|\b(?:const|let|var)\s+\w+\s*=|\breturn\s+[\w(]+.*[;(]|\bfunction\s+\w+\s*\(/.test(texte);
  return code ? 'La clé contient du code : donne une question ou une méthode, jamais la solution.' : null;
}

const cleEchec = (suite: TestRunSummary): string[] => {
  if (suite.failures.length) return suite.failures.map((echec) => `${suite.suite} : ${echec}`);
  // Une suite rouge sans échec reconnu reste une suite rouge.
  return suite.exitCode === 0 && !suite.timedOut ? [] : [`${suite.suite} : ${suite.timedOut ? 'délai dépassé' : 'suite en échec'}`];
};

const echecsDe = (suites: readonly TestRunSummary[]): string[] => [...new Set(suites.flatMap(cleEchec))];

/**
 * Verdict d'un essai. Un essai de suite part du code raté : pour Jarvis, ses tests rouges « existaient
 * déjà ». La comparaison se fait donc toujours avec le premier départ de la mission.
 */
export function juger(
  tache: CodeTaskState | null,
  mission: { summary: string | null } | null,
  depart: readonly string[],
  coupe: string | null,
): Pick<Essai, 'resultat' | 'raison' | 'echecs'> {
  const derniere = tache?.runs.at(-1);
  const echecs = derniere ? echecsDe(derniere.results).filter((echec) => !depart.includes(echec)) : [];
  if (coupe) return { resultat: 'arrete', raison: coupe, echecs };
  const raison = mission?.summary ?? tache?.failureReason ?? 'La mission s’est arrêtée sans explication.';
  if (!tache || !derniere || !tache.diff.length) return { resultat: 'rate', raison, echecs };
  if (echecs.length) return { resultat: 'rate', raison: `${echecs.length} échec(s) de test : ${echecs.slice(0, 2).join(' ; ')}`, echecs };
  if (!derniere.ok || tache.status !== 'finished') return { resultat: 'rate', raison, echecs };
  if (tache.report?.verdict !== 'success') return { resultat: 'rate', raison, echecs };
  // La note de Jarvis compte aussi les tests déjà rouges avant la mission : ici, seule la boucle décide.
  if (!tache.review || tache.review.skipped)
    return { resultat: 'sans-revue', raison: `Tests bons, mais revue non faite${tache.review?.skipReason ? ` : ${tache.review.skipReason}` : ''}.`, echecs };
  return { resultat: 'reussi', raison: `Tests bons, revue faite${depart.length ? ` (${depart.length} échec(s) déjà là avant la mission)` : ''}.`, echecs };
}

const chemins = (dossier: string) => ({
  fiche: join(dossier, 'mission.json'),
  projet: join(dossier, 'projet'),
  essai: (numero: number) => join(dossier, `essai-${numero}`),
});

const ecrire = (fichier: string, valeur: unknown): Promise<void> => writeFile(fichier, `${JSON.stringify(valeur, null, 2)}\n`, 'utf8');

export async function lireFiche(dossier: string): Promise<FicheMission> {
  const { fiche } = chemins(dossier);
  if (!existsSync(fiche)) throw new Error(`Aucune mission dans ${dossier}.`);
  return JSON.parse(await readFile(fiche, 'utf8')) as FicheMission;
}

async function dansGit(cwd: string, ...args: string[]): Promise<string> {
  const { stdout } = await git('git', ['-c', 'core.longpaths=true', ...args], { cwd, windowsHide: true, maxBuffer: 50_000_000 });
  return stdout.trim();
}

/** Crée la mission : son dossier, un clone du projet au commit voulu, sa fiche. Ne lance rien. */
export async function creerMission(
  dossier: string,
  entree: Pick<FicheMission, 'projet' | 'genre' | 'modele' | 'niveau' | 'demande'> & { depart?: string },
): Promise<FicheMission> {
  const { fiche, projet } = chemins(dossier);
  const texte = entree.demande.texte.trim();
  if (texte.length < 8) throw new Error('Décris la mission en une phrase au moins.');
  if (texte.length > LONGUEUR_DEMANDE) throw new Error(`Demande trop longue (${LONGUEUR_DEMANDE} caractères au plus).`);
  if (existsSync(dossier)) throw new Error(`${dossier} existe déjà : une mission, un dossier.`);
  const source = await dansGit(resolve(entree.projet), 'rev-parse', '--show-toplevel').catch(() => {
    throw new Error(`${entree.projet} n’est pas un dépôt Git.`);
  });
  const dedans = relative(resolve(source), resolve(dossier));
  if (!dedans.startsWith('..') && !isAbsolute(dedans)) throw new Error('Les traces ne vont jamais dans le dépôt : choisis un autre dossier.');
  const commit = await dansGit(source, 'rev-parse', '--verify', `${entree.depart ?? 'HEAD'}^{commit}`);
  await mkdir(dossier, { recursive: true });
  await dansGit(dossier, 'clone', '-q', '--no-hardlinks', '--no-checkout', '--', source, projet);
  await dansGit(projet, 'checkout', '-q', '-B', 'apprenti', commit);
  // L'adresse d'origine reste lisible (Jarvis se reconnaît à elle), mais aucun envoi n'est possible.
  const origine = await dansGit(source, 'remote', 'get-url', 'origin').catch(() => '');
  if (origine) await dansGit(projet, 'remote', 'set-url', 'origin', origine);
  await dansGit(projet, 'remote', 'set-url', '--push', 'origin', 'interdit://apprenti');
  await dansGit(projet, 'config', 'user.name', 'Apprenti');
  await dansGit(projet, 'config', 'user.email', 'apprenti@localhost');
  await dansGit(projet, 'config', 'core.longpaths', 'true');
  const paquet = await readFile(join(projet, 'package.json'), 'utf8').then((t) => JSON.parse(t) as { name?: string }, () => null);
  const mission: FicheMission = {
    version: 1,
    id: relative(resolve(dossier, '..'), resolve(dossier)),
    projet: source,
    commit,
    jarvis: paquet?.name === 'jarvis',
    genre: entree.genre,
    modele: entree.modele,
    niveau: entree.niveau,
    demande: { auteur: entree.demande.auteur, texte },
    etat: 'en-cours',
    raison: null,
    aidee: 'non',
    dureeMs: 0,
    depart: null,
    essais: [],
  };
  await ecrire(fiche, mission);
  return mission;
}

function suiteDeLEssai(sortie: string, cle: string | null): string {
  return [
    'Ton essai précédent n’a pas réussi. Son code est déjà dans le projet : trouve toi-même pourquoi et corrige-le.',
    `Sortie des tests :\n${sortie}`,
    ...(cle ? [`Indication de ton formateur (elle ne donne pas la solution) :\n${cle}`] : []),
  ].join('\n\n');
}

/** Sortie des tests du dernier essai, telle que Jarvis l'a lue. */
async function sortiePrecedente(dossier: string, numero: number): Promise<string> {
  return readFile(join(chemins(dossier).essai(numero), 'tests-a-montrer.txt'), 'utf8').catch(() => '');
}

/** Fait un essai : le premier, ou la suite d'un essai raté (sortie des tests, clé facultative). */
export async function faireEssai(lancement: Lancement, suite: { tests?: string; cle?: string } = {}): Promise<{ fiche: FicheMission; essai: Essai }> {
  const { dossier } = lancement;
  const ou = chemins(dossier);
  const fiche = await lireFiche(dossier);
  const dire = lancement.dire ?? (() => undefined);
  if (!isLocalMemoryEndpoint(lancement.ollama)) throw new Error('Ollama doit être sur ce PC.');
  if (fiche.etat === 'abandonnee') throw new Error('Cette mission est abandonnée.');
  const cle = suite.cle?.trim() ?? null;
  if (cle !== null) {
    const refus = refusCle(cle);
    if (refus) throw new Error(refus);
  }
  const precedent = fiche.essais.at(-1) ?? null;
  if (!precedent && (cle !== null || suite.tests)) throw new Error('Le premier essai se fait sans aide.');
  // Une réussite ne se reprend que si d'autres tests (ceux du formateur) l'ont contredite.
  if (fiche.etat === 'reussie' && !suite.tests?.trim()) throw new Error('Mission déjà réussie : pour la reprendre, donne la sortie des tests qui ont raté.');
  const numero = (precedent?.numero ?? 0) + 1;
  const sortie = precedent ? (suite.tests?.trim() || (await sortiePrecedente(dossier, precedent.numero)) || precedent.raison).slice(-SORTIE_MAX) : null;
  const contexte = sortie === null ? null : suiteDeLEssai(sortie, cle);

  const traces = ou.essai(numero);
  await mkdir(traces, { recursive: true });
  await ecrire(join(traces, 'demande.json'), {
    demande: fiche.demande,
    ...(sortie === null ? {} : { sortieDesTests: { auteur: 'machine', texte: sortie } }),
    ...(cle === null ? {} : { cle: { auteur: 'claude', texte: cle } }),
  });
  if (cle !== null) fiche.aidee = 'oui';

  const reponses = join(traces, 'reponses.jsonl');
  await writeFile(reponses, '', 'utf8');
  let notes: Promise<unknown> = Promise.resolve();
  const relais = await new Relais(lancement.ollama, (echange) => {
    notes = notes.then(() => appendFile(reponses, `${JSON.stringify(echange)}\n`, 'utf8'));
  }).ouvrir();
  const audit = new InMemoryAuditLogStore();
  const cartes: Array<{ outil: string; detail: string; commande: string | null; raison: string | null; acceptee: boolean }> = [];
  const debut = Date.now();
  let coupe: string | null = null;
  let etat: DeveloperState;
  let minuteur: NodeJS.Timeout | undefined;
  try {
    const reglages = parseSettings({
      provider: 'ollama',
      model: fiche.modele,
      baseUrl: relais.url,
      developer: {
        enabled: true,
        repoPath: fiche.jarvis ? ou.projet : '',
        codeModel: fiche.modele,
        // Tous les rôles : sans cela, Jarvis peut confier la mission à un autre modèle installé.
        roleModels: Object.fromEntries(SPECIALIST_ROLES.map((role) => [role, fiche.modele])),
        projectsRoot: join(dossier, 'projets'),
      },
    });
    const vues = new Set<string>();
    let planDe: string | null = null;
    let etape = '';
    const maison = join(dossier, 'jarvis');
    await mkdir(join(maison, 'maison'), { recursive: true });
    const controleur: DeveloperController = new DeveloperController({
      getSettings: () => reglages,
      appVersion: () => 'apprenti',
      platform: process.platform,
      home: join(maison, 'maison'),
      logsDir: () => join(traces, 'logs'),
      oneDriveRoots: () => [],
      auditLog: audit,
      registry: createDefaultRegistry(),
      searchRegistry: createDefaultSearchRegistry(),
      userDataPath: () => maison,
      ...(lancement.run ? { run: lancement.run } : {}),
      // Aucune fenêtre ici : un jeu web ne peut pas être ouvert pour de vrai, et c'est dit.
      verifyWebGameRuntime: async () => ({ ok: false, detail: 'aperçu impossible sans fenêtre' }),
      emit: (vu) => {
        const enCours = vu.task?.steps.find((pas) => pas.status === 'running');
        if (enCours && enCours.label !== etape) dire((etape = enCours.label));
        const carte = vu.confirmation;
        if (carte && !vues.has(carte.requestId)) {
          vues.add(carte.requestId);
          const acceptee = accepterCarte(carte);
          cartes.push({ outil: carte.toolName, detail: carte.details, commande: carte.command ?? null, raison: carte.reason ?? null, acceptee });
          if (!acceptee) dire(`Refusé : ${carte.toolName} (${carte.reason ?? carte.details})`);
          setTimeout(() => controleur.respondConfirmation(carte.requestId, acceptee), 0);
        }
        // Le plan ne vaut que pour la copie isolée : il est accepté, ses exceptions passent par les cartes.
        if (vu.codeTask?.status === 'awaiting-approval' && planDe !== vu.codeTask.id) {
          planDe = vu.codeTask.id;
          setTimeout(() => controleur.approvePlan(true), 0);
        }
      },
    });
    minuteur = setTimeout(() => {
      coupe = `durée maximale atteinte (${Math.round(lancement.dureeMaxMs / 60_000)} min)`;
      controleur.cancel();
    }, lancement.dureeMaxMs);

    let projetId = 'jarvis';
    if (fiche.jarvis) {
      const verifie = await controleur.validate(ou.projet);
      if (!verifie.repo?.ok) throw new Error(`Copie de Jarvis refusée : ${verifie.repo?.checks.filter((c) => c.status === 'fail').map((c) => `${c.label} : ${c.detail}`).join(' ; ') ?? 'illisible'}`);
    } else {
      const importe = await controleur.importProject(ou.projet);
      if (!importe.focusProjectId) throw new Error(importe.notice ?? 'Projet refusé par Jarvis Développeur.');
      projetId = importe.focusProjectId;
    }
    etat = await controleur.startMission(fiche.genre, fiche.demande.texte, true, projetId, contexte ?? undefined);
    if (!etat.mission) throw new Error(etat.notice ?? 'La mission n’a pas démarré.');
  } finally {
    clearTimeout(minuteur);
    await relais.fermer();
    await notes;
  }

  const tache = etat.codeTask;
  if (fiche.depart === null && tache?.baseline) fiche.depart = echecsDe(tache.baseline);
  const jugement = juger(tache, etat.mission, fiche.depart ?? [], coupe);
  // Un code coupé en route n'est jamais un point de départ ; un code testé, même rouge, l'est.
  const garde = jugement.resultat !== 'arrete' && Boolean(tache?.runs.length && tache.diff.length);
  if (tache?.worktreePath) {
    const patch = await dansGit(ou.projet, 'diff', '--binary', `HEAD...${tache.branch}`).catch(() => '');
    await writeFile(join(traces, 'changements.diff'), patch ? `${patch}\n` : '', 'utf8');
    if (garde) await dansGit(ou.projet, 'merge', '-q', '--ff-only', tache.branch);
    // La copie isolée de cet essai (et ses dépendances) ne sert plus : tout est dans le clone et les traces.
    await dansGit(ou.projet, 'worktree', 'remove', '--force', tache.worktreePath).catch(() => dire(`Copie isolée laissée dans ${tache.worktreePath}.`));
  }
  const derniere = tache?.runs.at(-1);
  const rouges = derniere?.results.filter((r) => cleEchec(r).length) ?? [];
  await writeFile(join(traces, 'tests-a-montrer.txt'), rouges.map((r) => `$ ${r.command}\n${r.summary}\n${r.failures.join('\n')}\n${r.excerpt}`).join('\n\n'), 'utf8');
  await ecrire(join(traces, 'tests.json'), { avant: tache?.baseline ?? null, series: tache?.runs ?? [] });
  await ecrire(join(traces, 'cartes.json'), cartes);
  await ecrire(join(traces, 'journal.json'), await audit.list());
  await ecrire(join(traces, 'mission-jarvis.json'), etat.mission);
  if (tache?.report) await writeFile(join(traces, 'rapport.md'), tache.report.markdown, 'utf8');

  const essai: Essai = {
    numero,
    debut: new Date(debut).toISOString(),
    dureeMs: Date.now() - debut,
    ...jugement,
    corrections: tache?.attempts ?? 0,
    fichiers: tache?.diff.map((f) => f.path) ?? [],
    cle: cle !== null,
    refus: cartes.filter((c) => !c.acceptee).length,
    garde,
  };
  fiche.essais.push(essai);
  fiche.dureeMs += essai.dureeMs;
  fiche.etat = essai.resultat === 'reussi' ? 'reussie' : 'ratee';
  fiche.raison = essai.raison;
  await ecrire(ou.fiche, fiche);
  return { fiche, essai };
}

/** Le formateur arrête là : la mission est notée, son dossier reste. */
export async function abandonner(dossier: string, raison: string): Promise<FicheMission> {
  const fiche = await lireFiche(dossier);
  if (fiche.etat === 'reussie') throw new Error('Mission déjà réussie.');
  if (!raison.trim()) throw new Error('Dis pourquoi la mission est abandonnée.');
  fiche.etat = 'abandonnee';
  fiche.raison = raison.trim();
  await ecrire(chemins(dossier).fiche, fiche);
  return fiche;
}
