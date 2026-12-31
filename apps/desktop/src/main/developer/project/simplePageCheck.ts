import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BrowserWindow, session, type Session } from 'electron';
import { simplePageProblem } from '@jarvis/core';

/** Seul le disque de ce PC : ni Internet, ni un dossier partagé du réseau (`file://serveur/…`). */
export function staysOnDisk(url: string): boolean {
  return /^(?:file:\/\/\/(?![\\/])|data:|blob:|about:)/i.test(url);
}

/**
 * La page est écrite par un modèle et ouverte sans clic : elle n'obtient rien. Electron accorde tout tant que rien n'est posé,
 * et la caméra s'allumait sans que rien ne se voie (carte 03z).
 */
export async function refuseEverything(target: Session, outside: (url: string) => void, refused: (permission: string) => void): Promise<void> {
  target.setPermissionRequestHandler((_contents, permission, answer) => {
    refused(permission);
    answer(false);
  });
  target.setPermissionCheckHandler(() => false);
  target.setDevicePermissionHandler(() => false);
  target.setDisplayMediaRequestHandler(null);
  target.on('will-download', (event) => event.preventDefault());
  target.webRequest.onBeforeRequest((details, next) => {
    const allowed = staysOnDisk(details.url);
    if (!allowed) outside(details.url);
    next({ cancel: !allowed });
  });
  // WebTransport et WebRTC en TCP ne passent pas par `webRequest` (relecture du 31/12) : tout part vers une porte fermée.
  await target.setProxy({ proxyRules: 'http://127.0.0.1:9', proxyBypassRules: '<-loopback>' });
}

/** `print()` à l'ouverture montrerait une boîte de Windows, et une voix de synthèse parlerait : neutralisés avant tout script. */
async function withoutPrinting(win: BrowserWindow): Promise<void> {
  const { debugger: tools } = win.webContents;
  // Sans une première page, la fenêtre n'a pas encore de quoi répondre à la commande.
  await win.loadURL('about:blank');
  tools.attach('1.3');
  await tools.sendCommand('Page.enable');
  await tools.sendCommand('Page.addScriptToEvaluateOnNewDocument', {
    source: 'window.print = () => undefined; if (window.SpeechSynthesis) SpeechSynthesis.prototype.speak = () => undefined;',
  });
}

/**
 * Page simple (carte 03c) : ouverte depuis le disque, comme un double-clic, dans
 * une fenêtre cachée et sans réseau. Une page blanche ou une erreur compte comme un essai rouge.
 */
export async function verifySimplePage(
  root: string,
  timeoutMs = 15_000,
): Promise<{ ok: boolean; detail: string }> {
  const index = join(root, 'index.html');
  if (!existsSync(index)) return { ok: false, detail: 'index.html manque : rien à ouvrir.' };
  // Electron ouvre des modules du disque qu'un navigateur refuse : la lecture passe d'abord.
  const problem = simplePageProblem(await readFile(index, 'utf8'), (path) =>
    existsSync(join(root, path)),
  );
  if (problem) return { ok: false, detail: problem };
  const errors: string[] = [];
  // Une session neuve, en mémoire, fermée avant que la page existe.
  const alone = session.fromPartition(`page-${randomUUID()}`, { cache: false });
  const refused = new Set<string>();
  const outside = (url: string): void => void errors.push(`La page appelle Internet ou le réseau : ${url.slice(0, 160)}`);
  await refuseEverything(
    alone,
    outside,
    (permission) => refused.add(permission),
  );
  const win = new BrowserWindow({
    show: false,
    // `disableDialogs` : un `alert()` à l'ouverture attendrait un clic que personne ne peut faire.
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, disableDialogs: true, session: alone },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    // Arrêtée ici, la page n'atteint pas `webRequest` : sans le dire, une page qui part sur Internet passait pour bonne.
    win.webContents.on('will-navigate', (event, url) => {
      event.preventDefault();
      if (!staysOnDisk(url)) outside(url);
    });
    win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    win.webContents.setAudioMuted(true);
    win.webContents.on('console-message', (event) => {
      if (event.level !== 'error') return;
      // Le refus vient de cette vérification, pas d'un défaut de la page : le modèle n'a rien à corriger.
      if (refused.size && /NotAllowed|denied|refus/i.test(event.message)) return;
      errors.push(event.message.slice(0, 240));
    });
    win.webContents.on('render-process-gone', (_event, details) => {
      errors.push(`La page s’est arrêtée : ${details.reason}.`);
    });
    const text = await Promise.race([
      withoutPrinting(win)
        .then(() => win.loadURL(pathToFileURL(index).href))
        .then(() => new Promise((resolve) => setTimeout(resolve, 300)))
        .then(
          () =>
            win.webContents.executeJavaScript(
              `document.body.innerText.trim() || (document.querySelector('input,button,canvas,svg,img') ? 'ok' : '')`,
            ) as Promise<string>,
        ),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('la page ne répond pas')), timeoutMs);
      }),
    ]);
    if (!text) errors.push('La page s’ouvre blanche.');
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
    win.destroy();
  }
  return errors.length
    ? { ok: false, detail: errors[0]! }
    : { ok: true, detail: 'page ouverte depuis le disque, sans Internet : elle s’affiche' };
}
