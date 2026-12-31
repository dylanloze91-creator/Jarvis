import { describe, expect, it } from 'vitest';
import { readTeamCard, readTeamReport } from '../topo/equipe.js';
import { DEFAULT_LIST_ID, type TaskList } from '../pensebete/taches.js';
import { speechTextForSpeaker, windowSpeechText } from '../speaker/speaker.js';
import { lirePoint } from './phrases.js';
import { direPoint, ecrirePoint, type SourcesPoint } from './point.js';

/** Carte 15a. Projets, tâches, notes et cartes inventés. */
const NOW = new Date(2026, 11, 30, 18, 0).getTime();
const JOUR = 86_400_000;

describe('les phrases', () => {
  it.each([
    ['Où j’en étais ?', null],
    ['Jarvis, où est-ce que j’en étais ?', null],
    ['Je ne sais plus où j’en étais', null],
    ['J’en étais où déjà ?', null],
    ['Où j’en étais dans mes projets ?', null],
    ['Où en sont mes projets ?', null],
    ['Fais-moi le point sur mes projets', null],
    ['Tu peux me dire où j’en étais sur le rover ?', 'rover'],
    ['Rappelle-moi où j’en étais avec la Mission Lune', 'Mission Lune'],
    ['Où j’en étais sur mon projet de terrarium', 'terrarium'],
    ['Sur le rover, où j’en étais ?', 'rover'],
    ['Où en est mon projet rover ?', 'rover'],
    ['Où j’en étais sur Jarvis ?', 'Jarvis'],
    ['Où j’en étais sur mon projet Jarvis', 'Jarvis'],
    ['Où j’en étais sur l’Atelier d’Anna', 'Atelier d’Anna'],
    ['Où j’en étais sur le rover, Jarvis ?', 'rover'],
  ])('« %s »', (dit, nom) => expect(lirePoint(dit)).toEqual({ nom, sure: true }));

  it.each([['Où en est le rover ?', 'rover'], ['On en était où sur le rover ?', 'rover'], ['Fais le point sur le rover', 'rover'], ['Qu’est-ce qui bloque sur le rover ?', 'rover'], ['Qu’est-ce qu’il me reste à faire sur le rover ?', 'rover'], ['C’est quoi la prochaine étape pour le rover ?', 'rover'], ['Où en est Jarvis ?', 'Jarvis']])(
    'seulement si le projet est connu : « %s »',
    (dit, nom) => expect(lirePoint(dit)).toEqual({ nom, sure: false }),
  );

  it.each([
    'Où j’en suis avec mes rappels ?', 'Où j’en étais avec l’équipe ?', 'Où j’en suis dans mon agenda ?', 'Où j’en étais avec toi ?', 'Où on en était ?', 'Où j’en étais dans cette histoire ?', 'Où j’en étais là-dessus ?', 'Bon, où j’en étais, ah oui, le chien est parti',
    'Il m’a demandé où j’en étais sur le rover', 'Quelle heure est-il ?', 'Mets un minuteur de dix minutes', 'Ajoute le rover à ma liste',
    'Rappelle-moi le nom du rover', 'Mon projet avance bien', '/image où j’en étais', '',
  ])('pas pour nous : « %s »', (dit) => expect(lirePoint(dit)).toBeNull());
});

