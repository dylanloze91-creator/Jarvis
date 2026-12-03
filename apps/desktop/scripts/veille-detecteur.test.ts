/**
 * Le détecteur d'Obico dans la veille, EN OBSERVATION SEULEMENT (3 décembre 2026).
 *
 * Le vrai détecteur est un programme à part (AGPL-3.0), hors du dépôt : ici il est remplacé par un
 * faux programme qui rend un score fixe. La VRAIE veille (`observer-impressions.mjs`) tourne contre
 * un faux Moonraker qui compte les requêtes : le score est noté, et rien d'autre ne part.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

const FICHIER = 'synthetique-test_cube.gcode';
const menage: (() => void | Promise<void>)[] = [];

afterEach(async () => {
  for (const fin of menage.splice(0).reverse()) await fin();
});

function dossier(): string {
  const d = mkdtempSync(join(tmpdir(), 'jarvis-detecteur-'));
  menage.push(() => rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return d;
}

/** Le script de la veille, fins de ligne en LF (sous Windows, git le rend en CRLF et sa première ligne « #! » ne passe pas). */
function copieVeille(racine: string): string {
  const script = join(racine, 'observer-impressions.mjs');
  writeFileSync(script, readFileSync(join(__dirname, 'observer-impressions.mjs'), 'utf8').replace(/\r\n/g, '\n'));
  return script;
}

interface Lecture {
  heure: string;
  score?: number;
  alerte?: boolean;
  alerteForte?: boolean;
  noire?: boolean;
  erreur?: string;
}
interface Bilan {
  lectures: number;
  noires: number;
  erreurs: number;
  sansProbleme: { lectures: number; faussesAlertes: number; faussesAlertesFortes: number };
  avecDefaut: { lectures: number; vues: number; ratees: number };
  entreDeux: { lectures: number; alertes: number };
  alertesTenues: { fausses: number; surLeDefaut: number; entreDeux: number };
  delaiPremiereAlerteTenueMin: number | null;
  verdict: string;
}
interface ModuleVeille {
  SEUIL_ALERTE_DETECTEUR: number;
  SEUIL_FORT_DETECTEUR: number;
  ALERTES_DE_SUITE: number;
  commandeDetecteur: (dossier: string) => { programme: string; args: string[] } | null;
  lireSortieDetecteur: (texte: string) => { score?: number; boites?: number | null; erreur?: string };
  lectureDetecteur: (r: { score: number; boites: number | null; dureeS: number | null }) => { alerte: boolean; alerteForte: boolean };
  imageNoire: (l: { mediane: number; moyenne: number; haut?: number } | null) => boolean;
  bilanDetecteur: (e: { lectures: Lecture[]; photos: { n: number; photo: string | null; heure: string }[]; reponses: { defaut?: string; premiere?: number | string | null } }) => Bilan;
}

let veille: ModuleVeille;
beforeAll(async () => {
  // Le module crée ses dossiers à l'import : on les met dans un dossier temporaire. Sa boucle ne démarre pas.
  const racine = mkdtempSync(join(tmpdir(), 'jarvis-detecteur-module-'));
  const script = copieVeille(racine);
  const argv = process.argv;
  process.argv = [...argv, '--dossier', join(racine, 'impressions'), '--veille', join(racine, 'veille'), '--obico', join(racine, 'obico')];
  veille = (await import(pathToFileURL(script).href).finally(() => {
    process.argv = argv;
  })) as ModuleVeille;
});

const T0 = Date.parse('2026-12-03T10:00:00Z');
const minute = (m: number) => new Date(T0 + m * 60_000).toISOString();
/** Une lecture par minute ; `scores[i]` est le score de la minute i. */
const lectures = (scores: number[]): Lecture[] => scores.map((score, i) => ({ heure: minute(i), score, alerte: score > 0.38, alerteForte: score > 0.78 }));
/** Les photos du questionnaire : une toutes les 10 minutes. */
const photos = (n: number) => Array.from({ length: n }, (_, i) => ({ n: i + 1, photo: `photo-${i + 1}.jpg`, heure: minute(i * 10) }));

