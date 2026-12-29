import { describe, expect, it } from 'vitest';
import { Agent } from '../agent/agent.js';
import { orchestraProviderConfig } from '../agent/orchestra.js';
import { waitingNews } from '../agent/waitingNews.js';
import { createMessage } from '../types.js';
import type { ChatRequest } from '../providers/types.js';
import { extractSiteBlockIntent } from '../siteblock/intent.js';
import { parseSettings } from '../settings.js';
import { ToolManager } from '../tools/manager.js';
import { messagesTokens } from '../history/budget.js';
import { asksToKeep, codeNumCtx, comesBackToText, coveredBefore, droppedAfterText, dropsGivenText, isPlainChat, isThanks, lostText, textsInView, HEAD_NUM_CTX, isLongText, isOutOfMemory, longTextFrom, memoryChoiceIsForText, modelNumCtx, readingMinutes, refersToText, requestOfLongText } from './contexteTete.js';
import { ollamaLoadOptions } from './options.js';

const GIB = 1024 ** 3;
const RAM = 63.9 * GIB;
const LONG = 'Le journal de l’atelier raconte la journée de chacun. '.repeat(500);

describe('le grand contexte de la tête', () => {
  it('Qwen 4 sur la carte d’un PC de 64 Go, et lui seul', () => {
    expect(modelNumCtx('qwen4:35b-a3b', 'carte', RAM)).toBe(HEAD_NUM_CTX);
    expect(modelNumCtx('qwen4:35b-a3b', 'processeur', RAM)).toBe(8192);
    expect(modelNumCtx('qwen4:35b-a3b', 'carte', 32 * GIB)).toBe(8192);
    expect(modelNumCtx('qwen4:35b-a3b', 'carte')).toBe(8192);
    expect(modelNumCtx('qwen2.5:7b', 'carte', RAM)).toBe(8192);
    expect(modelNumCtx('qwen3.5:4b', 'carte', RAM)).toBe(8192);
  });

  it('le chargement et la discussion demandent la même taille', () => {
    for (const cerveau of ['actuel', 'qwen4'] as const) {
      const settings = parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b', cerveau } });
      for (const ram of [0, 32 * GIB, RAM]) {
        const sent = orchestraProviderConfig(settings, 'qwen4:35b-a3b', 'carte', true, ram).ollama?.numCtx ?? 8192;
        expect(ollamaLoadOptions(settings, 'qwen4:35b-a3b', ram)).toEqual({ num_ctx: sent });
      }
    }
  });

  it('sans mémoire connue, la configuration est celle d’avant', () => {
    expect(orchestraProviderConfig({}, 'qwen4:35b-a3b', 'carte', true).ollama).not.toHaveProperty('numCtx');
    expect(orchestraProviderConfig({}, 'qwen2.5:7b', 'carte', true, RAM).ollama).not.toHaveProperty('numCtx');
  });

  it('repère un long texte, et où est la demande', () => {
    expect(isLongText(LONG)).toBe(true);
    expect(isLongText('Compare-moi deux alimentations.')).toBe(false);
    expect(requestOfLongText(`Résume ce texte : ${LONG}`)).toBe('Résume ce texte :');
    expect(requestOfLongText(`${LONG}\nRésume-le.`)).toMatch(/\nRésume-le\.$/);
    // La dernière ligne d'un journal est du texte, pas une demande (28 décembre 2026).
    for (const last of ['À 8 h 34, Oriane a rangé les caisses dans l\'atelier nord. Rien d\'autre à signaler.', 'Fin du journal.', 'Quelques jours passèrent.', 'Compte rendu terminé.', 'Ouvriers partis à 8 h.', 'Lise est rentrée.', 'Est arrivé à huit heures.', 'Plan de travail terminé.', 'Titre : journée 100.']) {
      expect(requestOfLongText(`Résume ce texte :\n${LONG}\n${last}`)).toBe('Résume ce texte :');
      expect(extractSiteBlockIntent(last)).toBeNull();
    }
    for (const last of ['Qui est Quentin ?', 'Fais-en un résumé en trois points', 'Il faut que tu le retiennes', 'Quand a lieu la réunion', 'Relève les erreurs.', 'Rédige une synthèse.', 'Une synthèse en dix lignes, merci.', 'Classe les événements par date.', 'Continue.', 'Ton avis en deux mots.', 'Donnez-moi les noms.', 'Faites un bilan.', 'Dites-moi qui vient.', 'Traduisez en anglais.', 'Répondez en trois phrases.', 'Réfléchissez bien.', 'Lisez et commentez.', 'Envoyer par mail.', 'Relevez les erreurs.', 'Complétez la fin.', 'ÉCRIS LA SUITE.']) {
      expect(requestOfLongText(`Voici un journal.\n${LONG}\n${last}`)).toBe(`Voici un journal.\n${last}`);
    }
    expect(readingMinutes('bonjour')).toBe(0);
    expect(readingMinutes(LONG)).toBe(1);
  });

  it('le long texte et sa suite restent entiers, ce qui précède peut être résumé', () => {
    const messages = [createMessage('user', 'bonjour'), createMessage('assistant', 'salut'), createMessage('user', LONG), createMessage('assistant', 'lu')];
    const from = longTextFrom(messages)!.id;
    expect(from).toBe(messages[2]!.id);
    const kept = coveredBefore(messages, new Set(messages.map((message) => message.id)), from);
    expect([...kept]).toEqual([messages[0]!.id, messages[1]!.id]);
  });

  const NOW = 1_800_000_000_000;
  const MIN = 60_000;
  const said = (text: string, minute: number) => ({ ...createMessage('user', text), createdAt: NOW + minute * MIN });
  const STORY = `${LONG}\nEt la voisine Camille a trouvé le chat dans le grenier.`;

  it('tant que la discussion continue, il reste en vue, même sans un mot de lui ; après une pause, il faut le désigner', () => {
    const text = said(STORY, 0);
    const talk = [text, ...Array.from({ length: 40 }, (_, n) => said('et sa sœur elle vient quand', n + 1))];
    expect(longTextFrom(talk)).toBe(text);
    const back = (phrase: string) => [...talk, said('il est quelle heure', 100), said(phrase, 101)];
    for (const phrase of ['Raconte une blague', 'oui', 'à la fin baisse le son', 'c’est quoi la fin du film', 'résume la page wikipédia', 'envoie le rapport à Paul', 'ouvre le document word', 'c’est quoi la fin du document de mon assurance']) expect(longTextFrom(back(phrase)), phrase).toBeNull();
    for (const phrase of ['relis le texte', 'c’est qui camille', 'Quelle est la fin du texte ?', 'qui a trouvé le chat', 'relis-le', 'reprends ce que je t’ai collé']) {
      expect(longTextFrom(back(phrase)), phrase).toBe(text);
      expect(comesBackToText(back(phrase), text.id)).toBe(true);
      // Ensuite il est de nouveau là, sans relecture.
      const next = [...back(phrase), said('et ensuite', 103)];
      expect([longTextFrom(next), comesBackToText(next, text.id)]).toEqual([text, false]);
    }
    expect(longTextFrom([text, said('Oublie ce texte', 1), said('Raconte une blague', 2)])).toBeNull();
  });

  it('ce qui est perdu se sait : désigné, ou peut-être', () => {
    const text = said(STORY, 0);
    expect(lostText([text, said('et ensuite', 1)], text.id)).toBeNull();
    expect(lostText([text, said('et ensuite', 90)], null)).toBe('vague');
    expect(lostText([said('bonjour', 0), said('et ensuite', 90)], null)).toBeNull();
    const huge = said(`${LONG.repeat(Math.ceil(700_000 / LONG.length))}\nEt la voisine Camille est là.`, 0);
    const asks = [huge, said('c’est qui camille', 1)];
    expect([longTextFrom(asks), longTextFrom([huge])]).toEqual([null, huge]);
    expect(lostText(asks, null)).toBe('désigné');
    for (const phrase of ['bonjour Camille', 'retiens que Camille est allergique aux noix', 'mets de la musique douce']) expect(lostText([huge, said(phrase, 1)], null), phrase).toBe('ailleurs');
    // Lâché parce qu'on le demande : rien à dire.
    expect(lostText([text, said('oublie ce texte', 1)], null)).toBeNull();
    const report = said(`Résume ce rapport :\n${LONG}`, 0);
    expect(longTextFrom([report, said('c’est quoi la fin du rapport', 90)])).toBe(report);
  });

  it('deux longs textes : ensemble s’ils tiennent, sinon le dernier, et une question sur le premier se dit', () => {
    const half = LONG.repeat(Math.ceil(300_000 / LONG.length));
    const first = said(`${half}\nEt la voisine Camille est là.`, 0);
    const second = said(`${half}\nEt le marin Bérenger dort.`, 5);
    const asks = (phrase: string) => [first, second, said(phrase, 6)];
    expect(longTextFrom(asks('que fait bérenger'))).toBe(second);
    expect(lostText(asks('que fait bérenger'), second.id)).toBe('ailleurs');
    expect(lostText(asks('que fait camille'), second.id)).toBe('désigné');
    const small = [said(STORY, 0), said(LONG, 1), said('et ensuite', 2)];
    expect(longTextFrom(small)).toBe(small[0]);
    expect(textsInView(small, small[0]!.id)).toBe(`${STORY}\n${LONG}`);
  });

  it('une discussion trop grande : les échanges du milieu partent, par dix, jamais un long texte ni les derniers échanges', () => {
    const messages = [createMessage('user', LONG), createMessage('assistant', 'lu'), ...Array.from({ length: 30 }, (_, n) => [createMessage('user', n === 4 ? STORY : `question ${n}`), createMessage('assistant', 'réponse')]).flat()];
    const from = messages[0]!.id;
    expect(droppedAfterText(messages, from).size).toBe(0);
    const room = messagesTokens(messages) - 5;
    const dropped = droppedAfterText(messages, from, room);
    expect(dropped.size).toBe(20);
    expect(droppedAfterText([...messages, createMessage('user', 'oui')], from, room)).toEqual(dropped);
    const all = droppedAfterText(messages, from, 1);
    const kept = messages.filter((message) => !all.has(message.id)).map((message) => message.content);
    expect(kept).toEqual([LONG, 'lu', STORY, 'réponse', 'question 27', 'réponse', 'question 28', 'réponse', 'question 29', 'réponse']);
  });

  it('dit que la tête lit, et qu’on peut l’arrêter', () => {
    const state = { elapsedMs: 40_000, label: 'Qwen 4', loaded: true, tool: null, readingMinutes: 4 };
    expect(waitingNews(state)).toBe('Qwen 4 lit ton texte. Il est long : jusqu’à 4 min la première fois, et tu peux l’arrêter… (40 s)');
    expect(waitingNews({ ...state, elapsedMs: 200_000 })).toContain('Qwen 4 lit toujours ton long texte');
    expect(waitingNews({ ...state, loaded: false })).toContain('Je charge Qwen 4');
    expect(waitingNews({ ...state, readingMinutes: 0 })).toBe('Qwen 4 réfléchit… (40 s)');
  });

  it('ce qui sort du long texte', () => {
    const source = 'Quentin range le garage. Le meilleur argument est le prix annoncé. La solution proposée par Rosalie coûte peu. La piscine est vide.';
    for (const phrase of [
      'Cherche sur Internet', 'Quelle est la météo demain ?', 'Quel temps fait-il ?', 'Il est quelle heure ?', 'Il y a un match ce soir ?', 'Cherche le prix du dernier iPhone',
      'Est-ce qu’il pleut demain ?', 'Il neige à Lyon ?', 'Le nouvel iPhone, il coûte combien ?', 'Qui a gagné en fin de match hier soir ?', 'La pharmacie, elle est ouverte dimanche ?', 'Trouve-moi un article sur les vélos',
      'Qui a gagné le match hier soir ?', 'Quels sont les horaires de la piscine ce week-end ?', 'Compare-moi deux alimentations de 1000 watts avant d’acheter', 'Éteins.', 'Baisse la luminosité',
    ])
      expect(refersToText(phrase, source), phrase).toBe(false);
    for (const phrase of ['Quelle est la meilleure partie ?', 'Quel est le prix dont il parle ?', 'Il dit quoi sur la situation actuelle ?', 'Et la suite ?', 'Et ensuite, il se passe quoi ?', 'Résume le début', 'Quel est le meilleur argument ?', 'Quels sont les prix annoncés ?', 'Cherche dans le texte le passage sur Quentin', 'Qui est Quentin ?', 'Quelle est la meilleure solution proposée ?', 'Et le troisième chapitre ?'])
      expect(refersToText(phrase, source), phrase).toBe(true);
    for (const phrase of ['Retiens ceci :', 'Peux-tu retenir ce texte :', 'Garde ça en mémoire :', 'S’il te plaît, retiens ceci :', 'Merci de retenir ce qui suit :', 'Voici mes informations, retiens-les :']) expect(asksToKeep(phrase)).toBe(true);
    for (const phrase of ['Résume ce texte :', 'Que faut-il en penser ?', 'Qu’est-ce qu’il faut retenir de ce texte ?', 'Que dois-je retenir ?', 'Dis-moi quoi retenir de ça']) expect(asksToKeep(phrase)).toBe(false);
  });

  it('la Mémoire choisie à tort : la question sur le texte, pas celle sur l’utilisateur', () => {
    const source = 'Journal. Tibère a versé l’huile rouge dans le bidon bleu. Rosalie appelle le chien. Personne n’est blessé. Il sait que la clé est perdue.';
    for (const phrase of [
      'Quelle erreur Tibère a-t-il faite ?', 'Combien de personnes sont mortes dans le journal ?', 'Combien de personnes sont mortes ?', 'Tibère a fait quoi ?', 'quelle erreur a faite tibere',
      'Dis-moi quelle erreur Tibère a commise', 'Je veux savoir qui a perdu la clé', 'J’ai pas compris l’erreur de Tibère, explique', 'Dans mon journal, qui se trompe ?', 'À mon avis c’est grave, qui est responsable ?',
      'Jarvis, quelle erreur Tibère a-t-il faite ?', 'Dis, Jarvis, il y a combien de morts ?', 'Qui sont les blessés ?', 'Pourquoi Rosalie est fâchée ?', 'Quel jour a eu lieu la panne ?', 'Rappelle-moi ce que Tibère a renversé', 'Qu’est-ce que tu sais de Tibère ?',
      'Oui mais qui a menti ?',
      'J’ai oublié qui a perdu la clé', 'Je ne sais pas qui a perdu la clé, tu peux me le dire ?', 'J’ai pas trop compris la panne, elle vient d’où ?', 'Je me trompe ou Tibère a tout renversé ?', 'Qu’est-ce que je dois retenir ?', 'Quelle leçon j’en tire ?',
      'Corrige-t-il son erreur ?', 'Note-t-on des blessés ?', 'Supprime-t-il le fichier ?', 'Qu’est-ce que tu as noté comme erreur dans ce texte ?', 'Tu as appris quoi en le lisant ?', 'En mémoire de qui est la plaque ?', 'C’est long. Quelle est la pire panne ?', 'Il y a eu combien de pannes en un mois ?', 'Qui est venu jeudi ?', 'Au moins deux blessés, non ? Lesquels ?',
    ])
      for (const typed of [phrase, phrase.replaceAll('’', "'")]) expect(memoryChoiceIsForText(typed, source), typed).toBe(true);
    for (const phrase of [
      'Qu’est-ce que tu sais sur moi ?', 'Dis-moi ce que tu sais de moi', 'Tu sais quoi sur moi ?', 'Retiens que Tibère est mon voisin', 'Retiens-le', 'Comment s’appelle mon chien ?', 'Quelle est ma couleur préférée ?', 'Où j’habite ?', 'Comment je m’appelle ?',
      'Tu te souviens de la clé ?', 'Tu peux noter que la clé est perdue ?', 'Sache que le chien s’appelle Filou', 'Tu m’avais dit quoi sur la clé ?', 'Qu’est-ce que tu m’avais noté ?', 'qu’est-ce que tu retiens', 'Vous vous souvenez de la clé ?',
      'Qu’est-ce que nous avons prévu jeudi ?', 'Qu’est-ce que tu sais à propos de nous ?', 'c’est quand l’anniversaire de julien', 'quel est le numéro de julien', 'où habite julien', 'Quel est le code du wifi ?', 'Rappelle-moi le nom du dentiste', 'Tu peux oublier ça ?', 'Qu’est-ce que tu as retenu ?', 'Cherche dans ta mémoire la clé', 'Oublie la clé', 'On avait choisi quelle couleur ?', 'C’est quand l’anniversaire de Camille ?', 'Qu’est-ce que tu sais ?', 'Le code du portail est 4512', 'Quel est le prénom de notre comptable ?',
    ])
      for (const typed of [phrase, phrase.replaceAll('’', "'")]) expect(memoryChoiceIsForText(typed, source), typed).toBe(false);
  });

  it('reconnaît un manque de mémoire', () => {
    expect(isOutOfMemory('model requires more system memory (30.1 GiB) than is available (22.0 GiB)')).toBe(true);
    expect(isOutOfMemory('model not found')).toBe(false);
  });

  it('les consignes du moment suivent la demande, sans entrer dans la discussion', async () => {
    const requests: ChatRequest[] = [];
    const agent = new Agent(
      {
        id: 'x', label: 'x', model: 'x', requiresApiKey: false,
        async *streamChat(request) {
          requests.push(request);
          yield { type: 'text' as const, delta: 'D’accord.' };
          yield { type: 'done' as const, finishReason: 'stop' as const };
        },
      },
      new ToolManager([]),
      { systemPrompt: 'Consigne.', temperature: 0, context: { limit: HEAD_NUM_CTX, tail: 'Il est 10 h 04.' }, allowedTools: () => true },
    );
    const history = [createMessage('user', LONG), createMessage('assistant', 'Lu.'), createMessage('user', 'Et la fin ?')];
    for await (const event of agent.run(history, { requestConfirmation: async () => false })) void event;
    expect(requests[0]!.messages[0]!.content).toBe(LONG);
    expect(requests[0]!.messages[2]!.content).toBe('Et la fin ?\n\nIl est 10 h 04.');
    expect(requests[0]!.system).not.toContain('10 h 04');
    expect(history[2]!.content).toBe('Et la fin ?');
  });
});

