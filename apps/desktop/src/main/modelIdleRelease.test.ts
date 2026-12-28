/**
 * Ces essais simulent Ollama (liste des modèles chargés, déchargement). Aucun vrai modèle.
 */
import { describe, expect, it } from 'vitest';
import { MODEL_IDLE_RELEASE_MS, parseSettings } from '@jarvis/core';
import { ModelIdleRelease, releaseBeforeQuit } from './modelIdleRelease.js';

const settings = parseSettings({ provider: 'ollama', model: 'qwen2.5:3b', orchestra: { enabled: true, brain: 'qwen2.5:7b' } });

function fauxOllama(charges: string[]) {
  const appels: string[] = [];
  const faux = (async (url: string | URL | Request, init?: RequestInit) => {
    const adresse = String(url);
    if (adresse.endsWith('/api/ps')) {
      appels.push('liste');
      return new Response(JSON.stringify({ models: charges.map((name) => ({ name })) }));
    }
    const corps = JSON.parse(String(init?.body)) as { model: string; keep_alive: number };
    appels.push(`décharge ${corps.model} (${corps.keep_alive})`);
    const i = charges.indexOf(corps.model);
    if (i >= 0) charges.splice(i, 1);
    return new Response('{}');
  }) as typeof fetch;
  return { faux, appels };
}

function monter(charges: string[], options: { busy?: () => boolean } = {}) {
  let maintenant = 1_000_000;
  const ollama = fauxOllama(charges);
  const lignes: string[] = [];
  const repos = new ModelIdleRelease({
    getSettings: () => settings,
    busy: options.busy ?? (() => false),
    fetch: ollama.faux,
    now: () => maintenant,
    log: (ligne) => lignes.push(ligne),
  });
  return { repos, appels: ollama.appels, lignes, avancer: (ms: number) => (maintenant += ms) };
}

describe('modèles libérés après usage (Ollama simulé)', () => {
  it('avant dix minutes sans usage : rien n’est demandé à Ollama', async () => {
    const { repos, appels, avancer } = monter(['qwen2.5:7b']);
    avancer(MODEL_IDLE_RELEASE_MS - 1_000);
    expect(await repos.check()).toEqual([]);
    expect(appels).toEqual([]);
  });

  it('après dix minutes : le modèle de la discussion est déchargé, pas celui d’un autre', async () => {
    const charges = ['qwen2.5:7b', 'qwen2.5vl:3b'];
    const { repos, appels, lignes, avancer } = monter(charges);
    avancer(MODEL_IDLE_RELEASE_MS);
    expect(await repos.check()).toEqual(['qwen2.5:7b']);
    expect(appels).toEqual(['liste', 'décharge qwen2.5:7b (0)']);
    expect(charges).toEqual(['qwen2.5vl:3b']);
    expect(lignes.join(' ')).toMatch(/qwen2\.5:7b libéré/);
  });

  it('une fois libéré, plus rien n’est demandé jusqu’au prochain usage', async () => {
    const { repos, appels, avancer } = monter(['qwen2.5:7b']);
    avancer(MODEL_IDLE_RELEASE_MS);
    await repos.check();
    avancer(60_000);
    await repos.check();
    await repos.check();
    expect(appels).toEqual(['liste', 'décharge qwen2.5:7b (0)']);
  });

  it('un usage remet le compteur à zéro', async () => {
    const charges = ['qwen2.5:7b'];
    const { repos, appels, avancer } = monter(charges);
    avancer(MODEL_IDLE_RELEASE_MS - 60_000);
    repos.noteUse();
    avancer(MODEL_IDLE_RELEASE_MS - 60_000);
    expect(await repos.check()).toEqual([]);
    expect(appels).toEqual([]);
    avancer(60_000);
    expect(await repos.check()).toEqual(['qwen2.5:7b']);
  });

  it('pendant un tour, une mission ou une image : jamais de déchargement', async () => {
    let occupe = true;
    const { repos, appels, avancer } = monter(['qwen2.5:7b'], { busy: () => occupe });
    avancer(3 * MODEL_IDLE_RELEASE_MS);
    expect(await repos.check()).toEqual([]);
    expect(repos.idle()).toBe(false);
    expect(appels).toEqual([]);
    occupe = false;
    expect(await repos.check()).toEqual(['qwen2.5:7b']);
  });

  it('à la fermeture de Jarvis : libérés tout de suite, sans attendre dix minutes', async () => {
    const charges = ['qwen2.5:7b'];
    const { repos, appels } = monter(charges);
    expect(await repos.releaseNow()).toEqual(['qwen2.5:7b']);
    expect(appels).toEqual(['liste', 'décharge qwen2.5:7b (0)']);
  });

  it('en quittant : la sortie attend la demande de déchargement (essai 4 de la 5.0.82), au plus quelques secondes', async () => {
    const charges = ['qwen2.5:7b'];
    const { repos, appels } = monter(charges);
    await releaseBeforeQuit(() => repos.releaseNow());
    // Avant, Jarvis quittait entre la liste et la demande : le 7B restait chargé.
    expect(appels).toEqual(['liste', 'décharge qwen2.5:7b (0)']);
    // Ollama qui ne répond pas : Jarvis quitte quand même, sans erreur.
    const debut = Date.now();
    await releaseBeforeQuit(() => new Promise(() => undefined), 50);
    expect(Date.now() - debut).toBeLessThan(2000);
    await releaseBeforeQuit(() => Promise.reject(new Error('Ollama arrêté')), 50);
  });

  it('Ollama arrêté : pas d’erreur, et un nouvel essai au contrôle suivant', async () => {
    let maintenant = 0;
    let panne = true;
    const repos = new ModelIdleRelease({
      getSettings: () => settings,
      busy: () => false,
      now: () => maintenant,
      fetch: (async () => {
        if (panne) throw new Error('ECONNREFUSED');
        return new Response(JSON.stringify({ models: [] }));
      }) as typeof fetch,
    });
    maintenant = MODEL_IDLE_RELEASE_MS;
    expect(await repos.check()).toEqual([]);
    panne = false;
    expect(await repos.check()).toEqual([]);
  });
});

