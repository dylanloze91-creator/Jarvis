import { describe, expect, it } from 'vitest';
import { parseSettings } from '../settings.js';
import { createMessage } from '../types.js';
import type { AgentEvent } from './agent.js';
import { speakerWarmupRequests } from '../speaker/warmup.js';
import { ollamaLoadOptions } from '../vitesse/options.js';
import { modelsToCheck } from '../health/models.js';
import {
  activeOrchestra,
  activeRouter,
  expressTeam,
  applyBrainChoice,
  orchestraProviderConfig,
  QWEN4_DEFAULT_MODEL,
  qwen4ModelOf,
  SUGGESTED_ORCHESTRA,
  teamAssignment,
  usesQwen4,
  teteAssignment,
  teteIsHandoff,
  headTurn,
  teteOn,
  TETE_HANDOFF_NOTICE,
  TETE_TEAM,
  withoutHandoffNotices,
} from './orchestra.js';

const current = {
  enabled: true,
  brain: 'qwen2.5:7b',
  teams: { ...SUGGESTED_ORCHESTRA.teams },
  router: { model: 'jarvis-trieur:latest', place: 'carte' as const },
};

describe('choix du cerveau (7B actuel ou Qwen 4)', () => {
  it('sans choix ou « actuel » : les réglages d’avant, le même objet', () => {
    expect(applyBrainChoice(current)).toBe(current);
    const actuel = { ...current, cerveau: 'actuel' as const };
    expect(applyBrainChoice(actuel)).toBe(actuel);
    expect(applyBrainChoice(undefined)).toBeUndefined();
    const config = activeOrchestra({ provider: 'ollama', orchestra: current });
    expect(config?.brain).toBe('qwen2.5:7b');
    expect(teamAssignment(config!, 'musique')).toEqual({ model: 'qwen2.5:7b', place: 'carte' });
    expect(activeRouter({ provider: 'ollama', orchestra: current })?.model).toBe('jarvis-trieur:latest');
  });

  it('Qwen 4 : cerveau et toutes les équipes = Qwen 4 sur la carte, pas de trieur', () => {
    const orchestra = { ...current, cerveau: 'qwen4' as const };
    const config = activeOrchestra({ provider: 'ollama', orchestra });
    expect(config?.brain).toBe(QWEN4_DEFAULT_MODEL);
    for (const team of ['conversation', 'musique', 'memoire', 'code', 'pc'] as const) {
      expect(teamAssignment(config!, team)).toEqual({ model: QWEN4_DEFAULT_MODEL, place: 'carte' });
    }
    expect(activeRouter({ provider: 'ollama', orchestra })).toBeNull();
    expect(usesQwen4(orchestra)).toBe(true);
    expect(usesQwen4({ ...orchestra, enabled: false })).toBe(false);
  });

  it('Qwen 4 avec une autre étiquette (autre compression)', () => {
    const orchestra = { ...current, cerveau: 'qwen4' as const, qwen4Model: ' qwen4-ud:iq4xs ' };
    expect(qwen4ModelOf(orchestra)).toBe('qwen4-ud:iq4xs');
    expect(activeOrchestra({ provider: 'ollama', orchestra })?.brain).toBe('qwen4-ud:iq4xs');
    expect(qwen4ModelOf({ qwen4Model: '  ' })).toBe(QWEN4_DEFAULT_MODEL);
  });

  it('orchestre coupé ou autre fournisseur : rien, même avec Qwen 4 choisi', () => {
    expect(activeOrchestra({ provider: 'ollama', orchestra: { ...current, enabled: false, cerveau: 'qwen4' } })).toBeNull();
    expect(activeOrchestra({ provider: 'openai', orchestra: { ...current, cerveau: 'qwen4' } })).toBeNull();
  });

  it('Qwen 4 : réflexion coupée pour parler, avec le tirage de sa notice (tâche 03v)', () => {
    const config = orchestraProviderConfig({}, QWEN4_DEFAULT_MODEL, 'carte', true);
    expect(config.ollama).toEqual({
      keepAlive: '30m',
      think: false,
      recoverToolCalls: true,
      sampling: { temperature: 0.7, topP: 0.8, topK: 20, minP: 0, presencePenalty: 1.5 },
    });
    expect(orchestraProviderConfig({}, 'qwen2.5:7b', 'carte', true).ollama?.think).toBeUndefined();
  });

  it('le réglage est lu dans settings.json ; une valeur inconnue fait retomber le seul bloc orchestre', () => {
    const settings = parseSettings({ provider: 'ollama', orchestra: { ...current, cerveau: 'qwen4' } });
    expect(settings.orchestra?.cerveau).toBe('qwen4');
    expect(parseSettings({}).orchestra).toBeUndefined();
    const wrong = parseSettings({ provider: 'ollama', model: 'qwen2.5:3b', orchestra: { ...current, cerveau: 'gpt' } });
    expect(wrong.orchestra).toBeUndefined();
    expect(wrong.model).toBe('qwen2.5:3b');
  });

  it('préchauffage des enceintes, options de chargement et bilan de santé suivent le choix', () => {
    const base = parseSettings({ provider: 'ollama', model: 'qwen2.5:3b', orchestra: { ...current, cerveau: 'qwen4' } });
    expect(speakerWarmupRequests({ ...base, speakerKeepAwake: true }).map((request) => request.model)).toEqual([
      QWEN4_DEFAULT_MODEL,
    ]);
    expect(ollamaLoadOptions(base, QWEN4_DEFAULT_MODEL)).toEqual({ num_ctx: 8192 });
    const names = modelsToCheck(base).map((duty) => duty.name);
    expect(names).toContain(QWEN4_DEFAULT_MODEL);
    expect(names).not.toContain('jarvis-trieur:latest');
    expect(names).not.toContain('qwen3.5:4b');
    const before = parseSettings({ provider: 'ollama', model: 'qwen2.5:3b', orchestra: current });
    expect(speakerWarmupRequests({ ...before, speakerKeepAwake: true }).map((request) => request.model)).toEqual([
      'jarvis-trieur:latest',
      'qwen2.5:7b',
    ]);
  });
});

