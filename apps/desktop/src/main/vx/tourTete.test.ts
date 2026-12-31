import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fetchAvecTour, FICHIER_TOUR, programmeVivant, TourTete, type TourDeps } from './tourTete.js';

let dossier: string;
beforeEach(async () => {
  dossier = await mkdtemp(join(tmpdir(), 'jarvis-vx-'));
});
afterEach(() => rm(dossier, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));

const chemin = () => join(dossier, FICHIER_TOUR);
const tour = (qui: 'jarvis' | 'vx', plus: Partial<TourDeps> = {}) => new TourTete({ dossier: () => dossier, qui, essaiMs: 10, vivant: () => true, ...plus });
const jusqua = async (vrai: () => boolean) => {
  for (let n = 0; n < 300 && !vrai(); n += 1) await new Promise((r) => setTimeout(r, 10));
  expect(vrai()).toBe(true);
};

describe('un seul se sert de Qwen 4 à la fois', () => {
  it('le second attend, le dit, puis passe dès que le premier a fini', async () => {
    const vx = tour('vx');
    const jarvis = tour('jarvis');
    const rendreVx = await vx.prendre();
    let passe = false;
    const attente = jarvis.prendre().then((rendre) => ((passe = true), rendre));
    await jusqua(() => jarvis.attente() !== null);
    expect(jarvis.attente()).toBe('VX se sert de mon grand modèle : j’attends mon tour');
    expect(passe).toBe(false);
    rendreVx();
    (await attente)();
    expect(jarvis.attente()).toBeNull();
    await jusqua(() => !existsSync(chemin()));
  });

  it('celui qui enchaîne les demandes laisse passer celui qui attend', async () => {
    const ordre: string[] = [];
    let fini = false;
    const jarvis = tour('jarvis');
    const occupe = (async () => {
      while (!fini) {
        const rendre = await jarvis.prendre();
        ordre.push('jarvis');
        await new Promise((r) => setTimeout(r, 30));
        rendre();
      }
    })();
    await jusqua(() => ordre.length > 0);
    const vx = tour('vx', { essaiMs: 100 });
    for (let n = 0; n < 3; n += 1) {
      (await vx.prendre())();
      ordre.push('vx');
    }
    fini = true;
    await occupe;
    // Au plus quelques réponses de Jarvis entre deux passages, le temps que VX dise qu'il attend.
    expect(ordre.length).toBeLessThan(25);
  });

  it('un tour oublié est repris : programme fermé, heure passée, fichier illisible', async () => {
    const billet = (plus: object) => JSON.stringify({ version: 1, id: 'x', qui: 'vx', pid: 4242, jusqua: new Date(Date.now() + 60_000).toISOString(), ...plus });
    for (const [texte, vivant] of [[billet({}), false], [billet({ jusqua: new Date(Date.now() - 1).toISOString() }), true], ['{"vers', true]] as const) {
      await writeFile(chemin(), texte);
      const rendre = await tour('jarvis', { vivant: () => vivant, attenteMaxMs: 3000 }).prendre();
      rendre();
      await jusqua(() => !existsSync(chemin()));
    }
    expect(programmeVivant(process.pid)).toBe(true);
  });

  it('dix minutes au plus, puis c’est dit ; jamais devant', async () => {
    const rendre = await tour('vx').prendre();
    await expect(tour('jarvis', { attenteMaxMs: 40 }).prendre()).rejects.toThrow('VX se sert encore de mon grand modèle');
    expect(JSON.parse(await readFile(chemin(), 'utf8'))).toMatchObject({ qui: 'vx' });
    rendre();
  });

  it('arrêter pendant l’attente arrête tout de suite', async () => {
    const rendre = await tour('vx').prendre();
    const arret = new AbortController();
    const jarvis = tour('jarvis');
    const attente = jarvis.prendre(arret.signal);
    arret.abort();
    await expect(attente).rejects.toThrow();
    expect(jarvis.attente()).toBeNull();
    rendre();
  });

  it('deux demandes de Jarvis partagent son tour, rendu après la dernière', async () => {
    const jarvis = tour('jarvis');
    const [a, b] = await Promise.all([jarvis.prendre(), jarvis.prendre()]);
    a();
    a();
    await new Promise((r) => setTimeout(r, 30));
    expect(existsSync(chemin())).toBe(true);
    b();
    await jusqua(() => !existsSync(chemin()));
  });

  it('renouvelé pendant une longue réponse, et jamais remis après avoir été rendu', async () => {
    const jarvis = tour('jarvis', { renouvelerMs: 5 });
    const rendre = await jarvis.prendre();
    const avant = await readFile(chemin(), 'utf8');
    // Renouvelé toutes les 5 ms ; un disque occupé peut faire rater quelques essais.
    await jusqua(() => existsSync(chemin()) && ![avant, ''].includes(readFileSync(chemin(), 'utf8')));
    rendre();
    await new Promise((r) => setTimeout(r, 60));
    expect(existsSync(chemin())).toBe(false);
  });

  it('dossier impossible : on travaille comme avant', async () => {
    await writeFile(join(dossier, 'fichier'), '');
    const rendre = await tour('jarvis', { dossier: () => join(dossier, 'fichier', 'dedans') }).prendre();
    rendre();
  });
});

describe('le transport qui attend son tour', () => {
  const morceaux = (...textes: string[]) =>
    new ReadableStream<Uint8Array>({
      start(c) {
        for (const t of textes) c.enqueue(new TextEncoder().encode(t));
        c.close();
      },
    });

  it('tient le tour jusqu’à la fin de la réponse, et la rend intacte', async () => {
    const jarvis = tour('jarvis');
    const f = fetchAvecTour(async () => new Response(morceaux('un ', 'deux'), { status: 201, headers: { 'x-a': 'b' } }), jarvis, () => true);
    const r = await f('http://127.0.0.1:1/');
    expect(existsSync(chemin())).toBe(true);
    expect([r.status, r.headers.get('x-a'), await r.text()]).toEqual([201, 'b', 'un deux']);
    await jusqua(() => !existsSync(chemin()));
  });

  it('rendu aussi sur une panne, un arrêt, ou une réponse abandonnée', async () => {
    const jarvis = tour('jarvis');
    await expect(fetchAvecTour(async () => { throw new Error('panne'); }, jarvis, () => true)('http://x/')).rejects.toThrow('panne');
    await jusqua(() => !existsSync(chemin()));
    const arret = new AbortController();
    const muet = async () => new Response(new ReadableStream<Uint8Array>({}));
    await fetchAvecTour(muet, jarvis, () => true)('http://x/', { signal: arret.signal });
    expect(existsSync(chemin())).toBe(true);
    arret.abort();
    await jusqua(() => !existsSync(chemin()));
    await (await fetchAvecTour(muet, jarvis, () => true)('http://x/')).body!.cancel();
    await jusqua(() => !existsSync(chemin()));
  });

  it('coupé : aucun fichier, le transport d’avant', async () => {
    const r = await fetchAvecTour(async () => new Response('ok'), tour('jarvis'), () => false)('http://x/');
    expect(await r.text()).toBe('ok');
    expect(existsSync(chemin())).toBe(false);
  });
});
