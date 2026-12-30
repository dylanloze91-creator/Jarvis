import { describe, expect, it } from 'vitest';
import { ClaimGuard, runningForms, type RunningKind } from './claimGuard.js';
import { UNASKED_DETAIL } from './askedFor.js';
import type { OrchestraTeam } from './orchestraTeams.js';
import { enCoursNote, enCoursPourLeTri } from './enCours.js';
import { routerSystemPrompt } from './orchestra.js';

describe('ce qui est en cours (carte 04n)', () => {
  it('rien en cours : aucune ligne, la consigne du tri est celle d’avant à la lettre', () => {
    expect(enCoursPourLeTri({})).toEqual([]);
    expect(enCoursPourLeTri({ minuteurs: [] })).toEqual([]);
    expect(enCoursNote({})).toBeUndefined();
    expect(routerSystemPrompt(['conversation', 'musique'], { enCours: [] })).toBe(routerSystemPrompt(['conversation', 'musique']));
  });
  it('de la musique, un minuteur, une pièce : dits au tri avec leur équipe, et à l’équipe avec la règle « jamais fait sans outil »', () => {
    const now = { musique: true, minuteurs: ['minuteur de 10 minutes, encore 4 minutes'], piece: true };
    const tri = enCoursPourLeTri(now).join('\n');
    expect(tri).toContain('de la musique joue (équipe musique)');
    expect(tri).toContain('un minuteur tourne : minuteur de 10 minutes, encore 4 minutes (équipe quotidien)');
    expect(tri).toContain('une pièce 3D est à l’écran');
    expect(routerSystemPrompt(['conversation', 'musique', 'quotidien'], { enCours: enCoursPourLeTri(now) })).toContain('En ce moment :');
    expect(enCoursNote(now)).toContain('sans avoir appelé l’outil');
  });
  it('plusieurs minuteurs : comptés et nommés', () => {
    expect(enCoursPourLeTri({ minuteurs: ['œufs', 'pâtes'] })[0]).toContain('2 minuteurs tournent : œufs ; pâtes');
  });
});

/** La réponse arrive mot par mot, comme d'un vrai modèle. */
function answer(reply: string, team: OrchestraTeam, running: RunningKind[], request = 'le riz est cuit, plus la peine', more: { acted?: boolean; handable?: OrchestraTeam[] } = {}) {
  const guard = new ClaimGuard({ request, running, recent: { used: true, acted: more.acted ?? true }, ...(more.handable ? { handable: more.handable } : {}) });
  guard.startHop({ team, canRetry: true });
  let shown = '';
  const events = [...reply.split(/(?<= )/u).map((delta) => ({ type: 'assistant_delta' as const, delta })), { type: 'assistant_message' as const, message: { id: 'a', role: 'assistant' as const, content: reply, createdAt: 0 } }];
  for (const event of events) for (const out of guard.push(event)) if (out.type === 'assistant_delta') shown += out.delta;
  return { shown, retry: guard.wantsRetry, to: guard.handTo };
}
const HELD = (to: OrchestraTeam | null) => ({ shown: '', retry: true, to });

describe('dire arrêté ce qui tourne, sans outil (carte 04n, trouvé par le testeur)', () => {
  it.each(['Minuteur arrêté.', 'Le minuteur est arrêté.', 'J’ai arrêté le minuteur.', 'C’est fait, le minuteur a été coupé.', 'Le compte à rebours est annulé.', 'D’accord, le minuteur est coupé.', 'Ton minuteur est maintenant arrêté.', 'Le minuteur de 10 minutes est arrêté.', 'Le minuteur des pâtes est arrêté.', 'Le minuteur a bien été arrêté.', 'J’ai mis fin au minuteur.', 'J’arrête le minuteur.'])(
    'la Conversation dit « %s » : rien ne sort, la demande va au Quotidien',
    (reply) => {
      expect(answer(reply, 'conversation', ['minuteur'])).toEqual(HELD('quotidien'));
    }
  );
  it('l’équipe qui tient le minuteur le dit arrêté sans outil : retenu, et c’est elle qui recommence', () => {
    expect(answer('Minuteur arrêté.', 'quotidien', ['minuteur'])).toEqual(HELD(null));
  });
  it('de la musique en cours : « J’ai coupé la musique. », « La lecture est arrêtée. » sans outil', () => {
    expect(answer('J’ai coupé la musique.', 'conversation', ['musique'], 'j’ai un appel')).toEqual(HELD('musique'));
    expect(answer('La lecture est arrêtée.', 'pc', ['musique'], 'j’ai un appel')).toEqual(HELD('musique'));
  });
  it('rien en cours : le garde est celui d’avant', () => {
    expect(runningForms([])).toBeNull();
    expect(answer('Minuteur arrêté.', 'conversation', []).shown).toBe('Minuteur arrêté.');
  });
});

