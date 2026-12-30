import { describe, expect, it } from 'vitest';
import { direReponseVx, lireEtatVx, lireReponseVx, ouEnEstVx, vxOuvert, type EtatVx } from './etat.js';
import { planClosing, stepVerdict } from '../agent/plan.js';
import { readVx, splitVx } from './phrases.js';

describe('ce qui se dit sur VX', () => {
  it.each(['VX est ouvert ?', 'Jarvis, est-ce que VX est ouvert ?', 'VX est-il lancé ?', 'vx tourne ?', 'V.X. est ouvert ?', 'VX est encore ouvert ?', 'VX est ouvert'])('ouvert ? « %s »', (phrase) => {
    expect(readVx(phrase)).toEqual({ kind: 'ouvert' });
  });

  it.each([
    'où en est mon montage ?',
    'Jarvis, où en est mon montage ?',
    'dis-moi où en est le montage',
    'ou en est VX',
    'où en est le montage dans VX ?',
    'mon montage en est où ?',
    'où il en est, mon montage ?',
    'il en est où mon montage ?',
    'est-ce que mon montage est fini ?',
    'le montage est prêt ?',
    'mon montage avance ?',
    'ça avance le montage ?',
    'VX a fini ?',
    'VX en est où ?',
    'où en est l’export de VX ?',
    'qu’est-ce que fait VX en ce moment ?',
    'demande à VX où il en est',
    'demande à VX s’il a fini',
    'où en est mon montage maintenant ?',
    'tu peux me dire où en est mon montage ?',
    'est-ce que VX est fermé ?',
    'l’export est fini ?',
    'où en est l’export ?',
  ])('état : « %s »', (phrase) => {
    expect(readVx(phrase)).toEqual({ kind: 'etat' });
  });

  it.each([
    ['Dis à VX de raccourcir l’intro', 'raccourcir l’intro'],
    ['Jarvis, dis à VX de raccourcir l’intro s’il te plaît', 'raccourcir l’intro'],
    ['demande à VX d’enlever le plan 3', 'enlever le plan 3'],
    ['dis à VX que la musique est trop forte', 'la musique est trop forte'],
    ['dis à VX : coupe à 12 secondes', 'coupe à 12 secondes'],
    ['tu peux dire à VX de mettre le titre en jaune ?', 'mettre le titre en jaune'],
    ['Demande à V X d’écrire « Titre inventé » au début', 'écrire « Titre inventé » au début'],
    ['Dis à VX : écris « Merci »', 'écris « Merci »'],
    ['dis à VX de mettre un titre qui dit merci', 'mettre un titre qui dit merci'],
    ['dis à VX d’ajouter « à bientôt Jarvis », stp', 'ajouter « à bientôt Jarvis »'],
    ['dis à VX de raccourcir l’intro et de baisser la musique', 'raccourcir l’intro et de baisser la musique'],
    ['dis à VX', ''],
  ])('demande : « %s »', (phrase, texte) => {
    expect(readVx(phrase)).toEqual({ kind: 'demande', texte });
  });

  it('« demande à VX si… » attend une réponse, pas un changement', () => {
    expect(readVx('demande à VX s’il y a une musique')).toEqual({ kind: 'demande', texte: 's’il y a une musique', question: true });
    const turn = { tools: [], reply: 'VX est fermé.', question: false };
    expect(stepVerdict('mon montage est fini ?', turn, false)).toBe('fait');
    const plan = { id: 'p', state: 'fini' as const, until: 2, steps: [{ text: 'mets du jazz', state: 'fait' as const }, { text: 'mon montage est fini ?', state: 'fait' as const }] };
    expect(planClosing(plan, ['Je mets du jazz.', 'VX est fermé.'], { spoken: true })).toBe('C’est fait.\nVX est fermé.');
  });

  it.each(['t’as VX d’ouvert ?', 'tu as VX ouvert ?', 'est-ce que j’ai VX d’ouvert ?'])('ouvert ? « %s »', (phrase) => {
    expect(readVx(phrase)).toEqual({ kind: 'ouvert' });
  });
  it.each(['il reste combien de temps pour l’export ?', 'combien de temps il reste pour l’export', 'combien de temps reste-t-il avant la fin de l’export ?', 'l’export finit dans combien de temps ?', 'mon montage en a pour combien de temps ?', 'il reste combien pour finir mon montage ?', 'il reste combien de temps à l’export ?', 'il reste combien de temps sur l’export ?'])('ce qu’il reste : « %s »', (phrase) => {
    expect(readVx(phrase)).toEqual({ kind: 'etat', reste: true });
  });
  it.each([
    ['dis-lui à VX de raccourcir l’intro', 'raccourcir l’intro'],
    ['Jarvis, dis-lui à VX d’enlever le plan 3', 'enlever le plan 3'],
    ['VX, raccourcis l’intro', 'raccourcis l’intro'],
    ['vx raccourcis l’intro', 'raccourcis l’intro'],
    ['VX, coupe à 12 secondes', 'coupe à 12 secondes'],
    ['VX : écris « Merci »', 'écris « Merci »'],
    ['VX, annule', 'annule'],
    ['VX mets 3 secondes de noir au début', 'mets 3 secondes de noir au début'],
    ['VX fais trois minutes maximum', 'fais trois minutes maximum'],
    ['VX mets un temps de pause', 'mets un temps de pause'],
  ])('il parle à VX : « %s »', (phrase, texte) => {
    expect(readVx(phrase)).toEqual({ kind: 'demande', texte });
  });
  it.each(['VX coupe la vidéo au mauvais endroit', 'VX monte mes vidéos tout seul', 'raccourcis l’intro', 'il reste combien de temps ?', 'il reste combien de temps pour l’impression ?', 'où en est la vidéo ?', 'ça avance ?', 'la vidéo est finie ?', 'VX, c’est quoi ?', 'combien de temps dure un export en général ?', 'combien de temps dure mon montage ?', 'combien de minutes dans mon montage ?', 'il y a combien de temps dans mon montage ?', 'combien de temps de mon montage ?', 'VX mets trois plombes à exporter', 'VX fais quoi', 'combien de temps pour cuire des pâtes ?'])('pas pour VX : « %s »', (phrase) => {
    expect(readVx(phrase)).toBeNull();
  });
  it('juste après une question sur VX, « la vidéo » est le montage', () => {
    for (const phrase of ['où en est la vidéo ?', 'la vidéo est finie ?', 'et ça avance ?', 'elle en est où ?', 'et maintenant ?', 'c’est fini ?']) expect(readVx(phrase, true), phrase).toEqual({ kind: 'etat' });
    expect(readVx('il reste combien de temps pour la vidéo ?', true)).toEqual({ kind: 'etat', reste: true });
    for (const phrase of ['c’est quoi cette vidéo ?', 'mets une vidéo de chat', 'où en est l’impression ?', 'elle est où ?', 'il est où ?', 'il finit quand ?', 'il reste combien de temps ?', 'combien de temps prend le clip ?', 'il fait quel temps ?', 'merci', 'la vidéo est finie']) expect(readVx(phrase, true), phrase).toBeNull();
  });
  it('« puis quelle heure est-il ? » est pour Jarvis', () => {
    expect(splitVx('dis à VX de raccourcir l’intro puis quelle heure est-il ?', () => false)).toEqual(['dis à VX de raccourcir l’intro', 'quelle heure est-il ?']);
    expect(splitVx('dis à VX de raccourcir l’intro puis dis-moi l’heure', () => false)).toEqual(['dis à VX de raccourcir l’intro', 'dis-moi l’heure']);
    for (const suite of ['quelle heure est-il, Jarvis ?', 'quelle est la météo à Lyon ?', 'quelle est la météo de demain ?']) expect(splitVx(`dis à VX de mettre un titre puis ${suite}`, () => false)?.[1], suite).toBe(suite);
    for (const suite of ['la météo', 'la météo à la fin', 'l’heure en bas', 'quel temps il fait en image', 'dis-moi l’heure en incrustation']) expect(splitVx(`dis à VX de mettre un titre puis ${suite}`, () => false), suite).toBeNull();
    expect(splitVx('dis à VX d’écrire l’heure puis enlève le titre', () => false)).toBeNull();
  });

  it('la suite après « puis » est pour Jarvis seulement s’il la connaît', () => {
    const connu = (piece: string) => piece === 'mets du jazz';
    expect(splitVx('dis à VX de raccourcir l’intro, puis mets du jazz', connu)).toEqual(['dis à VX de raccourcir l’intro', 'mets du jazz']);
    expect(splitVx('dis à VX de raccourcir l’intro puis coupe à 12 secondes', connu)).toBeNull();
    expect(splitVx('dis à VX de raccourcir l’intro et mets du jazz', connu)).toBeNull();
    expect(splitVx('dis à VX de couper le début puis enlève le plan 3 et ajoute un titre', connu)).toBeNull();
    expect(splitVx('dis à VX de couper le début puis coupe à 5 s puis mets du jazz', connu)).toEqual(['dis à VX de couper le début puis coupe à 5 s', 'mets du jazz']);
    expect(splitVx('dis à VX de couper le début puis mets du jazz et ouvre Word', connu)).toEqual(['dis à VX de couper le début', 'mets du jazz et ouvre Word']);
    expect(splitVx('dis à VX d’ajouter le titre « puis mets du jazz »', connu)).toBeNull();
    expect(splitVx('dis à VX d’écrire : raccourci, puis mets du jazz', connu)).toBeNull();
    expect(splitVx('dis à VX : raccourcis l’intro, puis mets du jazz', connu)).toEqual(['dis à VX : raccourcis l’intro', 'mets du jazz']);
  });

  it.each([
    'raccourcis l’intro',
    'le montage est fini',
    'mon montage est fini, je sors',
    'où en est mon montage photo ?',
    'où en est l’impression ?',
    'où en est l’export du tableau ?',
    'ouvre VX',
    'lance VX',
    'ferme VX',
    'c’est quoi VX ?',
    'note que VX plante quand j’exporte',
    'rappelle-moi de finir mon montage',
    'dis à Paul de raccourcir l’intro',
    'ne dis rien à VX',
    'comment on fait un montage dans VX ?',
    'mets de la musique de montage',
    'VX est trop lent',
    'VX est un bon logiciel ?',
    'fais-moi un montage photo de mon chat',
  ])('rien : « %s »', (phrase) => {
    expect(readVx(phrase)).toBeNull();
  });
});

