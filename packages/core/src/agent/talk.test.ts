/** Parler d'autre chose, puis y revenir (tâches 04a à 04d). Phrases du banc, toutes inventées. */
import { describe, expect, it } from 'vitest';
import { backToImage, lastFewImages } from '../images/again.js';
import { createMessage, type ChatMessage } from '../types.js';
import { directOrder } from './directOrders.js';
import { splitRequest } from './plan.js';
import { readFollowUp } from './suites.js';
import { addsWhatWasSaid, headRequest, lastTalk, namedThing, talkFollowUp, talkHistory } from './talk.js';
import { ORCHESTRA_TEAMS } from './orchestraTeams.js';
import { looksForOwnPaper } from './fileOrders.js';
import { earlierTalkNote } from './earlierTalk.js';

let serial = 0;
const talked = (said: string, replied = 'Voilà.'): ChatMessage[] => [createMessage('user', said), createMessage('assistant', replied)];
const did = (said: string, name: string, args: Record<string, unknown>, content = 'Fait.'): ChatMessage[] => {
  const id = `c${(serial += 1)}`;
  return [
    createMessage('user', said),
    createMessage('assistant', '', { toolCalls: [{ id, name, arguments: args }] }),
    createMessage('tool', content, { toolCallId: id, toolName: name, toolStatus: 'ok' }),
    createMessage('assistant', content),
  ];
};
const follow = (text: string, history: ChatMessage[]) => readFollowUp(text, { history, available: new Set(ORCHESTRA_TEAMS) });
const house = [...did('dessine-moi une petite maison au bord d’un lac', 'generer_image', { demande: 'maison' }), ...did('mets le toit en jaune', 'image_refaire', { changement: 'le toit en jaune' })];

describe('la Conversation ne relit pas l’image quand il parle d’autre chose', () => {
  const heard = (text: string, before: ChatMessage[]) => talkHistory([...before, createMessage('user', text)], text).map((message) => message.content);
  it('une question générale, même avec un mot du dessin', () => {
    expect(heard('c’est profond comment un lac en général ?', house)).toEqual(['c’est profond comment un lac en général ?']);
    expect(heard('et le plus profond du monde ?', [...house, ...talked('c’est profond comment un lac ?', '30 mètres.')])).toEqual(['c’est profond comment un lac ?', '30 mètres.', 'et le plus profond du monde ?']);
  });
  it.each(['elle est jolie, non ?', 'tu en penses quoi de mon dessin ?', 'la maison a combien de fenêtres ?'])('garde l’image : « %s »', (text) => {
    expect(heard(text, house).length).toBeGreaterThan(3);
  });
  it('sans image, rien ne change', () => {
    const plain = [...talked('salut'), createMessage('user', 'ça va ?')];
    expect(talkHistory(plain, 'ça va ?')).toEqual(plain);
  });
});

describe('la petite phrase qui continue la discussion', () => {
  it.each([
    ['c’est profond comment un lac en général ?', 'et le plus profond du monde ?'],
    ['et le plus profond du monde ?', 'il est dans quel pays ?'],
    ['j’hésite entre une table en chêne et une en pin pour l’atelier', 'la moins chère c’est laquelle ?'],
    ['la moins chère c’est laquelle ?', 'et la plus solide ?'],
    ['et la plus solide ?', 'bon je pars sur celle-là, en deux mètres'],
    ['bon je pars sur celle-là, en deux mètres', 'non, un mètre quatre-vingts plutôt'],
    ['c’est quoi une bonne quantité de ram pour jouer ?', 'et pour faire de la 3D ?'],
    ['c’est quoi le mieux entre le PLA et le PETG ?', 'pourquoi pas l’autre ?'],
    ['comment on fait pour que le riz colle pas ?', 'et si j’ai pas de passoire ?'],
  ])('« %s » puis « %s »', (before, text) => expect(talkFollowUp(text, talked(before))).toContain('SUITE'));
  it.each([
    'et la météo ?', 'et mon rendez-vous ?', 'ouvre la calculatrice', 'mets du jazz', 'non, mets du jazz', 'et la musique, monte-la', 'il fait quel temps ?', 'et le cours de Thales ?',
    'il est quelle heure ?', 'et le mail de la banque ?', 'c’est quoi un condensateur en céramique et comment on le choisit pour une alimentation de labo ?', 'merci', 'et les fichiers ?', 'elle coûte combien ?',
  ])('pas une suite : « %s »', (text) => expect(talkFollowUp(text, talked('raconte-moi les lacs'))).toBeNull());
  it('après un outil, le chemin habituel', () => expect(talkFollowUp('et le plus grand ?', did('cherche mon budget', 'fichiers_trouver', {}))).toBeNull());
});

