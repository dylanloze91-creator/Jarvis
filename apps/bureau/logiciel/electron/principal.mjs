/**
 * Le logiciel : une fenêtre qui regarde. Fermée, plus rien ne tourne. Il ne lance, n'arrête et ne surveille aucun
 * agent du PC, n'écrit rien dans le dépôt et lit GitHub. Une seule chose part d'ici : la sonnette d'un agent du cloud, quand
 * le patron l'a branchée (`sonnettes.mjs`).
 */
import { app, BrowserWindow, Menu, net, protocol, safeStorage, screen, session, shell } from 'electron';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { completer } from '../src/etat/reglages.js';
import { Sonnettes } from './sonnettes.mjs';
import { Temps } from './temps.mjs';

const RACINE = resolve(fileURLToPath(new URL('..', import.meta.url)));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const ICI = 'bureau://appli/';
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });

protocol.registerSchemesAsPrivileged([{ scheme: 'bureau', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

/** Les réglages de l'utilisateur s'il en a mis, sinon ceux livrés. Un fichier abîmé se dit, il ne bloque pas. */
async function reglages() {
  const livres = JSON.parse(await readFile(join(RACINE, 'reglages.json'), 'utf8'));
  let texte;
  try {
    texte = await readFile(join(app.getPath('userData'), 'reglages.json'), 'utf8');
  } catch {
    return livres;
  }
  try {
    return completer(livres, JSON.parse(texte.replace(/^\uFEFF/, '')));
  } catch {
    return { ...livres, repli: 'Ton fichier de réglages est illisible : je me sers de ceux d’origine.' };
  }
}

/** Un jeu tourne-t-il ? Jarvis l'écrit pour une minute dans ce fichier. Absent, vieux ou illisible : non. */
async function jeu() {
  try {
    const chemin = (await reglages()).fichierJeu?.replace(/%(\w+)%/g, (_, v) => process.env[v] ?? '');
    const billet = JSON.parse(await readFile(chemin, 'utf8'));
    if (billet.version !== 1 || !(Date.parse(billet.jusqua) > Date.now()) || !(billet.pid > 0)) return false;
    process.kill(billet.pid, 0); // le signal 0 n'arrête rien : il dit si le programme existe
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

let sonnettes = null;
let temps = null;
function preparerSonnettes() {
  // Sous Linux, « basic_text » n'est pas un vrai chiffrement.
  const sur = safeStorage.isEncryptionAvailable() && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
  sonnettes = new Sonnettes({
    fichier: join(app.getPath('userData'), 'sonnettes.json'),
    coffre: sur && {
      chiffrer: (t) => safeStorage.encryptString(t).toString('base64'),
      dechiffrer: (t) => safeStorage.decryptString(Buffer.from(t, 'base64')),
    },
    aller: (...a) => net.fetch(...a),
  });
}

/** Les sonnettes : leur état, et trois gestes. Le jeton entre par ici et n'en ressort jamais. */
async function servirSonnettes(demande) {
  const postes = ((await reglages()).equipe ?? []).filter((p) => p?.sonnette).map((p) => p.cle);
  let refus = null;
  if (demande.method === 'POST') {
    const { geste, cle, adresse, jeton } = await demande.json().catch(() => ({}));
    if (!postes.includes(cle)) return json({}, 400);
    if (geste === 'brancher') refus = await sonnettes.brancher(cle, adresse, jeton);
    else if (geste === 'debrancher') await sonnettes.debrancher(cle);
    else if (geste === 'sonner') await sonnettes.sonner(cle);
    else return json({}, 400);
  }
  return json({ refus, postes: await sonnettes.etat(postes) });
}

async function servir(demande) {
  const chemin = decodeURIComponent(new URL(demande.url).pathname);
  if (chemin === '/jeu') {
    const joue = await jeu();
    await temps.noterJeu(joue);
    return json({ jeu: joue });
  }
  if (chemin === '/temps') return json(await temps.lire((await reglages()).equipe ?? []));
  if (chemin === '/sonnettes') return servirSonnettes(demande);
  if (chemin === '/reglages.json') return json(await reglages());
  const fichier = resolve(join(RACINE, chemin === '/' ? 'index.html' : chemin));
  const type = TYPES[extname(fichier)];
  if (!type || !fichier.startsWith(RACINE + sep)) return new Response('', { status: 404 });
  try {
    const contenu = await net.fetch(pathToFileURL(fichier).href);
    return new Response(contenu.body, { headers: { 'content-type': `${type}; charset=utf-8` } });
  } catch {
    return new Response('', { status: 404 });
  }
}

// Chromium ne va rien chercher de lui-même (dictionnaires, composants).
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');

let fenetre = null;
function ouvrir() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  fenetre = new BrowserWindow({
    width: Math.min(1600, width), height: Math.min(900, height), minWidth: 1000, minHeight: 620, show: false,
    title: 'Le bureau', backgroundColor: '#070d1d', icon: join(RACINE, 'electron/icone.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  fenetre.once('ready-to-show', () => fenetre?.show());
  fenetre.on('closed', () => (fenetre = null));
  // Un lien vers une carte, ou vers la page des tâches programmées, s'ouvre dans le navigateur ; la fenêtre, elle, ne va nulle part.
  fenetre.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://github.com/') || url === 'https://claude.ai/code/routines') shell.openExternal(url);
    return { action: 'deny' };
  });
  fenetre.webContents.on('will-navigate', (e) => e.preventDefault());
  fenetre.loadURL(ICI);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (fenetre?.isMinimized()) fenetre.restore();
    fenetre?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    app.setAppUserModelId('equipe.bureau');
    Menu.setApplicationMenu(null);
    preparerSonnettes();
    temps = new Temps({ fichier: join(app.getPath('userData'), 'temps.json') });
    protocol.handle('bureau', servir);
    session.defaultSession.setSpellCheckerLanguages([]);
    session.defaultSession.setSpellCheckerEnabled(false);
    session.defaultSession.setPermissionRequestHandler((_c, _p, repondre) => repondre(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    ouvrir();
  });
}
