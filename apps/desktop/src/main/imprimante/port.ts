/** Ce dont les outils de l'équipe Imprimante ont besoin (`tools/equipes/imprimante.ts`), sur ce PC. */
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MoonrakerClient, phoneMayStartPrint, type Settings } from '@jarvis/core';
import { adresseImprimante } from '../atelier/atelierPC.js';
import type { TeamPrinterPort } from '../tools/equipes/imprimante.js';

/** Lire l'imprimante : vite, ou elle est éteinte. */
export const PRINTER_READ_TIMEOUT_MS = 5_000;
/** Un ordre peut attendre la fin d'un mouvement : la réponse de Moonraker vient après. */
export const PRINTER_ORDER_TIMEOUT_MS = 60_000;

/** `fetch` borné, qui ne suit aucune redirection : la clé et les ordres ne sortent pas de l'adresse réglée. */
export function boundedFetch(fetchImpl: typeof fetch, timeoutMs: number): typeof fetch {
  return (input, init) => fetchImpl(input, { ...init, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
}

/** L'imprimante de l'atelier : même réglage, même adresse, réseau de la maison seulement. `null` : coupée. */
export function printerClient(printer: Settings['printer'], fetchImpl: typeof fetch = fetch, timeoutMs = PRINTER_READ_TIMEOUT_MS): MoonrakerClient | null {
  const address = adresseImprimante(printer, true);
  return address ? new MoonrakerClient(address, printer?.apiKey ?? '', boundedFetch(fetchImpl, timeoutMs)) : null;
}

/** `.jpg` ou `.png`, d'après les premiers octets ; `null` : ce n'est pas une image. */
export function pictureExtension(bytes: Uint8Array): 'jpg' | 'png' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 ? 'png' : null;
}

export interface PrinterPortDeps {
  getSettings(): Settings;
  /** Dossier des captures (`Images\Jarvis`) : le téléphone peut en recevoir les photos. */
  photoFolder(): string;
  openPath(path: string): Promise<string>;
  phone: TeamPrinterPort['phone'];
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

const two = (value: number): string => String(value).padStart(2, '0');

export function createPrinterPort(deps: PrinterPortDeps): TeamPrinterPort {
  const client = (timeoutMs?: number): MoonrakerClient => {
    const found = printerClient(deps.getSettings().printer, deps.fetchImpl, timeoutMs);
    if (!found) throw new Error('imprimante non réglée');
    return found;
  };
  return {
    configured: () => adresseImprimante(deps.getSettings().printer, true) !== null,
    phoneMayStart: () => phoneMayStartPrint(deps.getSettings().printer),
    report: () => client().report(),
    files: () => client().files(),
    slicerSeconds: (filename) => client().slicerSeconds(filename),
    order: (action) => client(PRINTER_ORDER_TIMEOUT_MS).order(action),
    photo: async () => {
      const printer = client();
      const camera = (await printer.webcams())[0];
      if (!camera) return 'none';
      const bytes = await printer.snapshot(camera);
      const extension = pictureExtension(bytes);
      if (!extension) throw new Error('la caméra n’a pas renvoyé une image');
      const at = (deps.now ?? (() => new Date()))();
      const stamp = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}`;
      const path = join(deps.photoFolder(), `imprimante-${stamp}.${extension}`);
      await mkdir(deps.photoFolder(), { recursive: true });
      await writeFile(path, bytes);
      if ((await stat(path)).size !== bytes.byteLength) throw new Error('photo mal écrite');
      return { path };
    },
    openPath: (path) => deps.openPath(path),
    phone: deps.phone,
  };
}
