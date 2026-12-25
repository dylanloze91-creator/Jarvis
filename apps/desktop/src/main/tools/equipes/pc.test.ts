import { beforeEach, describe, expect, it } from 'vitest';
import { teamOnlyTools, teamToolView, ToolManager, type ConfirmationRequest, type PowerAction, type ToolContext, type ToolTurn } from '@jarvis/core';
import type { VolumeAction, VolumeOutcome, VolumeState } from '../../pc/volume.js';
import { createTeamPcTools, type TeamPcPort } from './pc.js';

/** Outils manquants, lot 3a : rien n'est éteint, aucun volume ne change, aucun presse-papiers réel n'est lu. */
let cards: ConfirmationRequest[] = [];
let volume: VolumeState;
let broken: VolumeOutcome | null = null;
let ignored = false;
let elsewhere: string | null = null;
let asked: string[] = [];
let scheduled: PowerAction | null = null;
let warnings: string[] = [];
let clip = { text: '', other: false, secret: false };
let clipBroken = false;

const applied = (action: VolumeAction, value: number): VolumeState => {
  const avant = volume.niveau;
  const coupeAvant = volume.coupe;
  if (ignored) return { avant, coupeAvant, niveau: avant, coupe: coupeAvant };
  const niveau = { lire: avant, couper: avant, remettre: avant, regler: value, monter: Math.min(100, avant + value), baisser: Math.max(0, avant - value) }[action];
  const coupe = action === 'couper' ? true : ['remettre', 'monter', 'regler'].includes(action) ? false : coupeAvant;
  return (volume = { avant, coupeAvant, niveau, coupe });
};

function port(): TeamPcPort {
  return {
    volume: async (action, value) => {
      asked.push(`${action} ${value}`);
      return broken ?? { ok: true, state: applied(action, value) };
    },
    musicElsewhere: async () => elsewhere,
    power: {
      pending: () => (scheduled ? { action: scheduled, at: 1 } : null),
      schedule: (action) => ((scheduled = action), { action, at: Date.now() + (action === 'veille' ? 10_000 : 60_000) }),
      cancel: () => {
        const was = scheduled;
        scheduled = null;
        return was;
      },
      delayMs: (action) => (action === 'veille' ? 10_000 : 60_000),
      warnings: () => warnings,
    },
    clipboard: {
      read: async () => clip,
      write: async (text) => {
        if (!clipBroken) clip = { text: text.replace(/\n/g, '\r\n'), other: false, secret: false };
      },
    },
  };
}

beforeEach(() => {
  cards = [];
  asked = [];
  volume = { avant: 50, coupeAvant: false, niveau: 50, coupe: false };
  broken = null;
  ignored = false;
  elsewhere = null;
  scheduled = null;
  warnings = [];
  clip = { text: '', other: false, secret: false };
  clipBroken = false;
});

async function use(name: string, args: Record<string, unknown>, request: string, options: { turn?: Partial<ToolTurn>; accept?: boolean; policies?: ToolContext['policies'] } = {}) {
  const manager = new ToolManager().registerAll(teamOnlyTools(createTeamPcTools(port())));
  const view = teamToolView(manager, 'pc', { request, turn: { place: 'fenetre', ...options.turn } });
  return view.execute(
    { id: 'x', name, arguments: args },
    { ...(options.policies ? { policies: options.policies } : {}), requestConfirmation: async (card) => (cards.push(card), options.accept ?? true) },
  );
}

