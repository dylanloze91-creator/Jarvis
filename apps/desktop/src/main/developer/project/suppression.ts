import { lstat, opendir, realpath } from 'node:fs/promises';
import { basename, join, parse } from 'node:path';
import type { FicheSuppression } from '../../../shared/developerIpc.js';
import { devPlatform, type DevPlatform } from '../platform/index.js';
import type { Runner } from '../runner.js';

/**
 * Supprimer un projet du PC (carte 18c) : vers la corbeille de Windows, jamais un effacement définitif. Le chemin
 * vient du registre des projets, jamais de la fenêtre, et tout est relu juste avant (`verifier`).
 */

/** Un dossier que Jarvis ne supprime jamais, ni lui ni un dossier qui le contient. */
export interface DossierProtege {
  chemin: string;
  nom: string;
  /** Ce qui est dedans est protégé aussi (Jarvis, ses données, Windows). */
  dedans?: true;
}

export interface CheminLu {
  /** Tel qu'il est dans le registre. */
  chemin: string;
  /** Suivi jusqu'au bout (`realpath`). */
  reel: string;
  lien: boolean;
}

function comparateur(systeme: DevPlatform): { meme(a: string, b: string): boolean; contient(a: string, b: string): boolean; racine(a: string): boolean } {
  const cle = systeme.pathKey;
  const contient = (a: string, b: string): boolean => {
    const base = cle(a);
    return cle(b).startsWith(/[\\/]$/.test(base) ? base : base + (systeme.id === 'windows' ? '\\' : '/'));
  };
  // Seule une racine garde sa barre à la fin, une fois le chemin remis au propre.
  return { meme: (a, b) => cle(a) === cle(b), contient, racine: (a) => /[\\/]$/.test(cle(a)) };
}

/** Pourquoi ce dossier ne se supprime pas, en une phrase ; null s'il le peut. Pur : ne lit rien. */
export function refusDuDossier(
  { chemin, reel, lien }: CheminLu,
  proteges: readonly DossierProtege[],
  autres: ReadonlyArray<{ nom: string; chemin: string }>,
  systeme: DevPlatform = devPlatform(),
): string | null {
  const { meme, contient, racine } = comparateur(systeme);
  if (systeme.id === 'windows' && /^[\\/]{2}/.test(chemin)) return 'Ce dossier est sur le réseau : Windows n’a pas de corbeille pour lui.';
  if (racine(chemin)) return 'C’est un disque entier.';
  if (lien || !meme(chemin, reel)) return `Ce dossier est un lien vers un autre endroit : ${reel}.`;
  for (const un of proteges) {
    if (meme(chemin, un.chemin)) return `C’est ${un.nom}.`;
    if (contient(chemin, un.chemin)) return `Ce dossier contient ${un.nom}.`;
    if (un.dedans && contient(un.chemin, chemin)) return `Ce dossier est dans ${un.nom}.`;
  }
  for (const un of autres) {
    if (meme(chemin, un.chemin)) return `Le projet « ${un.nom} » est dans le même dossier.`;
    if (contient(chemin, un.chemin)) return `Ce dossier contient aussi le projet « ${un.nom} ».`;
    if (contient(un.chemin, chemin)) return `Ce dossier fait partie du projet « ${un.nom} ».`;
  }
  return null;
}

/** Null : le dossier n'est plus là. Une autre erreur remonte : « je ne sais pas » n'est pas « il n'y est plus ». */
export async function lireChemin(chemin: string): Promise<CheminLu | null> {
  try {
    const info = await lstat(chemin);
    if (!info.isDirectory() && !info.isSymbolicLink()) throw new Error('Ce n’est pas un dossier.');
    return { chemin, reel: info.isSymbolicLink() ? await realpath(chemin).catch(() => chemin) : await realpath(chemin), lien: info.isSymbolicLink() };
  } catch (error) {
    if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null;
    throw error;
  }
}

/** Dossiers que des programmes remplissent tout seuls : ils ne disent pas quand le projet a été touché. */
const REMPLIS = new Set(['.git', 'node_modules', 'dist', 'bin', 'obj']);

/** Tous les fichiers, leur poids, et la dernière modification de ceux du projet. Un lien compte pour un, sans le suivre. */
export async function compter(racine: string): Promise<{ fichiers: number; octets: number; modifieLe: number | null }> {
  let fichiers = 0;
  let octets = 0;
  let modifieLe = 0;
  const aVoir: Array<{ dir: string; rempli: boolean }> = [{ dir: racine, rempli: false }];
  while (aVoir.length) {
    const { dir, rempli } = aVoir.pop()!;
    let attente: Array<Promise<void>> = [];
    for await (const un of await opendir(dir)) {
      const chemin = join(dir, un.name);
      if (un.isDirectory()) {
        aVoir.push({ dir: chemin, rempli: rempli || REMPLIS.has(un.name) });
        continue;
      }
      fichiers += 1;
      attente.push(
        lstat(chemin).then((info) => {
          octets += info.size;
          if (!rempli && info.mtimeMs > modifieLe) modifieLe = info.mtimeMs;
        }),
      );
      if (attente.length >= 64) {
        await Promise.all(attente);
        attente = [];
      }
    }
    await Promise.all(attente);
  }
  return { fichiers, octets, modifieLe: modifieLe || null };
}

const s = (n: number): string => (n > 1 ? 's' : '');