describe('revenir au dessin', () => {
  const later = [...house, ...talked('c’est profond comment un lac ?')];
  it('« reviens à mon dessin, fais-la la nuit » : une seule demande', () => {
    const text = 'ok, reviens à mon dessin, fais-la la nuit';
    expect(splitRequest(text)).toBeNull();
    expect(directOrder(text, { history: later })).toMatchObject({ tool: 'image_refaire', arguments: { changement: 'la nuit' } });
    expect(directOrder('reviens à mon dessin', { history: later })).toMatchObject({ tool: 'image_montrer' });
    expect(directOrder('reviens au dessin et mets le toit en bleu', { history: later })).toMatchObject({ arguments: { changement: 'le toit en bleu' } });
    expect(directOrder(text, { history: talked('salut') })).toBeNull();
  });
  it.each(['reviens au début du morceau', 'reviens à mon dossier image', 'reviens demain'])('pas une image : « %s »', (text) => expect(backToImage(text)).toBeNull());
  it('« les deux dernières »', () => {
    expect(directOrder('voilà, montre-moi les deux dernières', { history: house })).toMatchObject({ tool: 'images_dernieres', arguments: { nombre: 2 } });
    expect(lastFewImages('montre-moi les deux dernières', false)).toBeNull();
    expect(lastFewImages('montre-moi les trois dernières images', false)).toBe(3);
  });
});

describe('la liste dont on parle', () => {
  const pasta = did('et des pâtes', 'taches_ajouter', { taches: ['des pâtes'], liste: 'courses' });
  it('« y a quoi dessus maintenant ? »', () => {
    expect(follow('y a quoi dessus maintenant ?', pasta)?.daily).toEqual({ type: 'tasks-read', list: 'courses' });
    expect(follow('y a quoi à la télé ?', pasta)).toBeNull();
    expect(follow('y a quoi maintenant ?', pasta)).toBeNull();
  });
  it('« ah non pas des pâtes, du riz » : l’un à la place de l’autre', () => {
    expect(follow('ah non pas des pâtes, du riz', pasta)).toMatchObject({ dailyFirst: { type: 'task-delete', query: 'des pâtes', list: 'courses' }, daily: { type: 'task-add', texts: ['du riz'], list: 'courses' } });
    const two = did('ajoute', 'taches_ajouter', { taches: ['du lait', 'des pâtes'], liste: 'courses' });
    expect(follow('non pas des pâtes, du riz', two)?.dailyFirst).toMatchObject({ query: 'des pâtes' });
    expect(follow('non, du riz', two)?.dailyFirst).toBeUndefined();
  });
  it('« ajoute-la à ma liste » : le nom vient de la discussion, jamais d’ailleurs', () => {
    expect(addsWhatWasSaid('ajoute-la à ma liste de courses')).toBe(true);
    expect(addsWhatWasSaid('ajoute du lait à ma liste')).toBe(false);
    const talk = lastTalk([...talked('une table en chêne ou en pin ?', 'Le chêne est solide.'), ...talked('non, un mètre quatre-vingts plutôt', 'Table en chêne de 1,80 m.')]);
    expect(namedThing('Table en chêne de 1,80 m', talk)).toBe('Table en chêne de 1,80 m');
    expect(namedThing('« la table en noyer »', talk)).toBeNull();
    expect(namedThing('?', talk)).toBeNull();
    expect(namedThing('table en chêne de 2,40 m', talk)).toBeNull();
  });
});