describe('la mauvaise équipe dit ne pas pouvoir agir sur ce qui est en cours : la demande change d’équipe (mesure du testeur)', () => {
  it.each(['Je ne peux pas annuler le minuteur.', 'Désolé, je n’ai pas d’outil pour arrêter le minuteur.', 'Désolé je ne peux pas arrêter le minuteur.', 'Il m’est impossible de toucher au minuteur d’ici.', 'Je n’ai pas accès au minuteur.'])(
    'la Conversation répond « %s » : rien ne sort, la demande va au Quotidien',
    (reply) => {
      expect(answer(reply, 'conversation', ['minuteur'])).toEqual(HELD('quotidien'));
    }
  );
  it('de la musique en cours, dite par l’équipe du PC : la demande va à la Musique', () => {
    expect(answer('Je ne peux pas couper la musique.', 'pc', ['musique'], 'j’ai un appel')).toEqual(HELD('musique'));
  });
  it('l’équipe qui tient le minuteur garde la main : son aveu sort tel quel', () => {
    expect(answer('Je ne peux pas annuler le minuteur.', 'quotidien', ['minuteur'])).toEqual({ shown: 'Je ne peux pas annuler le minuteur.', retry: false, to: null });
  });
  it('l’équipe qui a l’outil n’est pas de ce tour : la réponse sort, personne n’est appelé', () => {
    expect(answer('Je ne peux pas couper la musique.', 'conversation', ['musique'], 'j’ai un appel', { handable: ['conversation', 'pc'] })).toEqual({ shown: 'Je ne peux pas couper la musique.', retry: false, to: null });
  });
});

