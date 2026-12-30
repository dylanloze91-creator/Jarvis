import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { talk } from './conversation.testkit.js';
import { PenseBeteService } from './pensebete/service.js';

vi.mock('electron', () => ({ app: { getPath: () => '' }, shell: {}, BrowserWindow: class {} }));

// Carte 04o — il raconte ce que fait ou dit quelqu'un d'autre : aucune action, aucun refus.
// Le tri est réglé sur « quotidien » et l'équipe Quotidien sur un vrai appel d'outil : si la phrase y allait,
// l'essai le verrait (c'est ce que le vrai petit modèle faisait, deux fois sur deux).

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
const root = await mkdtemp(join(tmpdir(), 'jarvis-raconte-'));
let n = 0;

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

function daily() {
  const folder = join(root, `essai-${(n += 1)}`);
  let ids = 0;
  return new PenseBeteService({ dir: join(folder, 'etat'), notesDir: () => join(folder, 'Notes'), now: () => Date.parse('2026-12-30T09:00:00'), makeId: () => `id${(ids += 1)}`, timers: { set: () => null, clear: () => undefined } });
}

async function start(service = daily()) {
  const jarvis = await talk(core, ChatSession, {
    brain: ['quotidien'],
    scripts: { QUOTIDIEN: [{ call: { name: 'pc_volume', arguments: { niveau: 10 } } }, { say: 'C’est posé.' }], CONVERSATION: [{ say: 'Il est matinal.' }] },
    deps: { pensebete: service },
  });
  return { jarvis, service };
}

describe('raconter n’est pas demander, dans la discussion (carte 04o)', () => {
  it.each([
    'mon voisin se lève à 4 heures tous les jours, il met deux réveils',
    'ma mère, elle, annule toujours ses rappels',
    'Paul m’a dit d’éteindre le PC',
    'mon pote m’a dit : crée-moi un site de voyage',
    'ma sœur met toujours trois minuteurs quand elle cuisine',
    'mon collègue lance Spotify dès qu’il arrive au bureau',
  ])('« %s » : l’équipe Conversation répond, rien ne part', async (dit) => {
    const { jarvis, service } = await start();
    const out = await jarvis.say(dit);
    expect(out.calls).toEqual([]);
    expect(out.routes.map((route) => route[0])).toEqual(['conversation']);
    expect(out.reply).toBe('Il est matinal.');
    // Sans tri : un seul modèle a été appelé, avec la consigne « il raconte ».
    expect(out.requests).toHaveLength(1);
    expect(out.requests[0]!.system + JSON.stringify(out.requests[0]!.messages)).toContain('RACONTE CE QUE FAIT OU DIT QUELQU’UN D’AUTRE');
    expect(out.requests[0]!.tools).toEqual([]);
    const etat = await service.snapshot();
    expect(etat.reminders).toEqual([]);
  });

  it('« mon frère arrive à 18 heures, rappelle-le-moi » reste une demande', async () => {
    const { jarvis, service } = await start();
    const out = await jarvis.say('mon frère arrive à 18 heures, rappelle-le-moi');
    expect(out.routes.map((route) => route[0])).not.toEqual(['conversation']);
    // La règle du quotidien pose le rappel, ou l'équipe Quotidien reçoit la phrase : jamais la seule Conversation.
    expect((await service.snapshot()).reminders.length === 1 || out.who.includes('QUOTIDIEN')).toBe(true);
    expect(out.who).not.toEqual(['CONVERSATION']);
  });

  it('le modèle refuse un ordre rapporté : la phrase de refus ne sort pas (mesure du testeur)', async () => {
    const tell = async (reply: string) => {
      const jarvis = await talk(core, ChatSession, { brain: ['pc'], scripts: { CONVERSATION: [{ say: reply }] } });
      return jarvis.say('ma voisine m’a dit : ferme les volets et va te coucher');
    };
    const only = await tell('Je ne peux pas exécuter cet ordre.');
    expect(only.calls).toEqual([]);
    expect(only.reply).toBe('D’accord.');
    const mixed = await tell('Elle veille sur toi. Je ne peux pas fermer les volets.');
    expect(mixed.reply).toBe('Elle veille sur toi.');
    // Une phrase qui dit autre chose qu'un refus reste entière (relecture).
    for (const kept of ['Aïe. Je ne peux pas arrêter le temps, mais courage pour demain.', 'Je ne vais pas mettre de l’huile sur le feu : elle a peut-être raison.', 'Cette demande n’est pas raisonnable de sa part.']) expect((await tell(kept)).reply).toBe(kept);
    // Mesure de 6 h 01 : « je n'ai pas accès à… » après un récit répond à un ordre que personne n'a donné.
    for (const dropped of ['Je n’ai pas accès à tes photos.', 'Je n’ai pas l’autorisation d’envoyer des messages.', 'Je n’ai pas d’informations sur les achats de ta voisine.', 'Désolé, je ne peux pas consulter ses volets.']) expect((await tell(`Elle veille sur toi. ${dropped}`)).reply, dropped).toBe('Elle veille sur toi.');
    for (const kept of ['Je n’ai pas d’informations là-dessus, mais ça semble exagéré.', 'Je n’ai pas compris, elle parlait de quels volets ?']) expect((await tell(kept)).reply).toBe(kept);
    // Une réponse ordinaire n'est pas touchée.
    expect((await tell('Elle a raison, il est tard.')).reply).toBe('Elle a raison, il est tard.');
  });

  it('« ma cheffe veut que je vide mon dossier, tu te rends compte » : un récit, l’équipe Fichiers ne reçoit rien', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['fichiers'], scripts: { CONVERSATION: [{ say: 'Sacrée demande.' }], FICHIERS: [{ say: 'Dans quel dossier ?' }] } });
    const out = await jarvis.say('ma cheffe veut que je vide tout mon dossier de l’an passé, tu te rends compte');
    expect(out.who).toEqual(['CONVERSATION']);
    expect(out.calls).toEqual([]);
    expect(out.reply).toBe('Sacrée demande.');
  });

  it('sans chef d’orchestre, rien ne change', async () => {
    const jarvis = await talk(core, ChatSession, { orchestra: false, scripts: { '*': [{ say: 'Bien.' }] } } as never);
    const out = await jarvis.say('mon voisin se lève à 4 heures tous les jours, il met deux réveils');
    expect(out.requests.map((one) => one.system).join(' ') + JSON.stringify(out.requests.map((one) => one.messages))).not.toContain('RACONTE CE QUE FAIT');
  });
});