describe('le programme fermé', () => {
  const closed = [...did('ferme le premier', 'close_application', { name: 'chrome' }), ...did('et discord aussi', 'close_application', { name: 'Discord' })];
  it.each(['non attends, rouvre-le', 'rouvre-le', 'attends relance-le'])('« %s »', (text) => {
    expect(follow(text, closed)?.order).toMatchObject({ tool: 'open_application', arguments: { name: 'Discord' } });
  });
  it('le premier fermé, plus tard', () => {
    const text = 'ok et le programme que je t’ai fait fermer en premier, relance-le';
    expect(splitRequest(text)).toBeNull();
    const order = directOrder(text, { history: [...closed, ...talked('salut')] });
    expect(order?.tool).toBe('open_application');
    expect(String(order?.arguments.name)).toMatch(/chrome/iu);
    expect(directOrder(text, { history: talked('salut') })).toBeNull();
  });
});

describe('petites phrases, bonne équipe', () => {
  it('la photo de la pièce, la facture, le dentiste', () => {
    expect(directOrder('ok et la pièce en cours, montre-moi une photo')).toMatchObject({ team: 'imprimante', tool: 'imprimante_photo' });
    expect(looksForOwnPaper('cherche aussi la facture du garage')).toBe(true);
    expect(earlierTalkNote('le dentiste c’est à quelle heure déjà ?', did('j’ai quoi demain dans l’agenda ?', 'google_calendar_list', {}, 'Demain : dentiste à 9 h 30, puis Paul à 14 h.'))).toContain('9 h 30');
  });
});

