/**
 * Le logiciel : une fenêtre. Elle lit GitHub sans rien y écrire. Deux choses partent d'ici : la sonnette d'un agent du cloud,
 * quand le patron l'a branchée (`sonnettes.mjs`), et ce qu'il écrit aux agents de ce PC, par le gardien (`lien.mjs`).
 * Fermée, plus rien ne tourne, sauf les agents qu'il a lancés et qui travaillent encore : c'est le gardien qui les tient.
 */
import { app, BrowserWindow, Menu, Notification, net, protocol, safeStorage, screen, session, shell } from 'electron';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Cles } from './cles.mjs';
import { trouverIA } from './ias/index.mjs';
import { Lien } from './lien.mjs';
import { RACINE, avecEmbauches, lireReglages } from './reglages.mjs';
import { Sonnettes } from './sonnettes.mjs';
import { Temps } from './temps.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const ICI = 'bureau://appli/';
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });

protocol.registerSchemesAsPrivileged([{ scheme: 'bureau', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let pages = new Set(); // les sites des IA, écrits dans les réglages : les seuls de plus qu'un lien peut ouvrir
async function reglages() {
  const r = await avecEmbauches(await lireReglages(app.getPath('userData')), app.getPath('userData'));
  pages = new Set(Object.values(r.ias ?? {}).map((x) => x?.page).filter((x) => typeof x === 'string' && x.startsWith('https://')));
  return r;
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

let lien = null;
let sonnettes = null;
let cles = null;
let temps = null;
function preparerSonnettes() {
  // Sous Linux, « basic_text » n'est pas un vrai chiffrement.
  const sur = safeStorage.isEncryptionAvailable() && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
  const coffre = sur && {
    chiffrer: (t) => safeStorage.encryptString(t).toString('base64'),
    dechiffrer: (t) => safeStorage.decryptString(Buffer.from(t, 'base64')),
  };
  sonnettes = new Sonnettes({ fichier: join(app.getPath('userData'), 'sonnettes.json'), coffre, aller: (...a) => net.fetch(...a) });
  cles = new Cles({ fichier: join(app.getPath('userData'), 'cles.json'), coffre });
}

/** Les IA qui demandent une clé ou un code : branchées ou pas, et deux gestes. La clé entre par ici et n'en ressort jamais. */
async function servirIAs(demande) {
  const r = await reglages();
  let refus = null;
  if (demande.method === 'POST') {
    const { geste, ia, saisie } = await demande.json().catch(() => ({}));
    const la = trouverIA(r, String(ia));
    if (!la?.brancher) return json({}, 400);
    if (geste === 'brancher') {
      const x = await la.brancher(saisie);
      if (x.refus) refus = x.refus;
      else {
        await cles.garder(ia, x.secret);
        refus = (await lien.demander({ geste: 'confier', secrets: await cles.toutes() })).refus ?? null;
      }
    } else if (geste === 'debrancher') {
      await cles.oublier(ia);
      await lien.demander({ geste: 'debrancher', ia });
      await lien.demander({ geste: 'confier', secrets: await cles.toutes() });
    } else return json({}, 400);
  }
  const la = await cles.toutes();
  return json({ refus, branchees: Object.keys(r.ias ?? {}).filter((ia) => la[ia]), passageres: [...cles.pasChiffrees] });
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

const GESTES = new Set(['attendre', 'modeles', 'embaucher', 'demarrer', 'dire', 'repondre', 'interrompre', 'quitter', 'revenir', 'neuve', 'accepter', 'changer', 'lu']);
/** Les agents de ce PC : la fenêtre demande, le gardien fait. */
async function servirAgents(demande) {
  const q = demande.method === 'POST' ? await demande.json().catch(() => null) : null;
  return GESTES.has(q?.geste) ? json(await lien.demander(q)) : json({}, 400);
}

/**
 * « Le testeur a terminé ». La fenêtre décide quand (`src/etat/fins.js`) ; ici, on la montre. Un clic ramène le bureau
 * devant, puis `/clic` dit à la fenêtre qui montrer. Windows la refuse (réglages, mode « ne pas déranger ») : l'icône clignote.
 */
const montrees = new Set(); // gardées, sinon le clic se perd avec elles
let clic = null; // un clic que la fenêtre n'a pas encore pris
let attendClic = null;
async function prevenir(demande) {
  const { titre, cle } = demande.method === 'POST' ? await demande.json().catch(() => ({})) : {};
  if (typeof titre !== 'string' || !titre || titre.length > 300) return json({}, 400);
  const clignoter = () => fenetre && !fenetre.isFocused() && fenetre.flashFrame(true);
  if (!Notification.isSupported()) {
    clignoter();
    return json({ montree: false });
  }
  const n = new Notification({ title: titre, body: 'Clique pour voir.', silent: true, icon: join(RACINE, 'electron/icone.png') });
  montrees.add(n);
  if (montrees.size > 20) montrees.delete(montrees.values().next().value);
  n.on('click', () => {
    montrees.delete(n);
    if (!fenetre) return;
    if (fenetre.isMinimized()) fenetre.restore();
    fenetre.show();
    fenetre.focus();
    clic = { cle: typeof cle === 'string' ? cle : null };
    attendClic?.();
  });
  n.on('failed', () => {
    montrees.delete(n);
    clignoter();
  });
  n.show();
  return json({ montree: true });
}
/** Répond au prochain clic. Une seule attente à la fois : la fenêtre rechargée remplace l'ancienne. */
async function prochainClic() {
  attendClic?.();
  attendClic = null;
  if (!clic) {
    let moi;
    await new Promise((fini) => (moi = attendClic = fini));
    if (attendClic !== moi) return json({}, 409);
    attendClic = null;
  }
  const la = clic;
  clic = null;
  return la ? json(la) : json({}, 409);
}

async function servir(demande) {
  const chemin = decodeURIComponent(new URL(demande.url).pathname);
  if (chemin === '/jeu') {
    const joue = await jeu();
    await temps.noterJeu(joue);
    return json({ jeu: joue });
  }
  if (chemin === '/prevenir') return prevenir(demande);
  if (chemin === '/clic') return prochainClic();
  if (chemin === '/temps') return json(await temps.lire((await reglages()).equipe ?? []));
  if (chemin === '/agents') return servirAgents(demande);
  if (chemin === '/ias') return servirIAs(demande);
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
  fenetre.on('focus', () => fenetre?.flashFrame(false));
  fenetre.once('ready-to-show', () => fenetre?.show());
  fenetre.on('closed', () => (fenetre = null));
  // Un lien vers une carte, ou vers la page des tâches programmées, s'ouvre dans le navigateur ; la fenêtre, elle, ne va nulle part.
  fenetre.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://github.com/') || url === 'https://claude.ai/code/routines' || pages.has(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // Elle peut seulement se recharger : une place de plus, et la pièce se reconstruit.
  fenetre.webContents.on('will-navigate', (e, url) => url !== ICI && e.preventDefault());
  fenetre.loadURL(ICI);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (fenetre?.isMinimized()) fenetre.restore();
    fenetre?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  let salue = false;
  app.on('will-quit', (e) => {
    if (salue || !lien) return;
    e.preventDefault();
    salue = true;
    lien.partir().finally(() => app.quit());
  });
  app.whenReady().then(() => {
    app.setAppUserModelId('equipe.bureau');
    Menu.setApplicationMenu(null);
    preparerSonnettes();
    lien = new Lien(app.getPath('userData'), () => cles.toutes());
    temps = new Temps({ fichier: join(app.getPath('userData'), 'temps.json') });
    protocol.handle('bureau', servir);
    session.defaultSession.setSpellCheckerLanguages([]);
    session.defaultSession.setSpellCheckerEnabled(false);
    session.defaultSession.setPermissionRequestHandler((_c, _p, repondre) => repondre(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    ouvrir();
  });
}
