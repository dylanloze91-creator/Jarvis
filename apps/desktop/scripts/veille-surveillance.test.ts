/**
 * La surveillance qui agit, de bout en bout : la VRAIE veille (`observer-impressions.mjs`), le VRAI
 * paquet fabriqué par `build-veille.mjs`, de vraies requêtes HTTP — vers un faux Moonraker qui
 * compte les requêtes. Aucune imprimante, aucun Ollama (son adresse est remplacée), aucune carte
 * graphique, aucune notification vers l'extérieur (un faux ntfy sur 127.0.0.1).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { initialSurveillanceState, SURVEILLANCE_LIMITS } from '../../../packages/core/src/impression/surveillance.js';
// @ts-expect-error script .mjs sans types
import { construireVeille } from './build-veille.mjs';

const FICHIER = 'synthetique-test_boitier.gcode';
const JETON = 'a1b2c3d4'.repeat(8);
const menage: (() => void | Promise<void>)[] = [];

afterEach(async () => {
  for (const fin of menage.splice(0).reverse()) await fin();
});

function dossier(): string {
  const d = mkdtempSync(join(tmpdir(), 'jarvis-veille-'));
  menage.push(() => rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return d;
}

interface FauxMoonraker {
  url: string;
  state: string;
  extruder: number;
  gets: string[];
  posts: string[];
  ntfy: { priorite: string | undefined; click: string | undefined; corps: string }[];
}

/** Faux Moonraker (et faux ntfy, faux Ollama muet) sur 127.0.0.1. La caméra ne répond pas : aucune analyse d'image. */
async function fauxMoonraker(state: string): Promise<FauxMoonraker> {
  const faux: FauxMoonraker = { url: '', state, extruder: 225, gets: [], posts: [], ntfy: [] };
  const serveur: Server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const json = (corps: unknown) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(corps));
    };
    let corps = '';
    req.on('data', (c) => (corps += c));
    req.on('end', () => {
      if (url.pathname === '/sujet-essai' && req.method === 'POST') {
        faux.ntfy.push({ priorite: String(req.headers.priority ?? ''), click: req.headers.click as string | undefined, corps });
        return json({ ok: true });
      }
      if (req.method === 'GET') faux.gets.push(url.pathname);
      else faux.posts.push(`${req.method} ${url.pathname}`);
      if (req.method === 'GET' && url.pathname === '/printer/objects/query') {
        return json({
          result: {
            status: {
              print_stats: { state: faux.state, filename: FICHIER, print_duration: 600, total_duration: 620 },
              virtual_sdcard: { progress: 0.4 },
              heater_bed: { temperature: 100, target: 100 },
              extruder: { temperature: faux.extruder, target: 250 },
              webhooks: { state: 'ready' },
            },
          },
        });
      }
      if (req.method === 'GET' && url.pathname === '/server/history/list') return json({ result: { jobs: [] } });
      if (req.method === 'GET' && url.pathname === '/server/files/metadata') return json({ result: {} });
      if (req.method === 'POST' && url.pathname === '/printer/print/pause') faux.state = 'paused';
      else if (req.method === 'POST' && url.pathname === '/printer/print/cancel') faux.state = 'cancelled';
      else if (req.method === 'POST' && url.pathname === '/printer/print/resume') faux.state = 'printing';
      else {
        res.writeHead(404);
        return res.end('inconnu');
      }
      json({ result: 'ok' });
    });
  });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
  menage.push(() => new Promise<void>((ok) => serveur.close(() => ok())));
  faux.url = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
  return faux;
}

async function portLibre(): Promise<number> {
  const s = createServer();
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  const port = (s.address() as AddressInfo).port;
  await new Promise<void>((ok) => s.close(() => ok()));
  return port;
}

let paquetFabrique: Promise<string> | null = null;
/** Le vrai paquet, fabriqué une fois pour tous les essais. */
function paquet(): Promise<string> {
  if (!paquetFabrique) {
    const d = mkdtempSync(join(tmpdir(), 'jarvis-paquet-'));
    paquetFabrique = construireVeille({ sortie: join(d, 'surveillance-veille.mjs') }) as Promise<string>;
  }
  return paquetFabrique;
}

