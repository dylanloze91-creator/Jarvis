import { contextBridge, ipcRenderer } from 'electron';
import type { EvenementFenetreHolo, PontHolo } from '../shared/holo';

/**
 * Surface de la fenêtre du Holo desk : la pièce et ses cotes, le réglage de profondeur, fermer.
 * Rien d'autre de Jarvis n'y est exposé (ni discussion, ni outils, ni impression).
 *
 * Les noms des canaux sont écrits ici, sans import : cette fenêtre est isolée (`sandbox`) et son
 * fichier de préparation ne peut charger qu'Electron. `main/holo/holo.test.ts` vérifie qu'ils sont
 * ceux de `shared/holoCanaux.ts`.
 */
const pont: PontHolo = {
  piece: () => ipcRenderer.invoke('holo:piece'),
  reglages: () => ipcRenderer.invoke('holo:reglages'),
  redessiner: (cotesMm, cle) => ipcRenderer.invoke('holo:redessiner', cotesMm, cle),
  annuler: () => ipcRenderer.invoke('holo:annuler'),
  montrer: (montree) => ipcRenderer.send('holo:montrer', montree),
  importer: () => ipcRenderer.invoke('holo:importer'),
  garderProfondeur: (reglage) => ipcRenderer.invoke('holo:garder-profondeur', reglage),
  garderWebcams: (choix) => ipcRenderer.invoke('holo:garder-webcams', choix),
  fermer: () => ipcRenderer.send('holo:fermer'),
  surEvenement: (ecouteur) => {
    const handler = (_event: Electron.IpcRendererEvent, evenement: EvenementFenetreHolo): void => ecouteur(evenement);
    ipcRenderer.on('holo:evenement', handler);
    return () => ipcRenderer.removeListener('holo:evenement', handler);
  },
};

contextBridge.exposeInMainWorld('jarvisHolo', pont);
