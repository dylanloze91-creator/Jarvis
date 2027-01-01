import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { devPlatform } from '../platform/index.js';
import type { NodeTools } from './suites.js';
import type { Runner, RunSpec } from '../runner.js';

/**
 * Carte 12 — la cage de la boucle libre. Windows n'enferme pas un programme lancé, mais Node sait se l'interdire
 * lui-même (`--permission`) : il n'écrit, ne renomme et n'efface que dans la copie isolée et dans un dossier
 * temporaire à elle. Donnée par `NODE_OPTIONS`, elle passe à tous les programmes node qu'il lance (npm, vitest,
 * tsc, eslint). Ce n'est pas une liste de mots : quelle que soit la façon d'écrire le chemin, Node refuse.
 *
 * Un programme qui n'est pas node ne peut pas être enfermé : lancé par du code node, le garde (`GARDE`) l'arrête ; lancé
 * par un script du projet (.NET, Python), il demande un accord (`sansCage`).
 */

/** Écrite à la suite des autres sorties quand la cage a refusé une écriture. */
export const HORS_CAGE = 'Écrire hors de la copie, ou lancer un autre programme que node, est bloqué. Travaille dans le projet, ou dans le dossier temporaire (os.tmpdir()).';

/** Node 25 et plus coupe aussi le réseau, même vers le PC : vitest ne démarrerait plus. Un Node d'avant ne connaît pas cette option. */
const DRAPEAUX = ['--permission --allow-net', '--permission', '--experimental-permission'] as const;

/** Une valeur de `NODE_OPTIONS` : entre guillemets, les barres de Windows doublées. */
const cite = (option: string): string => `"${option.replace(/[\\"]/gu, '\\$&')}"`;

function optionsDe(drapeau: string, ecrit: readonly string[], garde: string): string {
  return [drapeau, '--disable-warning=SecurityWarning', '--disable-warning=ExperimentalWarning', '--allow-fs-read=*', ...ecrit.flatMap((dossier) => [cite(`--allow-fs-write=${dossier}`), cite(`--allow-fs-write=${dossier}${sep}*`)]), '--allow-child-process', '--allow-worker', '--allow-addons', '--require', cite(join(garde, 'garde.cjs'))].join(' ');
}

/**
 * Chargé avant tout programme node de la copie, et dans chacun de ses ouvriers. Node n'enferme pas un programme qu'il
 * lance : ici, seul un autre node part (il reçoit la même cage), la console de npm pour les scripts du projet, et un
 * outil natif déjà installé (esbuild). Tout le reste « n'existe pas » (ENOENT), sauf ce que l'utilisateur a accordé.
 * On regarde ce qui part vraiment, jamais comment c'est écrit.
 */
