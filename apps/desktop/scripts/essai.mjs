/**
 * Parler au Jarvis d'essai depuis une commande, sans fenêtre et avec le vrai modèle. Il tourne à côté
 * de la Live, avec ses propres données (C:\dev\jarvis-data\jarvis-essai\code).
 *
 *   node apps/desktop/scripts/essai.mjs "quelle heure est-il ?"     continue la discussion
 *   … --nouvelle "phrase"          repart d'une discussion neuve
 *   … --accepter "phrase"          répond oui aux cartes (jamais aux gestes interdits à un essai)
 *   … --lieu enceinte|telephone    comme si la phrase venait de là ; --voix : comme si elle était dite
 *   … --photo carte.jpg "c'est quoi ?"   joint une photo à la phrase
 *   … --delai 300                  secondes laissées à la réponse
 *   … --fichier conv.json [--sortie resultats.json]   des discussions entières
 *   … --json                       tout le détail au lieu du résumé
 *   … --etat | --fin | --lancer | --reprendre-reglages
 *
 * conv.json : [{ "nom": "…", "tours": ["phrase", { "texte": "…", "accepter": true }] }]
 * Il s'arrête seul après une demi-heure de silence.
 */
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const bureau = fileURLToPath(new URL('..', import.meta.url));
const depot = resolve(bureau, '../..');
/** La même valeur que `lireEssai` (`src/main/essai/edition.ts`). */
const racine = resolve(
  process.env.JARVIS_ESSAI_DIR?.trim() ||
    join(process.platform === 'win32' ? 'C:\\dev\\jarvis-data\\jarvis-essai' : join(homedir(), 'jarvis-essai'), 'code'),
);

const AVEC_VALEUR = new Set(['fichier', 'sortie', 'lieu', 'delai', 'photo']);
const SIMPLES = new Set(['nouvelle', 'accepter', 'voix', 'json', 'etat', 'fin', 'lancer', 'reprendre-reglages']);

export function lireArguments(argv) {
  const options = {};
  const mots = [];
  for (let i = 0; i < argv.length; i += 1) {
    const mot = argv[i];
    if (!mot.startsWith('--')) {
      mots.push(mot);
      continue;
    }
    const nom = mot.slice(2);
    if (AVEC_VALEUR.has(nom)) {
      const valeur = argv[(i += 1)];
      if (valeur === undefined || valeur.startsWith('--')) throw new Error(`Il manque une valeur après ${mot}.`);
      options[nom] = valeur;
    } else if (SIMPLES.has(nom)) options[nom] = true;
    else throw new Error(`Option inconnue : ${mot}`);
  }
  if (options.lieu && !['fenetre', 'enceinte', 'telephone'].includes(options.lieu)) throw new Error('--lieu : fenetre, enceinte ou telephone.');
  if (options.delai !== undefined && !(Number(options.delai) > 0)) throw new Error('--delai : un nombre de secondes.');
  return { options, texte: mots.join(' ').trim() };
}

export function lireDiscussions(brut) {
  const liste = Array.isArray(brut) ? brut : [brut];
  return liste.map((discussion, rang) => {
    const tours = (discussion?.tours ?? []).map((tour) => (typeof tour === 'string' ? { texte: tour } : tour));
    if (!tours.length || tours.some((tour) => typeof tour?.texte !== 'string' || !tour.texte.trim())) {
      throw new Error(`Discussion ${rang + 1} : il faut « tours », une liste de phrases.`);
    }
    return { nom: discussion.nom ?? `discussion ${rang + 1}`, tours };
  });
}

function porte() {
  try {
    return JSON.parse(readFileSync(join(racine, 'porte.json'), 'utf8'));
  } catch {
    return null;
  }
}

