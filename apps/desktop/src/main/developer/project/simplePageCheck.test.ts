import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

/** Carte 03z : la page écrite par un modèle est ouverte sans clic, elle ne doit rien obtenir. */
const made = vi.hoisted(() => ({ order: [] as string[], handlers: {} as Record<string, (...args: never[]) => unknown>, preferences: {} as Record<string, unknown>, goes: '' }));

vi.mock('electron', () => {
  const keep = (name: string) => (handler: (...args: never[]) => unknown) => {
    made.order.push(name);
    made.handlers[name] = handler;
  };
  const alone = {
    setPermissionRequestHandler: keep('demande'),
    setPermissionCheckHandler: keep('vérification'),
    setDevicePermissionHandler: keep('appareil'),
    setDisplayMediaRequestHandler: keep('écran'),
    on: (name: string, handler: (...args: never[]) => unknown) => keep(name)(handler),
    webRequest: { onBeforeRequest: keep('réseau') },
    setProxy: async (rules: { proxyRules: string }) => void made.order.push(rules.proxyRules),
  };
  return {
    session: { fromPartition: (name: string) => (made.order.push(name.startsWith('persist:') ? 'gardée' : 'mémoire'), alone) },
    BrowserWindow: class {
      webContents = {
        setWindowOpenHandler: () => undefined,
        setWebRTCIPHandlingPolicy: () => undefined,
        setAudioMuted: () => undefined,
        on: (name: string, handler: (...args: never[]) => unknown) => void (made.handlers[name] = handler),
        executeJavaScript: async () => 'Bonjour',
        debugger: { attach: () => undefined, sendCommand: async (name: string) => void (name.startsWith('Page.add') && made.order.push('sans impression')) },
      };
      constructor(options: { show: boolean; webPreferences: Record<string, unknown> }) {
        made.order.push('fenêtre');
        made.preferences = { ...options.webPreferences, show: options.show, session: options.webPreferences.session === alone };
      }
      loadURL = async (url: string) => {
        made.order.push(url === 'about:blank' ? 'vide' : 'page');
        if (url !== 'about:blank' && made.goes) made.handlers['will-navigate']!({ preventDefault: () => made.order.push('retenue') } as never, made.goes as never);
      };
      destroy = () => void made.order.push('fermée');
    },
  };
});

const { staysOnDisk, verifySimplePage } = await import('./simplePageCheck.js');
const root = mkdtempSync(join(tmpdir(), 'jarvis-page-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
beforeEach(() => {
  made.order.length = 0;
  made.goes = '';
});

describe('la page vérifiée n’obtient rien', () => {
  it('tout est refusé avant que la page s’ouvre, dans une session à part, puis la fenêtre est fermée', async () => {
    writeFileSync(join(root, 'index.html'), '<p>Bonjour</p>');
    expect(await verifySimplePage(root)).toMatchObject({ ok: true });
    expect(made.order).toEqual(['mémoire', 'demande', 'vérification', 'appareil', 'écran', 'will-download', 'réseau', 'http://127.0.0.1:9', 'fenêtre', 'vide', 'sans impression', 'page', 'fermée']);
    expect(made.preferences).toMatchObject({ show: false, session: true, sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true });
    for (const permission of ['media', 'notifications', 'geolocation', 'openExternal', 'clipboard-read', 'midi', 'une-nouvelle']) {
      const answer = vi.fn();
      made.handlers['demande']!(null as never, permission as never, answer as never);
      expect(answer.mock.calls, permission).toEqual([[false]]);
      expect(made.handlers['vérification']!(null as never, permission as never), permission).toBe(false);
    }
    expect(made.handlers['appareil']!()).toBe(false);
    expect(made.handlers['écran']).toBeNull();
    const event = { preventDefault: vi.fn() };
    made.handlers['will-download']!(event as never);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('une page qui part toute seule sur Internet est retenue et refusée ; vers une page du disque, non (contrôle du 31/12)', async () => {
    writeFileSync(join(root, 'index.html'), '<p>Bonjour</p>');
    made.goes = 'https://x.test/a';
    expect(await verifySimplePage(root)).toEqual({ ok: false, detail: 'La page appelle Internet ou le réseau : https://x.test/a' });
    expect(made.order).toContain('retenue');
    made.goes = 'file:///C:/projets/page/index.html#bas';
    expect(await verifySimplePage(root)).toMatchObject({ ok: true });
  });

  it('le disque de ce PC, rien d’autre', () => {
    for (const url of ['file:///C:/projets/page/index.html', 'data:image/png;base64,AA', 'blob:null/1', 'about:blank']) expect(staysOnDisk(url), url).toBe(true);
    for (const url of ['https://x.test/a', 'http://127.0.0.1:11434/api', 'wss://x.test', 'ftp://x.test', 'file://serveur/partage/a.png', 'file:////serveur/partage/a.png', 'ms-settings:privacy']) expect(staysOnDisk(url), url).toBe(false);
  });
});
