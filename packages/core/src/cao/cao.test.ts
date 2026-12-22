import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CAO_ELEMENTS, CAO_GABARITS, commandeCao, direReponseCao, estOutilCao, OUTILS_CAO, type PieceCao, type PorteCao, type ReponseCao } from './outils.js';
import { piecePourHolo, pontHoloCao } from './holodesk.js';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const lire = (...chemin: string[]) => readFileSync(join(racine, ...chemin), 'utf8');

const piece: PieceCao = {
  nom: 'Boîte',
  gabarit: 'boite_couvercle',
  libelle: 'Boîte avec couvercle emboîtable',
  matiere: 'PETG',
  dossier: 'C:/pieces/boite',
  dimensions: [{ nom: 'longueur', valeur: 80, min: 12, max: 300, unite: 'mm', libelle: 'Longueur' }],
  elements: [],
  corps: ['boite', 'couvercle'],
  taille_plateau_mm: [170, 50, 30],
  taille_piece_mm: [80, 50, 30],
  axes: [
    { axe: 'x', dimension: 'longueur', taille_mm: 80, min_mm: 12, max_mm: 300 },
    { axe: 'y', dimension: 'largeur', taille_mm: 50, min_mm: 12, max_mm: 300 },
    { axe: 'z', dimension: 'hauteur', taille_mm: 30, min_mm: 5, max_mm: 300 },
  ],
  volume_imprimante_mm: [300, 300, 300],
  version: 2,
  peut_annuler: true,
  peut_retablir: false,
};

