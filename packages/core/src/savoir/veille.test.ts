/**
 * Essais de la veille de la semaine. **Sujets, pages et prix inventés pour les essais.**
 */
import { describe, expect, it } from 'vitest';
import { dernierRendezVous, detailVeille, estDemandeVeille, etatVeilleVide, lireEtatVeille, passerVeille, prixDeLaPage, requeteVeille, resumeVeille, veilleDue, type DepsVeille } from './veille.js';

/** Dimanche 29 novembre 2026, 10 h (heure du PC). */
const MAINTENANT = new Date(2026, 10, 29, 10, 0, 0);

function faussesPages(pages: Record<string, string>): DepsVeille & { requetes: string[] } {
  const requetes: string[] = [];
  return {
    requetes,
    chercher: async (requete) => {
      requetes.push(requete);
      return Object.keys(pages).filter((url) => requete.toLowerCase().includes(url.includes('imprimante') ? 'imprimante' : 'traceur'));
    },
    lire: async (url) => pages[url] ?? null,
  };
}

const PAGES = {
  'https://site-un.test/imprimante-zeta': 'Nouvelle imprimante 3D Zeta 2 (page inventée)\nL’imprimante Zeta 2 est annoncée à 349 €.\nElle sort en décembre.',
  'https://site-deux.test/imprimante-comparatif': 'Comparatif des imprimantes 3D (page inventée)\nImprimante A : 199 €\nImprimante B : 449 €',
  'https://site-trois.test/traceur-omega': 'Traceur de découpe Omega (page inventée)\nLe traceur Omega coupe le cuir fin.',
};

describe('quand la veille passe', () => {
  it('coupée par défaut', () => {
    expect(veilleDue(undefined, etatVeilleVide(), MAINTENANT)).toBe(false);
    expect(veilleDue({ enabled: false }, etatVeilleVide(), MAINTENANT)).toBe(false);
  });

  it('une fois par semaine, au jour et à l’heure réglés (lundi 9 h par défaut)', () => {
    expect(dernierRendezVous(undefined, MAINTENANT)).toEqual(new Date(2026, 10, 23, 9, 0, 0));
    expect(dernierRendezVous({ day: 0, hour: 9 }, MAINTENANT)).toEqual(new Date(2026, 10, 29, 9, 0, 0));
    expect(dernierRendezVous({ day: 0, hour: 18 }, MAINTENANT)).toEqual(new Date(2026, 10, 22, 18, 0, 0));
    const passee = { ...etatVeilleVide(), dernier: new Date(2026, 10, 23, 9, 5, 0).toISOString() };
    expect(veilleDue({ enabled: true }, etatVeilleVide(), MAINTENANT)).toBe(true);
    expect(veilleDue({ enabled: true }, passee, MAINTENANT)).toBe(false);
    expect(veilleDue({ enabled: true }, passee, new Date(2026, 10, 30, 9, 1, 0))).toBe(true);
  });
});

describe('passerVeille', () => {
  it('cherche chaque sujet, lit deux pages au plus, garde le prix avec sa source et sa date', async () => {
    const web = faussesPages(PAGES);
    const { nouveautes, etat } = await passerVeille(['imprimantes 3D', 'traceur de découpe'], etatVeilleVide(), web, MAINTENANT);
    expect(web.requetes).toEqual(['imprimantes 3D nouveauté prix 2026', 'traceur de découpe nouveauté prix 2026']);
    expect(nouveautes).toHaveLength(3);
    expect(nouveautes[0]).toMatchObject({ sujet: 'imprimantes 3D', titre: 'Nouvelle imprimante 3D Zeta 2 (page inventée)', prix: '349 €', date: MAINTENANT.toISOString() });
    // Deux prix sur la page : la règle ne choisit pas.
    expect(nouveautes[1]!.prix).toBeUndefined();
    expect(nouveautes[2]!.prix).toBeUndefined();
    expect(etat.dernier).toBe(MAINTENANT.toISOString());
    const detail = detailVeille(etat, 'UTC');
    expect(detail).toContain('Prix lu : 349 € (site-un.test, le 29 novembre)');
    expect(resumeVeille(nouveautes)).toContain('Veille de Jarvis : 3 nouveautés');
  });

  it('la semaine d’après : rien de neuf, rien d’envoyé', async () => {
    const web = faussesPages(PAGES);
    const premiere = await passerVeille(['imprimantes 3D', 'traceur de découpe'], etatVeilleVide(), web, MAINTENANT);
    const seconde = await passerVeille(['imprimantes 3D', 'traceur de découpe'], premiere.etat, web, new Date(2026, 11, 6, 10, 0, 0));
    expect(seconde.nouveautes).toEqual([]);
    expect(resumeVeille(seconde.nouveautes)).toBeNull();
    expect(detailVeille(seconde.etat)).toContain('rien de neuf');
  });

  it('5 nouveautés au plus', async () => {
    const pages: Record<string, string> = {};
    for (let i = 0; i < 12; i += 1) pages[`https://site-${i}.test/imprimante-${i}`] = `Imprimante inventée ${i}\nUne imprimante.`;
    const web: DepsVeille = { chercher: async () => Object.keys(pages), lire: async (url) => pages[url] ?? null };
    const sujets = ['imprimante a', 'imprimante b', 'imprimante c', 'imprimante d'];
    expect((await passerVeille(sujets, etatVeilleVide(), web, MAINTENANT)).nouveautes).toHaveLength(5);
  });

  it('sans sujet ou sans page : rien', async () => {
    const vide: DepsVeille = { chercher: async () => [], lire: async () => null };
    expect((await passerVeille([], etatVeilleVide(), vide, MAINTENANT)).nouveautes).toEqual([]);
    expect((await passerVeille(['imprimantes 3D'], etatVeilleVide(), vide, MAINTENANT)).nouveautes).toEqual([]);
  });
});

describe('outils de la veille', () => {
  it('écrit la requête, lit un prix seul, relit son état', () => {
    expect(requeteVeille('  presse à chaud ', MAINTENANT)).toBe('presse à chaud nouveauté prix 2026');
    expect(prixDeLaPage('Presse à chaud Exemple\nLa presse coûte 1 299 € TTC.', 'presse à chaud')).toBe('1299 €');
    expect(prixDeLaPage('Câble : 3 €', 'presse à chaud')).toBeNull();
    expect(lireEtatVeille(JSON.stringify({ dernier: 'pas une date', vues: ['a', 3], nouveautes: [{ sujet: 's' }] }))).toEqual({ ...etatVeilleVide(), vues: ['a'] });
    expect(() => lireEtatVeille('pas du json')).toThrow();
    expect(detailVeille(etatVeilleVide())).toBe('La veille n’est pas encore passée.');
  });

  it('reconnaît « montre-moi la veille »', () => {
    for (const p of ['Montre-moi la veille', 'Quoi de neuf sur mes sujets ?', 'Où en est la veille ?']) expect(estDemandeVeille(p)).toBe(true);
    for (const p of ['La veille de Noël', 'Quoi de neuf ?', 'Quel fusible pour la clim ?']) expect(estDemandeVeille(p)).toBe(false);
  });
});