describe('détecteur d’Obico : règles pures', () => {
  it('garde les seuils d’Obico, sans retouche', () => {
    expect(veille.SEUIL_ALERTE_DETECTEUR).toBe(0.38);
    expect(veille.SEUIL_FORT_DETECTEUR).toBe(0.78);
    expect(veille.lectureDetecteur({ score: 0.38, boites: 1, dureeS: 0.1 })).toMatchObject({ alerte: false, alerteForte: false });
    expect(veille.lectureDetecteur({ score: 0.5, boites: 2, dureeS: 0.1 })).toMatchObject({ alerte: true, alerteForte: false });
    expect(veille.lectureDetecteur({ score: 1.2, boites: 5, dureeS: 0.1 })).toMatchObject({ alerte: true, alerteForte: true });
  });

  it('lit la ligne JSON du programme ; une sortie illisible est une erreur, jamais un score deviné', () => {
    expect(veille.lireSortieDetecteur('avertissement quelconque\n{"photo":"a.jpg","score":0.42,"boites":2,"dureeS":0.2}\n')).toMatchObject({ score: 0.42, boites: 2 });
    expect(veille.lireSortieDetecteur('{"photo":"a.jpg","erreur":"image illisible"}').erreur).toBe('image illisible');
    expect(veille.lireSortieDetecteur('Traceback (most recent call last)').erreur).toBeTruthy();
    expect(veille.lireSortieDetecteur('{"score":"beaucoup"}').erreur).toBeTruthy();
    expect(veille.lireSortieDetecteur('').score).toBeUndefined();
  });

  it('sans le dossier du détecteur, il n’y a pas de commande ; un fichier detecteur.json peut en donner une', () => {
    const d = dossier();
    expect(veille.commandeDetecteur(join(d, 'absent'))).toBeNull();
    writeFileSync(join(d, 'detecteur.json'), JSON.stringify({ programme: process.execPath, arguments: ['faux.mjs'] }));
    expect(veille.commandeDetecteur(d)).toEqual({ programme: process.execPath, args: ['faux.mjs'] });
    writeFileSync(join(d, 'detecteur.json'), JSON.stringify({ programme: join(d, 'pas-la.exe'), arguments: [] }));
    expect(veille.commandeDetecteur(d)).toBeNull();
  });

  it('« trop sombre » est retiré : seule une image vraiment noire n’est pas jugée', () => {
    // Photo de nuit où la pièce se voit (l'ancienne règle l'écartait : médiane sous 40).
    expect(veille.imageNoire({ mediane: 18, moyenne: 30, haut: 240 })).toBe(false);
    expect(veille.imageNoire({ mediane: 26, moyenne: 41 })).toBe(false);
    // Caméra dans le noir : presque aucun détail.
    expect(veille.imageNoire({ mediane: 5, moyenne: 6, haut: 8 })).toBe(true);
    expect(veille.imageNoire({ mediane: 5, moyenne: 6 })).toBe(true);
    // Lumière inconnue (ffmpeg absent) : jamais « noire ».
    expect(veille.imageNoire(null)).toBe(false);
  });

  it('impression sans défaut : trois alertes de suite sont une fausse alerte, une alerte isolée non', () => {
    const calme = veille.bilanDetecteur({ lectures: lectures([0, 0.1, 0.5, 0, 0.2, 0.6, 0]), photos: photos(1), reponses: { defaut: 'non' } });
    expect(calme.sansProbleme).toMatchObject({ lectures: 7, faussesAlertes: 2 });
    expect(calme.alertesTenues.fausses).toBe(0);
    expect(calme.verdict).toBe('pas d’alerte, à raison');
    const bruyant = veille.bilanDetecteur({ lectures: lectures([0, 0.5, 0.6, 0.9, 0.5, 0]), photos: photos(1), reponses: { defaut: 'non' } });
    expect(bruyant.sansProbleme).toMatchObject({ faussesAlertes: 4, faussesAlertesFortes: 1 });
    expect(bruyant.alertesTenues.fausses).toBe(1);
    expect(bruyant.verdict).toBe('fausse alerte');
  });

  it('défaut vu : les lectures après la première photo du défaut comptent, celles d’entre deux photos ne comptent pas', () => {
    // Défaut vu par l'utilisateur à partir de la photo 3 (minute 20) ; la photo 2 (minute 10) est encore bonne.
    const scores = Array.from({ length: 31 }, (_, i) => (i >= 22 ? 0.9 : i === 15 ? 0.5 : 0));
    const b = veille.bilanDetecteur({ lectures: lectures(scores), photos: photos(4), reponses: { defaut: 'oui', premiere: 3 } });
    expect(b.sansProbleme).toMatchObject({ lectures: 11, faussesAlertes: 0 });
    expect(b.entreDeux).toMatchObject({ lectures: 9, alertes: 1 });
    expect(b.avecDefaut).toMatchObject({ lectures: 11, vues: 9, ratees: 2 });
    expect(b.alertesTenues).toMatchObject({ fausses: 0, surLeDefaut: 1 });
    expect(b.delaiPremiereAlerteTenueMin).toBe(4);
    expect(b.verdict).toBe('défaut vu');
  });

  it('défaut raté : aucune alerte tenue après la première photo du défaut', () => {
    const b = veille.bilanDetecteur({ lectures: lectures(Array.from({ length: 31 }, (_, i) => (i === 25 ? 0.5 : 0.05))), photos: photos(4), reponses: { defaut: 'oui', premiere: 3 } });
    expect(b.avecDefaut).toMatchObject({ vues: 1, ratees: 10 });
    expect(b.verdict).toBe('défaut raté');
  });

  it('un défaut signalé mais visible sur aucune photo ne peut pas être reproché au détecteur ; images noires et erreurs sont à part', () => {
    const l: Lecture[] = [...lectures([0, 0]), { heure: minute(2), noire: true }, { heure: minute(3), erreur: 'délai dépassé' }];
    const b = veille.bilanDetecteur({ lectures: l, photos: photos(1), reponses: { defaut: 'oui', premiere: 'aucune' } });
    expect(b).toMatchObject({ lectures: 2, noires: 1, erreurs: 1, verdict: 'pas d’alerte, à raison' });
    expect(veille.bilanDetecteur({ lectures: [], photos: [], reponses: {} }).verdict).toBe('pas de lecture du détecteur');
  });
});