function demander(message) {
  const acces = porte();
  if (!acces) return Promise.reject(new Error('Le Jarvis d’essai n’est pas lancé.'));
  return new Promise((ok, ko) => {
    let recu = '';
    const socket = connect(acces.chemin, () => socket.write(`${JSON.stringify({ ...message, jeton: acces.jeton })}\n`));
    socket.setEncoding('utf8');
    socket.on('data', (morceau) => (recu += morceau));
    socket.on('error', ko);
    socket.on('close', () => {
      try {
        ok(JSON.parse(recu));
      } catch {
        ko(new Error('Le Jarvis d’essai s’est arrêté sans répondre (voir essai.log).'));
      }
    });
  });
}

const PRET = join(bureau, 'out/main/index.js');
const vivant = () => demander({ type: 'etat' }).then((etat) => etat.ok === true, () => false);
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));

function plusRecent(dossier) {
  let max = 0;
  for (const entree of readdirSync(dossier, { withFileTypes: true, recursive: true })) {
    // Un dossier compte aussi : sa date change quand un fichier en disparaît.
    if (/\.test\.tsx?$/.test(entree.name)) continue;
    max = Math.max(max, statSync(join(entree.parentPath, entree.name)).mtimeMs);
  }
  return max;
}

function lancerOutil(paquet, bin, args, cwd) {
  const manifeste = require.resolve(`${paquet}/package.json`);
  const programme = JSON.parse(readFileSync(manifeste, 'utf8')).bin;
  const chemin = join(dirname(manifeste), typeof programme === 'string' ? programme : programme[bin]);
  const { status, stdout, stderr } = spawnSync(process.execPath, [chemin, ...args], { cwd, encoding: 'utf8', maxBuffer: 50_000_000 });
  if (status !== 0) throw new Error(`${stdout}${stderr}\n${bin} a échoué : le Jarvis d’essai n’est pas à jour.`);
}

function aConstruire() {
  const coeur = join(depot, 'packages/core');
  const age = (fichier) => (existsSync(fichier) ? statSync(fichier).mtimeMs : 0);
  const sourcesCoeur = plusRecent(join(coeur, 'src'));
  return age(PRET) <= Math.max(sourcesCoeur, plusRecent(join(bureau, 'src')));
}

function construire() {
  const coeur = join(depot, 'packages/core');
  console.error('Construction du Jarvis d’essai…');
  lancerOutil('typescript', 'tsc', ['-p', 'tsconfig.json'], coeur);
  lancerOutil('electron-vite', 'electron-vite', ['build'], bureau);
}

