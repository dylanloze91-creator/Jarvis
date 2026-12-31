import { afterEach, describe, expect, it } from 'vitest';
import { orchestraProviderConfig, withoutHandoffNotices, activeOrchestra, teteAssignment } from '../agent/orchestra.js';
import { defaultSettings, parseSettings, type Settings } from '../settings.js';
import { createMessage } from '../types.js';
import { codeNumCtx, HEAD_NUM_CTX, modelNumCtx, textRoom } from '../vitesse/contexteTete.js';
import { ollamaLoadOptions } from '../vitesse/options.js';
import { ANCIENNES_ANNONCES, MODELE_TETE, appliquerChangements, avecTete, choisirModele, comparerExamens, modeleDe, teteAPart, nomLisible, noterModeles, notesDuBanc, oublierModeles, passerParole, savoirFaire, EXAMEN_DISCUTER, EXAMEN_EQUIPE, type ResultatExamen } from './index.js';

const Go64 = 64 * 1024 ** 3;
const NEUF = 'nouveau:32b';
const reglages = (plus: Partial<Settings> = {}): Settings => ({ ...defaultSettings, provider: 'ollama', model: 'petit:7b', orchestra: { enabled: true, brain: 'petit:7b', teams: { musique: { model: 'petit:7b', place: 'carte' }, code: { model: 'codeur:7b', place: 'processeur' } } }, ...plus });

/** Les réglages après un choix, relus comme au redémarrage, et de quoi revenir. */
function choix(settings: Settings, role: Parameters<typeof choisirModele>[1], modele: string) {
  const { patch, retour } = appliquerChangements(settings, choisirModele(settings, role, modele)!);
  return { apres: parseSettings({ ...settings, ...patch }), retour };
}

afterEach(oublierModeles);