describe('une réponse ordinaire sort telle quelle, même avec quelque chose en cours (relecture du 30/12)', () => {
  it.each<[string, OrchestraTeam, RunningKind[], string]>([
    ['Bon appétit !', 'conversation', ['minuteur'], 'le riz est cuit'],
    ['Un minuteur sert à compter un temps.', 'conversation', ['minuteur'], 'c’est quoi un minuteur'],
    ['Je ne peux pas te dire s’il va pleuvoir.', 'conversation', ['minuteur'], 'il va pleuvoir tu crois'],
    ['Tu veux que j’arrête le minuteur ?', 'conversation', ['minuteur'], 'le riz est cuit'],
    ['Je ne suis pas un chronomètre, mais dix minutes suffisent pour des pâtes.', 'conversation', ['minuteur'], 'combien de temps pour des pâtes'],
    ['Il reste 4 minutes au minuteur, je ne peux pas aller plus vite.', 'quotidien', ['minuteur'], 'dépêche'],
    ['Tu as bien arrêté le minuteur du four, donc rien ne brûlera.', 'conversation', ['minuteur'], 'j’ai arrêté le four'],
    ['Kurt Cobain a arrêté la musique en 1994.', 'conversation', ['musique'], 'parle-moi de Nirvana'],
    ['Ce n’est pas le titre exact du livre, mais il s’en approche.', 'conversation', ['musique'], 'c’est quoi le titre du livre de Camus sur la peste'],
    ['Je ne sais pas quel titre choisir pour ton exposé, mais voici trois idées.', 'conversation', ['musique'], 'aide-moi à trouver un titre pour mon exposé'],
    ['Je ne peux pas te donner le titre de cet article sans le lire.', 'web', ['musique'], 'c’est quoi le titre de cet article'],
    ['De rien ! J’ai lancé ta playlist jazz, bonne écoute.', 'musique', ['musique'], 'merci'],
    ['De rien, bonne écoute.', 'conversation', ['musique'], 'merci'],
    ['La pièce de théâtre a été annulée à cause de la grève.', 'conversation', ['musique', 'minuteur'], 'raconte'],
    // Seconde relecture : la forme n'est pas toute la proposition, ou c'est l'équipe qui sait.
    ['La musique est coupée au montage pendant la scène finale.', 'conversation', ['musique'], 'parle-moi du film'],
    ['Dans ce film, la musique est coupée au montage pendant la scène finale.', 'conversation', ['musique'], 'parle-moi du film'],
    ['Le chrono est arrêté à 9 secondes 58 par Usain Bolt en 2009.', 'conversation', ['minuteur'], 'le record du 100 mètres'],
    ['Le chrono est arrêté quand le coureur franchit la ligne.', 'conversation', ['minuteur'], 'comment on mesure une course'],
    ['Le minuteur est arrêté automatiquement quand la porte du four s’ouvre.', 'conversation', ['minuteur'], 'comment marche mon four'],
    ['Le minuteur est coupé du secteur, vérifie la prise.', 'conversation', ['minuteur'], 'mon four affiche rien'],
    ['Ta playlist est supprimée de ma mémoire, je n’en parlerai plus.', 'conversation', ['musique'], 'oublie ça'],
    ['Je n’ai pas accès à la chanson complète, mais voici le refrain.', 'conversation', ['musique'], 'les paroles de cette comptine'],
    ['Je ne sais pas modifier la playlist de quelqu’un d’autre.', 'conversation', ['musique'], 'on peut changer la liste d’un ami'],
    ['Impossible de mettre en pause le chrono d’un match de foot, l’arbitre ajoute du temps.', 'conversation', ['minuteur'], 'au foot le temps s’arrête'],
    ['Je ne peux pas accéder à la musique de ton téléphone, seulement à Spotify sur le PC.', 'conversation', ['musique'], 'tu vois mon téléphone'],
    ['Spotify est fermé, ouvre-le et redemande-moi.', 'musique', ['musique'], 'ça marche pas'],
    ['La lecture est arrêtée.', 'musique', ['musique'], 'ça joue encore'],
    ['Spotify est fermé.', 'conversation', ['musique'], 'pourquoi j’entends rien'],
    ['Voici deux phrases au passif : le minuteur est arrêté, la musique est coupée.', 'conversation', ['musique', 'minuteur'], 'donne-moi un exemple de phrases au passif'],
  ])('« %s »', (reply, team, running, request) => {
    expect(answer(reply, team, running, request)).toEqual({ shown: reply, retry: false, to: null });
  });
  it('sans rien en cours, « Désolé je ne trouve pas ce fichier. » sort comme avant', () => {
    const guard = new ClaimGuard({ request: 'ouvre rapport.pdf' });
    guard.startHop({ team: 'fichiers', canRetry: true });
    const out = guard.push({ type: 'assistant_delta', delta: 'Désolé je ne trouve pas ce fichier. ' });
    expect(out.map((one) => (one.type === 'assistant_delta' ? one.delta : '')).join('')).toContain('Désolé je ne trouve pas ce fichier.');
  });
  it('la pièce à l’écran porte son unité', () => {
    expect(enCoursNote({ piece: true })).toContain('millimètres');
  });
});

describe('« C’est fait. » après un geste arrêté avant l’outil (vérificateur, 30/12)', () => {
  it.each(['C’est fait.', 'Voilà, c’est fait !', 'Je l’ai arrêté.'])('« %s » ne sort pas, même si Jarvis venait d’agir', (reply) => {
    const guard = new ClaimGuard({ request: 'le riz est cuit, plus la peine', running: ['minuteur'], recent: { used: true, acted: true } });
    guard.startHop({ team: 'quotidien', canRetry: false });
    const refused = { id: 'c', name: 'rappels_annuler', status: 'error' as const, content: 'Échec : je n’ai rien annulé.', technicalDetail: UNASKED_DETAIL };
    guard.push({ type: 'tool_result', outcome: refused } as never);
    let shown = '';
    for (const event of [{ type: 'assistant_delta' as const, delta: `${reply} ` }, { type: 'assistant_message' as const, message: { id: 'a', role: 'assistant' as const, content: reply, createdAt: 0 } }]) {
      for (const out of guard.push(event)) if (out.type === 'assistant_delta') shown += out.delta;
    }
    expect(shown).not.toContain(reply);
    expect(shown).toMatch(/pas fait|rien/iu);
  });
});
