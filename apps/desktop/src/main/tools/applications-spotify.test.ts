import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ToolContext } from '@jarvis/core';
import type * as AppWatchModule from './platform/appWatch.js';

vi.mock('../media/launchSpotifyDesktop.js', () => ({
  launchSpotifyDesktop: vi.fn(),
  windowsSpotifyExeCandidates: vi.fn(() => []),
}));

// La vérification (programme et fenêtre) lirait les vrais programmes du PC : simulée ici.
vi.mock('./platform/appWatch.js', async (importOriginal) => ({
  ...(await importOriginal<typeof AppWatchModule>()),
  watchApplication: vi.fn(async () => 'window' as const),
}));

const { watchApplication } = await import('./platform/appWatch.js');
const { launchSpotifyDesktop } = await import('../media/launchSpotifyDesktop.js');
const { openApplicationTool } = await import('./applications.js');

function fakeContext(): ToolContext {
  return { requestConfirmation: async () => true };
}

describe('open_application Spotify', () => {
  const originalPlatform = process.platform;
  beforeAll(() => Object.defineProperty(process, 'platform', { value: 'win32' }));
  afterAll(() => Object.defineProperty(process, 'platform', { value: originalPlatform }));

  it('§ 8 : lancé sans que rien n’apparaisse, ce n’est pas « Application lancée »', async () => {
    vi.mocked(launchSpotifyDesktop).mockResolvedValue({ ok: true, detail: 'spotify:' });
    vi.mocked(watchApplication).mockResolvedValueOnce('none');
    const result = await openApplicationTool.run({ name: 'spotify' }, fakeContext());
    expect(result.ok).toBe(false);
    expect(result.content).not.toMatch(/Application lancée/);
  });

  it('ouvre le client AppData via launchSpotifyDesktop, pas Start-Process Spotify.exe', async () => {
    vi.mocked(launchSpotifyDesktop).mockResolvedValue({
      ok: true,
      detail: String.raw`C:\Users\dex\AppData\Roaming\Spotify\Spotify.exe`,
    });

    const result = await openApplicationTool.run({ name: 'Spotify' }, fakeContext());

    expect(launchSpotifyDesktop).toHaveBeenCalled();
    expect(result.ok).toBe(true);
    expect(result.content).toMatch(/Application lancée : Spotify/);
    expect(result.content).toMatch(/AppData\\Roaming\\Spotify\\Spotify\.exe/);
  });

  it('n’annonce pas un lancement si le client de bureau est introuvable', async () => {
    vi.mocked(launchSpotifyDesktop).mockResolvedValue({
      ok: false,
      detail: "Spotify.exe introuvable (AppData\\Spotify, WindowsApps, protocole spotify:).",
    });

    const result = await openApplicationTool.run({ name: 'Spotify' }, fakeContext());

    expect(result.ok).toBe(false);
    expect(result.content).toMatch(/Impossible d'ouvrir Spotify/);
    expect(result.content).not.toMatch(/Application lancée/);
  });
});
