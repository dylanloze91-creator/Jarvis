import { parseSettings, strataFetch } from '@jarvis/core';
import { describe, expect, it } from 'vitest';
import { FREE_RAM_BYTES, STRATA_RAM_BYTES, StrataLauncher, strataLaunchPlan, type StrataExec } from './strataLauncher.js';
import { StrataService } from './strataService.js';

type Call = { url: string; body: Record<string, unknown> | null };

/** Un service, un faux Strata et un faux Ollama : ce que chacun a reçu. */
function monde(reglages: Record<string, unknown>, strataRepond: (url: string) => Response | Promise<Response>, charges: string[] = [], launcher?: StrataLauncher) {
  const recu: Call[] = [];
  const journal: string[] = [];
  let heure = 1_000_000;
  const service = new StrataService();
  const envoyer = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    recu.push({ url, body: typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null });
    if (url.startsWith('http://127.0.0.1:11434')) {
      if (url.endsWith('/api/ps')) return new Response(JSON.stringify({ models: charges.map((name) => ({ name })) }));
      return new Response('{}');
    }
    return strataRepond(url);
  }) as typeof fetch;
  service.configure({
    getSettings: () => ({ provider: 'ollama' as const, ...reglages }),
    ollamaUrls: () => ['http://127.0.0.1:11434/'],
    fetch: envoyer,
    ...(launcher ? { launcher } : {}),
    now: () => heure,
    log: (ligne) => journal.push(ligne),
  });
  const ollama = (async () => new Response(`${JSON.stringify({ message: { content: 'par Ollama' }, done: true })}\n`)) as typeof fetch;
  const demander = (model = 'qwen4:35b-a3b') =>
    strataFetch(ollama, service.transport)('http://127.0.0.1:11434/api/chat', { method: 'POST', body: JSON.stringify({ model, messages: [] }) }).then((reponse) => reponse.text());
  return { service, recu, journal, demander, avancer: (ms: number) => (heure += ms) };
}
const reponse = () => new Response('data: {"choices":[{"delta":{"content":"par Strata"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
const ALLUME = { strata: { enabled: true } };

describe('Qwen 4 par Strata : qui sert, et ce qui se dit (tâche 05d)', () => {
  it('sans le réglage, Jarvis est celui d’avant, et le réglage n’existe pas par défaut', async () => {
    expect(parseSettings({})).not.toHaveProperty('strata');
    const { service, recu, demander } = monde({}, reponse);
    expect(await demander()).toContain('par Ollama');
    expect([service.base(), service.status().state, recu]).toEqual([null, 'coupe', []]);
    await service.release();
    expect(await service.check()).toBe(false);
    expect(recu).toEqual([]);
  });

  it('allumé : Qwen 4 quitte Ollama avant de servir par Strata, une vérification par minute', async () => {
    const { service, recu, journal, demander, avancer } = monde(ALLUME, reponse, ['qwen4:35b-a3b', 'qwen2.5:7b']);
    expect(await demander()).toContain('par Strata');
    expect(recu.map((appel) => appel.url)).toEqual(['http://127.0.0.1:11434/api/ps', 'http://127.0.0.1:11434/api/generate', 'http://127.0.0.1:8099/v1/chat/completions']);
    // Seul Qwen 4 est déchargé : le petit modèle qui parle reste où il est.
    expect(recu[1]!.body).toEqual({ model: 'qwen4:35b-a3b', keep_alive: 0 });
    expect(journal.join(' ')).toContain('quitte Ollama');
    await demander();
    expect(recu.filter((appel) => appel.url.endsWith('/api/ps'))).toHaveLength(1);
    avancer(61_000);
    await demander();
    expect(recu.filter((appel) => appel.url.endsWith('/api/ps'))).toHaveLength(2);
    expect(service.status()).toMatchObject({ state: 'pret', served: 3, relays: 0 });
  });

  it('Strata arrêté : Ollama prend le relais, c’est dit pendant l’attente, compté, et réessayé à la demande suivante', async () => {
    let vivant = false;
    const { service, demander, journal, avancer } = monde(ALLUME, () => {
      if (!vivant) throw new TypeError('fetch failed');
      return reponse();
    });
    expect(await demander()).toContain('par Ollama');
    expect(service.notice()).toBe('Strata ne répond pas : je passe par Ollama, ce sera plus lent.');
    expect(service.status()).toMatchObject({ state: 'absent', relays: 1, served: 0 });
    expect(journal.at(-1)).toContain('Ollama prend le relais (1 fois');
    vivant = true;
    expect(await demander()).toContain('par Strata');
    expect(service.status()).toMatchObject({ state: 'pret', relays: 1, served: 1 });
    avancer(121_000);
    expect(service.notice()).toBeNull();
  });

  it('un autre modèle ne passe jamais par Strata', async () => {
    const { recu, demander } = monde(ALLUME, reponse);
    expect(await demander('qwen2.5:7b')).toContain('par Ollama');
    expect(recu).toEqual([]);
  });

  it('VX allumé, ou une adresse hors de ce PC : Strata ne sert pas, et la raison est dite', async () => {
    const vx = monde({ ...ALLUME, vx: { enabled: true } }, reponse);
    expect(await vx.demander()).toContain('par Ollama');
    expect(vx.service.status().detail).toContain('VX se sert encore de Qwen 4 par Ollama');
    const dehors = monde({ strata: { enabled: true, url: 'http://192.168.1.20:8099' } }, reponse);
    expect(await dehors.demander()).toContain('par Ollama');
    expect([dehors.service.status().detail, dehors.recu]).toEqual(['L’adresse de Strata n’est pas sur ce PC : Qwen 4 passe par Ollama.', []]);
  });

  it('un jeu : Strata rend la carte ; sa taille se lit chez lui', async () => {
    const { service, recu } = monde(ALLUME, (url) => (url.endsWith('/health') ? new Response(JSON.stringify({ service: 'strata', max_context: 65_536, loaded: true })) : new Response('{"status":"unloaded"}')));
    expect(service.contextLimit()).toBeNull();
    expect(await service.check()).toBe(true);
    expect([service.contextLimit(), service.status().detail]).toEqual([65_536, 'Qwen 4 passe par Strata, 65536 jetons au plus.']);
    await service.release();
    expect(recu.at(-1)).toEqual({ url: 'http://127.0.0.1:8099/unload?wait=8', body: null });
  });

  it('un autre programme sur le port de Strata n’est pas pris pour lui', async () => {
    const { service } = monde(ALLUME, () => new Response(JSON.stringify({ status: 'ok' })));
    expect(await service.check()).toBe(false);
    expect(service.status().state).toBe('absent');
  });

  describe('Jarvis lance Strata lui-même', () => {
    const LANCE = { strata: { enabled: true, dossier: 'D:\\strata\\controle', modeles: 'D:\\strata\\modeles', famille: 'qwen4-35b-a3b', contexte: 65_536, env: { STRATA_COMPONENTS_DIR: 'D:\\strata\\composants' } } };
    const sante = (vivant: () => boolean) => (url: string) => {
      if (!vivant()) throw new TypeError('fetch failed');
      return url.endsWith('/health') ? new Response(JSON.stringify({ service: 'strata', max_context: 65_536 })) : new Response('{}');
    };
    /** Un faux lanceur : ce qu'il aurait exécuté, sans rien lancer. */
    function lanceur(libreGo: number, apres: (args: string[]) => number = () => 0) {
      const lances: Array<{ file: string; args: string[]; env: Record<string, string> }> = [];
      const exec: StrataExec = async (file, args, options) => {
        lances.push({ file, args, env: options.env });
        return { code: apres(args), tail: 'dernière ligne' };
      };
      return { lances, launcher: new StrataLauncher({ exec, exists: () => true, freeRam: () => libreGo * 1024 ** 3 }) };
    }

    it('la commande est fixe : rien sur le disque, aucune mise à jour, aucun interpréteur de commandes', () => {
      const plan = strataLaunchPlan(LANCE.strata, 8099);
      if (!plan || 'error' in plan) throw new Error('plan attendu');
      expect(plan.python).toMatch(/controle[\\/]python[\\/]python\.exe$/);
      expect(plan.start.slice(1)).toEqual(['launch', '--family', 'qwen4-35b-a3b', '--model-path', 'D:\\strata\\modeles', '--context', '65536', '--gpu', '0', '--vision', 'off', '--effort', 'high', '--parallel', '1', '--set', 'conversation-spill-mib=0', '--port', '8099', '--no-tui', '--yes']);
      expect(plan.stop.slice(1)).toEqual(['launch', '--stop', '--port', '8099', '--no-tui']);
      expect(plan.env).toMatchObject({ STRATA_OFFLINE: '1', STRATA_NO_AUTO_UPDATE: '1', STRATA_UPDATE_CHECK: '0', STRATA_COMPONENTS_DIR: 'D:\\strata\\composants' });
      expect(strataLaunchPlan({ enabled: true }, 8099)).toBeNull();
      const refuses: Array<Record<string, unknown>> = [{ dossier: 'D:\\a" & calc' }, { modeles: '\\\\serveur\\partage' }, { famille: 'qwen4 --stop' }, { env: { PATH: 'x' } }, { env: { STRATA_X: 'a"b' } }];
      for (const mauvais of refuses)
        expect(strataLaunchPlan({ ...LANCE.strata, ...mauvais }, 8099)).toHaveProperty('error');
    });

    it('absent : Jarvis décharge Qwen 4 d’Ollama, lance Strata, et s’en sert', async () => {
      let vivant = false;
      const { lances, launcher } = lanceur(40, () => ((vivant = true), 0));
      const { service, recu } = monde(LANCE, sante(() => vivant), ['qwen4:35b-a3b'], launcher);
      await service.sync();
      expect(lances).toHaveLength(1);
      // Déchargé d'Ollama avant le lancement, jamais après.
      expect(recu.map((appel) => appel.url).slice(0, 3)).toEqual(['http://127.0.0.1:8099/health', 'http://127.0.0.1:11434/api/ps', 'http://127.0.0.1:11434/api/generate']);
      expect(service.status()).toMatchObject({ state: 'pret', maxContext: 65_536 });
      await service.sync();
      expect(lances).toHaveLength(1);
    });

    it('pas assez de mémoire pour garder 8 Go : rien n’est lancé, et c’est dit', async () => {
      const { lances, launcher } = lanceur(Math.floor((STRATA_RAM_BYTES + FREE_RAM_BYTES) / 1024 ** 3) - 1);
      const { service } = monde(LANCE, sante(() => false), [], launcher);
      await service.sync();
      expect(lances).toEqual([]);
      expect(service.status().detail).toContain('Pas assez de mémoire pour lancer Strata : 31 Go libres, il en faut 32 pour en garder 8. Qwen 4 passe par Ollama');
    });

    it('trois lancements ratés : Jarvis attend dix minutes avant de réessayer', async () => {
      const { lances, launcher } = lanceur(40, () => 1);
      const { service, avancer } = monde(LANCE, sante(() => false), [], launcher);
      for (let n = 0; n < 5; n += 1) await service.sync();
      expect(lances).toHaveLength(3);
      avancer(10 * 60_000 + 1);
      await service.sync();
      expect(lances).toHaveLength(4);
    });

    it('un jeu : la carte est rendue et Strata ne revient qu’après ; Jarvis n’arrête que le Strata qu’il a lancé', async () => {
      let vivant = false;
      const { lances, launcher } = lanceur(40, (args) => ((vivant = !args.includes('--stop')), 0));
      const { service, recu } = monde(LANCE, sante(() => vivant), [], launcher);
      await service.sync();
      await service.hold(true);
      expect(recu.at(-1)!.url).toBe('http://127.0.0.1:8099/unload?wait=8');
      vivant = false;
      await service.sync();
      expect(lances).toHaveLength(1);
      await service.hold(false);
      expect(lances).toHaveLength(2);
      await service.stop();
      expect(lances.at(-1)!.args).toContain('--stop');
      // Lancé à la main : jamais arrêté d'ici.
      const main = lanceur(40);
      const autre = monde(ALLUME, sante(() => true), [], main.launcher);
      await autre.service.sync();
      await autre.service.stop();
      expect(main.lances).toEqual([]);
    });
  });
});
