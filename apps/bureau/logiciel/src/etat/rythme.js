/**
 * Quand relire GitHub. Sans compte, il accorde 60 demandes par heure et par adresse Internet, partagées avec Jarvis (son topo,
 * ses mises à jour). Mesuré le 30 décembre 2026 : l'équipe envoie 24 fois par heure en moyenne, 43 au plus ; une lecture
 * coûte une demande, plus une toutes les cinq minutes pour les autres branches. À 90 secondes : 52 par heure au plus.
 */
const MIN = 60_000;
export const REGARDEE = 1.5 * MIN;
const RESERVE = 10; // pour les autres programmes

/** `reste`, `remise` : ce que GitHub a dit à la dernière lecture (`null` : rien dit). */
export function attente({ regardee, minutes, reste = null, remise = null, maintenant }) {
  const voulue = regardee ? Math.min(REGARDEE, minutes * MIN) : minutes * MIN;
  if (reste === null || remise === null || remise <= maintenant) return voulue;
  // Ce qui reste, étalé jusqu'à la remise à zéro.
  const permises = (reste - RESERVE) / 1.3;
  return permises < 1 ? Math.max(voulue, remise - maintenant) : Math.max(voulue, (remise - maintenant) / permises);
}