/** Une pause de Jarvis déjà constatée, comme si la veille redémarrait pendant une alerte. */
function etatEnPause(delaiRestantMs: number) {
  const maintenant = Date.now();
  return {
    a: maintenant,
    etat: {
      ...initialSurveillanceState(),
      phase: 'paused_by_jarvis',
      printing: true,
      filename: FICHIER,
      pause: {
        reason: 'La température de la buse s’écarte de sa consigne depuis 3 minutes (225° au lieu de 250°).',
        askedAt: maintenant - 60_000,
        confirmedAt: maintenant - 50_000,
        deadline: maintenant + delaiRestantMs,
        userKeeps: false,
      },
    },
    alerte: {
      raison: 'La température de la buse s’écarte de sa consigne depuis 3 minutes (225° au lieu de 250°).',
      depuis: maintenant - 60_000,
      empreintes: [createHash('sha256').update(JETON).digest('hex')],
    },
  };
}

interface Veille {
  processus: ChildProcess;
  port: number;
  veille: string;
  sortie: () => string;
  fin: Promise<number | null>;
}

async function lancerVeille(faux: FauxMoonraker, options: { reglage?: unknown; etat?: unknown; uneFois?: boolean; avecPaquet?: boolean }): Promise<Veille> {
  const racine = dossier();
  const veille = join(racine, 'veille');
  mkdirSync(veille, { recursive: true });
  // Sous Windows, git rend le script en CRLF : on lance le même programme, fins de ligne en LF.
  const script = join(racine, 'observer-impressions.mjs');
  writeFileSync(script, readFileSync(join(__dirname, 'observer-impressions.mjs'), 'utf8').replace(/\r\n/g, '\n'));
  if (options.avecPaquet !== false) writeFileSync(join(racine, 'surveillance-veille.mjs'), readFileSync(await paquet()));
  if (options.reglage !== undefined) writeFileSync(join(veille, 'surveillance.json'), JSON.stringify(options.reglage));
  if (options.etat !== undefined) writeFileSync(join(veille, 'surveillance-etat.json'), JSON.stringify(options.etat));
  writeFileSync(join(veille, 'notification.json'), JSON.stringify({ ntfy: `${faux.url}/sujet-essai`, lien: 'https://pc-essai.tailnet-essai.ts.net:8444' }));
  const port = await portLibre();
  const args = [script, '--imprimante', faux.url, '--ollama', faux.url, '--dossier', join(racine, 'impressions'), '--veille', veille];
  args.push('--reservation-gpu', join(racine, 'gpu.json'), '--sans-git', '--port', String(port));
  if (options.uneFois) args.push('--une-fois');
  const processus = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let texte = '';
  processus.stdout?.on('data', (c) => (texte += c));
  processus.stderr?.on('data', (c) => (texte += c));
  const fin = new Promise<number | null>((ok) => processus.on('exit', (code) => ok(code)));
  menage.push(async () => {
    if (processus.exitCode === null) processus.kill();
    await fin;
  });
  return { processus, port, veille, sortie: () => texte, fin };
}

/** Requête HTTP brute : on peut choisir l'en-tête Host, ce que `fetch` ne permet pas. */
function appeler(port: number, chemin: string, options: { methode?: string; hote?: string; origine?: string; corps?: unknown; type?: string } = {}) {
  return new Promise<{ code: number; corps: string }>((ok, ko) => {
    const corps = options.corps === undefined ? null : JSON.stringify(options.corps);
    const headers: Record<string, string> = { host: options.hote ?? `127.0.0.1:${port}` };
    if (options.origine) headers.origin = options.origine;
    if (corps !== null) {
      headers['content-type'] = options.type ?? 'application/json';
      headers['content-length'] = String(Buffer.byteLength(corps));
    }
    const req = request({ host: '127.0.0.1', port, path: chemin, method: options.methode ?? (corps === null ? 'GET' : 'POST'), headers }, (res) => {
      let texte = '';
      res.on('data', (c) => (texte += c));
      res.on('end', () => ok({ code: res.statusCode ?? 0, corps: texte }));
    });
    req.on('error', ko);
    if (corps !== null) req.write(corps);
    req.end();
  });
}

async function attendre(condition: () => boolean | Promise<boolean>, quoi: string, delaiMs = 20_000): Promise<void> {
  const limite = Date.now() + delaiMs;
  for (;;) {
    try {
      if (await condition()) return;
    } catch {
      /* pas encore prêt */
    }
    if (Date.now() > limite) throw new Error(`délai dépassé : ${quoi}`);
    await new Promise((ok) => setTimeout(ok, 150));
  }
}