const T = new Date('2026-10-05T14:30:00').getTime();
const etat = (plus: Partial<EtatVx> = {}): EtatVx => ({ pid: 4, a: T, projet: 'Essai inventé', etape: null, avancement: null, demande: false, dureeS: null, plans: null, fin: null, ...plus });
const ici = { maintenant: new Date(T), detail: true };
const ailleurs = { maintenant: new Date(T), detail: false };

describe('où en est VX', () => {
  it('fermé, ouvert sans montage, ouvert', () => {
    const ferme = { app: null, auto: null };
    expect(ouEnEstVx(ferme, ici)).toBe('VX est fermé.');
    expect(ouEnEstVx(ferme, { ...ici, jamaisVu: true })).toContain('n’est pas cochée');
    expect(vxOuvert(ferme, ici)).toBe('Non, VX est fermé.');
    expect(vxOuvert({ app: etat({ projet: null }), auto: null }, ici)).toBe('Oui, VX est ouvert, sans montage dedans.');
    expect(vxOuvert({ app: etat(), auto: null }, ici)).toBe('Oui, VX est ouvert sur « Essai inventé ».');
    expect(ouEnEstVx({ app: etat({ dureeS: 92, plans: 12 }), auto: null }, ici)).toBe('VX est ouvert sur « Essai inventé ». Rien n’est en cours. Le montage fait 1 minute 32, en 12 plans.');
  });

  it('l’avancement est dit seulement quand VX l’a mesuré', () => {
    expect(ouEnEstVx({ app: etat({ etape: 'export, encodage', avancement: 0.452 }), auto: null }, ici)).toContain('En ce moment : export, encodage, 45 %.');
    expect(ouEnEstVx({ app: etat({ etape: 'analyse des rushs, encore 3 tâches' }), auto: null }, ici)).not.toContain('%');
  });

  it('l’export fini ou raté garde son heure', () => {
    expect(ouEnEstVx({ app: etat({ fin: { etat: 'fini', a: T - 18 * 60_000 } }), auto: null }, ici)).toContain('Dernier export fini à 14 h 12.');
    expect(ouEnEstVx({ app: etat({ fin: { etat: 'rate', a: T } }), auto: null }, ici)).toContain('Le dernier export a raté, à 14 h 30.');
  });

  it('un montage automatique : en cours, fini, arrêté avant la fin, trop vieux', () => {
    const auto = (plus: Partial<EtatVx>, tourne: boolean) => ({ app: null, auto: { etat: etat({ projet: null, ...plus }), tourne } });
    expect(ouEnEstVx(auto({ etape: 'choix des passages' }, true), ici)).toBe('Un montage automatique est en cours : choix des passages. VX est fermé.');
    expect(ouEnEstVx(auto({ fin: { etat: 'fini', a: T }, dureeS: 30 }, false), ici)).toBe('VX est fermé. Le dernier montage automatique est fini, à 14 h 30 : une vidéo de 30 secondes.');
    expect(ouEnEstVx(auto({ etape: 'choix' }, false), ici)).toContain('arrêté avant la fin');
    expect(ouEnEstVx(auto({ fin: { etat: 'fini', a: T - 20 * 3_600_000 } }, false), ici)).toBe('VX est fermé.');
  });

  it('ailleurs que dans la fenêtre du PC : ni nom de projet, ni étape d’un montage automatique', () => {
    const vue = { app: etat({ etape: 'export, encodage', avancement: 0.5 }), auto: { etat: etat({ etape: 'je regarde secret.mov' }), tourne: true } };
    for (const dit of [ouEnEstVx(vue, ailleurs), vxOuvert(vue, ailleurs)]) expect(dit).not.toMatch(/inventé|secret/);
    expect(ouEnEstVx(vue, ailleurs)).toContain('50 %');
  });
});

