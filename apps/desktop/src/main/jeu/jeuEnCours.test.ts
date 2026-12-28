import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FICHIER_JEU, JeuEnCours } from './jeuEnCours.js';
// @ts-expect-error script sans types, lancé tel quel par le testeur.
import { CODE_JEU, jeuEnCours, lancerSansJeu as lancer } from '../../../../../scripts/jeu-en-cours.mjs';

let dossier = '';
beforeEach(() => (dossier = mkdtempSync(join(tmpdir(), 'jarvis-jeu-en-cours-'))));
afterEach(() => rmSync(dossier, { recursive: true, force: true, maxRetries: 5 }));
const fichier = () => join(dossier, FICHIER_JEU);
const billet = (plus: object = {}) => writeFileSync(fichier(), JSON.stringify({ version: 1, pid: process.pid, jusqua: new Date(Date.now() + 30_000).toISOString(), ...plus }));

describe('« un jeu tourne », dit aux autres programmes', () => {
  it('écrit pendant la partie, sans rien dire du jeu, et effacé à la fin', async () => {
    const jeu = new JeuEnCours({ dossier: () => dossier });
    jeu.commence();
    await jeu.pret();
    expect(Object.keys(JSON.parse(readFileSync(fichier(), 'utf8'))).sort()).toEqual(['jusqua', 'pid', 'version']);
    expect(jeuEnCours(dossier)).toBe(true);
    jeu.finie();
    await jeu.pret();
    expect([existsSync(fichier()), jeuEnCours(dossier)]).toEqual([false, false]);
  });

  it('renouvelé pendant la partie, et jamais remis après', async () => {
    const jeu = new JeuEnCours({ dossier: () => dossier, renouvelerMs: 10 });
    jeu.commence();
    await jeu.pret();
    rmSync(fichier());
    await expect.poll(() => existsSync(fichier())).toBe(true);
    jeu.quitter();
    await jeu.pret();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(existsSync(fichier())).toBe(false);
  });

  it('celui d’un autre Jarvis n’est pas effacé', async () => {
    const jeu = new JeuEnCours({ dossier: () => dossier });
    jeu.commence();
    await jeu.pret();
    billet({ pid: 1 });
    jeu.finie();
    await jeu.pret();
    const autre = new JeuEnCours({ dossier: () => dossier });
    autre.commence();
    await autre.pret();
    billet({ pid: 1 });
    autre.quitter();
    expect(existsSync(fichier())).toBe(true);
  });

  it('trop vieux, illisible, d’un programme fermé ou d’une autre version : il ne compte pas', () => {
    billet();
    expect(jeuEnCours(dossier)).toBe(true);
    for (const plus of [{ jusqua: new Date(Date.now() - 1).toISOString() }, { jusqua: 'bientôt' }, { pid: 2 ** 30 }, { pid: 0 }, { version: 2 }]) {
      billet(plus);
      expect(jeuEnCours(dossier), JSON.stringify(plus)).toBe(false);
    }
    writeFileSync(fichier(), '{');
    expect(jeuEnCours(dossier)).toBe(false);
    expect(jeuEnCours(join(dossier, 'absent'))).toBe(false);
  });
});

describe('un essai de l’équipe', () => {
  const options = { stdio: 'ignore' };
  // Jamais les vrais serveurs du PC pendant un essai.
  const lancerSansJeu = (commande: string, args: string[], plus: object) => lancer(commande, args, { serveurs: [], ...plus });
  it('rend le code de la commande sans jeu, et ne la lance pas pendant un jeu', async () => {
    expect(await lancerSansJeu(process.execPath, ['-e', 'process.exit(7)'], { dossier, options })).toBe(7);
    billet();
    const trace = join(dossier, 'trace');
    expect(await lancerSansJeu(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(trace)}, '')`], { dossier, options })).toBe(CODE_JEU);
    expect(existsSync(trace)).toBe(false);
  });

  it('npm se lance aussi', async () => {
    expect(await lancerSansJeu('npm', ['--version'], { dossier, options })).toBe(0);
  }, 20_000);

  it('arrêté par un jeu, il rend les modèles qu’il a fait charger, et eux seuls', async () => {
    const decharges: string[] = [];
    let charges = ['deja-la'];
    const serveur = createServer((demande, reponse) => {
      let corps = '';
      demande.on('data', (bout) => (corps += bout));
      demande.on('end', () => {
        if (demande.url === '/api/generate') decharges.push((JSON.parse(corps) as { model: string }).model);
        reponse.end(JSON.stringify({ models: charges.map((name) => ({ name })) }));
      });
    });
    await new Promise<void>((pret) => serveur.listen(0, '127.0.0.1', pret));
    try {
      const serveurs = [`http://127.0.0.1:${(serveur.address() as AddressInfo).port}`];
      const fin = lancerSansJeu(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { dossier, options, serveurs, toutesLesMs: 50 });
      setTimeout(() => {
        charges = ['deja-la', 'essai'];
        billet();
      }, 200);
      expect(await fin).toBe(CODE_JEU);
      expect(decharges).toEqual(['essai']);
    } finally {
      serveur.close();
    }
  }, 20_000);

  it('est arrêté dès qu’un jeu s’ouvre', async () => {
    const fin = lancerSansJeu(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { dossier, options, toutesLesMs: 50 });
    setTimeout(() => billet(), 200);
    expect(await fin).toBe(CODE_JEU);
  }, 20_000);
});
