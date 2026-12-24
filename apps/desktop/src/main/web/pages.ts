import dns from 'node:dns/promises';
import { checkUrlSafety, extractReadableText, fetchPublicText, isPrivateIpAddress } from '@jarvis/core';

/**
 * Regarder une adresse avant de l'ouvrir dans le navigateur (`page_ouvrir`, outils manquants, lot 3a,
 * 24 décembre 2026). Rien n'est ouvert ici : l'adresse est refusée si elle mène au PC ou au réseau de
 * la maison, et un site ou une page qui n'existe pas est dit avant la carte de confirmation.
 */
export type PageCheck =
  | { ok: true; title?: string }
  | { ok: false; why: 'privee' | 'introuvable' | 'absente' | 'hors-ligne'; detail: string };

/** Un site lent ne retarde pas la carte : passé ce délai, la page est ouverte sans connaître son titre. */
export const PAGE_CHECK_MS = 3_000;
/** Un nom qui répond toujours quand le PC est en ligne : départage « site inconnu » et « pas d'Internet ». */
const ALWAYS_THERE = 'www.google.com';

export interface PageCheckDeps {
  lookup?: (hostname: string) => Promise<{ address: string }[]>;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export async function checkPage(url: string, deps: PageCheckDeps = {}): Promise<PageCheck> {
  const lookup = deps.lookup ?? ((hostname: string) => dns.lookup(hostname, { all: true }));
  /** L'adresse, et chacune de ses redirections : jamais le PC ni le réseau de la maison. */
  const problem = async (address: string): Promise<Extract<PageCheck, { ok: false }> | null> => {
    const safety = checkUrlSafety(address);
    if (!safety.allowed) return { ok: false, why: 'privee', detail: safety.reason ?? 'adresse refusée' };
    try {
      const records = await lookup(new URL(address).hostname);
      // Un nom public qui mène à une adresse privée : refusé comme l'adresse elle-même.
      return records.some((record) => isPrivateIpAddress(record.address)) ? { ok: false, why: 'privee', detail: 'le nom mène à une adresse privée' } : null;
    } catch (error) {
      const detail = (error as NodeJS.ErrnoException).code ?? String(error);
      const online = await lookup(ALWAYS_THERE).then(
        () => true,
        () => false,
      );
      return { ok: false, why: online ? 'introuvable' : 'hors-ligne', detail };
    }
  };
  const first = await problem(url);
  if (first) return first;
  let redirected: Extract<PageCheck, { ok: false }> | null = null;
  const page = await fetchPublicText(url, {
    timeoutMs: PAGE_CHECK_MS,
    maxRetries: 0,
    readLimit: 300_000,
    guard: async (address) => {
      const found = address === url ? null : await problem(address);
      if (found?.why === 'privee') redirected = found;
      return found ? { allowed: false, reason: found.detail } : { allowed: true };
    },
    ...(deps.signal ? { signal: deps.signal } : {}),
    ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
  });
  if (redirected) return redirected;
  if (page.ok) {
    const title = extractReadableText(page.text, 200).title;
    return { ok: true, ...(title ? { title } : {}) };
  }
  if (page.status === 404 || page.status === 410) return { ok: false, why: 'absente', detail: page.technicalDetail };
  // Site lent, ou qui refuse les robots (403) : le navigateur, lui, l'ouvrira.
  return { ok: true };
}
