import type { Settings } from '@jarvis/core';
import { SpotifyProvider, type SpotifyConnectDeviceSummary } from './SpotifyProvider.js';

export type { SpotifyConnectDeviceSummary };

export interface SpotifyStatus {
  /** Un identifiant client est renseigné dans les réglages. */
  configured: boolean;
  /** Un jeton local (avec jeton de rafraîchissement) existe. */
  connected: boolean;
  /** Connecté avant le 25 décembre 2026 : titres aimés et playlists demandent un nouveau clic sur « Se connecter ». */
  libraryMissing?: boolean;
}

export type SpotifyConnectResult = { ok: true } | { ok: false; error: string };

/**
 * Point d'entrée unique de la commande Spotify côté processus principal :
 * mêmes rôles que `VoiceBridge` pour la voix — brancher une implémentation de
 * `@jarvis/core` (ici l'interface `MediaProvider`) sur l'IPC, en partageant
 * une seule instance de `SpotifyProvider` entre les outils (`spotify_*`) et
 * les réglages (statut, connexion, déconnexion), pour que jeton et état
 * d'authentification restent cohérents entre les deux.
 */
export class SpotifyBridge {
  private cached: { key: string; provider: SpotifyProvider } | null = null;
  private linked = false;

  /** Vrai après une connexion réussie. Le profil modeste s’en sert pour ne rien proposer avant. */
  connectedNow(): boolean {
    return this.linked;
  }

  constructor(private readonly getSettings: () => Settings) {}

  /** Utilisé par les outils : lève une erreur explicite si Spotify n'est pas configuré. */
  getProvider(): SpotifyProvider {
    const clientId = this.resolveClientId();
    if (!clientId) {
      throw new Error(
        "Spotify n'est pas configuré. Renseigne l'identifiant client Spotify dans les réglages de Jarvis.",
      );
    }
    return this.providerFor(clientId);
  }

  async status(clientIdOverride?: string): Promise<SpotifyStatus> {
    const clientId = this.resolveClientId(clientIdOverride);
    if (!clientId) {
      if (!clientIdOverride) this.linked = false;
      return { configured: false, connected: false };
    }
    const provider = this.providerFor(clientId);
    const connected = await provider.isConnected();
    if (!clientIdOverride) this.linked = connected;
    const libraryMissing = connected && !(await provider.canEditLibrary());
    return { configured: true, connected, ...(libraryMissing ? { libraryMissing } : {}) };
  }

  async connect(clientIdOverride?: string): Promise<SpotifyConnectResult> {
    const clientId = this.resolveClientId(clientIdOverride);
    if (!clientId) {
      return {
        ok: false,
        error: "Identifiant client Spotify manquant : renseigne-le d'abord dans les réglages.",
      };
    }
    try {
      await this.providerFor(clientId).connect();
      this.linked = true;
      return { ok: true };
    } catch (error) {
      return { ok: false, error: describeError(error) };
    }
  }

  async disconnect(clientIdOverride?: string): Promise<void> {
    const clientId = this.resolveClientId(clientIdOverride);
    if (!clientId) return;
    await this.providerFor(clientId).disconnect();
    if (!clientIdOverride) this.linked = false;
  }

  /** Appareils Spotify Connect visibles (onglet Spotify des réglages). */
  async listDevices(clientIdOverride?: string): Promise<SpotifyConnectDeviceSummary[]> {
    const clientId = this.resolveClientId(clientIdOverride);
    if (!clientId) return [];
    try {
      return await this.providerFor(clientId).listConnectDevices();
    } catch {
      return [];
    }
  }

  private resolveClientId(clientIdOverride?: string): string {
    return (clientIdOverride ?? this.getSettings().spotifyClientId).trim();
  }

  private providerFor(clientId: string): SpotifyProvider {
    const settings = this.getSettings();
    const targetDeviceName = (settings.spotifyDeviceName ?? '').trim();
    const speakerMaxVolume = settings.spotifySpeakerMaxVolume ?? 70;
    const key = `${clientId}\0${targetDeviceName}\0${speakerMaxVolume}`;
    if (!this.cached || this.cached.key !== key) {
      this.cached = {
        key,
        provider: new SpotifyProvider(clientId, {
          targetDeviceName,
          speakerMaxVolume,
        }),
      };
    }
    return this.cached.provider;
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