const GARDE = String.raw`'use strict';
const cp = require('node:child_process'), ouvriers = require('node:worker_threads'), fs = require('node:fs'), { basename, delimiter, isAbsolute, join, sep } = require('node:path');
const { appendFileSync, readFileSync, readdirSync, statSync, lstatSync, existsSync } = fs;
const REGLES = __dirname + sep + 'regles.json';
const FORCE = {};
for (const nom of ['NODE_OPTIONS', 'npm_config_node_options', 'TEMP', 'TMP', 'TMPDIR', 'PATH', 'NoDefaultCurrentDirectoryInExePath']) if (process.env[nom]) FORCE[nom] = process.env[nom];
const barres = (texte) => String(texte).split('\\').join('/');
const lireRegles = () => JSON.parse(readFileSync(REGLES, 'utf8'));
// Installé avant la cage : un programme de la copie peut écrire dans node_modules, pas remonter le temps.
const ancien = (chemin) => { try { return statSync(chemin).ctimeMs < lireRegles().depuis; } catch { return false; } };
const SCRIPTS = /^(?:run|run-script|test|t|start)$/;
// Sous Linux et macOS, « npm » est un lien vers npm-cli.js : c'est le vrai fichier qui compte.
const vrai = (chemin) => { try { return fs.realpathSync(chemin); } catch { return String(chemin || ''); } };
const depart = barres(vrai(process.argv[1]));
const lanceur = ancien(process.argv[1]) && ((/\/npm\/bin\/npm-cli\.js$/.test(depart) && SCRIPTS.test(process.argv[2])) || /\/node_modules\/(?:cross-env|npm-run-all2?|run-script-os|concurrently)\//.test(depart));
const nomDe = (fichier) => basename(barres(fichier)).toLowerCase().replace(/\.(?:exe|cmd|bat)$/, '');
const VRAI_NODE = fs.realpathSync(process.execPath);
const estNode = (fichier) => { const dit = String(fichier); if (!/[\\/]/.test(dit)) return nomDe(dit) === 'node'; try { return fs.realpathSync(dit) === VRAI_NODE; } catch { return false; } };
const argsDeNode = (args) => !args.some((arg) => /^--(?:no-)?(?:experimental-)?permission|^--allow-/.test(String(arg)));
// « node x.js », « npm run x » par la console : une seule commande simple, sans rien d'autre.
function ligneSimple(ligne) {
  const nette = String(ligne).split('^').join('').split('"').join('').trim();
  if (!/^[\w\s./\\:@=,+-]+$/.test(nette) || /[\r\n]/.test(nette)) return false;
  const [programme, ...args] = nette.split(/\s+/);
  return !/[\\/]/.test(programme) && (nomDe(programme) === 'node' ? argsDeNode(args) : nomDe(programme) === 'npm' && SCRIPTS.test(args[0]));
}
const ligneDe = (nom, args) => (/^(?:sh|bash|dash)$/.test(nom) ? (args.length === 2 && args[0] === '-c' ? args[1] : null) : nom === 'cmd' && /^\/[dsc]$/i.test(args[0] || '') ? args.filter((arg) => !/^\/[dsc]$/i.test(arg)).join(' ') : null);
// Un outil déjà installé qui se débrouille seul (vitest compte les coeurs) ; dès qu'une ligne du projet est dans la pile, c'est le projet.
// Rend l'outil, pour n'accorder que ce qu'il a déjà fait pendant les essais de départ.
function parUnOutil() {
  const { stackTraceLimit, prepareStackTrace } = Error;
  Error.stackTraceLimit = 60;
  Error.prepareStackTrace = undefined;
  const pile = String(new Error().stack).split('\n').slice(1).map((ligne) => ligne.split('\\').join('/'));
  Object.assign(Error, { stackTraceLimit, prepareStackTrace });
  const autres = pile.filter((ligne) => !ligne.includes(__filename.split('\\').join('/')) && !/\(node:|at node:|at (?:async )?(?:new )?[^(/]*\((?:<anonymous>|native)\)$|at (?:async )?<anonymous>$/.test(ligne));
  let outil = null;
  const seul = autres.length > 0 && autres.every((ligne) => {
    const chemin = /(?:file:\/\/)?((?:\/|[A-Za-z]:\/|\/[A-Za-z]:\/)[^()]*\/node_modules\/[^()]*?):\d+:\d+\)?$/.exec(ligne);
    if (!chemin) return false;
    const reel = decodeURI(chemin[1]).replace(/^\/(?=[A-Za-z]:\/)/, '');
    outil = outil || reel.slice(reel.lastIndexOf('/node_modules/') + 14).split('/').slice(0, 2).join('/');
    return ancien(reel);
  });
  return seul ? outil : null;
}
function permis(fichier, args) {
  const nom = nomDe(fichier);
  if (estNode(fichier)) return argsDeNode(args);
  if (lanceur) return true;
  const ligne = ligneDe(nom, args);
  // Une console par son chemin doit être celle du PC : « ./sh » dans la copie est un programme comme un autre.
  const consoleConnue = !/[\\/]/.test(String(fichier)) || ancien(fichier);
  if (ligne !== null ? consoleConnue && ligneSimple(ligne) : nom === 'npm' && !/[\\/]/.test(String(fichier)) && SCRIPTS.test(args[0])) return true;
  const regles = lireRegles();
  const natif = barres(fichier).includes('/node_modules/') && existsSync(fichier) && ancien(fichier);
  if (natif || regles.mode === 'tout' || regles.programmes.includes(nom)) return true;
  const outil = parUnOutil();
  if (regles.mode === 'note') { appendFileSync(regles.journal, (outil ? outil + ' > ' : '') + nom + '\n'); return true; }
  if (outil && regles.programmes.includes(outil + ' > ' + nom)) return true;
  process.stderr.write('ERR_ACCESS_DENIED : programme bloqué hors de la cage : ' + nom + '\n');
  return false;
}
const BLOQUE = 'bloque-par-jarvis';
// npm ajoute les outils du projet (node_modules/.bin) au PATH avant chaque script. Ils sont gardés, devant comme npm les
// met, si rien n'y a bougé depuis la cage : un faux « vitest » posé là partirait à la place du vrai. Rien d'autre du PATH demandé ne passe.
// Regardé quand node lance une console : ce que la ligne « a && b » lance ensuite n'est pas regardé une seconde fois.
const estOutils = (dossier) => isAbsolute(dossier) && /\/node_modules\/\.bin\/?$/.test(barres(dossier));
// Sous Linux et macOS, un lanceur est un lien. Vers un fichier du projet (un paquet à lui), la source a le droit de changer
// tant que c'est node qui la lance : elle est alors en cage.
function lanceurSur(chemin, depuis) {
  const lien = lstatSync(chemin);
  if (lien.ctimeMs >= depuis) return false;
  if (!lien.isSymbolicLink()) return true;
  let cible;
  try { cible = fs.realpathSync(chemin); } catch { return true; }
  if (statSync(cible).ctimeMs < depuis) return true;
  return !barres(cible).includes('/node_modules/') && /^#!\/usr\/bin\/env node\r?\n/.test(readFileSync(cible, 'utf8'));
}
const dit = new Set();
function outilsIntacts(dossier) {
  let change;
  try {
    const { depuis } = lireRegles();
    change = statSync(dossier).ctimeMs < depuis ? readdirSync(dossier).find((nom) => !lanceurSur(join(dossier, nom), depuis)) : '(un ajout ou un retrait)';
  } catch { return false; }
  if (change === undefined) return true;
  if (!dit.has(dossier)) process.stderr.write('ERR_ACCESS_DENIED : node_modules/.bin a changé pendant le travail, ses outils ne sont plus lancés : ' + change + '\n');
  dit.add(dossier);
  return false;
}
function cheminDe(env) {
  const demandes = Object.entries(env).filter(([nom]) => nom.toUpperCase() === 'PATH').flatMap(([, valeur]) => String(valeur).split(delimiter));
  const depart = (FORCE.PATH || '').split(delimiter);
  return [...new Set([...demandes, ...depart].filter(estOutils))].filter(outilsIntacts).concat(depart.filter((dossier) => !estOutils(dossier))).join(delimiter);
}
const force = (env) => { const voulu = env || process.env; return { ...Object.fromEntries(Object.entries(voulu).filter(([nom]) => !Object.keys(FORCE).some((un) => un.toUpperCase() === nom.toUpperCase()))), ...FORCE, ...(FORCE.PATH ? { PATH: cheminDe(voulu) } : {}) }; };
const lancer = cp.ChildProcess.prototype.spawn;
cp.ChildProcess.prototype.spawn = function spawn(options) {
  const args = Array.isArray(options.args) ? options.args.slice(1).map(String) : [];
  const envPairs = Object.entries(force(Object.fromEntries((options.envPairs || []).map((paire) => [paire.slice(0, paire.indexOf('=', 1)), paire.slice(paire.indexOf('=', 1) + 1)])))).map(([nom, valeur]) => nom + '=' + valeur);
  return lancer.call(this, permis(options.file, args) ? { ...options, envPairs } : { ...options, file: BLOQUE, args: [BLOQUE], envPairs });
};
const consoleDuPc = process.platform === ['win', '32'].join('') ? 'cmd' : 'sh';
const { spawnSync, execFileSync, execSync } = cp;
const enOrdre = (args, options) => (Array.isArray(args) ? [args, options || {}] : [[], args || options || {}]);
const parConsole = (ligne, shell) => { const nom = nomDe(typeof shell === 'string' ? shell : consoleDuPc); return permis(nom, nom === 'cmd' ? ['/d', '/s', '/c', ligne] : ['-c', ligne]); };
const pareil = (vrai) => function (fichier, a, b) {
  const [args, options] = enOrdre(a, b);
  const bon = options.shell ? parConsole([fichier, ...args].join(' '), options.shell) : permis(fichier, args);
  return bon ? vrai(fichier, args, { ...options, env: force(options.env) }) : vrai(BLOQUE, [], { ...options, shell: false });
};
cp.spawnSync = pareil(spawnSync);
cp.execFileSync = pareil(execFileSync);
cp.execSync = (commande, options) => parConsole(commande, options && options.shell) ? execSync(commande, { ...options, env: force(options && options.env) }) : execFileSync(BLOQUE, [], options && { stdio: options.stdio, encoding: options.encoding });
if (process.execve) process.execve = () => { throw Object.assign(new Error('Programme bloqué.'), { code: 'ERR_ACCESS_DENIED' }); };
const Ouvrier = ouvriers.Worker;
ouvriers.Worker = class Worker extends Ouvrier {
  constructor(fichier, options = {}) {
    const { env, execArgv, ...reste } = options || {};
    super(fichier, { ...reste, env: env === ouvriers.SHARE_ENV ? env : force(env), ...(execArgv ? { execArgv: execArgv.filter((arg) => !/^--(?:no-)?(?:experimental-)?permission|^--allow-/.test(arg)) } : {}) });
  }
};
require('node:module').syncBuiltinESMExports();
`;