describe('la vraie veille, surveillance coupée', () => {
  it('même avec une alerte gardée dont le délai est dépassé : que des GET, aucun POST', async () => {
    const faux = await fauxMoonraker('paused');
    const v = await lancerVeille(faux, { etat: etatEnPause(-60_000), uneFois: true });
    expect(await v.fin).toBe(0);
    expect(faux.gets).toContain('/printer/objects/query');
    expect(faux.posts).toEqual([]);
    expect(faux.ntfy).toEqual([]);
    expect(v.sortie()).toContain('surveillance qui agit : coupée');
    expect(existsSync(join(v.veille, 'surveillance.json'))).toBe(false);
  }, 60_000);

  it('une impression qui chauffe mal, réglage « active: false » : aucun POST', async () => {
    const faux = await fauxMoonraker('printing');
    const v = await lancerVeille(faux, { reglage: { active: false, delaiMin: 5 }, uneFois: true });
    expect(await v.fin).toBe(0);
    expect(faux.posts).toEqual([]);
  }, 60_000);

  it('sans le paquet : la veille marche comme avant, en lecture seule, et le dit', async () => {
    const faux = await fauxMoonraker('paused');
    const v = await lancerVeille(faux, { reglage: { active: true }, etat: etatEnPause(-60_000), uneFois: true, avecPaquet: false });
    expect(await v.fin).toBe(0);
    expect(faux.gets).toContain('/printer/objects/query');
    expect(faux.posts).toEqual([]);
    expect(v.sortie()).toContain('paquet absent');
  }, 60_000);
});

describe('la vraie veille, surveillance activée', () => {
  it('alerte reprise après un redémarrage, délai dépassé : l’annulation part vraiment', async () => {
    const faux = await fauxMoonraker('paused');
    const v = await lancerVeille(faux, { reglage: { active: true, delaiMin: 5 }, etat: etatEnPause(-60_000), uneFois: true });
    expect(await v.fin).toBe(0);
    expect(faux.posts).toEqual(['POST /printer/print/cancel']);
    expect(faux.state).toBe('cancelled');
    expect(v.sortie()).toContain('surveillance qui agit : ACTIVÉE');
  }, 60_000);

  it('page de décision : jeton, hôte, origine, geste relu, notification sans nom de fichier, puis lien mort', async () => {
    const faux = await fauxMoonraker('paused');
    const v = await lancerVeille(faux, { reglage: { active: true, delaiMin: 10 }, etat: etatEnPause(8 * 60_000) });
    await attendre(async () => (await appeler(v.port, '/surveillance')).code === 200, 'la veille sert ses pages');
    const origine = `http://127.0.0.1:${v.port}`;

    const page = await appeler(v.port, `/decision?j=${JETON}`);
    expect(page.code).toBe(200);
    for (const texte of ['Laisser en pause', 'Annuler l&#39;impression', 'Oui, reprendre', '225° au lieu de 250°']) {
      expect(page.corps.includes(texte) || page.corps.includes(texte.replace('&#39;', "'"))).toBe(true);
    }
    expect(page.corps).not.toContain('synthetique');

    expect((await appeler(v.port, `/decision?j=${'0'.repeat(64)}`)).code).toBe(403);
    expect((await appeler(v.port, `/decision?j=${JETON}`, { hote: 'exemple.com' })).code).toBe(403);
    // Un geste en GET, sans origine, d'une autre origine, ou « reprendre » sans confirmation : refusé.
    expect((await appeler(v.port, `/decision?j=${JETON}&geste=annuler`)).code).toBe(200);
    expect((await appeler(v.port, '/decision', { corps: { j: JETON, geste: 'annuler' } })).code).toBe(403);
    expect((await appeler(v.port, '/decision', { corps: { j: JETON, geste: 'annuler' }, origine: 'https://exemple.com' })).code).toBe(403);
    expect((await appeler(v.port, '/decision', { corps: { j: JETON, geste: 'reprendre' }, origine })).code).toBe(409);
    expect(faux.posts).toEqual([]);
    expect(faux.state).toBe('paused');

    const geste = await appeler(v.port, '/decision', { corps: { j: JETON, geste: 'annuler' }, origine });
    expect(geste.code).toBe(200);
    expect(JSON.parse(geste.corps)).toEqual({ constat: "Impression annulée, vérifié sur l'imprimante.", fini: true });
    expect(faux.posts).toEqual(['POST /printer/print/cancel']);

    await attendre(() => faux.ntfy.length > 0, 'la notification part');
    expect(faux.ntfy.at(-1)).toEqual({ priorite: 'high', click: undefined, corps: 'Impression annulée, vérifié.' });
    for (const n of faux.ntfy) expect(n.corps).not.toContain('synthetique');

    // L'alerte est terminée : le même jeton est refusé, rien d'autre ne part.
    expect((await appeler(v.port, `/decision?j=${JETON}`)).code).toBe(403);
    expect((await appeler(v.port, '/decision', { corps: { j: JETON, geste: 'reprendre', confirme: true }, origine })).code).toBe(403);
    expect(faux.posts).toEqual(['POST /printer/print/cancel']);
    // Le jeton n'est ni au journal, ni dans les fichiers de la veille.
    expect(v.sortie()).not.toContain(JETON);
    const etat = join(v.veille, 'surveillance-etat.json');
    if (existsSync(etat)) expect(readFileSync(etat, 'utf8')).not.toContain(JETON);

    // Couper par la page : le réglage est écrit, la veille redevient une simple observatrice.
    const coupe = await appeler(v.port, '/surveillance', { corps: { active: false }, origine });
    expect(coupe.code).toBe(200);
    expect(JSON.parse(readFileSync(join(v.veille, 'surveillance.json'), 'utf8'))).toMatchObject({ active: false });
    expect((await appeler(v.port, '/')).corps).toContain('Surveillance qui agit : <b>coupée</b>');
  }, 60_000);
});

