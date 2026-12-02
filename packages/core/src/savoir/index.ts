/**
 * « L'assistant qui sait » (`docs/specs/assistant-qui-sait.md`) : Jarvis Test seulement, coupé par défaut.
 * Tout est pur ici (ni Electron, ni réseau) ; le bureau branche le stockage, Internet et le modèle.
 */
export * from './verification.js';
export * from './monde.js';
export * from './valeurs.js';
export * from './sources.js';
export * from './attendu.js';
export * from './questions.js';
export * from './lecture.js';
export * from './recherche.js';
export * from './reponse.js';
export * from './carnet.js';
export * from './documents.js';
export * from './renfortSavoir.js';
export * from './tour.js';
export * from './veille.js';
// Les calculs exacts : la fonction du tour, et les formules sous un seul nom (elles portent des
// noms courts, « puissance », « Grandeur », qui existent ailleurs).
export { calculSavoir, type CalculEnAttente, type CalculSavoir, type GenreCalcul } from './calculs.js';
export * as formulesSavoir from './calculs.js';
