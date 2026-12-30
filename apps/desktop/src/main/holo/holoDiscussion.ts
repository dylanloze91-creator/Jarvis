/**
 * Holo desk — le lien avec la discussion, sans toucher à la session ni à l'atelier.
 *
 * Il enveloppe la réponse de l'atelier (la dépendance `atelier` de la session) :
 *  - « ouvre le Holo desk », « ferme le Holo desk », et, Holo desk ouvert, « annule » et
 *    « remets la pièce en place » sont lus par règles, avant l'atelier et avant tout modèle ;
 *  - une version ajoutée par le Holo desk est montrée à l'atelier comme sa dernière pièce : « imprime-la »
 *    vise bien la pièce redessinée, par le chemin habituel (voix ou bouton, puis la carte).
 * Aucun chemin d'ici ne lance une impression.
 */
import {
  HOLO_COUPE,
  HOLO_ENCEINTE,
  HOLO_FERME,
  HOLO_OUVERT,
  HOLO_PAS_OUVERT,
  demandeCouleurs,
  dernierAtelier,
  lireDegager,
  lirePartieNommee,
  HOLO_QUELLE_PARTIE,
  HOLO_QUELLES_ZONES,
  lireOrdreHolo,
  type AtelierEtat,
  type ChatMessage,
  type CouleursDites,
  type DemandeCouleurs,
} from '@jarvis/core';
import type { EtatPiece, ReponseHolo } from './holoService.js';

export interface EntreeAtelier {
  text: string;
  messages: readonly ChatMessage[];
  place: 'fenetre' | 'telephone' | 'enceinte';
  confirm: (summary: string) => Promise<boolean>;
  progress: (message: string) => void;
}
export type ReponseAtelier = { texte: string; etat?: AtelierEtat } | null;
export type Atelier = (input: EntreeAtelier) => Promise<ReponseAtelier>;

/** `pourHolo` : la phrase colorie la pièce du Holo desk ouvert ; la session la donne ici avant Imager et les plans. */
export type AtelierHolo = Atelier & { pourHolo(texte: string, place: EntreeAtelier['place']): boolean };

export interface HoloPourDiscussion {
  /** Activé dans les réglages (l'édition est déjà vérifiée par l'appelant). */
  actif(): boolean;
  ouvert(): boolean;
  /** Ouvre la fenêtre avec la pièce de la discussion (`null` : la pièce déjà là, ou la boîte d'essai). */
  ouvrir(etat: EtatPiece | null): void;
  fermer(): void;
  annuler(): Promise<ReponseHolo>;
  remettre(): void;
  /** Enlève la partie allumée du doigt ; `mot` : ce que la phrase nomme (« ce trou »). */
  degager(mot: string | null): Promise<ReponseHolo>;
  /** Une partie de la pièce est allumée en ce moment. */
  partieAllumee(): boolean;
  /** Combien de parties de la pièce portent ce nom. */
  combienDe(mot: string): number;
  /** Colorie des zones de la pièce à l'écran ; `null` : enlève les couleurs. */
  colorier(demande: DemandeCouleurs): void;
  /** La pièce telle que le Holo desk l'a laissée : celle de ce dossier, ou (`null`) celle de la fenêtre. */
  etatModifie(dossier: string | null): EtatPiece | null;
  /** Fenêtre ouverte, ou fermée depuis peu : « imprime-la » peut viser sa pièce sans la nommer. */
  recent(): boolean;
  discussionAJour(etat: AtelierEtat | undefined): void;
}

/** Montre à l'atelier la pièce telle que le Holo desk l'a laissée (même dossier, version plus récente ou choisie). */
export function avecPieceHolo(messages: readonly ChatMessage[], holo: EtatPiece | null): readonly ChatMessage[] {
  if (!holo) return messages;
  const vu = dernierAtelier(messages);
  // Une autre pièce est à l'écran de la discussion : celle du Holo desk ne la remplace pas.
  if (vu && vu.etape === 'piece' && vu.dossier !== holo.dossier) return messages;
  if (vu && vu.etape !== 'piece') return messages;
  const note = { id: 'holo-desk', role: 'assistant', content: '', atelier: holo } as unknown as ChatMessage;
  return [...messages, note];
}