/** Ce qui serait perdu et ne se retrouve nulle part ailleurs : pas enregistré, pas envoyé, pas appliqué. */
export async function aSavoirAvant(run: Runner, racine: string): Promise<string[]> {
  if (!(await lstat(join(racine, '.git')).catch(() => null))) return ['Ce projet n’a pas d’historique : tout est dans ce dossier.'];
  const git = async (args: string[]): Promise<string[] | null> => {
    const out = await run({ program: 'git', args: ['-c', 'core.quotepath=off', '--no-optional-locks', ...args], cwd: racine, display: `git ${args.join(' ')}`, timeoutMs: 30_000, maxBytes: 400_000 });
    return out.code === 0 ? out.stdout.split('\n').filter((line) => line.trim()) : null;
  };
  const [changes, distants, avance, taches] = await Promise.all([
    git(['status', '--porcelain']),
    git(['remote']),
    git(['log', '--branches', '--not', '--remotes', '--oneline']),
    git(['branch', '--list', 'jarvis-dev/*', '--no-merged', 'HEAD']),
  ]);
  const lignes: string[] = [];
  if (!changes || !distants) return ['Je n’ai pas pu lire son historique : un travail pas encore envoyé s’y trouve peut-être.'];
  if (changes.length) lignes.push(`${changes.length} fichier${s(changes.length)} changé${s(changes.length)}, pas encore enregistré${s(changes.length)}.`);
  if (!distants.length) lignes.push('Ce projet n’est que sur ce PC : aucune copie n’a été envoyée ailleurs.');
  else if (avance === null) lignes.push('Je n’ai pas pu vérifier si tout a été envoyé en ligne.');
  else if (avance.length) lignes.push(`${avance.length} changement${s(avance.length)} pas encore envoyé${s(avance.length)} en ligne.`);
  if (taches?.length) lignes.push(taches.length > 1 ? `${taches.length} travaux de Jarvis pas appliqués à ton projet.` : 'Un travail de Jarvis pas appliqué à ton projet.');
  const copies = `${racine}-taches`;
  if (await lstat(copies).catch(() => null)) lignes.push(`Les copies de travail de Jarvis restent sur le PC (dossier « ${basename(copies)} »).`);
  return lignes;
}

export interface DepsSuppression {
  run: Runner;
  proteges(): DossierProtege[];
  /** Le projet du registre, et les autres. */
  projets(): Promise<Array<{ id: string; nom: string; chemin: string }>>;
  /** Jarvis y travaille : la phrase à dire, ou null. */
  occupe(projetId: string): string | null;
  /** Est-ce le code de Jarvis, où qu'il soit copié ? */
  estJarvis(chemin: string): Promise<boolean>;
  /** Pourquoi la corbeille ne peut pas le prendre ; null si elle le peut. */
  corbeille(chemin: string, octets: number): Promise<string | null>;
  jeter(chemin: string): Promise<void>;
  parti(chemin: string): Promise<boolean>;
  systeme?: DevPlatform;
}

/** Relit tout sur le disque. Appelé pour montrer la carte, puis une seconde fois juste avant d'agir. */
export async function verifier(deps: DepsSuppression, projetId: string, id: string): Promise<FicheSuppression | null> {
  const projets = await deps.projets();
  const projet = projets.find((un) => un.id === projetId);
  if (!projet) return null;
  const vide: FicheSuppression = { id, projetId, nom: projet.nom, chemin: projet.chemin, fichiers: 0, modifieLe: null, aSavoir: [], refus: null, absent: false };
  let lu: CheminLu | null;
  try {
    lu = await lireChemin(projet.chemin);
  } catch {
    return { ...vide, refus: 'Windows ne me laisse pas lire ce dossier.' };
  }
  if (!lu) {
    // Un disque débranché n'est pas un dossier supprimé.
    const disque = parse(projet.chemin).root;
    const la = !disque || (await lstat(disque).catch(() => null));
    return { ...vide, absent: true, aSavoir: la ? [] : [`Le disque ${disque} n’est pas branché : le dossier y est peut-être encore.`] };
  }
  // Un dossier protégé, ou un autre projet, peut lui-même être un lien : son vrai emplacement est protégé aussi.
  const suivis = async <T extends { chemin: string }>(liste: readonly T[]): Promise<T[]> =>
    (await Promise.all(liste.map(async (un) => [un, { ...un, chemin: await realpath(un.chemin).catch(() => un.chemin) }]))).flat();
  const autres = await suivis(projets.filter((un) => un.id !== projetId));
  const refus = deps.occupe(projetId) ?? refusDuDossier(lu, await suivis(deps.proteges()), autres, deps.systeme) ?? ((await deps.estJarvis(projet.chemin)) ? 'C’est une copie du code de Jarvis.' : null);
  if (refus) return { ...vide, refus };
  try {
    const { fichiers, octets, modifieLe } = await compter(projet.chemin);
    return { ...vide, fichiers, modifieLe, refus: await deps.corbeille(projet.chemin, octets), aSavoir: await aSavoirAvant(deps.run, projet.chemin) };
  } catch {
    return { ...vide, refus: 'Je n’ai pas pu lire tout ce dossier.' };
  }
}

/** Rien n'a bougé entre la carte lue et le clic. */
export function memeDossier(avant: FicheSuppression, maintenant: FicheSuppression): boolean {
  const cle = ({ chemin, fichiers, modifieLe, aSavoir, refus, absent }: FicheSuppression): string => JSON.stringify([chemin, fichiers, modifieLe, aSavoir, refus, absent]);
  return cle(avant) === cle(maintenant);
}