describe('le paquet de la veille suit les règles du cœur', () => {
  /** Rejoue « la buse retombe de 250 à 225° » dans un paquet ; rend le temps avant la pause. */
  async function delaiAvantPause(fichier: string): Promise<number> {
    const p = (await import(`${pathToFileURL(fichier).href}?v=${Math.random()}`)) as {
      SurveillanceVeille: new (ports: Record<string, unknown>, options: { reglage: unknown }) => { tic(): Promise<void> };
      ImprimanteVeille: new (url: string, cle: string, f: typeof fetch) => unknown;
    };
    let t = Date.UTC(2026, 11, 2, 9);
    let extruder = 250;
    const posts: number[] = [];
    const faux: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      if ((init?.method ?? 'GET') === 'POST') {
        posts.push(t);
        return new Response('{"result":"ok"}', { status: 200 });
      }
      expect(url.pathname).toBe('/printer/objects/query');
      const status = {
        print_stats: { state: posts.length ? 'paused' : 'printing', filename: FICHIER, print_duration: 600, total_duration: 620 },
        virtual_sdcard: { progress: 0.2 + (t % 1_000_000) / 1e9 },
        heater_bed: { temperature: 100, target: 100 },
        extruder: { temperature: extruder, target: 250 },
        webhooks: { state: 'ready' },
      };
      return new Response(JSON.stringify({ result: { status } }), { status: 200 });
    };
    const moteur = new p.SurveillanceVeille(
      {
        imprimante: new p.ImprimanteVeille('http://imprimante-essai.local', '', faux),
        notifier: () => undefined,
        journal: () => undefined,
        jeton: () => 'ab'.repeat(32),
        empreinte: (j: string) => `e:${j}`,
        enregistrerReglage: () => undefined,
        attendre: async (ms: number) => void (t += ms),
        maintenant: () => t,
      },
      { reglage: { active: true } },
    );
    for (let i = 0; i < 6; i += 1) {
      t += 10_000;
      await moteur.tic();
    }
    extruder = 225;
    const chute = t + 10_000;
    for (let i = 0; i < 60 && posts.length === 0; i += 1) {
      t += 10_000;
      await moteur.tic();
    }
    if (!posts.length) throw new Error('aucune pause');
    return posts[0]! - chute;
  }

  it('le paquet fabriqué met en pause au seuil du cœur', async () => {
    expect(await delaiAvantPause(await paquet())).toBe(SURVEILLANCE_LIMITS.tempProblemMs);
  }, 60_000);

  it('un seuil changé dans le cœur change le comportement du paquet', async () => {
    const d = dossier();
    let touche = false;
    const fichier = (await construireVeille({
      sortie: join(d, 'surveillance-veille.mjs'),
      plugins: [
        {
          name: 'seuil-change-dans-le-coeur',
          setup(build: { onLoad: (f: { filter: RegExp }, cb: (a: { path: string }) => { contents: string; loader: string }) => void }) {
            build.onLoad({ filter: /[\\/]impression[\\/]surveillance\.ts$/ }, (a) => {
              const source = readFileSync(a.path, 'utf8');
              expect(source).toContain('tempProblemMs: 180_000');
              touche = true;
              return { contents: source.replace('tempProblemMs: 180_000', 'tempProblemMs: 60_000'), loader: 'ts' };
            });
          },
        },
      ],
    })) as string;
    expect(touche).toBe(true);
    expect(await delaiAvantPause(fichier)).toBe(60_000);
  }, 60_000);
});
