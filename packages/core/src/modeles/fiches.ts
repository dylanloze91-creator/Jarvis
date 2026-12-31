/**
 * **Le seul endroit de Jarvis qui connaît des noms de modèles** (carte 14, 31 décembre 2026).
 *
 * Le modèle n'est que le moteur du moment. Partout ailleurs, le code demande « la tête », « le code » ou
 * « la discussion » (`roles.ts`), et ce qu'un modèle sait faire (`savoirFaire.ts`) ; il ne reconnaît jamais un
 * modèle à son nom. `aucunNom.test.ts` le vérifie sur tout le dépôt.
 *
 * Changer de modèle ne demande rien ici : les réglages suffisent. Une fiche ne sert qu'à garder ce que la notice
 * d'un modèle demande (température, réflexion) et ce qui a été mesuré avec lui. Sans fiche, Jarvis lit ce
 * qu'Ollama en dit.
 */
import type { OllamaSampling } from '../providers/types.js';

/** Étiquettes d'Ollama proposées tant que rien n'est choisi dans les réglages. Jamais téléchargées sans accord. */
export const MODELE_DISCUSSION = 'qwen2.5:3b';
export const MODELE_DISCUSSION_CONSEILLE = 'qwen3.5:4b';
export const MODELE_DISCUSSION_LEGER = 'qwen2.5:1.5b';
export const MODELE_DISCUSSION_FORT = 'qwen2.5:7b';
export const MODELE_TETE = 'qwen4:35b-a3b';
export const MODELE_CODE = 'qwen3.6:35b-a3b-coding';
export const MODELE_VISION = 'qwen3-vl:4b-instruct';
/** Codeurs installés essayés dans cet ordre quand aucun n'est choisi. */
export const CODEURS_PREFERES: readonly string[] = [MODELE_CODE, 'qwen2.5-coder:14b', 'qwen2.5-coder:7b'];
export const CODEUR_DE_LA_PETITE_CARTE = 'qwen2.5-coder:7b';
/** Un modèle trop gros pour 6 Go, même si son nom ne le dit pas. */
export const TROP_GROS_POUR_6_GO = /qwen3\.8/i;
/** Familles d'Ollama dont les experts restent en mémoire vive. */
export const FAMILLE_A_EXPERTS = /(?:moe|^qwen4exp)$/i;
export const MODELES_A_EXPERTS_CONNUS = 'Qwen3.6-35B-A3B, Qwen3-Coder-30B';

/** Socle de l'entraînement personnel, et son nom chez Hugging Face. */
export const SOCLE_ENTRAINEMENT = MODELE_DISCUSSION;
export const SOCLE_ENTRAINEMENT_LABEL = 'Qwen2.5 3B Q4';
export function socleHuggingFace(etiquette: string): string {
  return /^phi3/i.test(etiquette) ? 'microsoft/Phi-3-mini-4k-instruct' : 'Qwen/Qwen2.5-3B-Instruct';
}

export const NOM_DISCUSSION = 'Qwen 2.5 3B';
export const NOM_DISCUSSION_LEGER = 'Qwen 2.5 1.5B';

/**
 * Valeurs déjà enregistrées dans `settings.json` : elles ne changent jamais, sinon un réglage d'avant serait perdu.
 * `qwen4` veut dire « la tête répond à tout », quel que soit son modèle.
 */
export const CERVEAUX = ['actuel', 'qwen4'] as const;
export type Cerveau = (typeof CERVEAUX)[number];
export const TETE_REPOND_A_TOUT: Cerveau = 'qwen4';
/** Fichier du dossier partagé avec VX : son nom est écrit des deux côtés (`docs/specs/jarvis-et-vx.md`). */
export const FICHIER_TOUR_TETE = 'qwen4.json';
/** Auteur d'une réponse dans les traces de l'apprenti, relues par d'anciens outils. */
export const AUTEUR_APPRENTI = 'qwen';

