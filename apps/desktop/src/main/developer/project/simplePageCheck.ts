import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BrowserWindow } from 'electron';
import { simplePageProblem } from '@jarvis/core';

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
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, partition: `page-${Date.now()}` },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.session.webRequest.onBeforeRequest((details, next) => {
      const outside = /^(?:https?|wss?):/i.test(details.url);
      if (outside) errors.push(`La page appelle Internet : ${details.url.slice(0, 160)}`);
      next({ cancel: outside });
    });
    win.webContents.on('console-message', (event) => {
      if (event.level === 'error') errors.push(event.message.slice(0, 240));
    });
    win.webContents.on('render-process-gone', (_event, details) => {
      errors.push(`La page s’est arrêtée : ${details.reason}.`);
    });
    const text = await Promise.race([
      win
        .loadFile(index)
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