let n = 0;
/** Âges en jours. */
const tache = (text: string, creee: number, cochee?: number, retiree = false) => ({ id: `t${(n += 1)}`, text, createdAt: NOW - creee * JOUR, ...(cochee === undefined ? {} : { doneAt: NOW - cochee * JOUR }), ...(retiree ? { deletedAt: NOW } : {}) });
const liste = (name: string, ...items: TaskList['items']): TaskList => ({ id: name === 'Perso' ? DEFAULT_LIST_ID : name, name, createdAt: 0, items });
const carte = (id: string, statut: string, titre: string, journal = '', entete = '') => readTeamCard(`${id}-x.md`, `---\nstatut: ${statut}\npour: senior\n${entete}---\n# ${id} — ${titre}\n${journal}`)!;
const CARTES = [
  carte('01', 'validee', 'Les rappels', '- 30/12, 15 h (senior) : validée'),
  carte('02', 'en-cours', 'Le minuteur', '- 30/12, 17 h 30 (senior) : prise'),
  carte('03', 'a-faire', 'Le tri', '', 'depend-de: 02\n'),
  carte('04', 'a-faire', 'La version d’après', '', 'quand: apres-9999\n'),
  carte('05', 'a-faire', 'Le son', '', 'depend-de: 01\n'),
  carte('06', 'attend-dylan', 'VX range ses plans', '- 30/12, 16 h (senior) : **Attend Dylan** : je garde l’ordre ?'),
];
const equipe = (cards = CARTES): SourcesPoint['equipe'] => ({ state: { commit: 'a'.repeat(40), reportAt: NOW - JOUR, report: readTeamReport(''), cards }, vieux: null, repondues: new Set(), enPause: null });
const MONDE: SourcesPoint = {
  listes: [
    liste('Perso', tache('appeler le garage', 2), tache('commander les roues du rover', 3)),
    liste('Courses', tache('du pain', 1)),
    liste('Rover', tache('imprimer le châssis', 12, 1), tache('câbler les moteurs', 10), tache('repeindre le capot', 11, undefined, true), tache('attendre les vis', 4)),
    liste('Mission Lune', tache('dessiner le logo', 80, 70), tache('écrire le texte', 75)),
    liste('Site mairie', tache('page contact', 3)),
    liste('Site boulanger', tache('photos', 5, 2)),
  ],
  notes: [
    { name: 'Rover', content: '20/12/2026 10:00 — bloqué, il manque le connecteur\n28/12/2026 11:00 — connecteur soudé\n' },
    { name: 'Terrarium', content: '29/12/2026 09:00 — la lampe est en panne\n' },
    { name: 'Notes rapides', content: '12/12/2026 08:00 — le potager : tuteurs plantés\n' },
    { name: 'Wifi', content: 'rien n’est bloqué\n' },
  ],
  rappels: [{ text: 'relancer le fournisseur du rover', dueAt: NOW + JOUR }],
  souvenirs: [{ texte: 'Mon bateau est en cale sèche', le: NOW - 90 * JOUR }],
  equipe: equipe(),
  illisibles: [],
};
const dit = (question: string, monde: Partial<SourcesPoint> = {}) => direPoint(lirePoint(question)!, { ...MONDE, ...monde }, NOW);

