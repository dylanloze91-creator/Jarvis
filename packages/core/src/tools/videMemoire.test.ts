import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { defineTool, ToolManager } from './manager.js';
import { teamToolView } from '../agent/teamFacades.js';

/** Le petit modèle demande de tout effacer ; seule la phrase de l'utilisateur en décide. */
async function wiped(request: string, lastReply = ''): Promise<boolean> {
  let done = false;
  const clear = defineTool({
    name: 'clear_jarvis_memory',
    description: 'x',
    risk: 'safe',
    schema: z.object({}),
    summarize: () => 'x',
    execute: async () => ((done = true), { ok: true, content: 'x' }),
  });
  const view = teamToolView(new ToolManager().register(clear), 'memoire', { request, turn: { lastReply } });
  await view.execute({ id: '1', name: 'memoire_retenir', arguments: { action: 'tout_effacer' } }, {} as never);
  return done;
}

describe('vider toute la mémoire', () => {
  it('seulement si la phrase le demande', async () => {
    for (const phrase of ['Vide complètement ta mémoire', 'Vide entièrement ta mémoire.', 'efface toute ta mémoire', 'Peux-tu vider ta mémoire ?', 'Remets ta mémoire à zéro', 'Oublie tout', 'reinitialise ta memoire', 'efface ta memoire', 'Oublie tout ce que tu sais sur moi', 'supprime tous tes souvenirs', 'Efface la mémoire de Jarvis'])
      expect(await wiped(phrase), phrase).toBe(true);
    expect(await wiped('oui', 'Tu veux que je vide toute ma mémoire ?')).toBe(true);
    expect(await wiped('oui', 'Tu veux que j’efface le code du wifi de ma mémoire ?')).toBe(false);
    for (const phrase of ['Oublie ce texte', 'laisse tomber ce texte', 'oublie ça', 'oublie tout ça', 'Oublie mon dentiste', 'Efface le code du wifi de ta mémoire', 'oublie tout ce que je t’ai dit sur Camille', 'supprime les souvenirs sur mon chat', 'Oublie cette note', 'oui'])
      expect(await wiped(phrase), phrase).toBe(false);
  });
});
