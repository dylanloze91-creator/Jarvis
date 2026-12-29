/**
 * Holo desk — sa fenêtre (Electron), à part de la fenêtre de Jarvis.
 *
 * - Session à part (`holo-desk`) : la caméra y est autorisée, **en vidéo seulement**, et seulement
 *   pour cette fenêtre ; tout le reste y est refusé (micro, écran, notifications…). La session
 *   par défaut, celle de la fenêtre de Jarvis, n'est pas touchée : elle refuse toujours la caméra.
 * - Dans cette session, `jarvis-oww://holo/…` ne sert que les trois fichiers de MediaPipe posés
 *   sur le PC (`HOLO_FICHIERS`) : rien ne vient d'Internet.
 * - Fermer la fenêtre la détruit : la page disparaît, donc la caméra s'éteint tout de suite.
 * - La fenêtre ne reçoit que le dessin de la pièce et ses cotes. Aucun canal d'ici n'imprime.
 */
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Readable } from 'node:stream';
import { BrowserWindow, dialog, session, type IpcMain, type WebContents } from 'electron';
import { fichierHoloDemande, HOLO_COUPE } from '@jarvis/core';
import { IpcChannel } from '../../shared/ipc.js';
import { webcamAutorise } from '../yeux/webcamFenetre.js';
import type { EvenementFenetreHolo } from '../../shared/holo.js';
import { HOLO_STL_MAX_OCTETS, type HoloService, type ReponseHolo } from './holoService.js';

export const HOLO_PARTITION = 'holo-desk';

/** Réponse à une demande `jarvis-oww:` dans la session du Holo desk : la liste fermée, rien d'autre. */
export async function servirFichierHolo(request: Pick<Request, 'url' | 'method'>, racine: string): Promise<Response> {
  const cors = { 'access-control-allow-origin': '*' };
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: cors });
  const fichier = fichierHoloDemande(request.url);
  if (!fichier) return new Response('Fichier refusé', { status: 404, headers: cors });
  const chemin = join(racine, fichier.nom);
  let taille: number;
  try {
    const info = await stat(chemin);
    if (!info.isFile()) throw new Error('absent');
    taille = info.size;
  } catch {
    return new Response('Fichier du Holo desk manquant', { status: 404, headers: cors });
  }
  // Un fichier d'une autre taille que celui vérifié à l'installation n'est pas servi.
  if (taille !== fichier.octets) return new Response('Fichier du Holo desk abîmé', { status: 409, headers: cors });
  const headers = { ...cors, 'content-type': fichier.type, 'content-length': String(taille), 'cache-control': 'no-store' };
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
  return new Response(Readable.toWeb(createReadStream(chemin)) as ReadableStream<Uint8Array>, { status: 200, headers });
}

export interface HoloFenetreDeps {
  service: HoloService;
  /** Dossier des fichiers de MediaPipe (`voice-assets/holo` en dev, `resources/holo` installé). */
  racineFichiers: () => string;
  preload: string;
  charger: (fenetre: BrowserWindow) => Promise<void>;
  titre: string;
  /** Édition qui a le Holo desk, et réglage activé. */
  actif: () => boolean;
  journal?: (message: string) => void;
}

export class HoloFenetre {
  private fenetre: BrowserWindow | null = null;
  private sessionPrete = false;
  private fermeeA = -Infinity;

  constructor(private readonly deps: HoloFenetreDeps) {}

  ouvert(): boolean {
    return this.fenetre !== null && !this.fenetre.isDestroyed();
  }

  /** Ouverte, ou fermée depuis moins de dix minutes. */
  recent(): boolean {
    return this.ouvert() || Date.now() - this.fermeeA < 600_000;
  }

  private contenu(): WebContents | null {
    return this.ouvert() ? this.fenetre!.webContents : null;
  }

  private preparerSession(): Electron.Session {
    const s = session.fromPartition(HOLO_PARTITION, { cache: false });
    if (!this.sessionPrete) {
      // La caméra, en vidéo seulement, et seulement pour la fenêtre du Holo desk.
      s.setPermissionRequestHandler((wc, permission, callback, details) => {
        const ok = wc === this.contenu() && webcamAutorise(permission, (details as { mediaTypes?: string[] }).mediaTypes);
        this.deps.journal?.(`[holo] autorisation « ${permission} » : ${ok ? 'accordée (vidéo)' : 'refusée'}`);
        callback(ok);
      });
      s.setPermissionCheckHandler((wc, permission, _origin, details) => {
        return (wc === null || wc === this.contenu()) && permission === 'media' && (details as { mediaType?: string }).mediaType === 'video';
      });
      s.protocol.handle('jarvis-oww', (request) => servirFichierHolo(request, this.deps.racineFichiers()));
      this.sessionPrete = true;
    }
    return s;
  }