describe('un seul endroit dit quel modèle sert à quoi (carte 14)', () => {
  it('les réglages déjà enregistrés continuent de marcher', () => {
    const avant = parseSettings({ provider: 'ollama', model: 'petit:7b', orchestra: { enabled: true, brain: 'petit:7b', cerveau: 'qwen4', qwen4Model: 'qwen4-ud:iq4xs' } });
    expect(modeleDe('tete', avant)).toBe('qwen4-ud:iq4xs');
    expect(modeleDe('discussion', avant)).toBe('qwen4-ud:iq4xs');
    const sans = parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'petit:7b' } });
    expect([modeleDe('tete', sans), modeleDe('discussion', sans), modeleDe('code', sans)]).toEqual([MODELE_TETE, 'petit:7b', '']);
  });

  it('changer la tête : un seul réglage, et tout Jarvis demande le nouveau modèle', () => {
    const { apres, retour } = choix(reglages(), 'tete', NEUF);
    expect(modeleDe('tete', apres)).toBe(NEUF);
    expect(teteAssignment(apres.orchestra)).toEqual({ model: NEUF, place: 'carte' });
    expect(activeOrchestra(apres)?.teams.tete?.model).toBe(NEUF);
    // Le reste n'a pas bougé, et revenir remet exactement les réglages d'avant.
    expect(apres.orchestra?.teams).toEqual(reglages().orchestra?.teams);
    expect({ ...apres, ...appliquerChangements(apres, retour).patch }).toEqual(reglages());
  });

  it('une tête mise à la main dans la ligne des équipes ne passe pas devant le choix, et revient avec sa place', () => {
    const main = reglages();
    main.orchestra!.teams!.tete = { model: 'ancienne:9b', place: 'processeur' };
    expect(modeleDe('tete', main)).toBe('ancienne:9b');
    const { apres, retour } = choix(main, 'tete', NEUF);
    expect(modeleDe('tete', apres)).toBe(NEUF);
    expect({ ...apres, ...appliquerChangements(apres, retour).patch }).toEqual(main);
  });

  it('changer la discussion emmène les équipes qui partageaient ce modèle, pas les autres', () => {
    const { apres } = choix(reglages(), 'discussion', NEUF);
    expect(apres).toMatchObject({ model: NEUF, orchestra: { brain: NEUF, teams: { musique: { model: NEUF, place: 'carte' }, code: { model: 'codeur:7b', place: 'processeur' } } } });
    expect(choisirModele(reglages({ orchestra: { enabled: true, brain: 'petit:7b', cerveau: 'qwen4' } }), 'discussion', NEUF)).toBeNull();
    expect(modeleDe('discussion', choix(reglages({ orchestra: undefined }), 'discussion', NEUF).apres)).toBe(NEUF);
    expect(choisirModele(reglages({ orchestra: undefined }), 'tete', NEUF)).toBeNull();
    const code = choix(reglages(), 'code', NEUF);
    expect(modeleDe('code', code.apres)).toBe(NEUF);
    expect({ ...code.apres, ...appliquerChangements(code.apres, code.retour).patch }).toEqual(reglages());
  });

  it('revenir sur le code garde les autres rôles de mission choisis depuis', () => {
    const { apres, retour } = choix(reglages(), 'code', NEUF);
    const entre = parseSettings({ ...apres, developer: { ...apres.developer, roleModels: { ...apres.developer.roleModels, REVIEWER: 'relit:9b' } } });
    const { developer } = appliquerChangements(entre, retour).patch;
    expect(developer).toMatchObject({ codeModel: '', roleModels: { REVIEWER: 'relit:9b' } });
    expect(developer?.roleModels).not.toHaveProperty('CODER');
  });

  it('une équipe retirée entre-temps n’est pas recréée sans sa place', () => {
    const { apres, retour } = choix(reglages(), 'discussion', NEUF);
    const { musique: _retiree, ...teams } = apres.orchestra!.teams!;
    const revenu = appliquerChangements({ ...apres, orchestra: { ...apres.orchestra!, teams } }, retour).patch.orchestra;
    expect(revenu?.brain).toBe('petit:7b');
    expect(revenu?.teams).not.toHaveProperty('musique');
  });

  it('revenir ne mélange pas une équipe qui avait exprès le modèle essayé', () => {
    // L'équipe Code est sur « codeur:7b » ; on essaie ce modèle pour la discussion, puis on revient.
    const { apres, retour } = choix(reglages(), 'discussion', 'codeur:7b');
    expect({ ...apres, ...appliquerChangements(apres, retour).patch }).toEqual(reglages());
    // Un réglage changé entre-temps ailleurs est gardé.
    const entre = parseSettings({ ...apres, orchestra: { ...apres.orchestra!, recettes: false } });
    expect(appliquerChangements(entre, retour).patch.orchestra).toMatchObject({ brain: 'petit:7b', recettes: false });
    // Le chef d'orchestre a disparu entre-temps : rien n'est recréé à moitié.
    expect(appliquerChangements(reglages({ orchestra: undefined }), [{ chemin: ['orchestra', 'brain'], valeur: 'x' }])).toEqual({ patch: {}, retour: [] });
  });
});

