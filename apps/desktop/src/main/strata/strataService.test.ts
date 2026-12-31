/**
 * Tâche 05d : le gardien de Qwen 4. Faux Strata, faux Ollama, faux processus : rien de vrai n'est lancé ni chargé.
 */
import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { parseSettings, type Settings } from '@jarvis/core';
import { StrataProcess, strataLaunchPlan, type StrataLaunchPlan } from './strataLauncher.js';
import { StrataService } from './strataService.js';

const STRATA = 'http://127.0.0.1:8099';
const OLLAMA = 'http://127.0.0.1:11434';
const GO = 1024 ** 3;
const LAUNCH = { enabled: true, dossier: 'D:\\strata\\controle', config: 'D:\\strata\\qwen4.json' };

interface Monde {
  /** Strata écoute-t-il ? */
  vivant: boolean;
  /** Qwen 4 chargé chez Strata / dans Ollama. */
  chezStrata: boolean;
  chezOllama: boolean;
  /** Strata refuse de décharger (occupé). */
  occupe: boolean;
  /** Strata répond une erreur à qui lui demande la carte. */
  bloque: boolean;
  /** Strata ne répond pas à temps (sauf aux demandes de texte) ; Ollama ne donne pas sa liste. */
  lent: boolean;
  ollamaMalade: false | 'lent' | 'erreur';
  /** Ce que Strata répond à une demande. */
  reponse: () => Response;
  appels: string[];
  /** Le plus de Qwen 4 chargés en même temps, vu à chaque appel : jamais plus d'un. */
  double: boolean;
  lances: StrataLaunchPlan[];
  tues: number;
  heure: number;
  libre: number;
  /** Le Strata lancé écoute-t-il une fois lancé ? */
  demarre: boolean;
}

/** Connexion refusée : plus personne à cette adresse. */
const refus = (): Error => Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });

