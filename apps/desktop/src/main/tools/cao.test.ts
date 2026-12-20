import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { OUTILS_CAO, ToolManager, type PorteCao, type ReponseCao, type ToolContext } from '@jarvis/core';
import { ServiceCao, trouverPythonFreecad } from '../cao/serviceCao.js';
import { createCaoTools } from './cao.js';

const contexte: ToolContext = { requestConfirmation: async () => false };
const racine = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');

function faussePorte(repondre: (commande: Record<string, unknown>) => ReponseCao | Promise<ReponseCao>) {
  const recues: Record<string, unknown>[] = [];
  const porte: PorteCao = {
    appeler: async (commande) => {
      recues.push(commande);
      return repondre(commande);
    },
  };
  return { porte, recues };
}

describe('outils cao_* (porte simulée)', () => {
  it('un outil par entrée de la table, tous sans carte de confirmation', () => {
    const outils = createCaoTools(faussePorte(() => ({ ok: true })).porte);
    expect(outils.map((o) => o.name)).toEqual(OUTILS_CAO.map((o) => o.name));
    expect(outils.every((o) => o.risk === 'safe')).toBe(true);
    expect(outils.every((o) => o.description.length > 20)).toBe(true);
  });

  it('l’appel du modèle part au moteur comme une commande, et la réponse revient en français', async () => {
    const { porte, recues } = faussePorte((c) => (c.commande === 'creer' ? { ok: true, message: 'Pièce créée : Boîte.' } : { ok: false, raison: 'Emboîtement REFUSÉ : jeu demandé 0.1 mm, la référence PETG est 0.3 mm.' }));
    const outils = new ToolManager().registerAll(createCaoTools(porte));
    const fait = await outils.execute({ id: '1', name: 'cao_creer_piece', arguments: { gabarit: 'boite_couvercle', parametres: { longueur: 120 } } }, contexte);
    expect(fait.status).toBe('ok');
    expect(fait.content).toContain('Pièce créée');
    expect(recues[0]).toEqual({ gabarit: 'boite_couvercle', parametres: { longueur: 120 }, borner: true, commande: 'creer' });
    const refuse = await outils.execute({ id: '2', name: 'cao_ajouter_element', arguments: { type: 'attache_male' } }, contexte);
    expect(refuse.status).toBe('error');
    expect(refuse.content).toContain('REFUSÉ');
  });

  it('un appel mal écrit n’atteint jamais le moteur', async () => {
    const { porte, recues } = faussePorte(() => ({ ok: true }));
    const outils = new ToolManager().registerAll(createCaoTools(porte));
    const r = await outils.execute({ id: '1', name: 'cao_creer_piece', arguments: { gabarit: 'fusee' } }, contexte);
    expect(r.status).toBe('error');
    expect(recues).toEqual([]);
  });

  it('moteur absent ou muet : dit en clair, jamais une réussite', async () => {
    const outils = new ToolManager().registerAll(
      createCaoTools({
        appeler: async () => {
          throw new Error('FreeCAD introuvable.');
        },
      }),
    );
    const r = await outils.execute({ id: '1', name: 'cao_lire_dimensions', arguments: {} }, contexte);
    expect(r.status).toBe('error');
    expect(r.content).toContain('FreeCAD');
  });
});

const dossierMoteur = join(racine, 'cao');
const freecad = trouverPythonFreecad();

describe.skipIf(!freecad || !existsSync(join(dossierMoteur, 'jarvis_cao')))('outils cao_* avec le vrai moteur FreeCAD (sans modèle, sans carte graphique)', () => {
  const dossierPieces = mkdtempSync(join(tmpdir(), 'jarvis-cao-'));
  const service = new ServiceCao({ dossierMoteur, dossierPieces });
  const outils = new ToolManager().registerAll(createCaoTools(service));
  afterAll(async () => {
    service.arreter();
    await new Promise((r) => setTimeout(r, 2_500));
    rmSync(dossierPieces, { recursive: true, force: true });
  });

  it('« fais-moi une boîte, rajoute une patte de fixation sur le côté, fais-la plus large, annule »', async () => {
    const appeler = (name: string, args: Record<string, unknown>) => outils.execute({ id: name, name, arguments: args }, contexte);
    const creee = await appeler('cao_creer_piece', { nom: 'Boîte d’essai', gabarit: 'boite_couvercle', parametres: { longueur: 100, largeur: 60, hauteur: 30 } });
    expect(creee.status, creee.content).toBe('ok');
    expect(creee.content).toContain('100 × 60 × 30 mm');
    const patte = await appeler('cao_ajouter_element', { type: 'patte_fixation', face: 'côté', position: [0, 'bas'] });
    expect(patte.status, patte.content).toBe('ok');
    expect(patte.content).toContain('patte_fixation_1');
    const large = await appeler('cao_changer_dimension', { nom: 'largeur', delta: 10 });
    expect(large.content).toContain('× 70 × 30 mm');
    const donnees = large.data as ReponseCao;
    expect(existsSync(donnees.apercu!.glb)).toBe(true);
    expect(readFileSync(donnees.apercu!.glb).subarray(0, 4).toString('latin1')).toBe('glTF');
    expect(donnees.apercu!.ms_total!).toBeLessThan(1_000);
    const annule = await appeler('cao_annuler', {});
    expect(annule.content).toContain('× 60 × 30 mm');
    const refuse = await appeler('cao_creer_piece', { gabarit: 'attache_male_femelle', jeu: 0.1 });
    expect(refuse.status).toBe('error');
    expect(refuse.content).toContain('REFUSÉ');
    const verifiee = await appeler('cao_verifier_piece', {});
    expect(verifiee.content).toContain('bonne à imprimer');
  }, 120_000);
});
