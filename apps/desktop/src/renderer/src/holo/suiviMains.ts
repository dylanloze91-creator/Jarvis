/**
 * Holo desk — le suivi des mains par MediaPipe (Google, Apache 2.0), tout sur ce PC.
 *
 * Les trois fichiers (le chargeur et le programme WebAssembly, le modèle des mains) ne viennent
 * que de `jarvis-oww://holo/…`, servis depuis le disque : rien n'est demandé à Internet.
 * Aucune image n'est gardée : MediaPipe lit l'image de la vidéo et rend 21 points par main.
 */
import { HandLandmarker } from '@mediapipe/tasks-vision';
import { depuisMediaPipe, HOLO_ORIGINE, type MainVue } from '@jarvis/core';

const FICHIERS = {
  wasmLoaderPath: `${HOLO_ORIGINE}vision_wasm_internal.js`,
  wasmBinaryPath: `${HOLO_ORIGINE}vision_wasm_internal.wasm`,
};
const MODELE = `${HOLO_ORIGINE}hand_landmarker.task`;

export type CalculMains = 'carte graphique' | 'processeur';

export class SuiviMains {
  private dernier = 0;

  private constructor(
    private readonly detecteur: HandLandmarker,
    readonly calcul: CalculMains,
  ) {}

  /** Essaie la carte graphique (WebGL), puis le processeur. */
  static async creer(): Promise<SuiviMains> {
    const options = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: MODELE, delegate },
      runningMode: 'VIDEO' as const,
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    try {
      return new SuiviMains(await HandLandmarker.createFromOptions(FICHIERS, options('GPU')), 'carte graphique');
    } catch {
      return new SuiviMains(await HandLandmarker.createFromOptions(FICHIERS, options('CPU')), 'processeur');
    }
  }

  /** Les mains vues dans cette image, « comme à l'écran » (image en miroir). */
  detecter(video: HTMLVideoElement, tMs: number): MainVue[] {
    // MediaPipe exige des heures strictement croissantes.
    const t = Math.max(tMs, this.dernier + 1);
    this.dernier = t;
    const r = this.detecteur.detectForVideo(video, t);
    return r.landmarks.map((points, i) => depuisMediaPipe(points, r.worldLandmarks[i], true));
  }

  fermer(): void {
    try {
      this.detecteur.close();
    } catch {
      /* déjà fermé */
    }
  }
}