describe('dix questions : rien d’inventé, rien de périmé dit comme actuel', () => {
  it('un projet : fait, prochain, bloqué, en attente ; une tâche retirée n’existe plus', () => {
    const { court, detail } = dit('où j’en étais sur le rover ?')!;
    expect(court).toBe(
      'Rover. La dernière chose faite : « imprimer le châssis » (cochée hier). Ensuite, dans ta liste « Rover » : « câbler les moteurs », et une autre. ' +
        'Le 20 décembre, tu notais « bloqué, il manque le connecteur » ; depuis, tu as noté « connecteur soudé » (le 28 décembre). En attente : « attendre les vis » (ta liste « Rover », le 26 décembre).',
    );
    expect(detail).toContain('« commander les roues du rover » (ta liste, le 27 décembre)');
    expect(court + detail).not.toContain('capot');
  });
  it('un blocage sans suite est dit au présent, avec sa source et son jour', () =>
    expect(dit('où j’en étais avec le terrarium ?')!.court).toBe('Terrarium. Je ne vois rien de coché, ni de prochaine chose à faire. Ce qui bloque, d’après ta note « Terrarium » (hier) : « la lampe est en panne ».'));
  it('un projet laissé depuis longtemps le dit d’abord', () =>
    expect(dit('où en est la Mission Lune ?')!.court).toMatch(/^Mission Lune\. Rien de neuf depuis le 21 octobre\. .*« écrire le texte » \(elle y est depuis le 16 octobre\)/));
  it('un projet inconnu : je ne sais pas', () => {
    const { court, detail } = dit('où j’en étais sur la fusée ?')!;
    expect(court).toMatch(/^Je ne sais pas : je n’ai rien sur « Fusée » dans tes listes, tes notes ni ma mémoire\. Je connais Rover, /);
    expect(detail).toBe('');
  });
  it('seulement un souvenir : daté, et peut-être plus vrai', () =>
    expect(dit('où j’en étais avec mon bateau ?')!.court).toBe('Bateau. Rien dans tes listes ni tes notes. Dans ma mémoire (le 1er octobre) : « Mon bateau est en cale sèche » ; je ne sais pas si c’est encore vrai.'));
  it('deux projets qui se ressemblent : il demande lequel', () => expect(dit('où j’en étais sur le site ?')!.court).toContain('« Site mairie » et « Site boulanger »'));
  it('Jarvis : l’état de la 11a, et la prochaine tâche prête', () => {
    const { court } = dit('où j’en étais sur Jarvis ?')!;
    expect(court).toContain('Fini : 1 tâche sur 5');
    expect(court).toContain('En cours, aux nouvelles de 17 h 30 : « Le minuteur »');
    // Ni « Le tri » (attend la 02), ni celle de la version d'après ; la question de VX est à VX.
    expect(court).toMatch(/Rien ne t’attend\. La prochaine tâche : « Le son »\.$/);
  });
  it('VX : ses cartes à lui, et sa liste', () => {
    const { court, detail } = dit('où j’en étais sur VX ?', { listes: [...MONDE.listes, liste('VX', tache('trier les rushs', 2))] })!;
    expect(court).toMatch(/^VX\. L’équipe : 0 tâche finie sur 1 ; une question t’attend\. De ton côté\. Je ne vois rien de coché\. Ensuite, dans ta liste « VX » : « trier les rushs »/);
    expect(detail).toContain('- L’équipe : Fini');
  });
  it('tous : les siens d’abord, puis un projet de l’équipe ; ni les courses, ni la liste générale', () => {
    const { court, detail } = dit('où j’en étais ?')!;
    expect(court).toMatch(/^Rover : .* Terrarium : .* Jarvis : côté équipe, 1 tâche finie sur 5 ; en cours « Le minuteur »\. Et .*Mission Lune\. Tu as aussi des notes sur « Wifi »/);
    expect(court + detail).not.toMatch(/pain|garage/);
  });
  it('rien nulle part, cartes illisibles, notes illisibles : c’est dit', () => {
    const vide = dit('où j’en étais ?', { listes: [liste('Perso')], notes: [], rappels: [], souvenirs: [], equipe: 'panne', illisibles: ['tes notes'] })!;
    expect(vide.court).toContain('Je ne sais pas');
    expect(vide.court).toContain('Je n’arrive pas à lire les cartes de l’équipe');
    expect(vide.court).toContain('Je n’ai pas pu lire tes notes');
    const vieux = dit('où j’en étais sur Jarvis ?', { equipe: { ...(equipe() as Exclude<SourcesPoint['equipe'], 'panne' | null>), vieux: NOW - 3 * 3_600_000 } })!;
    expect(vieux.court).toContain('GitHub ne répond pas : voici ce que j’ai lu à 15 h');
  });
  it('une équipe muette n’est pas dite au travail', () => {
    const cards = [carte('02', 'en-cours', 'Le minuteur', '- 28/12, 9 h (senior) : prise')];
    const { court } = dit('où j’en étais sur Jarvis ?', { equipe: { ...(equipe(cards) as object), state: { commit: 'a'.repeat(40), reportAt: NOW - 3 * JOUR, report: readTeamReport(''), cards } } as SourcesPoint['equipe'] })!;
    expect(court).toContain('Rien n’a bougé depuis le 28/12 à 9 h');
  });
});

