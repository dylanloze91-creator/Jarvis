/**
 * Essais de la fiche « mon monde ». **Fiches inventées pour les essais** : aucun véhicule, aucune
 * machine ni aucun projet de l'utilisateur. Les plaques et numéros d'exemple sont fabriqués.
 */
import { describe, expect, it } from 'vitest';
import {
  champInterdit,
  choisirDansReponse,
  choisirElement,
  compterFiche,
  controlerFiche,
  elementParId,
  elementsDeLaFiche,
  ficheVide,
  lireFicheMonde,
  texteInterdit,
  type FicheMonde,
} from './monde.js';

function fiche(extra: Partial<FicheMonde> = {}): FicheMonde {
  const r = controlerFiche({
    vehicules: [{ marque: 'Renault', modele: 'Clio IV', annee: 2016, motorisation: '1.5 dCi', note: 'achetée d’occasion' }],
    machines: [
      { nom: 'Imprimante Exemple X1', genre: 'imprimante-3d' },
      { nom: 'Traceur Exemple T2', genre: 'traceur' },
    ],
    materiel: [{ nom: 'ESP32-S3' }],
    projets: [{ nom: 'Station météo' }],
    metier: 'Artisan',
    sujets: ['imprimantes 3D'],
    ...extra,
  });
  if (!r.ok) throw new Error(r.raisons.join(' '));
  return r.fiche;
}

describe('controlerFiche', () => {
  it('garde les rubriques, donne un identifiant à chaque élément', () => {
    const f = fiche();
    expect(f.vehicules[0]).toMatchObject({ id: 'renault-clio-iv', marque: 'Renault', modele: 'Clio IV', annee: 2016, motorisation: '1.5 dCi' });
    expect(f.machines.map((m) => m.genre)).toEqual(['imprimante-3d', 'traceur']);
    expect(f.metier).toBe('Artisan');
    expect(compterFiche(f)).toBe(7);
  });

  it('une fiche vide est valable', () => {
    expect(controlerFiche({})).toEqual({ ok: true, fiche: ficheVide() });
    expect(compterFiche(ficheVide())).toBe(0);
  });

  it('refuse les champs interdits : plaque, VIN, numéro de série', () => {
    for (const champ of ['plaque', 'immatriculation', 'vin', 'numeroDeSerie', 'numéro de série', 'serial', 'chassis']) {
      const r = controlerFiche({ vehicules: [{ marque: 'Exemple', modele: 'Auto', [champ]: 'x' }] });
      expect(r.ok, champ).toBe(false);
      expect(champInterdit(champ), champ).toBe(true);
    }
    expect(champInterdit('marque')).toBe(false);
    expect(champInterdit('note')).toBe(false);
  });

  it('refuse une plaque, un VIN ou un numéro de série glissé dans un texte', () => {
    const refuses = [
      { vehicules: [{ marque: 'Exemple', modele: 'Auto', note: 'plaque AB-123-CD' }] },
      { vehicules: [{ marque: 'Exemple', modele: 'Auto', note: 'ZZ-999-ZZ' }] },
      { vehicules: [{ marque: 'Exemple', modele: 'Auto', note: '1234 AB 75' }] },
      { vehicules: [{ marque: 'Exemple', modele: 'Auto', note: 'VF1AAAAA0A0000000' }] },
      { machines: [{ nom: 'Machine', note: 'numéro de série 12345' }] },
      { materiel: [{ nom: 'Carte', note: 'S/N A1B2C3' }] },
      { sujets: ['immatriculation de la voiture'] },
    ];
    for (const data of refuses) {
      const r = controlerFiche(data);
      expect(r.ok, JSON.stringify(data)).toBe(false);
      // La raison ne recopie jamais ce qui a été refusé.
      if (!r.ok) expect(r.raisons.join(' ')).not.toMatch(/AB-123-CD|VF1AAAAA|12345|A1B2C3/);
    }
  });

  it('ne prend pas pour une plaque ce qui n’en est pas une', () => {
    for (const note of ['roues de 120 mm', 'moteur 2016 TDI 90', 'NEMA 17, 200 pas', 'buse de 0,4 mm, PLA à 210 °C', 'ESP32-S3-DevKitC-1']) {
      expect(texteInterdit(note), note).toBeNull();
    }
  });

  it('ignore les champs inconnus et borne les textes', () => {
    const r = controlerFiche({ vehicules: [{ marque: 'Exemple', modele: 'Auto', couleur: 'rouge', note: 'x'.repeat(2000) }] });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.fiche.vehicules[0]).not.toHaveProperty('couleur');
      expect(r.fiche.vehicules[0]!.note!.length).toBe(400);
    }
  });

  it('lireFicheMonde lève une erreur sur une fiche refusée ou illisible', () => {
    expect(() => lireFicheMonde('{"vehicules":[{"marque":"Exemple","modele":"Auto","vin":"x"}]}')).toThrow();
    expect(() => lireFicheMonde('pas du json')).toThrow();
    expect(lireFicheMonde(JSON.stringify(fiche())).vehicules).toHaveLength(1);
  });
});

