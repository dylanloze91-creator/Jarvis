/**
 * Quand la sphère se dessine (carte 18). La carte graphique sert aux modèles et aux jeux : trente images par seconde au
 * plus, et rien du tout fenêtre cachée, pendant un jeu, ou quand on regarde ailleurs et que Jarvis ne fait rien. Pur.
 */
import { NUEE, type Moment } from './reglages';

export interface Situation {
  /** La fenêtre a le clavier : quelqu'un la regarde. */
  devant: boolean;
  /** Cachée ou réduite dans la barre des tâches. */
  cachee: boolean;
  jeu: boolean;
  /** Un panneau est posé dessus. */
  couverte: boolean;
  /** Windows demande moins d'animations. */
  sansAnimation: boolean;
  /** Arrêtée à la main (panneau « Machine »). */
  arretee: boolean;
  moment: Moment;
}

/** Images par seconde ; 0 : la dernière image reste, figée, et rien n'est calculé. */
export function cadence({ devant, cachee, jeu, couverte, sansAnimation, arretee, moment }: Situation): number {
  if (cachee || jeu || couverte || sansAnimation || arretee) return 0;
  return devant || moment !== 'attend' ? NUEE.imagesParSeconde : 0;
}

/** Pourquoi elle ne bouge pas, en une phrase pour le panneau « Machine » ; `null` : elle bouge. */
export function raisonFigee(situation: Situation): string | null {
  if (cadence(situation) > 0) return null;
  if (situation.arretee) return 'Figée : tu l’as arrêtée.';
  if (situation.jeu) return 'Figée : un jeu est ouvert.';
  if (situation.sansAnimation) return 'Figée : Windows demande moins d’animations.';
  return 'Figée : la fenêtre n’est pas devant.';
}

/** Le passage d'un moment à l'autre se fait en douceur. Rend de nouveaux poids. */
export function avancerMoments(poids: Readonly<Record<Moment, number>>, vise: Moment, secondes: number): Record<Moment, number> {
  const pas = 1 - Math.exp(-secondes * 3.4);
  const vers = (moment: Moment): number => poids[moment] + ((moment === vise ? 1 : 0) - poids[moment]) * pas;
  return { attend: vers('attend'), ecoute: vers('ecoute'), reflechit: vers('reflechit'), parle: vers('parle') };
}