interface Faux {
  url: string;
  gets: string[];
  autres: string[];
}

/** Faux Moonraker avec une caméra (un faux JPEG). Tout ce qui n'est pas un GET est compté. */
async function fauxMoonraker(): Promise<Faux> {
  const faux: Faux = { url: '', gets: [], autres: [] };
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, 7)]);
  const serveur: Server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (req.method !== 'GET') {
      faux.autres.push(`${req.method} ${url.pathname}`);
      res.writeHead(404);
      return res.end();
    }
    faux.gets.push(url.pathname);
    const json = (corps: unknown) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(corps));
    };
    if (url.pathname === '/printer/objects/query') {
      return json({ result: { status: { print_stats: { state: 'printing', filename: FICHIER, print_duration: 600, total_duration: 620 }, virtual_sdcard: { progress: 0.4 }, heater_bed: { temperature: 60, target: 60 }, extruder: { temperature: 210, target: 210 }, webhooks: { state: 'ready' } } } });
    }
    if (url.pathname === '/server/history/list') return json({ result: { jobs: [] } });
    if (url.pathname === '/server/files/metadata') return json({ result: {} });
    if (url.pathname === '/webcam/') {
      res.writeHead(200, { 'content-type': 'image/jpeg' });
      return res.end(jpeg);
    }
    res.writeHead(404);
    res.end();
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

/** Un passage de la vraie veille (« --une-fois »), jusqu'à sa fin. Rend ce qu'elle a écrit. */
async function passage(racine: string, faux: Faux, obico: string): Promise<string> {
  const script = copieVeille(racine);
  const veilleDossier = join(racine, 'veille');
  mkdirSync(veilleDossier, { recursive: true });
  // Une adresse de notification est réglée : si la veille prévenait, le faux serveur le verrait.
  writeFileSync(join(veilleDossier, 'notification.json'), JSON.stringify({ ntfy: `${faux.url}/sujet-essai`, lien: 'https://pc-essai.tailnet-essai.ts.net:8444' }));
  const args = [script, '--imprimante', faux.url, '--dossier', join(racine, 'impressions'), '--veille', veilleDossier, '--obico', obico, '--port', String(await portLibre()), '--une-fois'];
  const processus = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let texte = '';
  processus.stdout?.on('data', (c) => (texte += c));
  processus.stderr?.on('data', (c) => (texte += c));
  const delai = setTimeout(() => processus.kill(), 40_000);
  await new Promise<void>((ok) => processus.on('exit', () => ok()));
  clearTimeout(delai);
  return texte;
}

