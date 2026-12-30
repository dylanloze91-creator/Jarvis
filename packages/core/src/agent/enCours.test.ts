import { describe, expect, it } from 'vitest';
import { ClaimGuard, readClause, readRequest, runningNames, type RunningKind } from './claimGuard.js';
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

describe('dire arrêté ce qui tourne, sans outil (carte 04n, trouvé par le testeur)', () => {
  // La demande n'est pas un ordre, et c'est l'équipe Conversation (texte) qui répond : le garde laissait tout passer.
  const context = (running: RegExp | null, said = 'c’est prêt, plus la peine de compter') =>
    ({ request: readRequest(said), text: true, untouched: true, attempted: false, readOnly: false, openedDocument: false, failed: false, saved: false, recent: true, asked: new Set<string>(), running }) as never;
  const minuteur = runningNames(['minuteur']);
  it.each(['Minuteur arrêté.', 'Le minuteur est arrêté.', 'J’ai arrêté le minuteur.', 'C’est fait, le minuteur a été coupé.', 'Le compte à rebours est annulé.'])('« %s » : une action annoncée sans preuve', (reply) => {
    expect(readClause(reply, true, context(minuteur))).toEqual({ kind: 'claim', claim: 'action' });
  });
  it.each(['Je n’ai pas arrêté le minuteur.', 'Tu veux que j’arrête le minuteur ?', 'Le minuteur tourne encore.', 'Bon appétit !', 'La musique est coupée.'])('« %s » : rien n’est annoncé sur le minuteur', (reply) => {
    expect(readClause(reply, true, context(minuteur)).kind).not.toBe('claim');
  });
  it('rien en cours : le garde est celui d’avant', () => {
    expect(runningNames([])).toBeNull();
    expect(readClause('Minuteur arrêté.', true, context(null)).kind).toBe('free');
  });
  it('de la musique en cours : « J’ai coupé la musique. » sans outil est arrêté aussi', () => {
    expect(readClause('J’ai coupé la musique.', true, context(runningNames(['musique']), 'j’ai un appel'))).toEqual({ kind: 'claim', claim: 'action' });
  });
});

describe('la mauvaise équipe parle de ce qui est en cours : la demande change d’équipe (carte 04n, mesure du testeur)', () => {
  /** La réponse arrive mot par mot, comme d'un vrai modèle. */
  const answer = (reply: string, team: OrchestraTeam, running: RunningKind[], request = 'le riz est cuit, plus la peine') => {
    const guard = new ClaimGuard({ request, running, recent: { used: true, acted: true } });
    guard.startHop({ team, canRetry: true });
    let shown = '';
    const events = [...reply.split(/(?<= )/u).map((delta) => ({ type: 'assistant_delta' as const, delta })), { type: 'assistant_message' as const, message: { id: 'a', role: 'assistant' as const, content: reply, createdAt: 0 } }];
    for (const event of events) for (const out of guard.push(event)) if (out.type === 'assistant_delta') shown += out.delta;
    return { shown, retry: guard.wantsRetry, to: guard.handTo };
  };

  it.each(['Je ne peux pas annuler le minuteur.', 'Désolé, je n’ai pas d’outil pour arrêter le minuteur.', 'Il m’est impossible de toucher au minuteur d’ici.', 'Minuteur arrêté.', 'D’accord, le minuteur est coupé.'])(
    'la Conversation répond « %s » : rien ne sort, la demande va au Quotidien',
    (reply) => {
      expect(answer(reply, 'conversation', ['minuteur'])).toEqual({ shown: '', retry: true, to: 'quotidien' });
    }
  );
  it('de la musique en cours, dite par l’équipe du PC : la demande va à la Musique', () => {
    expect(answer('Je ne peux pas couper la musique.', 'pc', ['musique'], 'j’ai un appel')).toEqual({ shown: '', retry: true, to: 'musique' });
  });
  it('l’équipe qui tient le minuteur garde la main : son aveu sort tel quel', () => {
    const out = answer('Je ne peux pas annuler le minuteur.', 'quotidien', ['minuteur']);
    expect(out.to).toBeNull();
  });
  it.each(['Bon appétit !', 'Un minuteur sert à compter un temps.', 'Je ne peux pas te dire s’il va pleuvoir.', 'Tu veux que j’arrête le minuteur ?'])('« %s » : la Conversation garde la main', (reply) => {
    expect(answer(reply, 'conversation', ['minuteur'])).toEqual({ shown: reply, retry: false, to: null });
  });
  it('rien en cours : « je ne peux pas annuler le minuteur » sort tel quel, comme avant', () => {
    expect(answer('Je ne peux pas annuler le minuteur.', 'conversation', [])).toEqual({ shown: 'Je ne peux pas annuler le minuteur.', retry: false, to: null });
  });
  it('la pièce à l’écran porte son unité', () => {
    expect(enCoursNote({ piece: true })).toContain('millimètres');
  });
});
