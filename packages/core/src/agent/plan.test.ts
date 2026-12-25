import { describe, expect, it } from 'vitest';
import { createMessage, type ChatMessage } from '../types.js';
import { discussionMark, shownMessages } from '../history/shared.js';
import { directOrder } from './directOrders.js';
import {
  answersOnly,
  extendPlan,
  hiddenStep,
  newPlan,
  parsePlan,
  pathsIn,
  planClosing,
  planDropped,
  planOpening,
  planTooLong,
  resolveStep,
  runPlan,
  saysContinue,
  saysStop,
  splitRequest,
  stepKeepsFiles,
  stepVerdict,
  withoutPlans,
  type StepTurn,
} from './plan.js';
import { looksLikePenseBeteIntent } from '../pensebete/intent.js';

const known = (piece: string): boolean => directOrder(piece) !== null || looksLikePenseBeteIntent(piece);
const split = (text: string): string[] | 'doute' | null => {
  const read = splitRequest(text, { known });
  return read === null ? null : 'steps' in read ? read.steps : 'doute';
};

const turn = (over: Partial<StepTurn> = {}): StepTurn => ({ tools: [], reply: '', question: false, ...over });
const used = (name: string, content: string, status: 'ok' | 'error' | 'denied' = 'ok'): StepTurn['tools'][number] => ({ name, content, status });

describe('découper une demande en étapes, par règles', () => {
  it.each<[string, string[]]>([
    ['Mets du jazz et monte le volume à 70', ['Mets du jazz', 'monte le volume à 70']],
    ['cherche le devis, copie-le sur le bureau et envoie-le sur mon téléphone', ['cherche le devis', 'copie-le sur le bureau', 'envoie-le sur mon téléphone']],
    ['Coupe la musique puis éteins le PC dans dix minutes', ['Coupe la musique', 'éteins le PC dans dix minutes']],
    ['Tu peux ouvrir Word et mettre de la musique ?', ['Tu peux ouvrir Word', 'tu peux mettre de la musique ?']],
    ['Je voudrais que tu mettes du jazz et que tu montes le son', ['Je voudrais que tu mettes du jazz', 'monte le son']],
    ['mets du jazz et ensuite tu montes le volume', ['mets du jazz', 'monte le volume']],
    ['donne-moi l’heure et mets la radio', ['donne-moi l’heure', 'mets la radio']],
    ['ouvre la calculatrice et dis-moi quelle heure il est', ['ouvre la calculatrice', 'dis-moi quelle heure il est']],
    ['quelle heure est-il et quel temps fait-il ?', ['quelle heure est-il', 'quel temps fait-il ?']],
    ['fais une capture et envoie la sur mon téléphone', ['fais une capture', 'envoie la sur mon téléphone']],
    ['Résume ce texte puis envoie-le à Julie', ['Résume ce texte', 'envoie-le à Julie']],
    ['Allume la lumière et mets du jazz', ['Allume la lumière', 'mets du jazz']],
    ['mets les leds en rouge, tamise la lumière puis lance la playlist Soirée', ['mets les leds en rouge', 'tamise la lumière', 'lance la playlist Soirée']],
    ['mets l’impression en pause et éteins la lumière', ['mets l’impression en pause', 'éteins la lumière']],
    ['éteins la lumière et dis-moi où en est l’impression', ['éteins la lumière', 'dis-moi où en est l’impression']],
    ['Éteins la lumière et la musique', ['Éteins la lumière', 'Éteins la musique']],
    ['éteins le PC et les lumières du bureau', ['éteins le PC', 'éteins les lumières du bureau']],
    ['Jarvis, ouvre Word, mets du jazz, baisse le son à 30 et note « réunion »', ['ouvre Word', 'mets du jazz', 'baisse le son à 30', 'note « réunion »']],
  ])('« %s »', (text, steps) => {
    expect(split(text)).toEqual(steps);
  });

  it.each([
    'ajoute du pain et du lait à la liste de courses',
    'mets Simon et Garfunkel',
    'mets du Earth Wind and Fire',
    'ouvre le dossier Devis et factures',
    'ouvre Word et Excel',
    'ferme Chrome, Firefox et Spotify',
    'Quel temps fait-il à Lyon et à Lille ?',
    'note que la porte grince et ferme mal',
    'annonce que le repas est prêt et mets la table',
    'écris un mail à Julie pour lui dire que je suis en retard et que j’arrive à midi',
    'rappelle-moi de sortir les poubelles et de fermer le portail',
    'cherche la météo de demain et dis-moi si je peux tondre',
    'compare les deux alimentations et dis-moi laquelle prendre',
    'mets un minuteur de 10 minutes et un autre de 20',
    'demain à 8 heures mets la radio et allume le PC',
    'copie le texte « ouvre et ferme » dans le presse-papiers',
    'mets les leds en bleu et à 40 %',
    'allume la lumière du bureau et la lampe',
    'éteins Word et Excel',
    'envoie un mail à Julie et mets Paul en copie',
    'Résume ce texte et traduis-le en anglais',
    'Écris-moi un poème sur la mer et le vent',
    'je suis allé au marché et j’ai acheté du pain',
    'bonjour Jarvis, comment ça va et qu’est-ce que tu fais ?',
    '',
  ])('« %s » : une seule demande', (text) => {
    expect(split(text)).toBeNull();
  });

  it.each([
    'note que le toit fuit puis mets une alarme à 8 heures',
    'dessine un chat qui dort et ouvre un œil',
    'fais une image d’un phare et mets un ciel orange',
    'dis à la cuisine que le repas est prêt et baisse le son du salon',
    'dis à la cuisine que le repas est prêt et baisse le son du PC',
  ])('« %s » : le doute, le cerveau tranche', (text) => {
    expect(split(text)).toBe('doute');
  });

  it('un long texte dicté n’est jamais découpé', () => {
    expect(split(`mets du jazz et ${'monte le son et '.repeat(40)}ouvre Word`)).toBeNull();
  });
});

