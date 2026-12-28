/**
 * Une photo prise par une webcam du PC, à la demande (tâche 07b).
 *
 * `SourceWebcam` est la seule porte vers les webcams : le service caméra partagé de
 * `MISSIONS-CAMERAS-HOLODESK.md` prendra cette place sans toucher aux yeux.
 *
 * En attendant, une fenêtre cachée (`webcamFenetre.ts`) s'ouvre pour chaque photo et se ferme aussitôt,
 * réussie ou non : le voyant s'éteint avec elle. Une photo à la fois, durées bornées, jamais le micro, rien
 * sur le disque. Une webcam est désignée par son nom : les identifiants de Chromium changent à chaque lancement.
 */
import { typeDesOctets, YEUX_IMAGE_MAX, type PhotoYeux, type WebcamYeux } from '@jarvis/core';

export const WEBCAM_DELAI_MS = 10_000;

export interface FenetreCapture {
  executer(script: string): Promise<unknown>;
  fermer(): void;
}

export interface SourceWebcam {
  /** La photo, ou une phrase qui dit pourquoi il n'y en a pas. */
  photo(webcam: WebcamYeux, signal?: AbortSignal): Promise<PhotoYeux | { raison: string }>;
  /** Les noms des webcams branchées, sans en allumer aucune. Un nom en double y est deux fois. */
  noms(): Promise<string[]>;
}

/** Les webcams branchées. Deux webcams du même nom ne se distinguent pas : aucune des deux ne sert. */
const LISTE = `const webcams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d) => ({ id: d.deviceId, nom: (d.label || 'Webcam sans nom').slice(0, 100) }));`;

export const SCRIPT_NOMS = `(async () => {
  ${LISTE}
  return webcams.map((w) => w.nom);
})()`;

/** Ouvre la webcam, attend que l'image se règle, prend une photo, coupe. Le nom n'entre que par `JSON.stringify`. */
export function scriptPhoto(nom: string): string {
  return `(async () => {
  ${LISTE}
  const memeNom = webcams.filter((w) => w.nom === ${JSON.stringify(nom)});
  if (!memeNom.length) throw new Error('NotFoundError');
  if (memeNom.length > 1) throw new Error('Doublon');
  const choisie = memeNom[0];
  // Le nom de l'erreur se perdrait en sortant de la page.
  const flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: choisie.id }, width: { ideal: 1280 }, height: { ideal: 720 } } }).catch((e) => { throw new Error(e && e.name ? e.name : 'inconnue'); });
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = flux;
    await video.play();
    await new Promise((r) => setTimeout(r, 900));
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    const url = c.toDataURL('image/jpeg', 0.88);
    return url.slice(url.indexOf(',') + 1);
  } finally {
    flux.getTracks().forEach((t) => t.stop());
  }
})()`;
}

function raisonDe(erreur: unknown): string {
  const texte = erreur instanceof Error ? `${erreur.name} ${erreur.message}` : String(erreur);
  if (/NotAllowed|Permission/i.test(texte)) return 'Windows refuse la webcam à Jarvis (Paramètres → Confidentialité → Caméra).';
  if (/NotFound|Overconstrained/i.test(texte)) return 'Cette webcam n’est pas branchée.';
  if (/Doublon/.test(texte)) return 'Deux webcams branchées portent le même nom : je ne sais pas laquelle est la bonne, je n’en ouvre aucune.';
  if (/NotReadable|TrackStart|in use|AbortError/i.test(texte)) return 'La webcam est déjà prise par une autre application.';
  if (/délai/i.test(texte)) return 'La webcam ne répond pas (plus de 10 secondes).';
  if (/arrêt/i.test(texte)) return 'Arrêté.';
  return 'La webcam n’a pas donné d’image.';
}

export function creerWebcam(ouvrirFenetre: () => FenetreCapture, options: { delaiMs?: number; maintenant?: () => number } = {}): SourceWebcam {
  const maintenant = options.maintenant ?? Date.now;
  let file: Promise<unknown> = Promise.resolve();

  /** Une fenêtre pour ce script, toujours fermée ensuite ; une seule à la fois. */
  const executer = (script: string, signal?: AbortSignal): Promise<unknown> => {
    const travail = async (): Promise<unknown> => {
      if (signal?.aborted) throw new Error('arrêt');
      const fenetre = ouvrirFenetre();
      let minuteur: ReturnType<typeof setTimeout> | undefined;
      let arreter: (() => void) | undefined;
      try {
        return await Promise.race([
          fenetre.executer(script),
          new Promise((_, refuser) => {
            minuteur = setTimeout(() => refuser(new Error('délai')), options.delaiMs ?? WEBCAM_DELAI_MS);
            arreter = () => refuser(new Error('arrêt'));
            signal?.addEventListener('abort', arreter, { once: true });
          }),
        ]);
      } finally {
        clearTimeout(minuteur);
        if (arreter) signal?.removeEventListener('abort', arreter);
        fenetre.fermer();
      }
    };
    const suite = file.then(travail);
    file = suite.catch(() => undefined);
    return suite;
  };

  return {
    async noms() {
      const vus = await executer(SCRIPT_NOMS).catch(() => []);
      return Array.isArray(vus) ? vus.filter((nom): nom is string => typeof nom === 'string' && nom.length > 0).slice(0, 20) : [];
    },
    async photo({ nom, piece }, signal) {
      try {
        const base64 = await executer(scriptPhoto(nom), signal);
        const octets = typeof base64 === 'string' ? new Uint8Array(Buffer.from(base64, 'base64')) : new Uint8Array();
        if (octets.byteLength > YEUX_IMAGE_MAX || typeDesOctets(octets) !== 'image/jpeg') return { raison: 'La webcam n’a pas donné d’image.' };
        return { octets, type: 'image/jpeg', prisA: maintenant(), camera: `Webcam « ${piece} »` };
      } catch (erreur) {
        return { raison: raisonDe(erreur) };
      }
    },
  };
}
