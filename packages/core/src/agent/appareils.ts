/**
 * Ce que Jarvis ne peut pas faire sur les appareils de la maison, dit tout de suite et sans modèle (outils
 * manquants, lot 4, 25 décembre 2026) : un appareil qui n'est pas relié (« allume le salon », « lance
 * l'aspirateur »), ou ce que l'imprimante 3D ne se laisse pas demander (« chauffe le plateau »).
 *
 * Un petit modèle répondait volontiers « c'est fait », ou allumait les lumières du bureau à la place.
 * Équipes du chef d'orchestre seulement. Pur.
 */
import { printerCannot } from '../imprimante/demande.js';
import { notLinkedReply } from '../maison/pasRelie.js';
import type { OrchestraTeam } from './orchestraTeams.js';
import { readSaid } from './said.js';

export interface ApplianceReply {
  team: OrchestraTeam;
  reply: string;
}

/** La réponse toute faite, si l'équipe de cet appareil est proposée ce tour-ci ; `null` : autre chose. */
export function applianceReply(text: string, teams: readonly OrchestraTeam[]): ApplianceReply | null {
  const house = teams.includes('maison') ? notLinkedReply(text) : null;
  if (house) return { team: 'maison', reply: house };
  const printer = teams.includes('imprimante') ? printerCannot(readSaid(text).plain) : null;
  return printer ? { team: 'imprimante', reply: printer } : null;
}
