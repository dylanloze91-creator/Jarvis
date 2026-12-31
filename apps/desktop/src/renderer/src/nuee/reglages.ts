/**
 * La Nuée, ses réglages (carte 18). **Tout ce que l'on peut vouloir retoucher est ici** : couleurs, tailles et densité des
 * points, vitesse. Les couleurs de la fenêtre (texte, champ, cartes) sont en tête de `nuee.css`.
 */
export const NUEE = {
  /** Points de la sphère, des filets de poussière autour, et de la pièce au milieu. */
  points: 46_000,
  poussiere: 15_000,
  eclats: 150,
  piece: 9_000,
  /** 1 : la taille dessinée. Plus grand : des points plus gros. */
  taille: 1,
  /** Lumière autour des points les plus clairs. 0 : aucune. */
  lueur: 0.44,
  /** Du creux à la lumière, en rouge, vert, bleu ; au-dessus de 1, le point brille. */
  teintes: { nuit: [0.05, 0.2, 0.95], azur: [0.1, 0.52, 1.5], clair: [0.42, 1.15, 1.9], blanc: [1.7, 2.1, 2.5] },
  /** L'équipe qui travaille. */
  or: [1, 0.423, 0.06],
  /** Le noir de la fenêtre (`--fond` dans `nuee.css`), en 0 à 255 : la sphère s'y fond sans bord. */
  fond: [3, 4, 5],
  /** Tours sur elle-même, en radians par seconde. */
  rotation: 0.07,
  imagesParSeconde: 30,
  /** Au-delà, plus de points à l'écran sans que l'œil le voie. */
  densiteEcranMax: 1.5,
} as const;

export type Moment = 'attend' | 'ecoute' | 'reflechit' | 'parle';
export const MOMENTS: readonly Moment[] = ['attend', 'ecoute', 'reflechit', 'parle'];
