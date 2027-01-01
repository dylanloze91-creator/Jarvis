import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiaisonVx } from './liaison.js';
import { FICHIER_LIEN, ouvrirLien } from './lienDirect.js';

/** Un faux VX qui parle comme le vrai (`docs/specs/jarvis-et-vx.md`). Noms inventés. */
const PID = 4242;
const CLE = 'cle-inventee';
const finir: (() => void)[] = [];
afterEach(() => {
  for (const un of finir.splice(0).reverse()) un();
});

let numero = 0;
async function monter({ cle = CLE, muet = false, canal: impose = '', casse = false, sansPriseMs = 60_000 } = {}) {
  const dossier = mkdtempSync(join(tmpdir(), 'jarvis-lien-'));
  finir.push(() => rmSync(dossier, { recursive: true, force: true }));
  const nom = `vx-jarvis-essai-${process.pid}-${(numero += 1)}`;
  const canal = process.platform === 'win32' ? `\\\\.\\pipe\\${nom}` : join(tmpdir(), `${nom}.sock`);
  const recus: Record<string, unknown>[] = [];
  const prises: Socket[] = [];
  const dire = (message: object) => prises.at(-1)!.write(`${JSON.stringify(message)}\n`);
  const serveur: Server = createServer((prise) => {
    prises.push(prise);
    let reste = '';
    prise.setEncoding('utf8');
    prise.on('error', () => undefined);
    prise.on('data', (morceau: string) => {
      const lignes = (reste + morceau).split('\n');
      reste = lignes.pop()!;
      for (const ligne of lignes) {
        const lu = JSON.parse(ligne) as Record<string, unknown>;
        recus.push(lu);
        if (muet || recus.length > 1) continue;
        // `casse` : une ligne illisible collée à `pret` fait couper le lien par Jarvis avant qu'il ait demandé.
        if (lu.cle === CLE) prise.write(`{"pret":true}\n${casse ? '{\n' : ''}`);
        else prise.destroy();
      }
    });
  });
  await new Promise<void>((resolve) => serveur.listen(canal, resolve));
  finir.push(() => {
    prises.forEach((prise) => prise.destroy());
    serveur.close();
  });
  writeFileSync(join(dossier, 'vx-etat.json'), JSON.stringify({ version: 1, pid: PID, a: new Date().toISOString(), projet: 'Essai inventé' }));
  const carte = (plus: object = {}) => writeFileSync(join(dossier, FICHIER_LIEN), JSON.stringify({ version: 1, pid: PID, canal: impose || canal, cle, ...plus }));
  carte();
  const vivants = new Set([PID]);
  const vx = new LiaisonVx({ dossier: () => dossier, active: () => true, vivant: (pid) => vivants.has(pid), toutesLesMs: 20, etatToutesLesMs: 20, sansPriseMs });
  const arret = new AbortController();
  let remplace = false;
  const avancement: string[] = [];
  const demander = () => vx.demander('raccourcir l’intro', { signal: arret.signal, remplace: () => remplace, avancement: (message) => avancement.push(message) });
  const demande = () => vi.waitFor(() => {
    const lue = recus.find((un) => 'texte' in un);
    if (!lue) throw new Error('pas encore');
    return lue as { id: string; texte: string; jusqua: string; version: number };
  });
  const parFichier = () => vi.waitFor(() => {
    const trouve = existsSync(join(dossier, 'demandes')) ? readdirSync(join(dossier, 'demandes')).find((un) => un.endsWith('.json')) : undefined;
    if (!trouve) throw new Error('pas encore');
    return trouve.replace('.json', '');
  }, 5000);
  const repondreParFichier = (id: string, texte: string) => {
    mkdirSync(join(dossier, 'reponses'), { recursive: true });
    writeFileSync(join(dossier, 'reponses', `${id}.json`), JSON.stringify({ version: 1, etat: 'fait', texte }));
  };
  const couper = () => prises.at(-1)!.destroy();
  return { vx, dossier, recus, prises, dire, couper, carte, vivants, avancement, demander, demande, parFichier, repondreParFichier, arreter: (parUneAutrePhrase = false) => ((remplace = parUneAutrePhrase), arret.abort()) };
}