/**
 * Comment l'utilisateur peut nommer la tête à voix haute, en plus de « ta tête ». Ce qu'il disait hier marche
 * encore demain, même si la tête a changé de modèle.
 */
export const NOM_DIT_TETE = 'qwen ?4';
export const NOM_LISIBLE_DIT = 'Qwen 4';
/** La même chose dans une phrase dépliée (minuscules, sans accent) : « qwen », « qwen 4 », « qwen quatre ». */
export const NOM_DIT_TETE_LARGE = 'qwen(?: 4| quatre)?';
export const NOMS_DITS_TETE: readonly string[] = ['qwen 4', 'qwen4'];
export const EXEMPLE_DEMANDE_TETE = 'Demande à Qwen 4 de me faire un plan pour le projet VX';
/** Dans les rapports et les cartes de l'équipe, l'apprenti est écrit sous le nom de son modèle. */
export const NOM_ECRIT_APPRENTI = 'qwen 4|apprenti';
export const DEBUT_NOM_APPRENTI = 'qwen|apprenti';

/** Annonces dites avant le 31 décembre 2026 : elles sont dans les discussions gardées, et aucun modèle ne doit les relire. */
export const ANCIENNES_ANNONCES: readonly string[] = [
  'Je passe la main à Qwen 4, ma tête pour le travail lourd : sa réponse peut prendre une à deux minutes.',
  'Je passe la main à Qwen 4 pour dessiner ta pièce : elle arrive, ça peut prendre une à deux minutes.',
];

export interface FicheModele {
  /** Nom lisible, dans les réglages et le détail seulement. */
  nom: string;
  reconnait: RegExp;
  /** Il sait réfléchir avant de répondre : la réflexion se coupe pour parler. */
  reflexion?: boolean;
  /** Chiffres de sa notice, pour réfléchir et pour parler. */
  notice?: { reflechir: OllamaSampling; parler: OllamaSampling; page: string };
  /** Contexte mesuré sur un PC de 64 Go. */
  contexteMesure?: number;
  /** Étiquette qui reçoit ce contexte dans la discussion même sans être choisie comme tête. */
  contexteSelonEtiquette?: RegExp;
  /** Strata sait le servir. */
  strata?: boolean;
}

export const FICHES: readonly FicheModele[] = [
  {
    nom: 'Qwen 4',
    // « qwen4:35b-a3b », « qwen4-code:latest », « hf.co/unsloth/Qwen4-35B… » ; pas « qwen4.5 ».
    reconnait: /(?:^|\/)qwen-?4(?![\d.])/i,
    reflexion: true,
    // Notice lue le 29 décembre 2026 ; « high » y est le niveau normal de réflexion.
    notice: {
      reflechir: { temperature: 1, topP: 0.95, topK: 20, minP: 0, presencePenalty: 0 },
      parler: { temperature: 0.7, topP: 0.8, topK: 20, minP: 0, presencePenalty: 1.5 },
      page: 'https://huggingface.co/Qwen/Qwen4-35B-A3B',
    },
    // 28 décembre 2026 : tout est retrouvé dans un texte de 99 600 jetons, et il reste 25 Go libres sur 64.
    contexteMesure: 131_072,
    contexteSelonEtiquette: /^qwen4:35b/i,
    strata: true,
  },
  // Qwen 3, 3.5, 3.6, et les 4.x : leur réflexion ralentit la discussion sans rien apporter.
  { nom: '', reconnait: /^qwen[34]/i, reflexion: true },
];

export function ficheDe(modele: string): FicheModele | undefined {
  const nom = modele.trim();
  return FICHES.find((fiche) => fiche.reconnait.test(nom));
}

/** « qwen4:35b-a3b » → « Qwen 4 » ; un autre modèle garde son étiquette. Pour les réglages et le détail, jamais pour parler. */
export function nomLisible(modele: string): string {
  const nom = modele.trim();
  const numero = /^qwen\s*(\d+(?:\.\d+)?)/i.exec(nom);
  return ficheDe(nom)?.nom || (numero ? `Qwen ${numero[1]}` : nom);
}