/** `lireCouleurs` : la lecture des phrases de couleurs (`holo/lireZones.ts`, carte 08c) ; absente, rien n'est lu. */
export function creerHoloDiscussion(holo: HoloPourDiscussion, atelier: Atelier, lireCouleurs: (phrase: string) => CouleursDites | 'incomplet' = () => null): AtelierHolo {
  const ecoute = (place: EntreeAtelier['place']): boolean => place === 'fenetre' && holo.actif() && holo.ouvert();
  const repondre: Atelier = async (input) => {
    const ordre = lireOrdreHolo(input.text);
    if (ordre === 'ouvrir' || ordre === 'fermer') {
      // Fermer coupe la caméra : toujours possible, d'où que ça vienne et même réglage coupé.
      if (ordre === 'fermer' && holo.ouvert()) {
        holo.fermer();
        return { texte: HOLO_FERME };
      }
      if (!holo.actif()) return { texte: HOLO_COUPE };
      if (ordre === 'fermer') return { texte: HOLO_PAS_OUVERT };
      // La fenêtre s'ouvre sur l'écran du PC : jamais depuis une enceinte ou le téléphone.
      if (input.place !== 'fenetre') return { texte: HOLO_ENCEINTE };
      const vu = dernierAtelier(input.messages);
      holo.ouvrir(vu && vu.etape === 'piece' ? vu : null);
      return { texte: HOLO_OUVERT };
    }
    if ((ordre === 'annuler' || ordre === 'remettre') && input.place === 'fenetre' && holo.actif() && holo.ouvert()) {
      if (ordre === 'remettre') {
        holo.remettre();
        return { texte: 'La pièce est revenue à sa place.' };
      }
      const r = await holo.annuler();
      return { texte: r.ok ? r.message : r.raison };
    }
    const degager = input.place === 'fenetre' && holo.actif() && holo.ouvert() ? lireDegager(input.text) : null;
    if (degager && (!degager.siAllume || holo.partieAllumee())) {
      const r = await holo.degager(degager.mot);
      return { texte: r.ok ? [r.message, ...r.notes].join(' ') : r.raison };
    }
    const nommee = input.place === 'fenetre' && holo.actif() && holo.ouvert() ? lirePartieNommee(input.text) : null;
    if (nommee) {
      if (holo.partieAllumee()) {
        const r = await holo.degager(nommee);
        return { texte: r.ok ? [r.message, ...r.notes].join(' ') : r.raison };
      }
      // Un seul : l'atelier l'enlève. Plusieurs : jamais un au hasard.
      const combien = holo.combienDe(nommee);
      if (combien > 1) return { texte: `Il y en a ${combien}. ${HOLO_QUELLE_PARTIE}` };
    }
    // Holo desk ouvert seulement : « en jaune » n'est alors jamais une image, ni un changement de la pièce.
    const dites = ecoute(input.place) ? lireCouleurs(input.text) : null;
    if (dites === 'incomplet') return { texte: HOLO_QUELLES_ZONES };
    const couleurs = demandeCouleurs(dites);
    if (couleurs) {
      holo.colorier(couleurs.demande);
      return { texte: couleurs.texte };
    }
    // Une discussion qui a déjà cette pièce à l'écran voit sa dernière version. Une discussion sans pièce ne la
    // voit que sur le PC, fenêtre ouverte ou à peine fermée : jamais le lendemain, ni depuis le téléphone.
    const vu = dernierAtelier(input.messages);
    const dossier = vu?.etape === 'piece' ? vu.dossier : null;
    const piece = holo.actif() && (dossier !== null || (input.place === 'fenetre' && holo.recent())) ? holo.etatModifie(dossier) : null;
    const reponse = await atelier({ ...input, messages: avecPieceHolo(input.messages, piece) });
    if (reponse?.etat) holo.discussionAJour(reponse.etat);
    // Personne ne sait de quoi il s'agit : une question, jamais un modèle qui ne voit pas la pièce.
    if (!reponse && nommee) return { texte: HOLO_QUELLE_PARTIE };
    return reponse;
  };
  return Object.assign(repondre, { pourHolo: (texte: string, place: EntreeAtelier['place']) => ecoute(place) && lireCouleurs(texte) !== null });
}