describe('une carte graphique par modèle : les serveurs de Jarvis sont libérés eux aussi', () => {
  function serveurs(charges: Record<string, string[]>, arretes: string[] = []) {
    const appels: string[] = [];
    const faux = (async (url: string | URL | Request, init?: RequestInit) => {
      const adresse = new URL(String(url));
      if (arretes.includes(adresse.origin)) throw new Error('ECONNREFUSED');
      const liste = (charges[adresse.origin] ??= []);
      if (adresse.pathname === '/api/ps') return new Response(JSON.stringify({ models: liste.map((name) => ({ name })) }));
      const corps = JSON.parse(String(init?.body)) as { model: string; keep_alive: number };
      appels.push(`${adresse.port} décharge ${corps.model}`);
      charges[adresse.origin] = liste.filter((name) => name !== corps.model);
      return new Response('{}');
    }) as typeof fetch;
    return { faux, appels };
  }

  it('au repos : le 7B est libéré sur le serveur de sa carte, comme sur le serveur habituel', async () => {
    let maintenant = 1_000_000;
    const charges = { 'http://127.0.0.1:11434': ['qwen2.5vl:3b'], 'http://127.0.0.1:11435': ['qwen2.5:7b'], 'http://127.0.0.1:11436': [] as string[] };
    const { faux, appels } = serveurs(charges);
    const repos = new ModelIdleRelease({
      getSettings: () => settings,
      busy: () => false,
      extraBaseUrls: () => ['http://127.0.0.1:11435', 'http://127.0.0.1:11436/'],
      fetch: faux,
      now: () => maintenant,
    });
    maintenant += MODEL_IDLE_RELEASE_MS;
    expect(await repos.check()).toEqual(['qwen2.5:7b']);
    expect(appels).toEqual(['11435 décharge qwen2.5:7b']);
    expect(charges['http://127.0.0.1:11434']).toEqual(['qwen2.5vl:3b']);
  });

  it('un serveur de Jarvis arrêté entre-temps ne bloque pas la libération des autres', async () => {
    let maintenant = 1_000_000;
    const charges = { 'http://127.0.0.1:11434': ['qwen2.5:7b'] };
    const { faux, appels } = serveurs(charges, ['http://127.0.0.1:11435']);
    const repos = new ModelIdleRelease({
      getSettings: () => settings,
      busy: () => false,
      extraBaseUrls: () => ['http://127.0.0.1:11435'],
      fetch: faux,
      now: () => maintenant,
    });
    maintenant += MODEL_IDLE_RELEASE_MS;
    expect(await repos.check()).toEqual(['qwen2.5:7b']);
    expect(appels).toEqual(['11434 décharge qwen2.5:7b']);
  });
});

describe('Jarvis d’essai : les modèles des autres', () => {
  it('ne décharge pas, même en quittant, un modèle qu’il n’a pas chargé', async () => {
    const ollama = fauxOllama(['qwen2.5:7b', 'qwen2.5:3b']);
    const repos = new ModelIdleRelease({
      getSettings: () => settings,
      busy: () => false,
      fetch: ollama.faux,
      spare: (modele) => modele === 'qwen2.5:7b',
    });
    await repos.releaseNow();
    expect(ollama.appels).not.toContain('décharge qwen2.5:7b (0)');
    expect(ollama.appels).toContain('décharge qwen2.5:3b (0)');
  });
});

describe('un jeu s’ouvre', () => {
  it('libère sans attendre dix minutes, même avec une mission en pause, et jamais au milieu d’une réponse', async () => {
    let parle = true;
    const { repos, appels } = monter(['qwen2.5:7b', 'qwen2.5vl:3b'], { busy: () => true });
    expect(await repos.releaseForGame(() => parle)).toBe(false);
    expect(appels).toEqual([]);
    parle = false;
    expect(await repos.releaseForGame(() => parle)).toBe(true);
    expect(appels).toEqual(['liste', 'décharge qwen2.5:7b (0)']);
  });
});
