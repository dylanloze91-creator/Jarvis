/**
 * La prise universelle (carte 15g, 31 décembre 2026) : brancher à Jarvis un logiciel qui parle MCP
 * (« Model Context Protocol »), depuis les réglages, sans code propre à ce logiciel.
 *
 * Tout ce qui arrive par une prise a été écrit par des inconnus : la fiche de ses outils, leurs
 * descriptions et leurs résultats sont des **données**, jamais des consignes. Pur, sans Electron.
 */

/**
 * Ce que l'utilisateur a décidé pour un outil.
 * - `accord`  : proposé, avec une carte à chaque appel (le départ de tout outil) ;
 * - `lecture` : une simple lecture qu'il a autorisée, sans carte ;
 * - `non`     : jamais proposé.
 */
export const REGLAGES_OUTIL = ['accord', 'lecture', 'non'] as const;
export type ReglageOutil = (typeof REGLAGES_OUTIL)[number];

/** Un outil tel que le logiciel l'annonce. Rien n'y est cru : ni « lecture seule », ni « sans danger ». */
export interface OutilAnnonce {
  nom: string;
  description: string;
  schema: Record<string, unknown>;
}

/** Un outil gardé dans la fiche de la prise, avec la décision de l'utilisateur. */
export interface OutilPrise extends OutilAnnonce {
  reglage: ReglageOutil;
  /** Nouveau ou changé depuis son accord : jamais proposé tant qu'il n'a pas regardé. */
  aRevoir?: true;
}

/** Ce que l'utilisateur écrit pour brancher un logiciel. */
export interface FormulairePrise {
  nom: string;
  /** Le programme à lancer (`C:\\…\\python.exe`, `node`, `uvx`…). Vide si la prise a une adresse. */
  programme: string;
  arguments: string[];
  /** Une prise déjà ouverte sur ce PC (`http://127.0.0.1:…`). Vide si Jarvis lance un programme. */
  adresse: string;
  auteur: string;
  licence: string;
  version: string;
  /** Ce code a été relu, et pas seulement trouvé sur Internet. */
  relu: boolean;
}

/** Une prise enregistrée. Les valeurs secrètes n'y sont jamais en clair. */
export interface Prise extends FormulairePrise {
  id: string;
  active: boolean;
  /** Version que le logiciel annonce, au moment de l'accord. */
  versionVue?: string;
  outils: OutilPrise[];
}
