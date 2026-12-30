import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { CarnetIdees } from './carnetIdees.js';
import { writeStateFile } from '../safeFile.js';

import type * as SafeFile from '../safeFile.js';

// L'écriture est pilotable : la panne du disque se simule sans toucher au reste du module.
vi.mock('../safeFile.js', async (importOriginal) => {
  const reel = await importOriginal<typeof SafeFile>();
  return { ...reel, writeStateFile: vi.fn(reel.writeStateFile) };
});

const fichierDe = (dir: string) => join(dir, 'idees.json');

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'jarvis-carnet-idees-'));
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

describe('CarnetIdees', () => {
  it('quand une méthode a répondu, c’est sur le disque : une autre CarnetIdees le retrouve', async () => {
    const carnet = new CarnetIdees(dir);
    const ajoutee = await carnet.garder('Penser à la chambre', 'maison');
    expect(ajoutee).not.toBeNull();

    const second = new CarnetIdees(dir);
    const lues = await second.relire();
    expect(lues).toHaveLength(1);
    expect({ id: lues[0]!.id, texte: lues[0]!.texte, projet: lues[0]!.projet }).toEqual({
      id: ajoutee!.id,
      texte: 'Penser à la chambre',
      projet: 'maison',
    });
  });

  it('avec des options fixées, l’idée porte exactement ces valeurs', async () => {
    const maintenant = new Date('2026-01-02T03:04:05.000Z');
    const carnet = new CarnetIdees(dir, { maintenant: () => maintenant, nouvelId: () => 'id-fixe' });
    const ajoutee = await carnet.garder('Idée');
    expect(ajoutee).toMatchObject({
      id: 'id-fixe',
      texte: 'Idée',
      date: '2026-01-02T03:04:05.000Z',
    });
  });

  it('sans options, les identifiants sont distincts', async () => {
    const carnet = new CarnetIdees(dir);
    const une = await carnet.garder('Un');
    const deux = await carnet.garder('Deux');
    expect(une!.id).not.toBe(deux!.id);
  });

  it('les demandes lancées ensemble ne se marchent pas dessus : rien ne se perd', async () => {
    const carnet = new CarnetIdees(dir);
    await Promise.all(Array.from({ length: 5 }, (_, n) => carnet.garder(`Idée ${n}`)));
    const a = await carnet.garder('à changer');
    const b = await carnet.garder('à écarter');
    await Promise.all([
      carnet.garder('pendant'),
      carnet.changer(a!.id, { etat: 'gardee' }),
      carnet.reprendre(b!.id),
      carnet.garder('encore'),
    ]);

    const surDisque = JSON.parse(await readFile(fichierDe(dir), 'utf8')) as { id: string }[];
    expect(surDisque).toHaveLength(9);
    expect(new Set(surDisque.map((i) => i.id)).size).toBe(9);
    expect(await carnet.relire()).toHaveLength(9);
  });

  it('un identifiant inconnu rejette sans rien changer, et les demandes suivantes marchent', async () => {
    const carnet = new CarnetIdees(dir);
    await carnet.garder('Rien à voir ici');
    const avant = await readFile(fichierDe(dir), 'utf8');

    await expect(carnet.changer('inconnu', { etat: 'gardee' })).rejects.toThrow(/Aucune idée/);
    await expect(carnet.reprendre('inconnu')).rejects.toThrow(/Aucune idée/);
    expect(await readFile(fichierDe(dir), 'utf8')).toBe(avant);

    expect(await carnet.garder('Après l’erreur')).not.toBeNull();
  });

  it('un disque qui refuse : la demande rejette sans rien perdre, la suivante réussit', async () => {
    const carnet = new CarnetIdees(dir);
    await carnet.garder('Avant la panne');
    const avant = await readFile(fichierDe(dir), 'utf8');

    (writeStateFile as Mock).mockRejectedValueOnce(new Error('Disque plein'));
    await expect(carnet.garder('Perdue')).rejects.toThrow('Disque plein');
    expect(await readFile(fichierDe(dir), 'utf8')).toBe(avant);

    expect(await carnet.garder('Après la panne')).not.toBeNull();
    expect(await carnet.relire()).toHaveLength(2);
  });

  it('relire ne crée ni dossier ni fichier', async () => {
    const dossier = join(dir, 'jamais-cree');
    const carnet = new CarnetIdees(dossier);
    expect(await carnet.relire()).toEqual([]);
    expect(existsSync(dossier)).toBe(false);
    expect(existsSync(fichierDe(dossier))).toBe(false);
  });

  it('un texte vide ne crée rien', async () => {
    const dossier = join(dir, 'sans-texte');
    const carnet = new CarnetIdees(dossier);
    expect(await carnet.garder('')).toBeNull();
    expect(await carnet.garder('   ')).toBeNull();
    expect(existsSync(dossier)).toBe(false);
    expect(existsSync(fichierDe(dossier))).toBe(false);
  });

  it('un fichier abîmé, ou qui n’est pas une liste, est mis de côté et la version d’avant reprise', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const carnet = new CarnetIdees(dir);
    await carnet.garder('Première');
    await carnet.garder('Deuxième'); // la version d’avant ([Première]) est en `.bak`

    await writeFile(fichierDe(dir), '{pas du json}');
    expect((await carnet.relire()).map((i) => i.texte)).toEqual(['Première']);

    const deCote = (await readdir(dir)).find((nom) => nom.startsWith('idees.json.illisible'));
    expect(deCote).toBeDefined();
    expect(await readFile(join(dir, deCote!), 'utf8')).toBe('{pas du json}');
    expect(JSON.parse(await readFile(fichierDe(dir), 'utf8'))).toHaveLength(1);

    // Un JSON valable mais pas une liste : même destin, contenu intact.
    await writeFile(fichierDe(dir), '{"pas": "une liste"}');
    expect((await carnet.relire()).map((i) => i.texte)).toEqual(['Première']);
    const mises = (await readdir(dir)).filter((nom) => nom.startsWith('idees.json.illisible'));
    expect(mises).toHaveLength(2);
    expect(
      await Promise.all(mises.map(async (nom) => await readFile(join(dir, nom), 'utf8'))),
    ).toEqual(expect.arrayContaining(['{pas du json}', '{"pas": "une liste"}']));

    // Les opérations suivantes marchent.
    await carnet.garder('Après la catastrophe');
    expect((await carnet.relire()).map((i) => i.texte).sort()).toEqual([
      'Après la catastrophe',
      'Première',
    ]);
  });

  it('relire applique les mêmes filtres que relireIdees', async () => {
    const maintenant = new Date('2026-03-01T12:00:00.000Z');
    const carnet = new CarnetIdees(dir, { maintenant: () => maintenant });
    const maison = await carnet.garder('Maison', 'maison');
    const bureau = await carnet.garder('Bureau', 'bureau');
    const sansProjet = await carnet.garder('Sans projet');

    expect((await carnet.relire({ projet: 'maison' })).map((i) => i.id)).toEqual([maison!.id]);
    expect((await carnet.relire({ projet: 'bureau' })).map((i) => i.id)).toEqual([bureau!.id]);

    await carnet.changer(sansProjet!.id, { etat: 'ecartee' });
    // Dates égales : le tri stable garde l'ordre d'origine (maison avant bureau).
    expect((await carnet.relire()).map((i) => i.id)).toEqual([maison!.id, bureau!.id]);
    expect((await carnet.relire({ etat: 'ecartee' })).map((i) => i.id)).toEqual([sansProjet!.id]);

    const reprisee = await carnet.reprendre(sansProjet!.id);
    expect(reprisee.etat).toBe('neuve');
    expect(await carnet.relire()).toHaveLength(3);
  });
});