/**
 * Holo desk — noms des canaux entre le PC et les fenêtres. Fichier sans aucun import : la
 * préparation de la fenêtre du Holo desk (isolée, `sandbox`) ne peut charger qu'Electron.
 */
export const HoloCanal = {
  /** Fenêtre de Jarvis → PC : ouvrir le Holo desk avec la pièce affichée ; est-il disponible ? */
  holoOuvrir: 'holo:ouvrir',
  holoDisponible: 'holo:disponible',
  /** Fenêtre du Holo desk → PC. */
  holoPiece: 'holo:piece',
  holoReglages: 'holo:reglages',
  holoRedessiner: 'holo:redessiner',
  holoAnnuler: 'holo:annuler',
  /** Ce que le doigt montre sur la pièce, au moment où ça change. */
  holoMontrer: 'holo:montrer',
  holoImporter: 'holo:importer',
  holoGarderProfondeur: 'holo:garder-profondeur',
  holoGarderWebcams: 'holo:garder-webcams',
  holoFermer: 'holo:fermer',
  /** PC → fenêtre du Holo desk : la pièce a changé, « remets-la en place ». */
  holoEvenement: 'holo:evenement',
} as const;
