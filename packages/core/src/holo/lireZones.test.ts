import { describe, expect, it } from 'vitest';
import { ecrireStlBinaire, lireStl, maillageBoiteCreuse } from '../atelier/stl.js';
import { lireZonesDites } from './lireZones.js';
import { paroisInterieures } from './parois.js';
import { facesASupport } from './supports.js';
import { HOLO_ANGLE_SUPPORT, HOLO_SANS_SUPPORT, HOLO_SENS_IMPORTE, HOLO_ZONES_IMPORTE, HOLO_ZONES_IMPOSSIBLES, demandeCouleurs, noteZones, teintesParTriangle, type TeinteHolo } from './teintes.js';

const BLEU: TeinteHolo = [0, 0, 1];
const zones = (phrase: string) => {
  const lu = lireZonesDites(phrase);
  return Array.isArray(lu) ? lu.map(({ zone, couleur }) => `${zone} ${couleur}`).join(', ') : lu;
};

describe('les phrases de couleurs du Holo desk (tâche 08c)', () => {
  it.each([
    ['Mets toutes les parois intérieures en jaune, les parois extérieures en rouge, et tous les endroits où il faudra un support en bleu', 'interieur jaune, exterieur rouge, support bleu'],
    ['mets l’intérieur en jaune', 'interieur jaune'],
    ['Jarvis, colorie l’extérieur en vert s’il te plaît', 'exterieur vert'],
    ['tu peux mettre les supports en orange ?', 'support orange'],
    ['l’intérieur en rose et l’extérieur en gris', 'interieur rose, exterieur gris'],
    ['je voudrais l’intérieur et l’extérieur en blanc', 'interieur blanc, exterieur blanc'],
    ['peins le dehors en noir', 'exterieur noir'],
    ['enlève les couleurs', 'enlever'],
    ['retire toutes les couleurs, merci', 'enlever'],
    ['efface les couleurs', 'enlever'],
    ['remets sans couleur', 'enlever'],
    ['mets les parois intérieures en jaune, extérieures en rouge, supports en bleu', 'interieur jaune, exterieur rouge, support bleu'],
    ['mets les parois intérieures et extérieures en rouge', 'interieur rouge, exterieur rouge'],
    ['mets les surplombs en orange et l’extérieur en gris', 'support orange, exterieur gris'],
    ['tu pourrais me mettre l’intérieur en jaune ?', 'interieur jaune'],
    ['mets l’intérieur de la boîte en jaune', 'interieur jaune'],
    ['mets les murs extérieurs en vert', 'exterieur vert'],
    ['mets en bleu les endroits où il faut des supports', 'support bleu'],
    ['mets en bleu l’intérieur et en rouge l’extérieur', 'interieur bleu, exterieur rouge'],
    ['mets du jaune à l’intérieur', 'interieur jaune'],
    ['l’intérieur en bleu, puis l’intérieur en vert', 'interieur vert'],
  ])('« %s »', (phrase, attendu) => expect(zones(phrase)).toBe(attendu));

  it.each(['en jaune', 'mets la pièce en rouge', 'mets les parois en bleu', 'enlève le jaune', 'mets la couleur', 'mets l’intérieur en turquoise', 'mets l’intérieur en jaune et l’extérieur', 'enlève la couleur de l’intérieur', 'enlève les couleurs et mets l’intérieur en jaune', 'montre-moi où il faudra des supports'])('« %s » : il manque une zone ou une couleur, il demande', (phrase) => expect(lireZonesDites(phrase)).toBe('incomplet'));

  it.each([
    'l’intérieur de ma voiture est noir',
    'mets la lumière en rouge à l’intérieur de la maison',
    'mets la lumière du salon en bleu',
    'dessine un chat jaune',
    'génère une image de l’intérieur d’une maison en bleu',
    'peins un coucher de soleil orange',
    'mets du Pink Floyd',
    'fais un trou de 8 à l’intérieur',
    'fais l’intérieur plus grand de 5 mm',
    'fais-la moins haute',
    'enlève l’extérieur',
    'enlève les supports',
    'il faudra un support ?',
    'est-ce qu’il faut des supports',
    'imprime-la en noir',
    'tu préfères le dedans en jaune ou en rouge pour le salon ?',
    'mets un rebord',
    'fais une boîte rouge',
    'fais-moi une boîte avec un support en blanc',
    'fais-moi un support noir',
    'mets un support à l’extérieur en noir',
    'l’intérieur est jaune ?',
    'annule',
    'merci',
    '',
  ])('« %s » suit son chemin', (phrase) => expect(lireZonesDites(phrase)).toBeNull());
});