  ouvrir(): void {
    if (this.ouvert()) {
      this.fenetre!.show();
      this.fenetre!.focus();
      this.envoyer({ type: 'piece' });
      return;
    }
    const fenetre = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 800,
      minHeight: 560,
      show: false,
      title: this.deps.titre,
      backgroundColor: '#05080f',
      autoHideMenuBar: true,
      webPreferences: {
        session: this.preparerSession(),
        preload: this.deps.preload,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
      },
    });
    fenetre.setMenuBarVisibility(false);
    fenetre.webContents.on('will-navigate', (event) => event.preventDefault());
    fenetre.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    fenetre.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape') {
        event.preventDefault();
        this.fermer();
      }
    });
    fenetre.on('page-title-updated', (event) => event.preventDefault());
    fenetre.once('ready-to-show', () => fenetre.show());
    fenetre.on('closed', () => {
      if (this.fenetre === fenetre) this.fenetre = null;
      this.fermeeA = Date.now();
      this.deps.journal?.('[holo] fenêtre fermée : caméra coupée');
    });
    this.fenetre = fenetre;
    this.deps.service.montrer(null);
    this.deps.journal?.('[holo] fenêtre ouverte');
    void this.deps.charger(fenetre).catch((error: unknown) => this.deps.journal?.(`[holo] page non chargée : ${String(error)}`));
  }

  /** Détruit la fenêtre : la page disparaît, la caméra s'éteint. */
  fermer(): void {
    if (this.ouvert()) this.fenetre!.destroy();
    this.fenetre = null;
  }

  /** Prévient la fenêtre : la pièce a changé (`piece`), ou « remets-la en place » (`remettre`). */
  envoyer(evenement: EvenementFenetreHolo): void {
    this.contenu()?.send(IpcChannel.holoEvenement, evenement);
  }

  /** Canaux de la fenêtre du Holo desk (refusés pour toute autre fenêtre) et « ouvrir » depuis Jarvis. */
  brancher(ipcMain: IpcMain, fenetreJarvis: () => WebContents | null): void {
    const { service } = this.deps;
    const duHolo = (sender: WebContents) => sender === this.contenu();
    const refus: ReponseHolo = { ok: false, raison: 'Demande refusée.' };

    ipcMain.handle(IpcChannel.holoOuvrir, (event, etat: unknown) => {
      if (event.sender !== fenetreJarvis()) return { ok: false, raison: 'Demande refusée.' };
      if (!this.deps.actif()) return { ok: false, raison: HOLO_COUPE };
      service.prendre(etat);
      this.ouvrir();
      return { ok: true };
    });
    ipcMain.handle(IpcChannel.holoDisponible, (event) => ({ existe: true, actif: event.sender === fenetreJarvis() && this.deps.actif() }));

    ipcMain.handle(IpcChannel.holoPiece, async (event) => (duHolo(event.sender) ? service.piece() : null));
    ipcMain.handle(IpcChannel.holoReglages, async (event) => (duHolo(event.sender) ? service.reglages() : null));
    ipcMain.handle(IpcChannel.holoRedessiner, async (event, cotes: unknown, cle: unknown) => (duHolo(event.sender) ? service.redessiner(cotes, cle) : refus));
    ipcMain.handle(IpcChannel.holoAnnuler, async (event) => (duHolo(event.sender) ? service.annuler() : refus));
    ipcMain.handle(IpcChannel.holoGarderProfondeur, async (event, reglage: unknown) => (duHolo(event.sender) ? service.garderProfondeur(reglage) : false));
    ipcMain.handle(IpcChannel.holoGarderWebcams, async (event, choix: unknown) => (duHolo(event.sender) ? service.garderWebcams(choix) : false));
    ipcMain.handle(IpcChannel.holoImporter, async (event): Promise<ReponseHolo | null> => {
      if (!duHolo(event.sender) || !this.fenetre) return refus;
      const choix = await dialog.showOpenDialog(this.fenetre, {
        title: 'Ouvrir un fichier STL',
        properties: ['openFile'],
        filters: [{ name: 'Pièce 3D (STL)', extensions: ['stl'] }],
      });
      const chemin = choix.canceled ? undefined : choix.filePaths[0];
      if (!chemin) return null;
      try {
        if ((await stat(chemin)).size > HOLO_STL_MAX_OCTETS) return { ok: false, raison: 'Ce fichier STL est trop gros (plus de 40 Mo).' };
        return await service.importer(new Uint8Array(await readFile(chemin)), basename(chemin));
      } catch {
        return { ok: false, raison: 'Je n’ai pas pu lire ce fichier.' };
      }
    });
    ipcMain.on(IpcChannel.holoMontrer, (event, montree: unknown) => {
      if (duHolo(event.sender)) service.montrer(montree);
    });
    ipcMain.on(IpcChannel.holoFermer, (event) => {
      if (duHolo(event.sender)) this.fermer();
    });
  }
}