describe('pc_volume', () => {
  it('monte, baisse, règle, coupe, remet et lit : la phrase vient de la relecture', async () => {
    expect((await use('pc_volume', { action: 'monter' }, 'Monte le son du PC')).content).toBe('Volume du PC : 60 % (il était à 50 %).');
    expect((await use('pc_volume', { action: 'baisser', valeur: 20 }, 'baisse le son du PC de 20')).content).toBe('Volume du PC : 40 % (il était à 60 %).');
    expect((await use('pc_volume', { action: 'regler', valeur: 30 }, 'mets le volume du PC à 30')).content).toBe('Volume du PC : 30 % (il était à 40 %).');
    expect((await use('pc_volume', { action: 'couper' }, 'coupe le son du PC')).content).toBe('Son du PC coupé (volume à 30 %).');
    expect((await use('pc_volume', { action: 'lire' }, 'le volume du PC est à combien ?')).content).toBe('Le son du PC est coupé (volume à 30 %).');
    expect((await use('pc_volume', { action: 'remettre' }, 'remets le son du PC')).content).toBe('Son du PC remis, à 30 %.');
    expect(cards).toEqual([]);
  });

  it('déjà au maximum : dit tel quel, pas « volume monté »', async () => {
    volume = { avant: 100, coupeAvant: false, niveau: 100, coupe: false };
    expect((await use('pc_volume', { action: 'monter' }, 'Monte le son du PC')).content).toBe('Le volume du PC est déjà au maximum (100 %).');
  });

  it('Windows n’a pas appliqué, ou n’a pas répondu : un échec', async () => {
    ignored = true;
    const same = await use('pc_volume', { action: 'regler', valeur: 30 }, 'mets le volume du PC à 30');
    expect(same).toMatchObject({ status: 'error', content: expect.stringContaining('n’a pas appliqué') });
    broken = { ok: false, reason: 'Element not found', timedOut: false };
    const none = await use('pc_volume', { action: 'monter' }, 'Monte le son du PC');
    expect(none).toMatchObject({ status: 'error', content: expect.stringMatching(/^Échec : je ne sais pas si le volume du PC a changé/) });
    // « Monter » deux fois monterait deux fois : jamais refait tout seul.
    expect(none.outcome).not.toBe('recoverable');
    expect(none.content).not.toContain('Element not found');
  });

  it('un volume absent est demandé, un volume hors bornes refusé', async () => {
    expect((await use('pc_volume', { action: 'regler' }, 'règle le volume du PC')).content).toMatch(/entre 0 et 100/);
    expect((await use('pc_volume', { action: 'regler', valeur: 400 }, 'mets le volume du PC à 400')).status).toBe('error');
    expect(asked).toEqual([]);
  });

  it('la phrase parle de la musique : rien ne change', async () => {
    const outcome = await use('pc_volume', { action: 'baisser' }, 'baisse un peu le son de la musique');
    expect(outcome).toMatchObject({ status: 'error', content: expect.stringContaining('équipe musique') });
    expect(asked).toEqual([]);
  });

  it('« monte le son » et la musique joue sur une enceinte : une question ; sur le PC : le PC', async () => {
    elsewhere = 'Enceinte du salon';
    const outcome = await use('pc_volume', { action: 'monter' }, 'Monte le son');
    expect(outcome.ask).toEqual({ question: 'Le son de la musique ou celui du PC ?', choices: ['la musique', 'le PC'] });
    expect(asked).toEqual([]);
    // Le PC est nommé, ou la réponse est « le PC » : plus de question.
    expect((await use('pc_volume', { action: 'monter' }, 'Monte le son (précision : le PC)')).status).toBe('ok');
    elsewhere = null;
    expect((await use('pc_volume', { action: 'monter' }, 'Monte le son')).status).toBe('ok');
  });
});

describe('pc_alimentation', () => {
  it('une carte à chaque fois, même politique « jamais » ; puis un délai annoncé et annulable', async () => {
    warnings = ['Une mission est en cours : elle sera interrompue.'];
    const policies = { apps: 'never', files: 'never', capture: 'never', shell: 'never' } as unknown as ToolContext['policies'];
    const outcome = await use('pc_alimentation', { action: 'eteindre' }, 'Éteins le PC', { policies });
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ forced: true, details: 'Éteindre le PC dans 60 secondes. Tu pourras l’arrêter en disant « annule ». Une mission est en cours : elle sera interrompue.' });
    expect(outcome.content).toMatch(/^Le PC s’éteint dans 60 secondes\. Pour l’arrêter, dis « annule »\./);
    expect(scheduled).toBe('eteindre');
    expect((await use('arret_annuler', {}, 'annule')).content).toBe('Annulé : le PC ne sera pas éteint.');
    expect((await use('arret_annuler', {}, 'annule')).content).toMatch(/^Rien à annuler/);
  });

  it('carte refusée : rien n’est prévu', async () => {
    const outcome = await use('pc_alimentation', { action: 'redemarrer' }, 'Redémarre le PC', { accept: false });
    expect(outcome.status).toBe('denied');
    expect(scheduled).toBeNull();
  });

  it('demandé pour plus tard, ou autre chose que la demande : refusé avant la carte', async () => {
    expect((await use('pc_alimentation', { action: 'eteindre' }, 'Éteins le PC dans dix minutes')).content).toMatch(/que tout de suite/);
    const wrong = await use('pc_alimentation', { action: 'eteindre' }, 'Mets le PC en veille');
    expect(wrong.content).toContain('action="veille"');
    expect(cards).toEqual([]);
    expect(scheduled).toBeNull();
  });
});