describe('les fichiers de VX', () => {
  it('illisibles ou d’une autre version : ignorés ; un champ abîmé vaut « on ne sait pas »', () => {
    for (const texte of ['', '{', 'null', '[]', '{"version":2,"pid":1,"a":"2026-10-05"}', '{"version":1,"pid":0,"a":"2026-10-05"}']) expect(lireEtatVx(texte)).toBeNull();
    expect(lireEtatVx(JSON.stringify({ version: 1, pid: 3, a: '2026-10-05T10:00:00Z', projet: 4, avancement: 7, fin: { etat: 'x' } }))).toMatchObject({ projet: null, avancement: null, fin: null, demande: false });
    for (const texte of ['', 'null', '{"version":1,"etat":"x","texte":""}', '{"version":2,"etat":"fait","texte":""}']) expect(lireReponseVx(texte)).toBeNull();
  });

  it('« c’est fait » seulement quand VX l’a dit', () => {
    expect(direReponseVx({ etat: 'fait', texte: 'Intro raccourcie.' })).toBe('C’est fait dans VX : Intro raccourcie.');
    for (const etat of ['question', 'reponse', 'echec', 'refus'] as const) expect(direReponseVx({ etat, texte: 'X.' })).not.toMatch(/c’est fait/i);
  });
});

