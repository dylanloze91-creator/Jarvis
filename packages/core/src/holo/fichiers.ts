/**
 * Holo desk — les fichiers de MediaPipe (suivi des mains), gardés sur le PC.
 *
 * Rien n'est chargé depuis Internet au lancement : `setup-holo.mjs` les pose une fois dans
 * `voice-assets/holo/` (les deux fichiers WebAssembly viennent du paquet npm, le modèle est
 * téléchargé), vérifie leur empreinte SHA-256, et la fenêtre du Holo desk ne les lit que par
 * `jarvis-oww://holo/<fichier>`. Liste unique : script d'installation, service local, after-pack.
 *
 * MediaPipe Tasks Vision et le modèle « Hand Landmarker » : Google, licence Apache 2.0.
 */
export const HOLO_HOTE = 'holo';
export const HOLO_ORIGINE = `jarvis-oww://${HOLO_HOTE}/`;
/** Version du paquet npm `@mediapipe/tasks-vision` dont viennent les fichiers WebAssembly. */
export const MEDIAPIPE_VERSION = '1.3.0';

export interface FichierHolo {
  nom: string;
  octets: number;
  sha256: string;
  type: string;
  /** `paquet` : copié du paquet npm ; sinon l'adresse de téléchargement (installation seulement). */
  source: 'paquet' | string;
}

export const HOLO_FICHIERS: readonly FichierHolo[] = [
  {
    nom: 'vision_wasm_internal.js',
    octets: 336_957,
    sha256: '63ccda62678e13d5070d638e067406717c299a6e72936979d7c6efc4ae9c272d',
    type: 'text/javascript; charset=utf-8',
    source: 'paquet',
  },
  {
    nom: 'vision_wasm_internal.wasm',
    octets: 14_936_533,
    sha256: 'c17c385bfc0000852dacf350f92c19a0e4bc353c2e17d96a866259bc9f68fe8e',
    type: 'application/wasm',
    source: 'paquet',
  },
  {
    nom: 'hand_landmarker.task',
    octets: 7_819_105,
    sha256: 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1',
    type: 'application/octet-stream',
    source: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  },
];

/** Le fichier demandé par cette adresse, ou `null` : seuls les trois noms de la liste sont servis. */
export function fichierHoloDemande(url: string): FichierHolo | null {
  if (!url.startsWith(HOLO_ORIGINE)) return null;
  const nom = url.slice(HOLO_ORIGINE.length).split(/[?#]/)[0];
  return HOLO_FICHIERS.find((f) => f.nom === nom) ?? null;
}
