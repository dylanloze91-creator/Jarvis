import { describe, expect, it } from 'vitest';
import { masquerLieu } from './lieu.mjs';

// Un lieu inventé, au format du service météo (« Ville, Région, Pays »).
const LIEU = { label: 'Trifouillis, Région Imaginaire, France', latitude: 12.34567, longitude: -1.23456 };

describe('le lieu du domicile ne sort jamais dans les résultats du banc', () => {
  it('retire le nom, la ville seule, la région et les coordonnées des arguments d’outil et des réponses', () => {
    const passages = [
      {
        demandes: [
          {
            id: 'flou-06',
            texte: 'il fait quel temps',
            calls: [
              {
                name: 'web_search_current',
                arguments: {
                  query: 'météo Trifouillis, Région Imaginaire, France',
                  city: 'Trifouillis, Région Imaginaire, France',
                  homeCoordinates: { label: 'Trifouillis, Région Imaginaire, France', latitude: 12.34567, longitude: -1.23456 },
                },
              },
            ],
            reply: 'À trifouillis (Région Imaginaire), il fait 12 degrés. Coordonnées 12.34567 et -1,23456.',
            totalMs: 1234,
          },
        ],
      },
    ];
    const propre = masquerLieu(passages, LIEU);
    const texte = JSON.stringify(propre);
    expect(texte).not.toMatch(/trifouillis/i);
    expect(texte).not.toMatch(/imaginaire/i);
    expect(texte).not.toContain('12.34567');
    expect(texte).not.toContain('1.23456');
    expect(texte).not.toContain('1,23456');
    const demande = propre[0].demandes[0];
    expect(demande.calls[0].arguments.city).toBe('Domicile');
    expect(demande.calls[0].arguments.homeCoordinates).toEqual({ label: 'Domicile', latitude: 0, longitude: 0 });
    expect(demande.reply).toContain('À Domicile');
    // Le reste ne bouge pas, et l'original n'est pas modifié.
    expect(demande.totalMs).toBe(1234);
    expect(demande.texte).toBe('il fait quel temps');
    expect(passages[0].demandes[0].calls[0].arguments.city).toContain('Trifouillis');
  });

  it('ne touche ni au pays, ni à un mot qui contient le nom, ni à un nombre voisin', () => {
    const propre = masquerLieu({ reply: 'En France, les Trifouillisiens. 12.3456 n’est pas la latitude.', n: 12.3456 }, LIEU);
    expect(propre.reply).toBe('En France, les Trifouillisiens. 12.3456 n’est pas la latitude.');
    expect(propre.n).toBe(12.3456);
  });

  it('sans lieu réglé, ou avec des coordonnées entières, rien ne change à tort', () => {
    const valeur = { reply: 'Il fait beau.', n: 2 };
    expect(masquerLieu(valeur, null)).toBe(valeur);
    expect(masquerLieu(valeur, undefined)).toBe(valeur);
    expect(masquerLieu({ n: 2, reply: 'à Ici' }, { label: 'Ici', latitude: 2, longitude: 3 })).toEqual({ n: 2, reply: 'à Domicile' });
  });
});
