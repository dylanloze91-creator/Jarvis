/** Un gardien pour de vrai, dans son propre programme, avec un faux Claude Code et un vrai dépôt git. */
import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Lien, joindre } from '../electron/lien.mjs';
import { lireReglages } from '../electron/reglages.mjs';
import { preparer } from './faux-depot.mjs';

export const attendre = async (f, quoi, ms = 15_000) => {
  for (const fin = Date.now() + ms; Date.now() < fin; ) {
    const x = await f();
    if (x) return x;
    await new Promise((r) => setTimeout(r, 60));
  }
  assert.fail(`trop long : ${quoi}`);
};

export async function monde({ sansGardien = false, ...options } = {}) {
  const m = await preparer(options);
  Object.assign(process.env, { FAUX_CLAUDE: m.racine, BUREAU_BATTEMENT: '400' });
  const secrets = {}; // ce que la fenêtre confierait
  const lien = new Lien(m.donnees, async () => secrets);
  const g = (q) => lien.demander(q);
  const voir = (cle) => g({ geste: 'attendre', v: -1, ouverte: cle });
  const fil = async (cle) => (await voir(cle)).fil.change;
  const repos = (cle) => attendre(async () => ['repos', 'panne'].includes((await voir(cle)).gens[cle]?.maintenant.genre) && voir(cle), 'au repos');
  const embaucher = async (nom = 'Nora') => {
    const { cle, refus } = await g({ geste: 'embaucher', nom, modele: 'sonnet' });
    assert.equal(refus, undefined);
    await attendre(async () => (await fil(cle)).some((e) => e.genre === 'lui' && !e.encours), 'son bonjour');
    await repos(cle);
    return cle;
  };
  /** Windows ne laisse pas effacer le dossier d'un programme qui finit : on attend sa fin. Sans lui parler, ça le réveillerait. */
  const ranger = async () => {
    const dernier = /prêt \((\d+)\)(?![\s\S]*prêt)/.exec(await readFile(join(m.donnees, 'agents', 'gardien.txt'), 'utf8').catch(() => ''))?.[1];
    if (dernier) await attendre(() => !vit(Number(dernier)), 'le gardien s’arrête');
    await rm(m.racine, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
  };
  /** Des réglages de plus, comme si le patron les avait écrits. */
  const regler = async (x) => writeFile(join(m.donnees, 'reglages.json'), JSON.stringify({ ...JSON.parse(await readFile(join(m.donnees, 'reglages.json'), 'utf8')), ...x }));
  if (!sansGardien) await lien.ouvrir();
  return { ...m, secrets, regler, lus: await lireReglages(m.donnees), lien, g, ranger, voir, fil, repos, embaucher, pid: async () => (await joindre(m.donnees, { geste: 'bonjour' })).pid };
}
export const vit = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