/** Elle écrit là où c'est permis, un serveur d'essai peut s'ouvrir sur le PC, et se fait refuser dehors, seule ou par un autre programme : sinon, il n'y a pas de cage. */
const ESSAI = `const fs = require('node:fs'), { join } = require('node:path'), cp = require('node:child_process');
const [dedans, temporaire, dehors] = process.argv.slice(2);
for (const dossier of [dedans, temporaire]) { const f = join(dossier, '.jarvis-cage'); fs.writeFileSync(f, ''); fs.unlinkSync(f); }
let refus = 0;
for (const geste of [() => fs.writeFileSync(join(dehors, 'x'), ''), () => fs.renameSync(join(dehors, 'temoin'), join(dedans, '.jarvis-cage')), () => fs.unlinkSync(join(dehors, 'temoin'))]) { try { geste(); } catch (e) { if (e.code === 'ERR_ACCESS_DENIED') refus += 1; } }
fs.writeFileSync(join(temporaire, 'enfant.cjs'), "try { require('node:fs').writeFileSync(process.argv[2], ''); } catch (e) { console.log(e.code); }");
const enfant = cp.spawnSync(process.execPath, [join(temporaire, 'enfant.cjs'), join(dehors, 'y')], { env: {}, encoding: 'utf8' });
const inconnu = cp.spawnSync('hostname', []);
const fermee = refus === 3 && fs.existsSync(join(dehors, 'temoin')) && !fs.existsSync(join(dehors, 'y')) && enfant.stdout.includes('ERR_ACCESS_DENIED') && inconnu.error;
const serveur = require('node:net').createServer().on('error', () => console.log('RESEAU COUPE')).listen(0, 'localhost', () => { serveur.close(); console.log(fermee ? 'CAGE FERMEE' : 'CAGE OUVERTE'); });
`;