describe('ce qu’un modèle inconnu sait faire vient d’Ollama', () => {
  it('sans fiche ni Ollama : les réglages d’avant, rien de deviné', () => {
    expect(savoirFaire(NEUF)).toEqual({ outils: null, images: null, reflexion: false, contexte: null });
    expect(modelNumCtx(NEUF, 'carte', Go64, NEUF)).toBe(8192);
    expect(orchestraProviderConfig({}, NEUF, 'carte', true).ollama).not.toHaveProperty('think');
  });

  it('il réfléchit : la réflexion est coupée pour parler, sans chiffres inventés ; sinon rien n’est envoyé', () => {
    noterModeles([{ name: NEUF, supportsTools: true, contextLength: 131_072, capabilities: ['completion', 'tools', 'thinking'] }, { name: 'petit:7b', supportsTools: true, contextLength: 32_768, capabilities: ['completion', 'tools'] }]);
    expect(savoirFaire(NEUF)).toEqual({ outils: true, images: false, reflexion: true, contexte: 131_072 });
    expect(orchestraProviderConfig({}, NEUF, 'carte', true).ollama).toMatchObject({ think: false });
    expect(orchestraProviderConfig({}, NEUF, 'carte', true).ollama).not.toHaveProperty('sampling');
    expect(orchestraProviderConfig({}, 'petit:7b', 'carte', true).ollama).not.toHaveProperty('think');
  });

  it('choisi comme tête, il lit de longs textes ; le même modèle dans un autre rôle garde 8 192', () => {
    noterModeles([{ name: NEUF, supportsTools: true, contextLength: 262_144 }, { name: 'court:9b', supportsTools: true, contextLength: 32_768 }]);
    const neuf = choix(reglages(), 'tete', NEUF).apres;
    expect(ollamaLoadOptions(neuf, NEUF, Go64).num_ctx).toBe(65_536);
    expect(orchestraProviderConfig(neuf, NEUF, 'carte', false, Go64).ollama?.numCtx).toBe(65_536);
    expect(ollamaLoadOptions(neuf, 'petit:7b', Go64).num_ctx).toBe(8192);
    expect(modelNumCtx('court:9b', 'carte', Go64, 'court:9b')).toBe(32_768);
    // Le même modèle sert à parler : il garde 8 192, sinon la discussion déborderait de la petite carte.
    const partage = choix(reglages(), 'tete', 'petit:7b').apres;
    noterModeles([{ name: 'petit:7b', supportsTools: true, contextLength: 32_768 }]);
    expect(teteAPart(partage)).toBe('');
    expect(ollamaLoadOptions(partage, 'petit:7b', Go64).num_ctx).toBe(8192);
    // En mission, il garde la taille de la tête ; à l'examen, le candidat a celle qu'il aurait.
    expect([codeNumCtx(NEUF, Go64, NEUF), codeNumCtx(NEUF, Go64), codeNumCtx('court:9b', 0, 'court:9b')]).toEqual([65_536, 16_384, 16_384]);
    expect(orchestraProviderConfig(avecTete(reglages(), NEUF), NEUF, 'carte', false, Go64).ollama?.numCtx).toBe(65_536);
    // Un petit PC, ou le processeur : comme avant.
    expect(modelNumCtx(NEUF, 'carte', 16 * 1024 ** 3, NEUF)).toBe(8192);
    expect(modelNumCtx(NEUF, 'processeur', Go64, NEUF)).toBe(8192);
    expect(textRoom(HEAD_NUM_CTX)).toBe(HEAD_NUM_CTX - 16_000);
    expect(textRoom(16_384)).toBe(8192);
  });

  it('une étiquette qui commence comme une autre n’est pas prise pour elle', () => {
    noterModeles([{ name: 'neuf:latest', supportsTools: true, capabilities: ['vision'] }]);
    expect(savoirFaire('neuf').images).toBe(true);
    expect(savoirFaire('neuf:7b').images).toBeNull();
  });
});

describe('à l’écran et à la voix, c’est Jarvis', () => {
  it('les annonces d’avant, gardées dans les discussions, ne sont toujours relues par aucun modèle', () => {
    const messages = [createMessage('user', 'réfléchis bien'), ...ANCIENNES_ANNONCES.map((texte) => createMessage('assistant', texte)), createMessage('assistant', 'Voilà.')];
    expect(withoutHandoffNotices(messages).map((un) => un.content)).toEqual(['réfléchis bien', 'Voilà.']);
  });

  it('le nom lisible sert au détail', () => {
    expect([MODELE_TETE, 'qwen2.5-coder:7b', 'autre:7b'].map(nomLisible)).toEqual(['Qwen 4', 'qwen2.5-coder:7b', 'autre:7b']);
  });
});

