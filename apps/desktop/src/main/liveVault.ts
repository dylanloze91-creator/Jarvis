import { spawn } from 'node:child_process';
import { createDecipheriv } from 'node:crypto';

/**
 * Ouvrir le coffre de Jarvis Live depuis Jarvis Test (2 décembre 2026).
 *
 * `safeStorage` chiffre avec une clé propre à chaque dossier de données (`Local State`,
 * `os_crypt.encrypted_key`, elle-même protégée par Windows pour ce compte). Jarvis Test ne pouvait
 * donc jamais lire `coffre.bin` de Live : « Recopier depuis Jarvis Live » copiait les réglages sans
 * les clés (`illisible : coffre.bin` dans `logs/copie-live.log`).
 *
 * Ici : la clé de Live est rouverte par Windows (même compte, même PC), le coffre est déchiffré en
 * mémoire, et l'appelant le referme avec la clé de Test. Rien n'est écrit chez Live. Ni la clé ni
 * le clair ne vont dans un fichier, un journal ou un message d'erreur.
 */

const PREFIXE_CLE = Buffer.from('DPAPI', 'latin1');
const PREFIXE_V10 = Buffer.from('v10', 'latin1');
const NONCE = 12;
const SCEAU = 16;

/** La clé de Live telle que `Local State` la garde (encore protégée par Windows), ou `null`. */
export function cleProtegeeDeLocalState(texte: string): Buffer | null {
  let valeur: unknown;
  try {
    valeur = JSON.parse(texte);
  } catch {
    return null;
  }
  const brut = (valeur as { os_crypt?: { encrypted_key?: unknown } } | null)?.os_crypt?.encrypted_key;
  if (typeof brut !== 'string' || !brut) return null;
  const octets = Buffer.from(brut, 'base64');
  if (octets.length <= PREFIXE_CLE.length || !octets.subarray(0, PREFIXE_CLE.length).equals(PREFIXE_CLE)) return null;
  return octets.subarray(PREFIXE_CLE.length);
}

/** Déchiffre un texte de `safeStorage` (« v10 », AES-256-GCM) avec sa clé. `null` : pas lisible. */
export function ouvrirV10(octets: Uint8Array, cle: Uint8Array): string | null {
  const b = Buffer.from(octets);
  if (cle.length !== 32) return null;
  if (b.length < PREFIXE_V10.length + NONCE + SCEAU) return null;
  if (!b.subarray(0, PREFIXE_V10.length).equals(PREFIXE_V10)) return null;
  try {
    const nonce = b.subarray(PREFIXE_V10.length, PREFIXE_V10.length + NONCE);
    const sceau = b.subarray(b.length - SCEAU);
    const corps = b.subarray(PREFIXE_V10.length + NONCE, b.length - SCEAU);
    const dechiffre = createDecipheriv('aes-256-gcm', cle, nonce);
    dechiffre.setAuthTag(sceau);
    return Buffer.concat([dechiffre.update(corps), dechiffre.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Script constant : rien d'extérieur n'y entre. La clé protégée arrive par l'entrée standard, la
 * clé rouverte repart par la sortie standard (un tube, jamais un fichier).
 */
export const SCRIPT_OUVRIR_CLE = [
  "$ErrorActionPreference = 'Stop'",
  'Add-Type -AssemblyName System.Security',
  '$entree = [Console]::In.ReadLine()',
  '$octets = [Convert]::FromBase64String($entree)',
  "$clair = [System.Security.Cryptography.ProtectedData]::Unprotect($octets, $null, 'CurrentUser')",
  '[Console]::Out.Write([Convert]::ToBase64String($clair))',
].join('; ');

export type OuvrirCle = (protegee: Buffer) => Promise<Buffer | null>;

/** Demande à Windows de rouvrir la clé (compte courant). `null` hors Windows ou en cas d'échec. */
export const ouvrirCleWindows: OuvrirCle = (protegee) =>
  new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve(null);
      return;
    }
    let sortie = '';
    let fini = false;
    const rendre = (valeur: Buffer | null): void => {
      if (fini) return;
      fini = true;
      clearTimeout(garde);
      resolve(valeur);
    };
    const enfant = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT_OUVRIR_CLE],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
    );
    const garde = setTimeout(() => {
      enfant.kill();
      rendre(null);
    }, 15_000);
    enfant.stdout.setEncoding('utf8');
    enfant.stdout.on('data', (morceau: string) => {
      if (sortie.length < 4096) sortie += morceau;
    });
    enfant.on('error', () => rendre(null));
    enfant.on('close', (code) => {
      const cle = code === 0 ? Buffer.from(sortie.trim(), 'base64') : null;
      rendre(cle && cle.length === 32 ? cle : null);
    });
    enfant.stdin.on('error', () => undefined);
    enfant.stdin.end(`${protegee.toString('base64')}\n`);
  });

/**
 * Le clair du coffre de Live, ou `null`. `localState` et `coffre` sont les contenus lus chez Live.
 * Le clair doit être un objet JSON : un déchiffrement « réussi » sur autre chose n'est pas un coffre.
 */
export async function clairDuCoffreDeLive(
  localState: string,
  coffre: Uint8Array,
  ouvrirCle: OuvrirCle = ouvrirCleWindows,
): Promise<string | null> {
  const protegee = cleProtegeeDeLocalState(localState);
  if (!protegee) return null;
  const cle = await ouvrirCle(protegee);
  if (!cle) return null;
  try {
    const clair = ouvrirV10(coffre, cle);
    if (clair === null) return null;
    const valeur: unknown = JSON.parse(clair);
    return valeur && typeof valeur === 'object' && !Array.isArray(valeur) ? clair : null;
  } catch {
    return null;
  } finally {
    cle.fill(0);
  }
}
