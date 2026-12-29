/** L'assistant qui sait (carte 10) : les calculs exacts, puis la recherche vérifiée. */
export type { CalculEnAttente } from './calculs.js';
export * from './calculExact.js';
export { numberFromWords, plainQuantities } from './dictee.js';
export { carnetVide, corrigerEntree, lireCarnetSavoir, marquerRetour, supprimerEntree, type CarnetSavoir, type EntreeCarnet } from './carnet.js';
export { choisirDansReponse, compterFiche, controlerFiche, elementsDeLaFiche, ficheVide, lireFicheMonde, type ControleFiche, type ElementMonde, type FicheMonde, type GenreMachine } from './monde.js';
export * from './suite.js';
export { enqueter, type DepsEnquete, type Enquete } from './enquete.js';
export { domaineSavoir, estQuestionSavoir } from './questions.js';
export * from './unites.js';
export * from './piece.js';