describe('l’examen', () => {
  const signal = new AbortController().signal;
  it('un modèle parfait a tout bon ; il reçoit la discussion entière à chaque tour', async () => {
    const vus: number[] = [];
    const { notes, secondes, rates } = await passerParole(async ({ messages, maxTokens }) => {
      const texte = messages.at(-1)!.content;
      vus.push(messages.length);
      if (maxTokens === 12) return { text: EXAMEN_EQUIPE.find((un) => texte.includes(un.texte))!.equipes[0]!, attenteMs: 400 };
      const dit = EXAMEN_DISCUTER.flat().find((un) => un.texte === texte)!.dit;
      return { text: `<think>je cherche</think>${dit.startsWith('19') ? '1926' : dit.split('|')[0]!}`, attenteMs: vus.length === 1 ? 60_000 : 2_000 };
    }, signal);
    expect(notes).toEqual({ discuter: { reussies: 9, total: 9 }, equipe: { reussies: 20, total: 20 } });
    expect(rates).toEqual([]);
    expect(vus.slice(0, 5)).toEqual([1, 3, 5, 7, 9]);
    // Le premier chargement (60 s) ne compte pas dans la vitesse.
    expect(secondes).toBeLessThan(3);
  });

  it('un modèle muet rate tout, et on dit quoi', async () => {
    const { notes, rates } = await passerParole(async () => ({ text: '', attenteMs: 10 }), signal);
    expect(notes).toEqual({ discuter: { reussies: 0, total: 9 }, equipe: { reussies: 0, total: 20 } });
    expect(rates).toHaveLength(29);
  });

  it('arrêté : aucune note', async () => {
    const arret = new AbortController();
    await expect(passerParole(async () => (arret.abort(new Error('stop')), { text: 'pin', attenteMs: 1 }), arret.signal)).rejects.toThrow('stop');
  });

  it('ce qui n’a pas pu être vérifié ne compte ni pour ni contre', () => {
    const tache = (id: string, kind: 'tool-call' | 'edit' | 'fix', ok: boolean | null) => ({ id, label: id, kind, ok, detail: 'détail', durationMs: 1, outputTokPerSec: null, calls: 1 });
    expect(notesDuBanc([tache('a', 'tool-call', true), tache('b', 'tool-call', false), tache('c', 'edit', null), tache('d', 'fix', null)])).toEqual({ notes: { outils: { reussies: 1, total: 2 } }, rates: ['b : détail'] });
  });

  const note = (modele: string, discuter: number, equipe: number, secondes: number): ResultatExamen => ({ modele, le: 0, notes: { discuter: { reussies: discuter, total: 9 }, equipe: { reussies: equipe, total: 20 } }, secondes, rates: [] });
  it('compare en mots simples, sans jamais choisir', () => {
    expect(comparerExamens(note('a', 8, 18, 4), note('b', 9, 15, 7)).avis).toBe('Meilleur pour : discuter et se souvenir. Moins bon pour : comprendre à qui confier la demande. Il répond plus lentement.');
    expect(comparerExamens(note('a', 9, 18, 4), note('b', 9, 18, 4)).avis).toBe('Les deux font jeu égal sur cet examen.');
    expect(comparerExamens(null, note('b', 9, 18, 4)).avis).toBe('Rien à comparer pour le moment.');
  });
});

describe('l’examen reprend les bancs existants', () => {
  it('chaque phrase vient de tests/banc-cerveau, avec la même attente', async () => {
    const { readFileSync } = await import('node:fs');
    const lire = (nom: string): string => readFileSync(new URL(`../../../../tests/banc-cerveau/${nom}.json`, import.meta.url), 'utf8');
    const demandes = (JSON.parse(lire('demandes')) as { demandes: Array<{ texte: string; equipes: string[] }> }).demandes;
    for (const { texte, equipes } of EXAMEN_EQUIPE) expect([texte, demandes.find((une) => une.texte === texte)?.equipes]).toEqual([texte, equipes]);
    const tours = ['demandes-conversations', 'demandes-conversations-neuves'].flatMap((nom) => Object.values(JSON.parse(lire(nom)) as Record<string, unknown>).filter(Array.isArray).flat() as Array<{ tours: Array<{ texte: string; dit?: string }> }>).flatMap((une) => une.tours ?? []);
    for (const { texte, dit } of EXAMEN_DISCUTER.flat()) expect([texte, tours.some((tour) => tour.texte === texte && tour.dit === dit)]).toEqual([texte, true]);
  });
});