describe('une demande à VX par le lien direct', () => {
  it('la clé d’abord, puis la demande ; ce que VX fait se lit en direct, et rien ne passe par les fichiers', async () => {
    const m = await monter();
    const attente = m.demander();
    const lue = await m.demande();
    expect(m.recus[0]).toEqual({ version: 1, cle: CLE });
    expect(lue).toMatchObject({ version: 1, texte: 'raccourcir l’intro' });
    m.dire({ avancement: '' });
    m.dire({ avancement: 'Je regarde le début…' });
    m.dire({ version: 1, etat: 'fait', texte: 'Intro raccourcie.' });
    expect(await attente).toEqual({ etat: 'fait', texte: 'C’est fait dans VX : Intro raccourcie.' });
    expect(m.avancement).toEqual(['Demande transmise à VX, j’attends sa réponse…', 'VX réfléchit…', 'VX : Je regarde le début…']);
    await vi.waitFor(() => expect(m.recus.at(-1)).toEqual({ recue: true }));
    expect(existsSync(join(m.dossier, 'demandes'))).toBe(false);
  });

  it('un refus de VX n’est jamais dit « fait »', async () => {
    const m = await monter();
    const attente = m.demander();
    await m.demande();
    m.dire({ version: 1, etat: 'refus', texte: 'Un jeu tourne.' });
    expect(await attente).toEqual({ etat: 'rate', texte: 'VX ne l’a pas fait : Un jeu tourne.' });
  });

  it('clé refusée, VX muet, carte d’un autre VX ou adresse d’un autre PC : les fichiers, comme avant', async () => {
    const cas = [
      await monter({ cle: 'une-autre' }),
      await monter({ muet: true }),
      await monter(),
      await monter({ canal: process.platform === 'win32' ? '\\\\ailleurs\\pipe\\vx-jarvis-a' : 'vx-jarvis-a.sock' }),
    ];
    cas[2]!.carte({ pid: PID + 1 });
    await Promise.all(
      cas.map(async (m) => {
        const attente = m.demander();
        m.repondreParFichier(await m.parFichier(), 'Intro raccourcie.');
        expect(await attente).toMatchObject({ etat: 'fait' });
        expect(m.recus.some((un) => 'texte' in un)).toBe(false);
      }),
    );
    expect(cas[2]!.prises).toHaveLength(0);
    expect(cas[3]!.prises).toHaveLength(0);
  });

  it('coupé après la demande : elle n’est pas redéposée, et la réponse se lit dans le fichier', async () => {
    const m = await monter();
    const attente = m.demander();
    const { id } = await m.demande();
    m.couper();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(existsSync(join(m.dossier, 'demandes'))).toBe(false);
    m.repondreParFichier(id, 'Intro raccourcie.');
    expect(await attente).toMatchObject({ etat: 'fait' });
  });

  it('coupé après `pret`, avant l’envoi : la demande passe par le fichier', async () => {
    const m = await monter({ casse: true });
    const attente = m.demander();
    m.repondreParFichier(await m.parFichier(), 'Intro raccourcie.');
    expect(await attente).toMatchObject({ etat: 'fait' });
    expect(m.recus.some((un) => 'texte' in un)).toBe(false);
  });

  it('coupé sans que VX ait dit « prise » : Jarvis dit vite qu’il ne sait pas, ne redemande pas, et lit la réponse plus tard', async () => {
    const m = await monter({ sansPriseMs: 60 });
    const attente = m.demander();
    const { id } = await m.demande();
    m.couper();
    expect(await attente).toMatchObject({ etat: 'rate', texte: expect.stringContaining('Je ne sais pas s’il la fait') });
    expect(existsSync(join(m.dossier, 'demandes'))).toBe(false);
    m.repondreParFichier(id, 'Intro raccourcie.');
    expect(await m.vx.question('etat', true)).toContain('Pour ta demande d’avant : C’est fait dans VX : Intro raccourcie.');
  });

  it('coupé après « prise » : Jarvis attend la réponse de VX', async () => {
    const m = await monter({ sansPriseMs: 60 });
    const attente = m.demander();
    const { id } = await m.demande();
    m.dire({ prise: true });
    await new Promise((resolve) => setTimeout(resolve, 50));
    m.couper();
    await new Promise((resolve) => setTimeout(resolve, 300));
    m.repondreParFichier(id, 'Intro raccourcie.');
    expect(await attente).toMatchObject({ etat: 'fait' });
  });

  it('VX se ferme en plein travail : Jarvis dit qu’il ne sait pas', async () => {
    const m = await monter();
    const attente = m.demander();
    await m.demande();
    m.vivants.clear();
    m.couper();
    expect((await attente).texte).toContain('Je ne sais pas si c’est fait');
  });

  it('« Arrêter », ou une autre phrase : jamais dite « retirée », et la réponse se lit plus tard', async () => {
    for (const [autre, prise, dit] of [
      [false, true, 'VX avait déjà pris la demande'],
      [false, false, 'je ne sais pas si VX l’a prise'],
      [true, true, 'Demande laissée à VX'],
    ] as const) {
      const m = await monter();
      const attente = m.demander();
      const { id } = await m.demande();
      if (prise) m.dire({ prise: true });
      await new Promise((resolve) => setTimeout(resolve, 50));
      m.arreter(autre);
      expect((await attente).texte).toContain(dit);
      expect(m.recus.at(-1)).not.toEqual({ recue: true });
      m.repondreParFichier(id, 'Intro raccourcie.');
      expect(await m.vx.question('etat', true)).toContain('Pour ta demande d’avant : C’est fait dans VX : Intro raccourcie.');
    }
  });

  it('« Arrêter » pendant la poignée de main : rien n’est transmis', async () => {
    const m = await monter({ muet: true });
    const attente = m.demander();
    await vi.waitFor(() => expect(m.recus).toHaveLength(1));
    m.arreter();
    expect((await attente).texte).toContain('je n’ai rien transmis');
    expect(existsSync(join(m.dossier, 'demandes'))).toBe(false);
  });

  it('sans carte, ou carte illisible : pas de lien', async () => {
    const m = await monter();
    const ouvrir = () => ouvrirLien(m.dossier, PID, () => undefined, new AbortController().signal);
    writeFileSync(join(m.dossier, FICHIER_LIEN), '{');
    expect(await ouvrir()).toBeNull();
    rmSync(join(m.dossier, FICHIER_LIEN));
    expect(await ouvrir()).toBeNull();
  });
});