describe('VX sans le nommer, juste après en avoir parlé (carte 04n)', () => {
  it('« demande-lui de… », « dis-lui que… » : « lui », c’est VX', () => {
    expect(readVx('demande-lui de raccourcir la fin', true)).toEqual({ kind: 'demande', texte: 'raccourcir la fin' });
    expect(readVx('et dis-lui de baisser la musique', true)).toEqual({ kind: 'demande', texte: 'baisser la musique' });
    expect(readVx('tu peux lui demander de couper le début ?', true)).toEqual({ kind: 'demande', texte: 'couper le début' });
    expect(readVx('demande-lui s’il a fini', true)).toEqual({ kind: 'demande', texte: 's’il a fini', question: true });
  });
  it('« et mets la voix plus fort » : la suite d’une demande de montage, marquée comme telle', () => {
    expect(readVx('et mets la voix plus fort', true)).toEqual({ kind: 'demande', texte: 'mets la voix plus fort', suite: true });
    expect(readVx('et coupe les dix dernières secondes', true)).toEqual({ kind: 'demande', texte: 'coupe les dix dernières secondes', suite: true });
    expect(readVx('et raccourcis', true)).toMatchObject({ kind: 'demande', suite: true });
    // Vérificateur, 30/12 : un autre objet que le montage n'est pas aspiré.
    // Vérificateur, 30/12, 8 h 05 : les demandes de montage ordinaires arrivent à VX.
    for (const phrase of ['et coupe la fin', 'et coupe le début', 'et enlève le passage où je bafouille', 'et mets des sous-titres', 'et mets un titre au début', 'et accélère la deuxième partie', 'et annule la dernière coupe', 'et coupe la partie sur le jardin dans la vidéo', 'et raccourcis le milieu', 'et garde seulement cet extrait', 'et baisse le son dans la vidéo']) expect(readVx(phrase, true), phrase).toMatchObject({ kind: 'demande', suite: true });
    for (const phrase of ['et mets un rappel pour la fin de la journée', 'et mets un réveil en début de matinée', 'et note la fin de la liste']) expect(readVx(phrase, true), phrase).toBeNull();
    // Relecture, 30/12 : un mot de tous les jours seul ne suffit pas.
    for (const phrase of ['et mets un minuteur de 10 minutes', 'et ajoute 5 minutes au minuteur', 'et coupe la musique', 'et coupe la lumière', 'et baisse le son', 'et supprime le titre de la liste', 'et change le texte de la note', 'et change la couleur de la boîte']) expect(readVx(phrase, true), phrase).toBeNull();
    // Vérificateur, 30/12 : un mot du montage, mais c'est d'autre chose qu'on parle.
    for (const phrase of ['et coupe le son du PC', 'et mets les couleurs du bureau en sombre', 'et baisse le son de la télé', 'et coupe le son sur mon casque', 'et mets le son des enceintes plus fort', 'et change les couleurs du salon']) expect(readVx(phrase, true), phrase).toBeNull();
    for (const phrase of ['et coupe le début de la vidéo', 'et enlève les silences de la deuxième partie', 'et ajoute un titre au début de la vidéo', 'et monte le son dans la vidéo', 'et ajoute un fondu sur le générique']) expect(readVx(phrase, true), phrase).toMatchObject({ kind: 'demande', suite: true });
    for (const phrase of ['et supprime les photos en double', 'et supprime le fichier rapport', 'et fais une boîte de 50', 'et ajoute du lait à la liste', 'et enlève le rappel du garage']) expect(readVx(phrase, true), phrase).toBeNull();
  });
  it('sans avoir parlé de VX, ou pour autre chose : rien', () => {
    for (const phrase of ['demande-lui de raccourcir la fin', 'et mets la voix plus fort', 'dis-lui bonjour']) expect(readVx(phrase), phrase).toBeNull();
    for (const phrase of ['et mets du jazz', 'mets la voix plus fort', 'et quelle heure est-il ?', 'et sinon ça va ?']) expect(readVx(phrase, true), phrase).toBeNull();
  });
});
