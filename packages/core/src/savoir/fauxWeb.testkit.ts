/**
 * Faux Internet pour les essais de « l'assistant qui sait » : un faux fournisseur de recherche, de
 * fausses pages fixes (texte de pages HTML et de PDF) et un faux modèle.
 *
 * **Tout est inventé pour les essais** : les adresses sont en `.test`, les véhicules, les valeurs et
 * les textes sont fabriqués. Rien ne vient d'un vrai site ni de l'utilisateur. Aucun réseau.
 */
import type { DepsSavoir, DocumentSavoir } from './recherche.js';
import type { NiveauSource } from './sources.js';

export interface FaussePage {
  url: string;
  niveau: NiveauSource;
  /** Texte lisible de la page (titre en première ligne), ou texte extrait du PDF. */
  texte: string;
  pdf?: boolean;
}

/** Pages inventées sur le fusible de la climatisation d'une voiture d'exemple. */
export const PAGES_FUSIBLE = {
  specialiseUn: {
    url: 'https://specialise-un.test/exemple-auto/fusibles',
    niveau: 'specialise',
    texte: [
      'Exemple Auto Modèle 5 : la boîte à fusibles (page inventée)',
      'La boîte à fusibles de l’habitacle est sous le volant.',
      'Fusible F23 : 15 A, climatisation et ventilation.',
      'Fusible F7 : 10 A, autoradio.',
    ].join('\n'),
  },
  specialiseDeux: {
    url: 'https://specialise-deux.test/modele-5/fusible-climatisation',
    niveau: 'specialise',
    texte: [
      'Fusibles de l’Exemple Auto Modèle 5 (page inventée)',
      'Le fusible de la climatisation est le fusible 23, de 15 ampères.',
      'Il est dans la boîte à fusibles de l’habitacle.',
    ].join('\n'),
  },
  forum: {
    url: 'https://forum-un.test/sujet/clim-modele-5',
    niveau: 'forum',
    texte: [
      'Forum inventé : climatisation en panne sur Exemple Auto Modèle 5',
      'Chez moi le fusible de la climatisation est un 20 A.',
      'Vérifie aussi le relais.',
    ].join('\n'),
  },
  officiel: {
    url: 'https://officiel.test/manuel/modele-5.pdf',
    niveau: 'officiel',
    pdf: true,
    texte: [
      'Exemple Auto Modèle 5, notice d’utilisation (PDF inventé)',
      'Affectation des fusibles',
      'F23 15 A Climatisation, fusible de l’habitacle',
      'F7 10 A Autoradio',
    ].join('\n'),
  },
  horsSujet: {
    url: 'https://site-un.test/recettes',
    niveau: 'site',
    texte: ['Recettes de cuisine (page inventée)', 'Faire fondre 15 g de beurre.'].join('\n'),
  },
} as const satisfies Record<string, FaussePage>;

export interface FauxWeb extends DepsSavoir {
  /** Requêtes lancées, dans l'ordre. */
  requetes: string[];
  /** Adresses lues, dans l'ordre. */
  lues: string[];
  /** Demandes reçues par le faux modèle. */
  demandes: string[];
}

export interface OptionsFauxWeb {
  pages: readonly FaussePage[];
  /**
   * Réponse du faux modèle pour une demande : une chaîne (souvent du JSON). Absent : un modèle
   * **muet** (il ne répond rien).
   */
  modele?: (systeme: string, demande: string) => string;
  documents?: Record<string, DocumentSavoir[]>;
  /** Le moteur de recherche ne rend rien. */
  rechercheVide?: boolean;
}

/** Faux Internet : chaque recherche rend toutes les pages, dans l'ordre donné. */
export function fauxWeb(options: OptionsFauxWeb): FauxWeb {
  const parUrl = new Map(options.pages.map((p) => [p.url, p]));
  const web: FauxWeb = {
    requetes: [],
    lues: [],
    demandes: [],
    chercher: async (requete) => {
      web.requetes.push(requete);
      return options.rechercheVide ? [] : options.pages.map((p) => p.url);
    },
    lire: async (url) => {
      const page = parUrl.get(url);
      if (!page || page.pdf) return null;
      web.lues.push(url);
      return page.texte;
    },
    lirePlan: async (url) => {
      const page = parUrl.get(url);
      if (!page?.pdf) return null;
      web.lues.push(url);
      return { genre: 'pdf', texte: page.texte };
    },
    modele: async (systeme, demande) => {
      web.demandes.push(demande);
      return options.modele ? options.modele(systeme, demande) : '';
    },
    niveau: (url) => parUrl.get(url)?.niveau ?? 'site',
    maintenant: () => 0,
    ...(options.documents ? { documents: async (id: string | null) => options.documents![id ?? ''] ?? [] } : {}),
  };
  return web;
}

/** La page d'une demande de lecture (« Page: <adresse> »). */
export function pageDeLaDemande(demande: string): string {
  return /^Page: (.+)$/m.exec(demande)?.[1] ?? '';
}

/**
 * Faux modèle qui lit bien : pour chaque page, la proposition donnée (recopiée de la page). Pour la
 * rédaction (« Faits : »), la réponse donnée, ou rien.
 */
export function fauxModele(parPage: Record<string, object[]>, redaction?: string): (systeme: string, demande: string) => string {
  return (_systeme, demande) => {
    if (demande.includes('\nFaits :')) return redaction ? JSON.stringify({ reponse: redaction }) : '';
    return JSON.stringify({ faits: parPage[pageDeLaDemande(demande)] ?? [] });
  };
}
