/**
 * Le rapport et les cartes de l'équipe, lus sur le dépôt public (carte 11c) : adresses fixes, lecture seule,
 * aucun jeton, rien de l'utilisateur dans la demande. Tout vient du même commit.
 */
import { readTeamCard, readTeamReport, type TeamCard, type TeamState } from '@jarvis/core';

const API = 'https://api.github.com/repos/dylanloze91-creator/Jarvis';
const RAW = 'https://raw.githubusercontent.com/dylanloze91-creator/Jarvis';
const BRANCH = 'claude/equipe';
const TIMEOUT_MS = 20_000;
const MAX_CHARS = 400_000;
const AT_ONCE = 8;

export async function readTeam(fetchImpl: typeof fetch = fetch): Promise<TeamState> {
  const get = async (url: string): Promise<string> => {
    const response = await fetchImpl(url, { headers: { 'User-Agent': 'Jarvis' }, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`le dépôt a répondu ${response.status}`);
    const text = await response.text();
    if (text.length > MAX_CHARS) throw new Error('fichier trop gros');
    return text;
  };
  const json = async (path: string): Promise<unknown> => JSON.parse(await get(`${API}${path}`));

  const commit = (await json(`/git/ref/heads/${BRANCH}`)) as { object?: { sha?: unknown } };
  const sha = commit.object?.sha;
  if (typeof sha !== 'string' || !/^[0-9a-f]{40}$/.test(sha)) throw new Error('branche de l’équipe introuvable');
  const [history, listing, report] = await Promise.all([
    json(`/commits?path=equipe/RAPPORT.md&sha=${sha}&per_page=1`),
    json(`/contents/equipe/taches?ref=${sha}`),
    get(`${RAW}/${sha}/equipe/RAPPORT.md`),
  ]);
  const written = Date.parse((history as Array<{ commit?: { committer?: { date?: string } } }>)[0]?.commit?.committer?.date ?? '');
  if (!Number.isFinite(written) || !Array.isArray(listing)) throw new Error('rapport de l’équipe illisible');
  const names = (listing as Array<{ name?: unknown }>).map((one) => one.name).filter((name): name is string => typeof name === 'string' && /^[\w-]+\.md$/.test(name));
  const cards: TeamCard[] = [];
  for (let first = 0; first < names.length; first += AT_ONCE) {
    const texts = await Promise.all(names.slice(first, first + AT_ONCE).map(async (name) => readTeamCard(name, await get(`${RAW}/${sha}/equipe/taches/${name}`))));
    cards.push(...texts.filter((card) => card !== null));
  }
  if (!cards.length) throw new Error('aucune carte lue');
  return { commit: sha, reportAt: written, report: readTeamReport(report), cards };
}