describe('laisser tomber un texte, ou bavarder à côté', () => {
  const said = (content: string) => createMessage('user', content);
  const note = [said('Résume cette note :\nLe portail grince.')];

  it('« oublie ce texte » vise ce qui a été collé, rien d’autre', () => {
    for (const phrase of ['Oublie ce texte', 'Oublie ce texte s’il te plaît', 'Laisse tomber l’article', 'tu peux oublier ce long texte', 'Oublie cette note', 'efface ce texte', 'supprime ce texte', 'Oublie ce que je t’ai collé', 'Oublie ce que je viens de t’envoyer'])
      expect(dropsGivenText(phrase, note), phrase).toBe(true);
    for (const phrase of ['Oublie tout', 'Vide ta mémoire', 'Oublie mon dentiste', 'Oublie le rapport de mardi', 'Supprime la note des courses', 'Oublie que j’aime le thé', 'Efface le document budget.xlsx'])
      expect(dropsGivenText(phrase, note), phrase).toBe(false);
    // Rien de collé : la note est peut-être celle du carnet, le document un fichier.
    expect(dropsGivenText('Oublie cette note', [said('Note que le portail grince')])).toBe(false);
    expect(dropsGivenText('Efface ce document', [said('bonjour')])).toBe(false);
  });

  it('une blague, un bonjour, un merci', () => {
    for (const phrase of ['Raconte une blague courte', 'raconte-moi une blague', 'Tu connais une devinette ?', 'Bonjour Jarvis', 'Ça va ?', 'Dis-moi une autre blague sur les chats']) expect(isPlainChat(phrase), phrase).toBe(true);
    for (const phrase of ['Raconte la fin', 'Raconte l’histoire', 'Bonjour, qui est Quentin ?', 'Il raconte une blague à qui ?']) expect(isPlainChat(phrase), phrase).toBe(false);
    for (const phrase of ['merci', 'Merci beaucoup Jarvis', 'ok merci !']) expect(isThanks(phrase), phrase).toBe(true);
    for (const phrase of ['merci de me résumer la fin', 'Merci, et Quentin ?']) expect(isThanks(phrase), phrase).toBe(false);
  });
  const long = () => said('Résume ce journal :\n' + 'Camille a trouvé une vieille clé dans le grenier, le chien aboyait. '.repeat(500));
  it('ce qui est lâché l’est vraiment : la tête ne le lit plus, même s’il est désigné ensuite', () => {
    for (const phrase of ['efface ce texte', 'laisse de côté ce texte', 'ok oublie ce texte', 'oublie ce texte s il te plait', 'oublie le texte que je t ai colle', 'oublie ce journal', 'ne tiens plus compte de ce texte']) {
      const text = long();
      expect(dropsGivenText(phrase, [text]), phrase).toBe(true);
      expect(longTextFrom([text, said(phrase), said('relis le texte et dis-moi la fin')]), phrase).toBeNull();
    }
    // La petite note collée après, pas le long texte.
    const text = long();
    expect(longTextFrom([text, ...note, said('oublie cette note'), said('et ensuite ?')])).toBe(text);
  });

  it('une vraie demande de retouche ou de suppression passe', () => {
    const asked = [said('Écris une lettre à mon propriétaire pour lui dire que le chauffe-eau fuit depuis lundi, que j’ai appelé deux fois et que je voudrais une réponse avant la fin de la semaine, avec un ton poli mais ferme, sans formule trop longue à la fin.')];
    for (const phrase of ['supprime le mail', 'supprime ce message', 'enlève ce paragraphe', 'oublie ce paragraphe', 'retire le paragraphe', 'efface le texte', 'efface ce texte']) expect(dropsGivenText(phrase, asked), phrase).toBe(false);
  });

  it('après une pause : la suite du texte, ou le PC', () => {
    const at = (role: 'user' | 'assistant', content: string, minutes: number) => ({ ...createMessage(role, content), createdAt: minutes * 60_000 });
    const text = { ...long(), createdAt: 0 };
    const state = (phrase: string) => lostText([text, at('assistant', 'Voici.', 1), at('user', phrase, 60)], null);
    for (const phrase of ['et apres', 'et ca', 'c etait quoi', 'developpe', 'la derniere', 'et sa sœur ?', 'et le chien ?', 'et Camille ?', 'qui l’a trouvée ?', 'elle s’appelle comment ?', 'et alors ?']) expect(state(phrase), phrase).toBe('vague');
    for (const phrase of ['et la musique ?', 'et l’heure ?', 'et la date ?', 'et les lumières ?', 'et le son ?', 'et la bourse ?', 'et l’imprimante ?', 'et le PC ?', 'et Spotify ?', 'et demain ?', 'ça va ?', 'ok', 'non merci', 'pourquoi pas', 'il pleut ?']) expect(state(phrase), phrase).toBe('ailleurs');
  });

  it('dicté sans accent, et « non merci »', () => {
    for (const phrase of ['ca va', 'a demain', 'raconte une blague drole']) expect(isPlainChat(phrase), phrase).toBe(true);
    expect(isThanks('non merci')).toBe(false);
  });
});

describe('contexte du modèle qui code (03r)', () => {
  it('Qwen 4 a de la place sur un PC de 64 Go ; ailleurs et pour les autres, rien ne change', () => {
    const big = 63.9 * 1024 ** 3;
    expect(['qwen4-code:latest', 'qwen4-code', 'qwen4:35b-a3b'].map((model) => codeNumCtx(model, big))).toEqual([131_072, 131_072, 131_072]);
    expect([codeNumCtx('qwen4-code', 32 * 1024 ** 3), codeNumCtx('qwen4-code'), codeNumCtx('autre:7b', big)]).toEqual([16_384, 16_384, 16_384]);
  });
});