/** Phrases du relecteur, 28 décembre 2026 : ordinaires, elles ne doivent rien déclencher. */
describe('faux positifs', () => {
  const pasta = did('ajoute des pâtes à la liste de courses', 'taches_ajouter', { taches: ['des pâtes'], liste: 'courses' });
  it.each(['non, le reste c’est bon', 'non, une autre fois', 'non, les deux', 'non, une seule', 'non, la semaine prochaine', 'non, la flemme', 'non, un instant', 'non, la liste de Noël', 'non pas ça, du riz'])('« %s » ne retire rien', (text) => {
    expect(follow(text, pasta)?.dailyFirst).toBeUndefined();
  });

  const lakes = talked('raconte-moi les lacs', 'Le lac Baïkal est le plus profond du monde.');
  it.each([
    'ils disent quoi aux infos ?', 'ça donne quoi le match de Lyon ?', 'il a dit quoi Paul ?', 'il y a quoi sur le bureau ?', 'ça tourne comment sur Discord ?',
    'et si on allumait le salon ?', 'et la télé, éteins-la', 'et le chauffage ?', 'et si tu cherchais ?', 'et si tu l’enregistrais dans un texte ?', 'pourquoi pas le noter ?', 'et si tu me le dessinais ?',
  ])('« %s » suit le tri habituel', (text) => expect(talkFollowUp(text, lakes)).toBeNull());
  it.each(['et le plus profond du monde ?', 'il est dans quel pays ?', 'pourquoi ?'])('« %s » continue la discussion', (text) => expect(talkFollowUp(text, lakes)).not.toBeNull());

  const drawn = did('dessine-moi une petite maison au bord d’un lac', 'generer_image', { demande: 'une maison' }, 'Image générée');
  it.each(['tu as mis une cheminée ?', 'il y a une erreur, non ?', 'pourquoi tu as mis des nuages ?', 'c’est un chalet ou une cabane ?', 'il y a des gens ?', 'on dirait une peinture, non ?'])('« %s » garde l’image', (text) => {
    expect(JSON.stringify(talkHistory([...drawn, createMessage('user', text)], text))).toContain('generer_image');
  });

  it.each(['c’est profond comment un lac ?', 'ça pèse combien un éléphant ?', 'quelle est la capitale du Pérou ?'])('« %s », juste après l’image, ne la relit pas', (text) => {
    expect(JSON.stringify(talkHistory([...drawn, createMessage('user', text)], text))).not.toContain('generer_image');
  });

  const wood = talked('chêne ou pin ?', 'Le chêne.');
  it.each(['pourquoi pas le hêtre ?', 'pourquoi pas en noyer ?', 'pourquoi pas l’acier ?', 'pourquoi pas le cuivre ?', 'elle est plus grande que la France ?', 'il est profond comme le Baïkal ?'])('« %s » continue la discussion', (text) => {
    expect(talkFollowUp(text, wood)).not.toBeNull();
  });

  it('un vrai changement du dessin reste un changement', () => {
    for (const text of ['fais-la plus sombre et sauvage', 'fais-la plus douce et lisse', 'ajoute la lune et notre chien', 'fais-la dans ma couleur préférée', 'ajoute mon chat sur le bureau', 'ajoute un chat dans mon jardin']) {
      expect(backToImage(`reviens à mon dessin, ${text}`)?.change, text).toBeTruthy();
    }
  });

  it('« pas des pâtes » nomme aussi « des pâtes complètes »', () => {
    const whole = did('ajoute des pâtes complètes', 'taches_ajouter', { taches: ['des pâtes complètes'], liste: 'courses' });
    expect(follow('non pas des pâtes, du riz', whole)?.dailyFirst).toMatchObject({ query: 'des pâtes complètes' });
  });

  it('« reviens à mon dessin » n’avale pas la suite', () => {
    expect(splitRequest('reviens à mon dessin, ajoute un bateau puis ferme Discord')).toEqual({ steps: expect.arrayContaining([expect.stringContaining('bateau'), expect.stringContaining('Discord')]) });
    expect(backToImage('reviens à mon dessin, fais-la moi voir')).toEqual({ change: '' });
    for (const text of ['mets-le dans mes documents', 'fais-le imprimer', 'fais-la plus grande et envoie-la sur mon téléphone', 'mets-le en fond d’écran']) expect(backToImage(`reviens à mon dessin, ${text}`), text).toBeNull();
  });

  it('une hésitation du modèle n’est pas un nom, et le dernier choix compte', () => {
    const talk = lastTalk([...talked('chêne ou pin ? je ne sais pas trop', 'Pas sûr non plus.'), ...talked('je prends le chêne', 'Table en chêne.')]);
    expect(namedThing('Je ne sais pas', talk)).toBeNull();
    expect(namedThing('pas sûr', talk)).toBeNull();
    expect(namedThing('table en pin', talk)).toBeNull();
    expect(namedThing('table en chêne', talk)).toBe('table en chêne');
  });
});

describe('« demande à Qwen 4 de… » (tâche 04e)', () => {
  it.each([
    ['demande à Qwen 4 de me préparer un plan de tournage pour la prochaine vidéo VX', 'Peux-tu me préparer un plan de tournage pour la prochaine vidéo VX ?'],
    ['Euh, demande à qwen4 d’écrire un plan détaillé.', 'Peux-tu écrire un plan détaillé ?'],
    ['tu peux demander à ta tête de comparer ces deux écrans ?', 'Peux-tu comparer ces deux écrans ?'],
    ['demande à Qwen 4 un plan de tournage', 'Donne-moi un plan de tournage'],
    ['demande à Qwen 4 pourquoi ma pièce se décolle', 'Dis-moi pourquoi ma pièce se décolle'],
  ])('« %s »', (phrase, lue) => expect(headRequest(phrase)).toBe(lue));
  it.each(['réfléchis bien et conçois-moi un support', 'c’est quoi Qwen 4 ?', 'demande à Paul de venir', 'demande à Qwen 4', 'fais une image de Qwen 4', 'demande à Qwen 4 s’il va bien', 'dis à Qwen 4 la réunion est à 15h', 'demande à Qwen 4 de quatre à six idées de repas'])('laissée telle quelle : « %s »', (phrase) =>
    expect(headRequest(phrase)).toBeNull());
});