describe('le plan écrit par le cerveau', () => {
  const request = 'note que le toit fuit puis mets une alarme à 8 heures';
  it('lu quand il reprend la demande', () => {
    expect(parsePlan('1. note que le toit fuit\n2. mets une alarme à 8 heures', request)).toEqual(['note que le toit fuit', 'mets une alarme à 8 heures']);
    expect(parsePlan('<think>deux choses</think>\n- note que le toit fuit\n- mets une alarme à 8 heures', request)).toHaveLength(2);
  });
  it.each([
    ['UNE', 'une seule demande'],
    ['', 'rien'],
    ['Voici le plan demandé :\nnote que le toit fuit\nmets une alarme à 8 heures', 'une phrase à lui'],
    ['note que le toit fuit\nmets une alarme à 9 heures', 'une heure changée'],
    ['note que le toit fuit\nappelle le couvreur', 'une étape inventée'],
    ['note le toit\nmets une alarme', 'des mots perdus'],
  ])('« %s » refusé (%s)', (reply) => {
    expect(parsePlan(reply, request)).toBeNull();
  });
});

describe('juger une étape', () => {
  it('un geste demande un outil réussi', () => {
    expect(stepVerdict('ferme Chrome', turn({ tools: [used('close_application', 'Fermé.')], reply: 'C’est fermé.' }), true)).toBe('fait');
    expect(stepVerdict('ferme Chrome', turn({ reply: 'D’accord, je ferme Chrome.' }), true)).toBe('rate');
    expect(stepVerdict('allume la lumière', turn({ tools: [used('lumieres_regler', 'Les lumières du bureau sont allumées.')], reply: 'Les lumières du bureau sont allumées.' }), false)).toBe('fait');
    expect(stepVerdict('allume la lumière', turn({ reply: 'La lumière est allumée.' }), false)).toBe('rate');
    expect(stepVerdict('l’imprimante est allumée ?', turn({ tools: [used('imprimante_etat', 'Elle est prête.')], reply: 'Elle est prête.' }), true)).toBe('fait');
    expect(stepVerdict('où en est l’impression', turn({ tools: [used('imprimante_etat', 'Impression de « cale », à 40 %.')], reply: 'Elle est à 40 %.' }), true)).toBe('fait');
    expect(stepVerdict('ferme Chrome', turn({ tools: [used('list_processes', 'chrome')], reply: 'Chrome est ouvert.' }), true)).toBe('rate');
    expect(stepVerdict('ferme Chrome', turn({ tools: [used('close_application', 'Échec : accès refusé.', 'error')], reply: 'Je n’ai pas pu.' }), true)).toBe('rate');
  });
  it('un refus, une question, un arrêt', () => {
    expect(stepVerdict('supprime le brouillon', turn({ tools: [used('delete_file', 'refusé', 'denied')], reply: 'D’accord.' }), true)).toBe('refuse');
    expect(stepVerdict('mets du jazz', turn({ question: true, reply: 'Sur la Devialet ou sur le PC ?' }), true)).toBe('question');
    expect(stepVerdict('mets du jazz', turn({ cancelled: true }), true)).toBe('saute');
  });
  it('chercher sans rien trouver arrête ce qui suit, pas la dernière étape', () => {
    const empty = turn({ tools: [used('fichiers_trouver', 'Aucun fichier trouvé pour « devis ».')], reply: 'Il n’y a rien.' });
    expect(stepVerdict('cherche le devis', empty, false)).toBe('rate');
    expect(stepVerdict('dis-moi l’heure', turn({ reply: 'Il est 8 h.' }), true)).toBe('fait');
    expect(stepVerdict('dis-moi l’heure', turn({ reply: 'Je ne sais pas.' }), true)).toBe('rate');
    // Ollama arrêté : le message d'erreur était pris pour la réponse, et l'étape cochée.
    expect(stepVerdict('regarde si j’ai des mails', turn({ reply: 'Le modèle ne répond pas.', error: 'Le modèle ne répond pas.' }), true)).toBe('rate');
    expect(stepVerdict('ferme Chrome', turn({ tools: [used('close_application', 'Fermé.')], reply: 'Coupé.', error: 'Coupé.' }), true)).toBe('fait');
  });
  it('« copie-le » reprend le seul fichier trouvé', () => {
    const one = turn({ tools: [used('fichiers_trouver', 'Résultat : 1 fichier.\nC:\\Docs\\devis toiture.pdf')] });
    const many = turn({ tools: [used('fichiers_trouver', 'C:\\Docs\\devis.pdf\nC:\\Docs\\devis2.pdf')] });
    const copied = turn({ tools: [used('copy_file', 'Copié : C:\\Docs\\devis.pdf → C:\\Bureau\\devis.pdf')] });
    expect(resolveStep('copie-le sur le bureau', [one])).toBe('copie « C:\\Docs\\devis toiture.pdf » sur le bureau');
    expect(resolveStep('copie-le sur le bureau', [many])).toBe('copie-le sur le bureau');
    expect(resolveStep('envoie-le sur mon téléphone', [one, copied])).toBe('envoie « C:\\Bureau\\devis.pdf » sur mon téléphone');
    expect(resolveStep('monte le son', [one])).toBe('monte le son');
    expect(resolveStep('copie-le sur le bureau', [null])).toBe('copie-le sur le bureau');
    expect(pathsIn('Capture enregistrée : C:\\Images\\capture 1.png (2 Mo)')).toEqual(['C:\\Images\\capture 1.png']);
  });
  it('« ouvre le bloc-notes » n’est pas « ouvre-le » : l’étape ne reçoit pas le dossier qui vient d’être créé (25 décembre 2026)', () => {
    const made = turn({ tools: [used('create_folder', 'Dossier créé : C:\\Bureau\\Vacances')] });
    for (const said of ['ouvre le bloc-notes', 'ouvre le bloc note', 'lance la calculatrice', 'ferme les fenêtres']) {
      expect(resolveStep(said, [made]), said).toBe(said);
      expect(stepKeepsFiles(said, [made]), said).toBe(false);
    }
    expect(resolveStep('ouvre-le', [made])).toBe('ouvre « C:\\Bureau\\Vacances »');
    // Dicté sans trait d'union.
    expect(resolveStep('copie le sur le bureau', [made])).toBe('copie « C:\\Bureau\\Vacances » sur le bureau');
    expect(resolveStep('envoie la', [made])).toBe('envoie « C:\\Bureau\\Vacances »');
  });
  it('un autre outil réussi ne fait pas l’étape : un fichier écrit n’a pas ouvert le bloc-notes', () => {
    const wrote = turn({ tools: [used('fichier_ecrire', 'Fichier écrit.')], reply: 'Le bloc-notes est ouvert.' });
    expect(stepVerdict('ouvre le bloc-notes', wrote, true)).toBe('rate');
    expect(stepVerdict('ouvre le bloc-notes', turn({ tools: [used('fichier_ouvrir', 'Ouvert.')], reply: 'C’est ouvert.' }), true)).toBe('rate');
    expect(stepVerdict('ouvre le bloc-notes', turn({ tools: [used('open_application', 'Ouvert.')], reply: 'C’est ouvert.' }), true)).toBe('fait');
    expect(stepVerdict('ouvre YouTube', turn({ tools: [used('page_ouvrir', 'Page ouverte.')], reply: 'C’est ouvert.' }), true)).toBe('fait');
  });
  it('rien que des réponses à donner, ou des gestes', () => {
    expect(answersOnly(['cherche le prix', 'résume les avis'])).toBe(true);
    expect(answersOnly(['cherche le prix', 'ouvre Word'])).toBe(false);
  });
});

