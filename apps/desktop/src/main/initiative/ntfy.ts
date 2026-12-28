import { readFile } from 'node:fs/promises';
import { checkNtfyAddress, ntfyRequest, type NtfyMessage } from '@jarvis/core';

/** Là où « Jarvis Test » garde l'adresse de sa notification d'impression. Lu seulement au clic de l'utilisateur. */
export const PRINTER_NTFY_FILE = 'C:/dev/jarvis-data/yeux/veille/notification.json';
export const NTFY_TIMEOUT_MS = 10_000;

export type NtfyResult = { ok: true } | { ok: false; error: string };

/**
 * Envoie une notification. L'adresse ne sort que vers son serveur : jamais dans une erreur, jamais vers
 * une redirection.
 */
export async function sendNtfy(address: string, message: NtfyMessage, fetchImpl: typeof fetch = fetch, timeoutMs = NTFY_TIMEOUT_MS): Promise<NtfyResult> {
  const to = checkNtfyAddress(address);
  if (!to.ok) return to;
  const { url, body } = ntfyRequest(to, message);
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.ok) return { ok: true };
    if (response.status === 429) return { ok: false, error: 'Le serveur ntfy a reçu trop de messages : réessaie plus tard.' };
    if (response.status === 401 || response.status === 403) return { ok: false, error: 'Le serveur ntfy refuse d’écrire sur ce sujet.' };
    return { ok: false, error: `Le serveur ntfy a répondu ${response.status}.` };
  } catch (error) {
    const late = error instanceof Error && error.name === 'TimeoutError';
    return { ok: false, error: late ? 'Le serveur ntfy ne répond pas.' : 'Le serveur ntfy n’a pas pu être joint.' };
  }
}

/** L'adresse déjà utilisée pour l'imprimante, contrôlée. L'erreur ne la répète pas. */
export async function readPrinterNtfyAddress(file: string = PRINTER_NTFY_FILE): Promise<{ ok: true; address: string } | { ok: false; error: string }> {
  let saved: unknown;
  try {
    saved = (JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')) as { ntfy?: unknown } | null)?.ntfy;
  } catch {
    return { ok: false, error: 'Je n’ai pas trouvé l’adresse de l’imprimante sur ce PC.' };
  }
  const address = checkNtfyAddress(typeof saved === 'string' ? saved : '');
  return address.ok ? { ok: true, address: address.address } : { ok: false, error: 'L’adresse de l’imprimante n’est pas utilisable ici.' };
}