describe('presse-papiers', () => {
  it('lu seulement si la phrase le demande, et rendu privé', async () => {
    clip = { text: 'Rendez-vous mardi à 9 h', other: false, secret: false };
    const outcome = await use('presse_papiers_lire', {}, 'Lis ce que j’ai copié');
    expect(outcome.content).toContain('Rendez-vous mardi à 9 h');
    expect(outcome.private).toBe(true);
    expect((await use('presse_papiers_lire', {}, 'Quel temps fait-il ?')).content).toMatch(/je n’ai pas lu/);
  });

  it.each(['telephone', 'enceinte'] as const)('jamais depuis : %s', async (place) => {
    clip = { text: 'un texte privé', other: false, secret: false };
    const outcome = await use('presse_papiers_lire', {}, 'Lis ce que j’ai copié', { turn: { place } });
    expect(outcome.status).toBe('error');
    expect(outcome.content).not.toContain('privé');
  });

  it('un mot de passe n’est pas lu, une clé au milieu d’un texte est masquée', async () => {
    clip = { text: '', other: false, secret: true };
    expect((await use('presse_papiers_lire', {}, 'lis le presse-papiers')).content).toMatch(/mot de passe/);
    clip = { text: 'Tr0ub4dor&3', other: false, secret: false };
    expect((await use('presse_papiers_lire', {}, 'lis le presse-papiers')).content).not.toContain('Tr0ub');
    clip = { text: 'voici ma clé sk-proj-abcdefgh1234567890abcd pour le site', other: false, secret: false };
    expect((await use('presse_papiers_lire', {}, 'lis le presse-papiers')).content).not.toContain('abcdefgh1234567890');
  });

  it('vide, ou une image : dit simplement', async () => {
    expect((await use('presse_papiers_lire', {}, 'lis le presse-papiers')).content).toBe('Échec : le presse-papiers est vide.');
    clip = { text: '', other: true, secret: false };
    expect((await use('presse_papiers_lire', {}, 'lis le presse-papiers')).content).toMatch(/pas du texte/);
  });

  it('« copie ça » : la dernière réponse mot pour mot, même si le modèle en recopie une autre', async () => {
    const lastReply = 'Voici la recette :\n- 3 œufs\n- 250 g de farine';
    const outcome = await use('presse_papiers_copier', { texte: 'Voici la recette' }, 'Copie ça', { turn: { lastReply } });
    expect(outcome.content).toMatch(/^Copié dans le presse-papiers du PC/);
    expect(clip.text).toBe(lastReply.replace(/\n/g, '\r\n'));
    expect(JSON.stringify(outcome.arguments)).not.toContain('recette');
  });

  it('un texte donné est copié tel quel ; rien à copier et relecture différente se disent', async () => {
    await use('presse_papiers_copier', { texte: 'à demain, 18 h' }, 'copie « à demain, 18 h » dans le presse-papiers', { turn: { lastReply: 'autre chose' } });
    expect(clip.text).toBe('à demain, 18 h');
    expect((await use('presse_papiers_copier', {}, 'copie ça')).content).toMatch(/rien copié/);
    clipBroken = true;
    expect((await use('presse_papiers_copier', { texte: 'nouveau' }, 'copie « nouveau » dans le presse-papiers')).content).toMatch(/pas pu vérifier/);
  });
});