describe('jouer un plan', () => {
  const ok = turn({ tools: [used('close_application', 'Fermé.')], reply: 'Fermé.' });
  const play = async (steps: string[], turns: StepTurn[]) => {
    const run = newPlan('p', steps);
    const seen: string[] = [];
    const states: string[] = [];
    await runPlan(run, {
      step: async (call) => {
        seen.push(call.text);
        return turns[call.index] ?? ok;
      },
      onChange: () => void states.push(run.plan.steps.map((step) => step.state[0]).join('')),
    });
    return { run, seen, states, closing: planClosing(run.plan, run.turns.map((item) => item?.reply ?? '')) };
  };

  it('une étape à la fois, cochées', async () => {
    const { run, states, closing } = await play(['ferme Chrome', 'ferme Word'], []);
    expect(states).toEqual(['ca', 'fc', 'ff']);
    expect(run.plan.state).toBe('fini');
    expect(closing).toBe('Fermé.\nFermé.');
    expect(planClosing(run.plan, ['Fermé.', 'Fermé.'], { spoken: true })).toBe('C’est fait.');
  });

  it('un raté arrête tout, et dit ce qui manque', async () => {
    const { run, seen, closing } = await play(['ferme Chrome', 'ferme Word', 'mets du jazz'], [ok, turn({ tools: [used('close_application', 'Échec', 'error')], reply: 'Échec : Word n’est pas ouvert.' })]);
    expect(seen).toEqual(['ferme Chrome', 'ferme Word']);
    expect(run.plan).toMatchObject({ state: 'arrete' });
    expect(closing).toContain('Je me suis arrêté à l’étape 2 sur 3, « ferme Word » : Word n’est pas ouvert.');
    expect(closing).toContain('Pas fait : « mets du jazz ».');
    expect(closing).not.toMatch(/tout est fait|c’est fait/iu);
    expect(planClosing(run.plan, ['Fermé.', 'Échec : Word n’est pas ouvert.'], { spoken: true })).toMatch(/^La première étape est faite\./u);
  });

  it('une question met en pause ; la réponse reprend cette étape, puis la suite', async () => {
    const run = newPlan('p', ['ferme Chrome', 'mets du jazz', 'ferme Word']);
    const seen: { text: string; answer: boolean }[] = [];
    const answers = [ok, turn({ question: true, reply: 'Sur la Devialet ou sur le PC ?' })];
    const step = async (call: { text: string; answer: boolean }): Promise<StepTurn> => {
      seen.push({ text: call.text, answer: call.answer });
      return answers.shift() ?? ok;
    };
    expect(await runPlan(run, { step })).toBe(0);
    expect(run.plan.state).toBe('pause');
    expect(planClosing(run.plan, run.turns.map((item) => item?.reply ?? ''))).toBe('Fermé.\nSur la Devialet ou sur le PC ?');
    expect(await runPlan(run, { step, answer: 'sur le PC' })).toBe(1);
    expect(seen).toEqual([
      { text: 'ferme Chrome', answer: false },
      { text: 'mets du jazz', answer: false },
      { text: 'sur le PC', answer: true },
      { text: 'ferme Word', answer: false },
    ]);
    expect(run.plan.state).toBe('fini');
  });

  it('plus de quatre étapes : rien avant le « oui », puis par quatre', async () => {
    const steps = ['un', 'deux', 'trois', 'quatre', 'cinq'].map((name) => `ferme ${name}`);
    const run = newPlan('p', steps);
    const seen: string[] = [];
    const step = async (call: { text: string }): Promise<StepTurn> => {
      seen.push(call.text);
      return ok;
    };
    await runPlan(run, { step });
    expect(seen).toEqual([]);
    expect(planTooLong(run.plan.steps)).toMatch(/^Ça fait 5 choses, j’en fais quatre à la fois\..*\?$/u);
    extendPlan(run);
    await runPlan(run, { step });
    expect(seen).toHaveLength(4);
    expect(planClosing(run.plan, run.turns.map((item) => item?.reply ?? ''))).toMatch(/Il reste « ferme cinq »\. Je continue \?$/u);
    extendPlan(run);
    await runPlan(run, { step });
    expect(run.plan.state).toBe('fini');
  });

  it('« oui », « non », et ce qui n’est ni l’un ni l’autre', () => {
    for (const text of ['oui', 'Vas-y !', 'continue', 'ok']) expect(saysContinue(text)).toBe(true);
    for (const text of ['non', 'laisse tomber', 'stop']) expect(saysStop(text)).toBe(true);
    for (const text of ['ouvre Word', 'oui mais avant ouvre le dossier des factures', 'quelle heure est-il ?']) expect(saysContinue(text)).toBe(false);
    expect(planOpening(2)).toBe('D’accord, je fais ça en deux étapes.');
  });
});