const sse = (text: string): Response => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`);

function monde(strataSettings: Settings['strata'], more: Partial<Pick<Settings, 'vx' | 'provider'>> = {}, mayUnload = true) {
  const m: Monde = { vivant: true, chezStrata: false, chezOllama: false, occupe: false, bloque: false, lent: false, ollamaMalade: false, reponse: () => sse('par Strata'), appels: [], double: false, lances: [], tues: 0, heure: 1_000_000, libre: 48 * GO, demarre: true };
  const settings = { strata: strataSettings, provider: 'ollama', ...more } as Pick<Settings, 'strata' | 'vx' | 'provider'>;
  const voir = (): void => void (m.double ||= m.chezStrata && m.chezOllama);
  const net = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    m.appels.push(`${init?.method ?? 'GET'} ${url.replace(STRATA, 'strata').replace(OLLAMA, 'ollama')}`);
    if (url.startsWith('http://127.0.0.1:8100')) throw refus();
    if (url.startsWith(STRATA)) {
      if (!m.vivant) throw refus();
      if (m.lent && !url.includes('completions')) throw new DOMException('trop lent', 'TimeoutError');
      if (url.endsWith('/health')) return new Response(JSON.stringify({ service: 'strata', max_context: 131_072, loaded: m.chezStrata }));
      // Comme le vrai : une demande sans cet en-tête est refusée (vu par le testeur le 29/12).
      if (init?.method === 'POST' && new Headers(init.headers).get('content-type') !== 'application/json') return new Response('send application/json', { status: 415 });
      if (url.includes('/unload')) {
        m.appels.pop();
        m.appels.push('POST strata/unload');
        if (m.bloque) return new Response('boum', { status: 503 });
        if (m.occupe) return new Response(JSON.stringify({ status: 'busy' }), { status: 409 });
        const status = m.chezStrata ? 'unloaded' : 'not loaded';
        m.chezStrata = false;
        return new Response(JSON.stringify({ status }));
      }
      const reply = m.reponse();
      if (reply.ok) m.chezStrata = true;
      voir();
      return reply;
    }
    if (url.endsWith('/api/ps') && m.ollamaMalade) {
      if (m.ollamaMalade === 'lent') throw new DOMException('trop lent', 'TimeoutError');
      return new Response('boum', { status: 500 });
    }
    if (url.endsWith('/api/ps')) return new Response(JSON.stringify({ models: m.chezOllama ? [{ name: 'qwen4:35b-a3b', size: 26 * GO, size_vram: 6 * GO }] : [] }));
    const body = JSON.parse(String(init?.body ?? '{}')) as { keep_alive?: number };
    if (url.endsWith('/api/generate') && body.keep_alive === 0) {
      m.chezOllama = false;
      return new Response('{}');
    }
    m.chezOllama = true;
    voir();
    return new Response(`${JSON.stringify({ message: { content: 'par Ollama' }, done: true })}\n`);
  }) as typeof fetch;
  const child = (): ChildProcess => {
    const one = Object.assign(new EventEmitter(), { pid: 4242, exitCode: null as number | null, stdin: null, stderr: null, kill: () => true });
    // Un Strata qui ne démarre pas : son processus se termine aussitôt.
    if (!m.demarre) one.exitCode = 1;
    return one as unknown as ChildProcess;
  };
  const process = new StrataProcess({
    exists: () => true,
    spawnServer: (plan) => {
      m.lances.push(plan);
      m.vivant = m.demarre;
      m.chezStrata = false;
      return child();
    },
    killTree: async () => {
      m.tues += 1;
      m.vivant = false;
      m.chezStrata = false;
    },
  });
  const service = new StrataService();
  service.configure({ getSettings: () => settings, ollamaUrls: () => [OLLAMA], mayUnload: () => mayUnload, fetch: net, process, freeRam: () => m.libre, now: () => m.heure, sleep: async (ms) => void (m.heure += ms) });
  // Le `fetch` du service vise le vrai réseau pour Ollama : ici tout passe par le faux.
  const ask = async (model = 'qwen4:35b-a3b'): Promise<string> => {
    const { strataFetch } = await import('@jarvis/core');
    const response = await strataFetch(net, service.transport)(`${OLLAMA}/api/chat`, { method: 'POST', body: JSON.stringify({ model, messages: [] }) });
    const text = await response.text();
    return text.includes('par Ollama') ? 'ollama' : text.includes('par Strata') ? 'strata' : text;
  };
  return { m, service, ask, settings };
}

describe('Qwen 4 par Strata : le gardien (tâche 05d)', () => {
  it('sans le réglage, Jarvis est celui d’avant, et le réglage n’existe pas par défaut', async () => {
    expect(parseSettings({})).not.toHaveProperty('strata');
    const { m, service, ask } = monde(undefined);
    expect(await ask()).toBe('ollama');
    await service.sync();
    expect([m.appels, service.status().state, service.notice(), await service.release()]).toEqual([['POST ollama/api/chat'], 'coupe', null, true]);
  });

  it('allumé : Qwen 4 quitte Ollama avant de servir par Strata, et n’est jamais chargé deux fois', async () => {
    const { m, service, ask } = monde({ enabled: true });
    m.chezOllama = true;
    expect(await ask()).toBe('strata');
    expect(m.appels).toEqual(['GET strata/health', 'GET strata/health', 'GET ollama/api/ps', 'POST ollama/api/generate', 'GET ollama/api/ps', 'POST strata/v1/chat/completions']);
    expect(await ask()).toBe('strata');
    expect([m.double, service.status().state, service.contextLimit(), service.status().served]).toEqual([false, 'pret', 131_072, 2]);
  });

  it('Strata arrêté : Ollama sert, c’est dit et compté ; il n’est retenté qu’après trente secondes', async () => {
    const { m, service, ask } = monde({ enabled: true });
    m.vivant = false;
    expect(await ask()).toBe('ollama');
    expect(service.notice()).toBe('Strata ne répond pas : je passe par Ollama, ce sera plus lent');
    m.vivant = true;
    expect(await ask()).toBe('ollama');
    expect(service.status()).toMatchObject({ state: 'absent', relays: 2 });
    m.heure += 31_000;
    expect([service.notice(), await ask(), m.double, service.notice()]).toEqual([null, 'strata', false, null]);
  });

  it('Strata tombe en pleine demande : Ollama ne sert qu’une fois la carte rendue', async () => {
    const { m, service, ask } = monde({ enabled: true });
    expect(await ask()).toBe('strata');
    m.reponse = () => new Response('boum', { status: 500 });
    expect(await ask()).toBe('ollama');
    expect([m.double, m.chezStrata]).toEqual([false, false]);
    // Il garde la carte (occupé, lancé à la main) : rien n'est chargé dans Ollama, la demande échoue en le disant.
    const stuck = monde({ enabled: true });
    expect(await stuck.ask()).toBe('strata');
    stuck.m.reponse = () => new Response('boum', { status: 500 });
    stuck.m.occupe = true;
    await expect(stuck.ask()).rejects.toThrow('je ne charge pas mon grand modèle une seconde fois');
    expect([stuck.m.double, stuck.m.chezOllama]).toEqual([false, false]);
    expect(service.status().relays).toBe(1);
  });

  it('une réponse en cours chez Strata n’est jamais coupée : il dit « occupé », la carte est rendue après', async () => {
    const { m, service, ask } = monde({ enabled: true });
    expect(await ask()).toBe('strata');
    m.occupe = true;
    expect([await service.release(), m.chezStrata]).toEqual([false, true]);
    await service.hold(true);
    expect(m.chezStrata).toBe(true);
    m.occupe = false;
    expect([await service.release(), m.chezStrata]).toEqual([true, false]);
    await service.hold(false);
  });

  it('le réglage se coupe, ou VX s’allume : Strata rend la carte avant qu’Ollama serve ; occupé, rien n’est chargé à côté', async () => {
    const { m, ask, settings } = monde({ enabled: true });
    expect(await ask()).toBe('strata');
    settings.vx = { enabled: true } as Settings['vx'];
    m.occupe = true;
    await expect(ask()).rejects.toThrow('je ne charge pas mon grand modèle une seconde fois');
    expect(m.chezOllama).toBe(false);
    m.occupe = false;
    expect(await ask()).toBe('ollama');
    expect([m.double, m.chezStrata]).toEqual([false, false]);
  });

  it('un `/health` lent ne fait pas croire Strata tombé ; plus rien n’écoute : Ollama sert, sans double', async () => {
    const { m, service, ask } = monde({ enabled: true });
    expect(await ask()).toBe('strata');
    await service.sync();
    expect(service.status().state).toBe('pret');
    m.vivant = false;
    m.chezStrata = false;
    await service.sync();
    expect([service.status().state, await ask(), m.double]).toEqual(['absent', 'ollama', false]);
  });

  it('un serveur lent ou en erreur n’est jamais pris pour « rien de chargé » (vérificateur, 29/12)', async () => {
    // Strata chargé, lent à répondre pendant la surveillance : il sert toujours, Ollama ne charge rien.
    const slow = monde({ enabled: true });
    expect(await slow.ask()).toBe('strata');
    slow.m.lent = true;
    await slow.service.sync();
    expect([await slow.ask(), slow.m.double, slow.m.chezOllama]).toEqual(['strata', false, false]);
    // Strata muet quand on lui demande la carte, et lent : la carte n'est pas dite libre.
    expect(await slow.service.release()).toBe(false);
    // Ollama tient Qwen 4 et ne donne pas sa liste (lent, ou erreur 500) : Ollama sert, Strata ne charge rien.
    for (const malade of ['lent', 'erreur'] as const) {
      const { m, service, ask } = monde({ enabled: true });
      m.chezOllama = true;
      m.ollamaMalade = malade;
      expect([await ask(), m.double, m.chezStrata]).toEqual(['ollama', false, false]);
      expect(service.status().detail).toContain('Ollama ne dit pas');
    }
  });

  it('au démarrage, rien n’est tenu pour acquis : Qwen 4 déjà chez un Strata lancé par un autre (vérificateur, 22 h 17)', async () => {
    // Strata l'a chargé et tarde à le dire : la demande échoue en le disant, Ollama ne charge rien ; un jeu : pas dite libre.
    const slow = monde({ enabled: true });
    slow.m.chezStrata = true;
    slow.m.lent = true;
    await expect(slow.ask()).rejects.toThrow('je ne la charge pas ailleurs sans le savoir');
    expect([slow.m.chezOllama, await slow.service.release(), slow.service.status().state]).toEqual([false, false, 'absent']);
    slow.m.lent = false;
    expect([await slow.ask(), slow.m.double]).toEqual(['strata', false]);
    // Strata sain et chargé, Ollama ne donne pas sa liste : pas de second chargement.
    for (const malade of ['lent', 'erreur'] as const) {
      const { m, ask } = monde({ enabled: true });
      m.chezStrata = true;
      m.ollamaMalade = malade;
      await expect(ask()).rejects.toThrow('sans le savoir');
      expect([m.chezOllama, m.double]).toEqual([false, false]);
    }
    // Déjà chargé chez Strata, tout répond : c'est lui qui sert, sans rien demander à Ollama de charger.
    const ready = monde({ enabled: true }, {}, false);
    ready.m.chezStrata = true;
    expect([await ready.ask(), ready.m.double]).toEqual(['strata', false]);
  });

  it('Jarvis d’essai : Qwen 4 déjà dans Ollama (la Live) n’est jamais déchargé, c’est Ollama qui sert', async () => {
    const { m, service, ask } = monde({ enabled: true }, {}, false);
    m.chezOllama = true;
    expect(await ask()).toBe('ollama');
    expect(m.appels.filter((one) => one.includes('generate'))).toEqual([]);
    expect([m.double, service.status().detail]).toEqual([false, expect.stringContaining('un autre Jarvis')]);
    // Le Strata d'un autre (la Live) : jamais déchargé par l'essai, même pour une image ou un jeu.
    const shared = monde({ enabled: true }, {}, false);
    expect(await shared.ask()).toBe('strata');
    expect([await shared.service.release(), shared.m.chezStrata, shared.m.appels.filter((one) => one.includes('unload'))]).toEqual([false, true, []]);
  });

  it('un autre modèle ne passe jamais par Strata ; VX, autre fournisseur ou adresse hors du PC : la raison est dite', async () => {
    const { m, ask } = monde({ enabled: true });
    expect(await ask('ornith:9b')).toBe('ollama');
    expect(m.appels).toEqual(['POST ollama/api/chat']);
    expect(monde({ enabled: true }, { vx: { enabled: true } as Settings['vx'] }).service.status().detail).toContain('VX');
    expect(monde({ enabled: true, url: 'http://192.168.1.20:8099' }).service.status().state).toBe('coupe');
    expect(monde({ enabled: true }, { provider: 'openai' }).service.base()).toBeNull();
  });

  it('un autre programme sur le port de Strata n’est pas pris pour lui', async () => {
    const { service } = monde({ enabled: true });
    service.configure({
      getSettings: () => ({ strata: { enabled: true }, provider: 'ollama' }) as Settings,
      ollamaUrls: () => [],
      fetch: (async () => new Response(JSON.stringify({ service: 'autre' }))) as typeof fetch,
    });
    await service.sync();
    expect(service.status().state).toBe('absent');
  });

  describe('Jarvis lance, surveille et arrête Strata', () => {
    it('la commande est fixe : ce PC seulement, sans rien charger, hors ligne, aucun interpréteur de commandes', () => {
      const plan = strataLaunchPlan(LAUNCH, 8099) as StrataLaunchPlan;
      expect(plan.python).toBe('D:\\strata\\controle\\python\\python.exe');
      expect(plan.args).toEqual(['D:\\strata\\controle\\serve\\server.py', '--engine', 'strata', '--config', 'D:\\strata\\qwen4.json', '--host', '127.0.0.1', '--port', '8099', '--owner-fd', '0', '--lazy', '--offline']);
      expect(plan.env).toMatchObject({ STRATA_OFFLINE: '1', STRATA_NO_AUTO_UPDATE: '1' });
      expect(strataLaunchPlan({ enabled: true }, 8099)).toBeNull();
      expect(strataLaunchPlan({ ...LAUNCH, composants: 'D:\\strata\\composants' }, 8099)).toMatchObject({ env: { STRATA_COMPONENTS_DIR: 'D:\\strata\\composants' } });
      const refused: Array<Record<string, unknown>> = [{ dossier: 'strata" & calc' }, { dossier: '\\\\serveur\\partage' }, { config: 'D:\\strata\\qwen4.exe' }, { config: '--host=0.0.0.0.json' }];
      for (const bad of refused) expect(strataLaunchPlan({ ...LAUNCH, ...bad } as Settings['strata'], 8099)).toHaveProperty('error');
    });

    it('absent : Jarvis le lance sans charger le modèle, et s’en sert ; à la fermeture il s’arrête avec lui', async () => {
      const { m, service, ask } = monde(LAUNCH);
      m.vivant = false;
      m.chezOllama = true;
      expect(await ask()).toBe('strata');
      expect([m.lances.length, m.double]).toEqual([1, false]);
      expect(await ask()).toBe('strata');
      expect(m.lances.length).toBe(1);
      await service.stop();
      expect([m.tues, m.vivant]).toEqual([1, false]);
    });

    it('un Strata lancé à la main n’est jamais arrêté par Jarvis', async () => {
      const { m, service, ask } = monde(LAUNCH);
      expect(await ask()).toBe('strata');
      m.occupe = true;
      expect(await service.release()).toBe(false);
      await service.stop();
      expect([m.lances.length, m.tues, m.vivant]).toEqual([0, 0, true]);
    });

    it('le Strata de Jarvis qui ne rend pas la carte sans être occupé est arrêté sur-le-champ, puis relancé sans le modèle', async () => {
      const { m, ask } = monde(LAUNCH);
      m.vivant = false;
      expect(await ask()).toBe('strata');
      m.reponse = () => new Response('boum', { status: 500 });
      m.bloque = true;
      expect([await ask(), m.tues, m.chezStrata, m.double]).toEqual(['ollama', 1, false, false]);
      m.bloque = false;
      m.reponse = () => sse('par Strata');
      m.heure += 31_000;
      expect([await ask(), m.lances.length, m.double]).toEqual(['strata', 2, false]);
    });

    it('pas assez de mémoire pour garder 8 Go : Strata ne sert pas, Ollama garde Qwen 4 sans être vidé, et c’est dit', async () => {
      const { m, service, ask } = monde(LAUNCH);
      m.vivant = false;
      m.chezOllama = true;
      // 10 Go libres + 20 Go que rendrait Ollama : moins que les 32 qu'il faut.
      m.libre = 10 * GO;
      expect(await ask()).toBe('ollama');
      expect([service.status().detail, m.double, m.chezOllama, m.appels.filter((one) => one.includes('generate'))]).toEqual([expect.stringContaining('Pas assez de mémoire'), false, true, []]);
    });

    it('un dossier faux ne compte pas comme un lancement, et le fichier de configuration qui manque est dit', async () => {
      expect(strataLaunchPlan({ enabled: true, dossier: 'D:\\strata' }, 8099)).toMatchObject({ error: expect.stringContaining('fichier de configuration') });
    });

    it('un Strata qui tombe à chaque fois n’est pas relancé sans fin : trois lancements par demi-heure', async () => {
      const { m, service } = monde(LAUNCH);
      m.vivant = false;
      m.demarre = false;
      for (let tick = 0; tick < 12; tick += 1) {
        await service.sync();
        m.heure += 31_000;
      }
      expect([m.lances.length, service.status().detail]).toEqual([3, expect.stringContaining('à chaque lancement')]);
      m.heure += 31 * 60_000;
      m.demarre = true;
      await service.sync();
      expect([m.lances.length, service.status().state]).toEqual([4, 'pret']);
    });

    it('port changé : l’ancien Strata de Jarvis est arrêté avant le nouveau', async () => {
      const { m, service, ask, settings } = monde(LAUNCH);
      m.vivant = false;
      expect(await ask()).toBe('strata');
      settings.strata = { ...LAUNCH, url: 'http://127.0.0.1:8100' };
      m.heure += 31_000;
      await service.sync();
      expect([m.tues, m.chezStrata]).toEqual([1, false]);
    });
  });
});
