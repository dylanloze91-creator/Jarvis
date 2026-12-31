/**
 * Où se trouve chaque chose dans la Nuée (carte 18) : en bas à portée de main, ou dans « Tout ». Aucune fonction des
 * fenêtres d'avant n'est perdue ; `outils.test.ts` compte celles qui avaient un bouton. Pur.
 */
import { Cable, Car, Clock3, Code2, Gauge, Hand, History, ImagePlus, LayoutGrid, Plus, ScrollText, Settings as SettingsIcon, Workflow, type LucideIcon } from 'lucide-react';
import type { View } from '@/dashboard/useAccueil';

/** Une vue de Jarvis, ou un panneau propre à la Nuée. */
export type Volet = Exclude<View, 'chat'> | 'machine' | 'tout';

export interface Outil {
  id: Volet | 'nouvelle' | 'holo' | 'automatisation';
  nom: string;
  detail: string;
  icone: LucideIcon;
  /** Rangé en bas de la grande fenêtre ; sinon dans « Tout ». */
  enBas: boolean;
  bientot?: true;
}

export interface Presents {
  developpeur: boolean;
  images: boolean;
  holo: boolean;
}

export function outils({ developpeur, images, holo }: Presents): Outil[] {
  return [
    { id: 'quotidien', nom: 'Aujourd’hui', detail: 'Listes, rappels, notes', icone: Clock3, enBas: true },
    ...(developpeur ? [{ id: 'developer', nom: 'Code', detail: 'Projets et missions', icone: Code2, enBas: true } as const] : []),
    ...(images ? [{ id: 'imager', nom: 'Images', detail: 'Imager direct', icone: ImagePlus, enBas: true } as const] : []),
    { id: 'machine', nom: 'Machine', detail: 'PC, modèle et micro', icone: Gauge, enBas: true },
    { id: 'settings', nom: 'Réglages', detail: 'Tout ce qui se règle', icone: SettingsIcon, enBas: true },
    { id: 'tout', nom: 'Tout', detail: 'Le reste, et des demandes prêtes', icone: LayoutGrid, enBas: true },
    { id: 'nouvelle', nom: 'Nouvelle discussion', detail: 'Repartir de zéro', icone: Plus, enBas: false },
    { id: 'history', nom: 'Historique', detail: 'Les discussions d’avant', icone: History, enBas: false },
    { id: 'bandeau', nom: 'Aperçu d’un bandeau', detail: 'Sur la photo d’une voiture', icone: Car, enBas: false },
    ...(holo ? [{ id: 'holo', nom: 'Holo desk', detail: 'S’ouvre dans sa fenêtre', icone: Hand, enBas: false } as const] : []),
    { id: 'audit', nom: 'Journal', detail: 'Ce que Jarvis a fait', icone: ScrollText, enBas: false },
    { id: 'setup-guide', nom: 'Comment tout brancher', detail: 'Le guide, pas à pas', icone: Cable, enBas: false },
    { id: 'automatisation', nom: 'Automatisation', detail: 'Bientôt', icone: Workflow, enBas: false, bientot: true },
  ];
}

export const TITRES: Record<Volet, string> = {
  quotidien: 'Aujourd’hui',
  developer: 'Développeur',
  imager: 'Imager direct',
  machine: 'Machine',
  settings: 'Réglages',
  tout: 'Tout',
  history: 'Historique',
  bandeau: 'Aperçu d’un bandeau',
  audit: 'Journal',
  'setup-guide': 'Comment tout brancher',
};