async function lancer(reprendre) {
  // Le programme essayé est toujours celui du code. S'il a changé, un essai déjà lancé est remplacé.
  const vieux = aConstruire();
  if (await vivant()) {
    if (!vieux && statSync(join(racine, 'porte.json')).mtimeMs > statSync(PRET).mtimeMs) return;
    console.error('Le code a changé : le Jarvis d’essai redémarre (une question en attente est perdue, la discussion est gardée).');
    await arreter();
  }
  if (vieux) construire();
  mkdirSync(racine, { recursive: true });
  const journal = openSync(join(racine, 'essai.log'), 'w');
  const env = { ...process.env, JARVIS_ESSAI: '1', JARVIS_ESSAI_DIR: racine, JARVIS_ESSAI_SANS_FENETRE: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  if (reprendre) env.JARVIS_ESSAI_REPRENDRE = '1';
  const enfant = spawn(require('electron'), [bureau], { cwd: bureau, env, detached: true, windowsHide: true, stdio: ['ignore', journal, journal] });
  let arrete = false;
  enfant.on('exit', () => (arrete = true));
  enfant.on('error', () => (arrete = true));
  enfant.unref();
  closeSync(journal);
  let limite = Date.now() + 45_000;
  while (Date.now() < limite) {
    if (await vivant()) return;
    // Parti tout de suite : il a planté, ou une autre commande a lancé le sien au même instant.
    if (arrete) limite = Math.min(limite, (arrete === true ? (arrete = Date.now()) : arrete) + 10_000);
    await attendre(300);
  }
  if (!arrete) enfant.kill();
  throw new Error(`Le Jarvis d’essai n’a pas démarré. Voir ${join(racine, 'essai.log')}`);
}

async function arreter() {
  if (!(await vivant())) return false;
  const { pid } = porte();
  await demander({ type: 'fin' });
  const limite = Date.now() + 20_000;
  while (Date.now() < limite) {
    try {
      process.kill(pid, 0);
    } catch {
      return true;
    }
    await attendre(200);
  }
  throw new Error(`Le Jarvis d’essai (processus ${pid}) ne s’est pas arrêté en 20 s.`);
}

const secondes = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;

export function resumer(tour) {
  const lignes = [`Jarvis : ${tour.reponse || '(rien)'}`];
  if (tour.erreur) lignes.push(`  ERREUR : ${tour.erreur}`);
  if (tour.equipes?.length) lignes.push(`  équipe : ${tour.equipes.map((e) => `${e.equipe} (${e.comment}, ${e.modele || 'sans modèle'})`).join(' → ')}`);
  for (const outil of tour.outils ?? []) {
    lignes.push(`  outil : ${outil.nom} ${JSON.stringify(outil.arguments)} → ${outil.interdit ? 'interdit en essai' : outil.statut} (${secondes(outil.dureeMs)})`);
  }
  for (const carte of tour.cartes ?? []) lignes.push(`  carte ${carte.acceptee ? 'acceptée' : 'refusée'} : ${carte.outil}, ${carte.details}`);
  if (tour.dureeMs !== undefined) {
    lignes.push(`  durée : ${secondes(tour.dureeMs)}${tour.premierMotMs === null ? '' : `, premier mot à ${secondes(tour.premierMotMs)}`}`);
  }
  return lignes.join('\n');
}

async function principal() {
  const { options, texte } = lireArguments(process.argv.slice(2));
  if (options.fin) return console.log((await arreter()) ? 'Jarvis d’essai arrêté.' : 'Il n’était pas lancé.');
  if (options.etat) return console.log(JSON.stringify(await demander({ type: 'etat' }).catch((e) => ({ ok: false, erreur: e.message })), null, 2));
  if (options['reprendre-reglages']) await arreter();
  if (!texte && !options.fichier && !options.lancer && !options['reprendre-reglages']) throw new Error('Il faut une phrase (ou --fichier, --etat, --fin).');
  const discussions = options.fichier ? lireDiscussions(JSON.parse(readFileSync(options.fichier, 'utf8'))) : [];
  if (options.photo && !existsSync(options.photo)) throw new Error(`Photo introuvable : ${options.photo}`);
  await lancer(options['reprendre-reglages']);
  const commun = { type: 'dire', ...(options.photo ? { photo: resolve(options.photo) } : {}), accepter: options.accepter, voix: options.voix, lieu: options.lieu, ...(options.delai ? { delaiMs: Number(options.delai) * 1000 } : {}) };

  if (discussions.length) {
    const resultats = [];
    const sortie = resolve(options.sortie ?? join(racine, 'resultats', `${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
    mkdirSync(dirname(sortie), { recursive: true });
    for (const discussion of discussions) {
      console.log(`\n=== ${discussion.nom}`);
      const tours = [];
      resultats.push({ nom: discussion.nom, tours });
      for (const [rang, tour] of discussion.tours.entries()) {
        const reponse = await demander({ ...commun, ...tour, type: 'dire', nouvelle: rang === 0 });
        tours.push({ demande: tour.texte, ...reponse });
        // Après chaque tour : une coupure ne fait rien perdre.
        writeFileSync(sortie, JSON.stringify(resultats, null, 2));
        console.log(`Toi : ${tour.texte}\n${resumer(reponse)}`);
      }
    }
    console.log(`\nDétail : ${sortie}`);
    if (resultats.some((r) => r.tours.some((t) => !t.ok))) process.exitCode = 1;
    return;
  }
  if (!texte) return console.log('Jarvis d’essai prêt.');
  const tour = await demander({ ...commun, texte, nouvelle: options.nouvelle });
  console.log(options.json ? JSON.stringify(tour, null, 2) : resumer(tour));
  if (!tour.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