/**
 * Les liens de la copie qui mènent dehors (lien suivi par Git, jonction, paquet `file:../…`). Node suit un lien sans
 * voir qu'il sort : écrire dedans, c'est écrire dehors. Le contenu de `node_modules` n'est regardé qu'à son premier niveau.
 */
export function liensQuiSortent(copie: string, max = 20_000): string[] {
  const racine = devPlatform().pathKey(realpathSync.native(copie));
  const sortis: string[] = [];
  const dossiers = [''];
  for (let vus = 0; dossiers.length && vus < max; vus += 1) {
    const ici = dossiers.pop()!;
    let contenu;
    try {
      contenu = readdirSync(join(copie, ici), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const un of contenu) {
      const chemin = ici ? `${ici}/${un.name}` : un.name;
      if (un.isSymbolicLink()) {
        try {
          const cible = devPlatform().pathKey(realpathSync.native(join(copie, chemin)));
          if (cible !== racine && !cible.startsWith(racine + sep)) sortis.push(chemin);
        } catch {
          // Un lien cassé : ce qu'il vise n'existe pas encore, il pourrait être créé dehors.
          sortis.push(chemin);
        }
      } else if (un.isDirectory() && un.name !== '.git' && !/(?:^|\/)node_modules\/(?:\.bin|[^@/]+|@[^/]+\/[^/]+)$/u.test(chemin)) dossiers.push(chemin);
    }
  }
  return sortis;
}

/** Ce qui peut être lancé en plus de node : rien, ces programmes-là, tout, ou « note » (tout, et on retient les noms). */
export type ReglesEnfants = { mode: 'garde' | 'note' | 'tout'; programmes?: readonly string[] };

interface Cage {
  env: NodeJS.ProcessEnv;
  temporaire: string;
  /** Le garde et ses règles : lisibles, jamais modifiables par un programme en cage. */
  garde: string;
  depuis: number;
}

/** Les copies en cage. Une seule porte (`runner`) : toute commande lancée dans une copie en cage y est enfermée. */
export class Cages {
  private readonly posees = new Map<string, Cage>();

  /** Pose la cage et l'essaie pour de vrai. `false` : ce Node ne sait pas s'enfermer. */
  async poser(run: Runner, node: NodeTools, copie: string, signal?: AbortSignal): Promise<boolean> {
    const dedans = realpathSync.native(copie);
    const dossier = (nom: string): string => realpathSync.native(mkdtempSync(join(tmpdir(), `jarvis-${nom}-`)));
    const temporaire = dossier('cage');
    const dehors = dossier('dehors');
    const garde = dossier('garde');
    // Ce qui vient d'être installé doit être plus vieux que la cage, même sur un disque qui arrondit l'heure.
    await new Promise((suite) => setTimeout(suite, 20));
    const depuis = Date.now();
    try {
      writeFileSync(join(garde, 'garde.cjs'), GARDE);
      ecrireRegles({ garde, temporaire, depuis }, { mode: 'garde' });
      writeFileSync(join(temporaire, 'essai.cjs'), ESSAI);
      writeFileSync(join(dehors, 'temoin'), '');
      for (const drapeau of DRAPEAUX) {
        const options = optionsDe(drapeau, [...new Set([dedans, resolve(copie), temporaire])], garde);
        const env: NodeJS.ProcessEnv = {
          NODE_OPTIONS: options,
          // npm remplace NODE_OPTIONS s'il a ce réglage : le nôtre passe avant celui d'un fichier .npmrc.
          npm_config_node_options: options,
          npm_config_cache: join(temporaire, 'npm'),
          npm_config_logs_max: '0',
          npm_config_update_notifier: 'false',
          TEMP: temporaire,
          TMP: temporaire,
          TMPDIR: temporaire,
          // La console de Windows cherche un programme dans le dossier courant avant le PATH : un « node.cmd » posé là passerait devant.
          NoDefaultCurrentDirectoryInExePath: '1',
        };
        const essai = await run({ program: node.nodePath, args: [join(temporaire, 'essai.cjs'), dedans, temporaire, dehors], cwd: temporaire, display: 'node essai.cjs', env: habiller(process.env, env), timeoutMs: 30_000, signal });
        if (essai.code === 0 && essai.stdout.includes('CAGE FERMEE')) {
          this.posees.set(cle(copie), { env, temporaire, garde, depuis });
          return true;
        }
      }
      for (const un of [temporaire, garde]) rmSync(un, { recursive: true, force: true, maxRetries: 3 });
      return false;
    } finally {
      rmSync(dehors, { recursive: true, force: true, maxRetries: 3 });
    }
  }

  regler(copie: string, regles: ReglesEnfants): void {
    const cage = this.posees.get(cle(copie));
    if (cage) ecrireRegles(cage, regles);
  }

  /** Ce que les essais du projet ont lancé en plus de node, pendant « note » : un nom, ou « outil > nom » pour un outil installé. */
  notes(copie: string): string[] {
    const cage = this.posees.get(cle(copie));
    try {
      return cage ? [...new Set(readFileSync(join(cage.temporaire, 'programmes.txt'), 'utf8').split('\n').filter(Boolean))].sort() : [];
    } catch {
      return [];
    }
  }

  retirer(copie: string): void {
    const cage = this.posees.get(cle(copie));
    this.posees.delete(cle(copie));
    try {
      for (const un of cage ? [cage.temporaire, cage.garde] : []) rmSync(un, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // Un fichier encore tenu : le dossier temporaire sera vidé par Windows.
    }
  }

  runner(run: Runner): Runner {
    return (spec: RunSpec) => {
      const ici = cle(spec.cwd);
      const cage = this.posees.size && spec.program !== 'git' ? [...this.posees].find(([copie]) => ici === copie || ici.startsWith(copie + sep))?.[1] : undefined;
      return run(cage ? { ...spec, env: habiller(spec.env ?? process.env, cage.env) } : spec);
    };
  }
}

function ecrireRegles(cage: Pick<Cage, 'garde' | 'temporaire' | 'depuis'>, { mode, programmes = [] }: ReglesEnfants): void {
  writeFileSync(join(cage.garde, 'regles.json'), JSON.stringify({ mode, programmes, depuis: cage.depuis, journal: join(cage.temporaire, 'programmes.txt') }));
}

const cle = (chemin: string): string => devPlatform().pathKey(resolve(chemin));

/** Sous Windows, « Temp » et « TEMP » sont la même variable : l'ancienne s'en va, quelle que soit sa casse. */
function habiller(env: NodeJS.ProcessEnv, cage: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const pris = new Set(Object.keys(cage).map((nom) => nom.toUpperCase()));
  return { ...Object.fromEntries(Object.entries(env).filter(([nom]) => !pris.has(nom.toUpperCase()))), ...cage };
}