function fauxDetecteur(racine: string, score: number): string {
  const obico = join(racine, 'obico');
  mkdirSync(obico, { recursive: true });
  const programme = join(obico, 'faux-detecteur.mjs');
  writeFileSync(programme, `console.log(JSON.stringify({ photo: 'x.jpg', score: ${score}, boites: 3, dureeS: 0.01 }));\n`);
  writeFileSync(join(obico, 'detecteur.json'), JSON.stringify({ programme: process.execPath, arguments: [programme] }));
  return obico;
}

const lignes = (chemin: string) =>
  readFileSync(chemin, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);

describe('détecteur d’Obico : la vraie veille, en observation seulement', () => {
  it('note le score et l’alerte dans le dossier de l’impression, et ne fait rien d’autre : aucun geste, aucune notification', async () => {
    const racine = dossier();
    const faux = await fauxMoonraker();
    const obico = fauxDetecteur(racine, 1.4); // bien au-dessus du seuil fort
    const sortie1 = await passage(racine, faux, obico);
    const impressions = join(racine, 'impressions');
    const nom = readdirSync(impressions).find((d) => existsSync(join(impressions, d, 'impression.json')));
    expect(nom, sortie1).toBeTruthy();
    const dossierImp = join(impressions, nom!);

    // 1er passage : la photo de la base (celle du questionnaire) est regardée par le détecteur.
    let notes = lignes(join(dossierImp, 'detecteur.jsonl'));
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ n: 1, score: 1.4, alerte: true, alerteForte: true, etatImpression: 'printing' });
    expect(String(notes[0]!.photo)).toMatch(/^photos\/photo-001_/);
    const journal = lignes(join(dossierImp, 'journal.jsonl'));
    expect(journal[0]).toMatchObject({ n: 1, detecteur: { score: 1.4, alerte: true } });
    expect(journal[0]).not.toHaveProperty('modele');
    expect(sortie1).toContain('alerte NOTÉE');
    expect(sortie1).toContain('OBSERVATION SEULEMENT');

    // 2e passage, moins de 10 minutes après : la photo de la minute, pour le détecteur seulement.
    const sortie2 = await passage(racine, faux, obico);
    notes = lignes(join(dossierImp, 'detecteur.jsonl'));
    expect(notes, sortie2).toHaveLength(2);
    expect(String(notes[1]!.photo)).toMatch(/^minutes\/min-0002_/);
    expect(notes[1]).not.toHaveProperty('n');
    expect(readdirSync(join(dossierImp, 'minutes'))).toHaveLength(1);
    expect(lignes(join(dossierImp, 'journal.jsonl'))).toHaveLength(1); // la base du questionnaire ne grossit pas

    // Deux alertes fortes, et rien n'est parti : ni pause, ni annulation, ni notification.
    expect(faux.autres).toEqual([]);
    expect(faux.gets.every((g) => ['/printer/objects/query', '/server/history/list', '/server/files/metadata', '/webcam/'].includes(g) || g.startsWith('/server/files/gcodes/'))).toBe(true);
  }, 90_000);

  it('sans le détecteur sur le PC, la veille marche comme avant : la photo est prise, rien n’est noté', async () => {
    const racine = dossier();
    const faux = await fauxMoonraker();
    const sortie = await passage(racine, faux, join(racine, 'obico-absent'));
    const impressions = join(racine, 'impressions');
    const nom = readdirSync(impressions).find((d) => existsSync(join(impressions, d, 'impression.json')));
    expect(nom, sortie).toBeTruthy();
    expect(lignes(join(impressions, nom!, 'journal.jsonl'))).toHaveLength(1);
    expect(existsSync(join(impressions, nom!, 'detecteur.jsonl'))).toBe(false);
    expect(sortie).toContain('absent');
    expect(faux.autres).toEqual([]);
  }, 60_000);

  it('la veille ne parle plus à Ollama et ne réserve plus la carte graphique', () => {
    const code = readFileSync(join(__dirname, 'observer-impressions.mjs'), 'utf8');
    expect(code).not.toMatch(/11434|\/api\/chat|gpu\.json|reserverCarte/);
    // gemma3:4b n'apparaît plus que pour relire les anciens résultats.
    expect(code.match(/gemma3:4b/g)?.length ?? 0).toBeLessThanOrEqual(3);
    expect(code).not.toMatch(/model:\s*(ANCIEN_MODELE|'gemma3)/);
  });
});
