/**
 * Ce que les outils de l'équipe PC (`tools/equipes/pc.ts`) touchent vraiment : le volume, l'arrêt et
 * le presse-papiers. Monté une fois au démarrage (`main/index.ts`) ; tout s'injecte pour les essais,
 * qui n'éteignent rien, ne changent aucun volume et ne lisent pas le vrai presse-papiers.
 */
import type { PlaybackState } from '@jarvis/core';
import type { TeamPcPort } from '../tools/equipes/pc.js';
import type { PowerControl } from './power.js';
import { pcVolume } from './volume.js';

/** La partie du module `clipboard` d'Electron 44 (asynchrone) dont on se sert. */
export interface ClipboardLike {
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
  read(): Promise<{ readonly types: readonly string[] }[]>;
  has(mimetype: string): Promise<boolean>;
}

/** Les marques posées par les gestionnaires de mots de passe : « ne pas lire, ne pas garder ». */
const SECRET_FORMATS = ['ExcludeClipboardContentFromMonitorProcessing', 'Clipboard Viewer Ignore'].map(
  (format) => `electron application/osclipboard;format="${format}"`,
);

export interface PcPortDeps {
  clipboard: ClipboardLike;
  power: PowerControl;
  /** Lecture en cours sur Spotify ; `null` : pas connecté. */
  playback?: () => Promise<PlaybackState | null> | null;
  /** Nom de ce PC : Spotify donne ce nom à son application de bureau. */
  hostname: string;
  warnings?: () => string[];
  volume?: TeamPcPort['volume'];
  /** Au-delà, on ne sait pas où joue la musique et le volume du PC change comme demandé. */
  playbackTimeoutMs?: number;
}

/** La musique joue ailleurs que sur ce PC : le nom de l'appareil (« Devialet »), sinon `null`. */
export function playingElsewhere(state: PlaybackState | null, hostname: string): string | null {
  const name = state?.isPlaying ? state.deviceName?.trim() : '';
  if (!name) return null;
  if (/^computer$/i.test(state?.deviceType ?? '') || name.toLowerCase() === hostname.trim().toLowerCase()) return null;
  return name;
}

export function createPcPort(deps: PcPortDeps): TeamPcPort {
  const { clipboard, power } = deps;
  return {
    volume: deps.volume ?? ((action, value) => pcVolume(action, value)),
    musicElsewhere: async () => {
      const playback = deps.playback?.();
      if (!playback) return null;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), deps.playbackTimeoutMs ?? 2_500);
      });
      try {
        return playingElsewhere(await Promise.race([playback, late]), deps.hostname);
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },
    power: {
      pending: () => power.pending(),
      schedule: (action) => power.schedule(action),
      cancel: () => power.cancel(),
      delayMs: (action) => power.delayMs(action),
      ...(deps.warnings ? { warnings: deps.warnings } : {}),
    },
    clipboard: {
      read: async () => {
        const marks = await Promise.all(SECRET_FORMATS.map((format) => clipboard.has(format).catch(() => false)));
        if (marks.some(Boolean)) return { text: '', other: false, secret: true };
        const text = await clipboard.readText();
        const items = text ? [] : await clipboard.read().catch(() => []);
        return { text, other: items.some((item) => item.types.length > 0), secret: false };
      },
      write: (text) => clipboard.writeText(text),
    },
  };
}