describe('choisirElement', () => {
  it('« ma voiture » : le seul véhicule de la fiche', () => {
    const r = choisirElement('Quel fusible pour la clim de ma voiture ?', fiche());
    expect(r).toMatchObject({ kind: 'element', element: { rubrique: 'vehicules', nom: 'Clio IV', contexte: 'Renault Clio IV 2016 1.5 dCi' } });
  });

  it('le contexte ne porte jamais la note libre', () => {
    expect(elementsDeLaFiche(fiche()).some((e) => e.contexte.includes('occasion'))).toBe(false);
  });

  it('« la clio » : le véhicule nommé', () => {
    const deux = fiche({ vehicules: [{ id: 'a', marque: 'Renault', modele: 'Clio IV' }, { id: 'b', marque: 'Volkswagen', modele: 'Golf 7' }] });
    expect(choisirElement('Quel fusible pour la clim de la clio ?', deux)).toMatchObject({ kind: 'element', element: { id: 'a' } });
    expect(choisirElement('Et sur la Golf, quel relais ?', deux)).toMatchObject({ kind: 'element', element: { id: 'b' } });
    expect(choisirElement('Quel fusible sur la Volkswagen ?', deux)).toMatchObject({ kind: 'element', element: { id: 'b' } });
  });

  it('deux véhicules sans précision : une seule question', () => {
    const deux = fiche({ vehicules: [{ marque: 'Renault', modele: 'Clio IV' }, { marque: 'Volkswagen', modele: 'Golf 7' }] });
    const r = choisirElement('Quel fusible pour la clim de ma voiture ?', deux);
    expect(r.kind).toBe('question');
    if (r.kind === 'question') {
      expect(r.texte).toBe('La Clio IV ou la Golf 7 ?');
      expect(r.choix).toHaveLength(2);
    }
    // Une question de voiture sans « ma voiture » pose la même question.
    expect(choisirElement('Quel fusible pour la clim ?', deux, { domaineVoiture: true }).kind).toBe('question');
  });

  it('une autre marque nommée : la question est cherchée telle quelle', () => {
    expect(choisirElement('Quel fusible pour la clim sur une Peugeot 208 ?', fiche(), { domaineVoiture: true })).toEqual({ kind: 'aucun' });
  });

  it('« mon imprimante », « mon traceur », le nom d’un projet', () => {
    expect(choisirElement('Quelle buse pour mon imprimante ?', fiche())).toMatchObject({ kind: 'element', element: { nom: 'Imprimante Exemple X1' } });
    expect(choisirElement('Quelle lame pour mon traceur ?', fiche())).toMatchObject({ kind: 'element', element: { nom: 'Traceur Exemple T2' } });
    expect(choisirElement('Quel capteur pour la station météo ?', fiche())).toMatchObject({ kind: 'element', element: { rubrique: 'projets' } });
  });

  it('rien dans la fiche, ou rien de nommé : aucun', () => {
    expect(choisirElement('Quel fusible pour la clim de ma voiture ?', ficheVide())).toEqual({ kind: 'aucun' });
    expect(choisirElement('À quoi sert une résistance de pull-up ?', fiche())).toEqual({ kind: 'aucun' });
  });
});

describe('choisirDansReponse', () => {
  const deux = fiche({ vehicules: [{ id: 'a', marque: 'Renault', modele: 'Clio IV' }, { id: 'b', marque: 'Volkswagen', modele: 'Golf 7' }] });
  const choix = elementsDeLaFiche(deux).filter((e) => e.rubrique === 'vehicules');

  it('lit « la Clio », « la Golf », « la deuxième »', () => {
    expect(choisirDansReponse('La Clio', choix)?.id).toBe('a');
    expect(choisirDansReponse('la golf', choix)?.id).toBe('b');
    expect(choisirDansReponse('la deuxième', choix)?.id).toBe('b');
    expect(choisirDansReponse('la Volkswagen', choix)?.id).toBe('b');
  });

  it('une réponse qui n’en nomme aucun, ou les deux : rien', () => {
    expect(choisirDansReponse('je ne sais pas', choix)).toBeNull();
    expect(choisirDansReponse('la Clio ou la Golf', choix)).toBeNull();
  });

  it('elementParId retrouve un élément', () => {
    expect(elementParId(deux, 'b')?.contexte).toBe('Volkswagen Golf 7');
    expect(elementParId(deux, 'inconnu')).toBeNull();
  });
});