describe('les endroits à soutenir, dits et montrés (tâche 08c)', () => {
  const boite = lireStl(ecrireStlBinaire(maillageBoiteCreuse(60, 40, 30, 2, 2)));
  /** La même boîte, retournée : son fond devient un plafond de 56 sur 36, à 28 mm de haut. */
  const retournee = (() => {
    const p = boite.positions.slice();
    for (let t = 0; t < p.length; t += 9) {
      const coins = [0, 6, 3].map((s) => [boite.positions[t + s]!, boite.positions[t + s + 1]!, -boite.positions[t + s + 2]!]);
      p.set(coins.flat(), t);
    }
    return p;
  })();

  it('une boîte ouverte vers le haut : rien à soutenir ; retournée : son plafond, et lui seul', () => {
    expect(facesASupport(boite.positions).some(Boolean)).toBe(false);
    const faces = facesASupport(retournee);
    let aire = 0;
    faces.forEach((oui, t) => {
      if (!oui) return;
      const [ax, ay, , bx, by, , cx, cy] = retournee.slice(t * 9, t * 9 + 9) as unknown as number[];
      aire += Math.abs((bx! - ax!) * (cy! - ay!) - (cx! - ax!) * (by! - ay!)) / 2;
    });
    expect(aire).toBeCloseTo(56 * 36, 0);
    const teintes = teintesParTriangle(faces.length, { supports: BLEU }, { interieur: null, supports: faces })!;
    expect(teintes.filter(Boolean)).toHaveLength(faces.filter(Boolean).length);
  });

  it('l’angle retenu est dit, seulement quand les supports sont demandés', () => {
    expect(HOLO_ANGLE_SUPPORT).toContain('45°');
    expect(demandeCouleurs([{ zone: 'support', couleur: 'bleu' }])!.texte).toContain(HOLO_ANGLE_SUPPORT);
    expect(demandeCouleurs([{ zone: 'interieur', couleur: 'bleu' }])!.texte).not.toContain('45°');
  });

  it('la fenêtre dit ce qui est deviné, impossible ou absent', () => {
    const interieur = paroisInterieures(boite)!;
    const rien = facesASupport(boite.positions);
    const oui = facesASupport(retournee);
    expect(noteZones({ supports: BLEU }, { interieur, supports: rien }, false)).toEqual({ texte: HOLO_SANS_SUPPORT, erreur: false });
    expect(noteZones({ supports: BLEU }, { interieur: null, supports: oui }, false)).toBeNull();
    expect(noteZones({ supports: BLEU }, { interieur, supports: oui }, true)).toEqual({ texte: HOLO_SENS_IMPORTE, erreur: false });
    expect(noteZones({ interieur: BLEU }, { interieur, supports: oui }, true)).toEqual({ texte: HOLO_ZONES_IMPORTE, erreur: false });
    expect(noteZones({ interieur: BLEU }, { interieur, supports: oui }, false)).toBeNull();
    expect(noteZones({ interieur: BLEU, supports: BLEU }, { interieur: null, supports: oui }, false)).toEqual({ texte: HOLO_ZONES_IMPOSSIBLES, erreur: true });
  });
});