describe('la tête : Qwen 4 pour le travail lourd (21 décembre 2026)', () => {
  it('allumée sauf réglage coupé ; Qwen 4 par défaut, ou le modèle choisi pour l’équipe', () => {
    expect(teteOn({ ...current })).toBe(true);
    expect(teteOn({ ...current, tete: false })).toBe(false);
    expect(teteOn({ ...current, enabled: false })).toBe(false);
    expect(teteOn(undefined)).toBe(false);
    expect(teteAssignment(current)).toEqual({ model: QWEN4_DEFAULT_MODEL, place: 'carte' });
    expect(teteAssignment({ ...current, qwen4Model: 'qwen4:35b-a3b-q3' })).toEqual({ model: 'qwen4:35b-a3b-q3', place: 'carte' });
    expect(
      teteAssignment({ ...current, teams: { ...current.teams, tete: { model: 'qwen2.5:14b', place: 'carte' } } }),
    ).toEqual({ model: 'qwen2.5:14b', place: 'carte' });
  });

  it('annonce seulement si la tête n’est pas déjà le cerveau', () => {
    expect(teteIsHandoff('qwen2.5:7b', { model: QWEN4_DEFAULT_MODEL, place: 'carte' })).toBe(true);
    expect(teteIsHandoff(QWEN4_DEFAULT_MODEL, { model: QWEN4_DEFAULT_MODEL, place: 'carte' })).toBe(false);
    const qwen4 = activeOrchestra({ provider: 'ollama', orchestra: { ...current, cerveau: 'qwen4' } });
    expect(teamAssignment(qwen4!, TETE_TEAM)).toEqual({ model: QWEN4_DEFAULT_MODEL, place: 'carte' });
  });
});

describe('règle express de la tête', () => {
  it('« demande à Qwen 4… » va à la tête seulement si elle est proposée', () => {
    const withTete = new Set(['conversation', 'web', 'tete'] as const);
    const without = new Set(['conversation', 'web'] as const);
    const text = 'Demande à Qwen 4 de me faire un plan pour le projet VX';
    expect(expressTeam({ text, history: [], available: withTete })).toBe('tete');
    expect(expressTeam({ text, history: [], available: without })).toBeNull();
  });
});

describe('le tour de la tête', () => {
  const said = (...deltas: string[]) => async function* (): AsyncGenerator<AgentEvent> {
    for (const delta of deltas) yield { type: 'assistant_delta', delta };
    yield { type: 'assistant_message', message: createMessage('assistant', deltas.join('')) };
    yield { type: 'done' };
  };
  const play = async (...runs: Array<() => AsyncGenerator<AgentEvent>>) => {
    let calls = 0;
    const events: AgentEvent[] = [];
    for await (const event of headTurn(() => runs[Math.min(calls++, runs.length - 1)]!())) events.push(event);
    return {
      calls,
      text: events.map((event) => (event.type === 'assistant_delta' ? event.delta : '')).join(''),
      messages: events.flatMap((event) => (event.type === 'assistant_message' ? [event.message.content] : [])),
      done: events.filter((event) => event.type === 'done').length,
    };
  };

  it('rien écrit, ou l’annonce recopiée : la tête recommence une fois, et seulement une', async () => {
    const notice = [TETE_HANDOFF_NOTICE.slice(0, 20), TETE_HANDOFF_NOTICE.slice(20)];
    for (const first of [said(...notice), said('')]) {
      expect(await play(first, said('Le 14 mars.'))).toEqual({ calls: 2, text: 'Le 14 mars.', messages: ['Le 14 mars.'], done: 1 });
      expect(await play(first)).toEqual({ calls: 2, text: '', messages: [''], done: 1 });
    }
  });

  it('l’annonce recopiée devant une vraie réponse est retirée ; une réponse courte ou qui lui ressemble passe', async () => {
    expect(await play(said(`${TETE_HANDOFF_NOTICE}\n\n`, 'Le 14 mars.'))).toEqual({ calls: 1, text: 'Le 14 mars.', messages: ['Le 14 mars.'], done: 1 });
    expect(await play(said('Je'))).toEqual({ calls: 1, text: 'Je', messages: ['Je'], done: 1 });
    expect(await play(said('Je passe', ' mon tour.'))).toEqual({ calls: 1, text: 'Je passe mon tour.', messages: ['Je passe mon tour.'], done: 1 });
  });

  it('rien écrit après un outil : pas de seconde fois, et la relecture du tour voit le message vide', async () => {
    const run = async function* (): AsyncGenerator<AgentEvent> {
      const call = { id: 'a', name: 'open_application', arguments: { name: 'Word' } };
      yield { type: 'assistant_message', message: createMessage('assistant', '', { toolCalls: [call] }) };
      yield { type: 'tool_start', call };
      yield { type: 'assistant_message', message: createMessage('assistant', '') };
      yield { type: 'done' };
    };
    expect(await play(run)).toEqual({ calls: 1, text: '', messages: ['', ''], done: 1 });
  });

  it('les annonces ne sont pas relues par un modèle', () => {
    const kept = createMessage('assistant', `Voilà. ${TETE_HANDOFF_NOTICE}`);
    expect(withoutHandoffNotices([createMessage('user', 'bonjour'), createMessage('assistant', TETE_HANDOFF_NOTICE), kept])).toHaveLength(2);
  });
});