describe('les bords', () => {
  it('« où en est ma commande ? » n’est pas un projet : la phrase suit son chemin', () => expect(dit('où en est ma commande ?')).toBeNull());
  it('« plus bloqué », « rien n’est bloqué », « je n’attends plus » ne bloquent pas', () => {
    const note = (text: string) => dit('où j’en étais sur la lampe ?', { notes: [{ name: 'Lampe', content: `29/12/2026 09:00 — ${text}` }] })!.court;
    for (const text of ['ce n’est plus bloqué', 'rien n’est bloqué', 'débloqué ce matin', 'je n’attends plus rien', 'rien ne bloque', 'il manque rien', 'ce n’est plus du tout bloqué', 'ça ne bloque absolument pas', 'réussi sans être bloqué', 'sans attendre, j’ai tout monté', 'inutile d’attendre', 'plus de problème avec la roue']) expect(note(text), text).not.toMatch(/Ce qui bloque|En attente/);
    for (const text of ['c’est bloqué', 'ça ne marche pas', 'il me manque une vis', 'la roue ne tourne pas', 'la batterie est morte', 'problème avec le moteur', 'le moteur refuse de démarrer', 'il ne manque plus que le connecteur, impossible de le trouver']) expect(note(text), text).toContain('Ce qui bloque');
    for (const text of ['j’attends le devis', 'Anna doit me rappeler']) expect(note(text), text).toContain('En attente');
  });

  it('un souci noté comme réglé ne bloque plus ; « pas réglé » ou « mal réglé » bloque toujours', () => {
    const note = (text: string) => dit('où j’en étais sur la lampe ?', { notes: [{ name: 'Lampe', content: `29/12/2026 09:00 — ${text}` }] })!.court;
    for (const text of ['le problème de moteur est réglé', 'problème avec la roue résolu hier', 'j’ai réglé le problème avec la roue', 'la batterie en panne a été réparée']) expect(note(text), text).not.toContain('Ce qui bloque');
    for (const text of ['le problème de moteur n’est pas réglé', 'problème avec la roue toujours pas résolu', 'problème de servo mal réglé', 'problème de moteur à faire réparer', 'problème de roue mais servo réparé', 'je n’ai pas réglé le problème avec la roue', 'bloqué depuis que j’ai réparé le servo', 'le moteur est en panne, à réparer', 'problème avec la roue, pas encore résolu', 'j’ai presque réglé le problème avec la roue', 'faut que le problème de la roue soit réglé']) expect(note(text), text).toContain('Ce qui bloque');
  });
  it('une ligne tapée à la main n’a pas de date : c’est dit', () => expect(dit('où j’en étais sur la lampe ?', { notes: [{ name: 'Lampe', content: 'pied collé' }] })!.court).toContain('Dans ta note « Lampe », sans date : « pied collé »'));
  it('une ligne sans date ne passe jamais devant ce qui est coché, ni pour un blocage d’aujourd’hui', () => {
    const { court } = dit('où j’en étais sur la lampe ?', { listes: [liste('Lampe', tache('souder', 5, 1), tache('tester', 2))], notes: [{ name: 'Lampe', content: '# Lampe\nampoule en panne' }] })!;
    expect(court).toBe('Lampe. La dernière chose faite : « souder » (cochée hier). Ensuite, dans ta liste « Lampe » : « tester ». Dans ta note « Lampe », une ligne sans date dit « ampoule en panne » ; je ne sais pas si c’est encore vrai.');
  });
  it('« on en était où sur les planètes ? » reste à la discussion', () => expect(dit('on en était où sur les planètes ?')).toBeNull());
  it('la voix ne lit pas le détail, l’écran le garde', () => {
    const texte = ecrirePoint(dit('où j’en étais sur le rover ?')!);
    expect(texte).toContain('- Coché :');
    for (const lu of [windowSpeechText(texte), speechTextForSpeaker(texte)]) {
      expect(lu).toMatch(/le 26 décembre\)\.$/);
      expect(lu).not.toContain('Coché');
    }
    // L'étape d'après d'une même demande se dit encore.
    expect(windowSpeechText(`${ecrirePoint(dit('où j’en étais ?')!)}\n\nIl est 18 h.`)).toMatch(/Wifi[^\n]*\n\nIl est 18 h\.$/);
  });
});