describe('outils CAO pour le modèle', () => {
  it('même table que le moteur Python (nom de l’outil → commande)', () => {
    const python = lire('cao', 'jarvis_cao', 'outils.py');
    const cotePython = new Map([...python.matchAll(/"(cao_[a-z_]+)":\s*\("([a-z_]+)",\s*\{([^}]*)\}\)/g)].map((m) => [m[1]!, { commande: m[2]!, fixes: m[3]!.trim() }]));
    expect([...cotePython.keys()].sort()).toEqual(OUTILS_CAO.map((o) => o.name).sort());
    for (const o of OUTILS_CAO) {
      expect(cotePython.get(o.name)!.commande).toBe(o.commande);
      expect(cotePython.get(o.name)!.fixes !== '').toBe('fixes' in o && Object.keys(o.fixes ?? {}).length > 0);
    }
  });

  it('mêmes pièces de base et mêmes éléments que le moteur', () => {
    const pieces = lire('cao', 'jarvis_cao', 'pieces.py');
    const elements = lire('cao', 'jarvis_cao', 'elements.py');
    expect([...pieces.matchAll(/^\s+Gabarit\("([a-z_]+)"/gm)].map((m) => m[1]).sort()).toEqual([...CAO_GABARITS].sort());
    expect([...elements.matchAll(/^\s+Element\("([a-z_]+)"/gm)].map((m) => m[1]).sort()).toEqual([...CAO_ELEMENTS].sort());
  });

  it('les dix demandes simulées respectent le format des outils', () => {
    const demandes = (JSON.parse(lire('cao', 'tests', 'demandes_dylan.json')) as { demandes: { id: string; appels: { outil: string; arguments: unknown }[] }[] }).demandes;
    expect(demandes.length).toBeGreaterThanOrEqual(10);
    for (const d of demandes) {
      for (const appel of d.appels) {
        const o = OUTILS_CAO.find((x) => x.name === appel.outil);
        expect(o, `${d.id} : outil ${appel.outil}`).toBeDefined();
        const lu = o!.schema.safeParse(appel.arguments);
        expect(lu.success, `${d.id} : ${appel.outil} ${lu.success ? '' : JSON.stringify(lu.error.issues)}`).toBe(true);
      }
    }
  });

  it('refuse un appel mal écrit', () => {
    const creer = OUTILS_CAO.find((o) => o.name === 'cao_creer_piece')!;
    expect(creer.schema.safeParse({ gabarit: 'fusee' }).success).toBe(false);
    expect(creer.schema.safeParse({ gabarit: 'bloc', parametres: { longueur: 'grand' } }).success).toBe(false);
    const changer = OUTILS_CAO.find((o) => o.name === 'cao_changer_dimension')!;
    expect(changer.schema.safeParse({ nom: 'largeur', delta: 10 }).success).toBe(true);
    expect(changer.schema.safeParse({ nom: 'largeur' }).success).toBe(false);
    expect(changer.schema.safeParse({ nom: 'largeur', valeur: 1, delta: 1 }).success).toBe(false);
    const ajouter = OUTILS_CAO.find((o) => o.name === 'cao_ajouter_element')!;
    expect(ajouter.schema.safeParse({ type: 'patte_fixation', face: 'côté', position: [0, 'bas'] }).success).toBe(true);
    expect(ajouter.schema.safeParse({ type: 'aileron' }).success).toBe(false);
  });

  it('traduit un appel en commande du moteur', () => {
    expect(commandeCao('cao_creer_piece', { gabarit: 'bloc' })).toEqual({ gabarit: 'bloc', borner: true, commande: 'creer' });
    expect(commandeCao('cao_finaliser_piece', {})).toEqual({ commande: 'valider' });
    expect(() => commandeCao('rover_move', {})).toThrow();
    expect(estOutilCao('cao_annuler')).toBe(true);
    expect(estOutilCao('spotify_play')).toBe(false);
  });

  it('dit au modèle ce qui lui sert pour la suite', () => {
    const ajoute = direReponseCao('cao_ajouter_element', {
      ok: true,
      message: 'Patte de fixation ajouté(e) sur la face « droite ».',
      id: 'patte_fixation_1',
      piece: { ...piece, elements: [{ id: 'patte_fixation_1', type: 'patte_fixation', libelle: 'Patte de fixation', face: 'droite', position: [0, 'bas'], orientation: 0, dimensions: [], accroches: {} }] },
    });
    expect(ajoute).toContain('patte_fixation_1');
    expect(ajoute).toContain('80 × 50 × 30 mm');
    expect(direReponseCao('cao_creer_piece', { ok: true, message: 'Pièce créée.', piece })).toContain('longueur = 80 (12 à 300)');
    expect(direReponseCao('cao_creer_piece', { ok: false, raison: 'Emboîtement REFUSÉ : jeu demandé 0.1 mm.' })).toBe('Emboîtement REFUSÉ : jeu demandé 0.1 mm.');
  });
});

describe('branchement du Holo desk', () => {
  it('donne à la fenêtre ce qu’elle attend : taille, limites par côté, volume, annuler', () => {
    const p = piecePourHolo(piece, 'C:/pieces/boite/apercu.glb');
    expect(p.tailleMm).toEqual([80, 50, 30]);
    expect(p.minimum).toEqual([12, 12, 5]);
    expect(p.maximum).toEqual([300, 300, 300]);
    expect(p.volume).toEqual([300, 300, 300]);
    expect(p.peutAnnuler).toBe(true);
    expect(p.glb).toBe('C:/pieces/boite/apercu.glb');
  });

  it('chaque geste devient une commande de la porte d’entrée, et aucun n’imprime', async () => {
    const recues: Record<string, unknown>[] = [];
    const porte: PorteCao = {
      appeler: async (commande) => {
        recues.push(commande);
        const r: ReponseCao = commande.commande === 'retirer_element' ? { ok: false, raison: 'Élément inconnu : « x ».' } : { ok: true, message: 'fait', piece, apercu: { glb: 'a.glb', triangles: 1, octets: 1, ms: 1 }, id: 'patte_fixation_1' };
        return r;
      },
    };
    const pont = pontHoloCao(porte);
    expect((await pont.piece())?.nom).toBe('Boîte');
    expect((await pont.redessiner([100, 50, 30])).ok).toBe(true);
    expect((await pont.etirer('largeur', 10)).ok).toBe(true);
    expect((await pont.poser('patte_fixation', 'droite', [0, -10])).id).toBe('patte_fixation_1');
    expect((await pont.deplacer('patte_fixation_1', { position: [5, -10] })).ok).toBe(true);
    expect(await pont.retirer('x')).toEqual({ ok: false, raison: 'Élément inconnu : « x ».' });
    expect((await pont.annuler()).ok).toBe(true);
    expect((await pont.retablir()).ok).toBe(true);
    expect(recues.map((c) => c.commande)).toEqual(['apercu', 'changer_taille', 'changer_dimension', 'ajouter_element', 'deplacer_element', 'retirer_element', 'annuler', 'retablir']);
    expect(recues[1]).toEqual({ commande: 'changer_taille', taille_mm: [100, 50, 30] });
    expect(recues[2]).toEqual({ commande: 'changer_dimension', nom: 'largeur', delta: 10 });
    expect(Object.keys(pont)).not.toContain('valider');
    expect(recues.some((c) => c.commande === 'valider')).toBe(false);
  });
});