describe('un plan dans la discussion', () => {
  const run = newPlan('p', ['ferme Chrome', 'ferme Word', 'mets du jazz']);
  run.plan.state = 'arrete';
  run.plan.steps[0]!.state = 'fait';
  run.plan.steps[1]!.state = 'rate';
  const step = (index: number, role: 'user' | 'assistant', content: string): ChatMessage => createMessage(role, content, { step: { plan: 'p', index } });
  const talk = [
    createMessage('user', 'bonjour'),
    createMessage('assistant', 'Bonjour.'),
    createMessage('user', 'ferme Chrome, ferme Word et mets du jazz', { plan: run.plan }),
    step(0, 'user', 'ferme Chrome'),
    step(0, 'assistant', 'Fermé.'),
    step(1, 'user', 'ferme Word'),
    step(1, 'assistant', 'Word n’est pas ouvert.'),
    createMessage('assistant', 'Je me suis arrêté à l’étape 2 sur 3…', { planTalk: 'p' }),
  ];

  it('le modèle lit des échanges ordinaires, et ce qui n’est pas fait', () => {
    const read = withoutPlans(talk);
    expect(read.map((message) => message.content)).toEqual([
      'bonjour',
      'Bonjour.',
      'ferme Chrome',
      'Fermé.',
      'ferme Word',
      'Word n’est pas ouvert.\nPas fait : « mets du jazz ».',
    ]);
    // Rien n'est changé dans la discussion elle-même.
    expect(talk[6]!.content).toBe('Word n’est pas ouvert.');
    expect(withoutPlans(talk.slice(0, 2))).toEqual(talk.slice(0, 2));
  });

  it('l’écran montre la demande, ses cases et la réponse finale, pas les étapes', () => {
    expect(shownMessages(talk).map((message) => message.content)).toEqual(['bonjour', 'Bonjour.', 'ferme Chrome, ferme Word et mets du jazz', 'Je me suis arrêté à l’étape 2 sur 3…']);
    expect(hiddenStep(createMessage('user', 'sur le PC', { step: { plan: 'p', index: 1, answer: true } }))).toBe(false);
    // Une case qui avance change le repère : un autre appareil relit.
    const before = discussionMark(talk);
    run.plan.steps[1]!.state = 'fait';
    expect(discussionMark(talk)).not.toBe(before);
    run.plan.steps[1]!.state = 'rate';
  });

  it('« laisse tomber » dit ce qui n’est pas fait', () => {
    expect(planDropped(run.plan)).toBe('D’accord, je m’arrête là. Pas fait : « ferme Word », « mets du jazz ».');
  });
});
