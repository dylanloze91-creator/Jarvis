import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { ChatRequest, Idee, LLMProvider } from '@jarvis/core';
import { laNuit, NuitService } from './nuit.js';

/** Carte 15c — trois idées inventées, de fausses pages, un faux modèle, une fausse horloge ; vrais fichiers. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-nuit-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

const MINUTE = 60_000;
const at = (hour: number, minute = 0, day = 30): number => new Date(2026, 11, day, hour, minute).getTime();

/** Les pages du faux Internet : adresse → texte. */
const PAGES: Record<string, string> = {
  'https://www.adafruit.com/puce-nfc': 'Puce NFC NTAG213\nUne puce NFC est une étiquette sans pile qu’un téléphone lit en s’approchant.\nLa puce NFC NTAG213 se lit à quelques centimètres du téléphone, pas à travers le métal.',
  'https://boutique-puces.exemple/ntag213': 'Lot de puces NFC NTAG213\nPrix du lot de puces NFC NTAG213 : 7,90 € TTC, livraison en sus.\nLes puces NFC sont rondes et autocollantes.',
  'https://www.pololu.com/servo-zx20': 'Servomoteur ZX20\nLe servomoteur ZX20 a un couple de 2 kg·cm sous 5 V.\nTension d’alimentation du servomoteur ZX20 : 4,8 V à 6 V.',
  'https://robots.exemple/servo-zx20-prix': 'Servomoteur ZX20 en stock\nServomoteur ZX20 : prix 12,50 € l’unité.\nExpédié sous deux jours.',
};
interface Scenario { idee: string; plan: object; reponses: Record<string, object>; memoire: object }
const vrai = (reponse: string, extrait: string, mot: string) => ({ reponse, extrait, mot });
const SCENARIOS: Scenario[] = [
  {
    idee: 'Un porte-clés avec une puce NFC pour Camille',
    plan: { titre: 'Porte-clés NFC', noms: 'Porte-clés NFC'.startsWith('Porte') ? ['Camille'] : [], questions: [{ rubrique: 'quoi', question: 'Comment marche une puce NFC NTAG213 ?' }, { rubrique: 'cout', question: 'Combien coûte un lot de puces NFC NTAG213 ?' }, { rubrique: 'bloque', question: 'Quelle couleur préfère Camille ?' }] },
    reponses: {
      'Comment marche': vrai('Un téléphone la lit en s’approchant, sans pile.', 'Une puce NFC est une étiquette sans pile qu’un téléphone lit en s’approchant.', 'adafruit'),
      'Combien coûte': vrai('Le lot coûte 7,90 €.', 'Prix du lot de puces NFC NTAG213 : 7,90 € TTC, livraison en sus.', 'boutique'),
    },
    memoire: { quoi: ['Un porte-clés qui ouvre une page sur le téléphone.'], comment: ['Dessine une coque avec un creux pour la puce.', 'Colle la puce, elle coûte 1 euro.'], bloque: ['Le métal gêne la lecture.'] },
  },
  {
    idee: 'Un petit bras qui arrose les plantes',
    plan: { titre: 'Bras arroseur', noms: 'Bras arroseur'.startsWith('Porte') ? ['Camille'] : [], questions: [{ rubrique: 'comment', question: 'Quel est le couple du servomoteur ZX20 ?' }, { rubrique: 'cout', question: 'Combien coûte un servomoteur ZX20 ?' }] },
    reponses: {
      // Une valeur inventée : refusée deux fois, elle ne sort pas.
      'Quel est le couple': vrai('Le couple est de 9 kg·cm.', 'Le servomoteur ZX20 a un couple de 2 kg·cm sous 5 V.', 'pololu'),
      'Combien coûte': vrai('Il coûte 12,50 €.', 'Servomoteur ZX20 : prix 12,50 € l’unité.', 'robots'),
    },
    memoire: { quoi: [], comment: ['Fixe le servomoteur sur un socle lourd.'], bloque: ['L’eau et l’électronique ne vont pas ensemble.'] },
  },
  {
    idee: 'Un jeu de cartes à dessiner soi-même',
    plan: { titre: 'Jeu de cartes', noms: 'Jeu de cartes'.startsWith('Porte') ? ['Camille'] : [], questions: [{ rubrique: 'cout', question: 'Combien coûte l’impression d’un jeu de cartes ?' }] },
    reponses: {},
    memoire: { quoi: ['Un jeu dont chacun dessine les cartes.'], comment: ['Écris les règles sur une feuille.', 'Essaie-les avec des cartes en papier.'], bloque: [] },
  },
];

let mondes = 0;
function monde(options: { idees?: string[]; pages?: Record<string, string>; now?: number } = {}) {
  const dir = join(root, `m-${(mondes += 1)}`);
  const world = { now: options.now ?? at(22), libre: true, pris: false, internet: true, tete: true as boolean, panne: false, avantReponse: (() => undefined) as () => void | Promise<void>, pendantLibre: (() => undefined) as () => void };
  const pages = options.pages ?? PAGES;
  const demandes: string[] = [];
  const requetes: string[] = [];
  const provider = {
    id: 'faux', label: 'faux', model: 'faux', requiresApiKey: false,
    async *streamChat(request: ChatRequest) {
      const texte = String(request.messages[0]!.content);
      demandes.push(texte);
      await world.avantReponse();
      if (request.signal?.aborted) throw new Error('coupé');
      const scenario = SCENARIOS.find((one) => texte.includes(one.idee)) ?? SCENARIOS.find((one) => Object.keys(one.reponses).some((debut) => texte.includes(`Question : ${debut}`)) && one.plan && JSON.stringify(one.plan).includes(/Question : ([^\n]*)/.exec(texte)?.[1] ?? '~'));
      const dire = (value: object) => ({ type: 'text' as const, delta: JSON.stringify(value) });
      if (/prépares les questions/.test(request.system ?? '')) yield dire(scenario!.plan);
      else if (/aucun nombre, même en lettres/.test(request.system ?? '')) yield dire(scenario!.memoire);
      else if (/Tu contrôles une réponse/.test(request.system ?? '')) yield dire({ bonne: true });
      else {
        const reponse = Object.entries(scenario?.reponses ?? {}).find(([debut]) => texte.includes(`Question : ${debut}`))?.[1] as ReturnType<typeof vrai> | undefined;
        const numero = Number(new RegExp(`=== Page (\\d+) — [^\\n]*\\([^)]*${reponse?.mot ?? '~'}`).exec(texte)?.[1] ?? 0);
        yield dire(reponse && numero ? { trouve: true, reponse: reponse.reponse, precisions: [], preuves: [{ page: numero, extrait: reponse.extrait }] } : { trouve: false });
      }
      yield { type: 'done' as const, finishReason: 'stop' as const };
    },
  } as unknown as LLMProvider;
  const idees: Idee[] = (options.idees ?? [SCENARIOS[0]!.idee]).map((texte, index) => ({ id: `idee-${index}`, texte, date: new Date(at(20, index)).toISOString(), projet: null, etat: 'gardee' }));
  const logs: string[] = [];
  const make = () =>
    new NuitService({
      dir: () => dir,
      idees: { toutes: async () => idees },
      internet: () => (world.internet ? { chercher: async (requete) => { requetes.push(requete); if (world.panne) throw new Error('coupé'); return Object.keys(pages); }, lire: async (url) => pages[url] ?? null, lirePlan: async () => null } : null),
      modele: async () => (world.tete ? { provider } : null),
      libre: async () => (world.pendantLibre(), world.libre),
      pris: () => world.pris,
      veilleMs: 1,
      now: () => world.now,
      log: (line) => void logs.push(line),
    });
  const service = make();
  const jusqua = async (fin: number, nuit = service) => {
    for (; world.now < fin; world.now += 10 * MINUTE) await nuit.tick();
    await nuit.tick();
  };
  const dit = async (phrase: string, oral = false) => service.answer(phrase, { oral });
  return { dir, world, idees, service, make, jusqua, dit, demandes, requetes, logs };
}

describe('trois idées inventées, trois pages', () => {
  it('le porte-clés : le prix a son lien et sa date, le prénom ne sort pas, la valeur dite de mémoire tombe', async () => {
    const h = monde();
    expect(await h.dit('creuse cette idée cette nuit')).toMatch(/^Cette nuit, je creuse « Un porte-clés avec une puce NFC pour Camille »/);
    await h.jusqua(at(7, 0, 31));
    const page = (await h.dit('montre-moi l’idée de cette nuit'))!;
    expect(page).toContain('Le lot coûte 7,90 €.');
    expect(page).toContain('([boutique-puces.exemple](https://boutique-puces.exemple/ntag213), lu le 30/12/2026)');
    expect(page).toContain('Un téléphone la lit en s’approchant');
    expect(page).toContain('**Comment faire (de mémoire, pas vérifié)**');
    expect(page).toContain('- Étape 1 : Dessine une coque avec un creux pour la puce.');
    expect(page).not.toMatch(/1 euro|couleur préfère/);
    expect(h.requetes.join(' ')).not.toMatch(/Camille/i);
    const [fichier] = readdirSync(join(h.dir, 'nuits'));
    expect(page).toContain(readFileSync(join(h.dir, 'nuits', fichier!), 'utf8').trim());
    expect(h.logs.join()).not.toMatch(/porte|Camille|NFC/i);
  });
  it('le bras : une valeur que la page ne dit pas ne sort jamais', async () => {
    const h = monde({ idees: [SCENARIOS[1]!.idee] });
    await h.dit('cette nuit, creuse cette idée');
    await h.jusqua(at(7, 0, 31));
    const page = (await h.dit('montre-moi l’idée de cette nuit'))!;
    expect(page).not.toContain('9 kg');
    expect(page).toContain('**Cherché, sans réponse sûre**\n\n- Quel est le couple du servomoteur ZX20 ?');
    expect(page).toContain('Il coûte 12,50 €.');
  });
  it('le jeu de cartes : rien sur Internet, une page utile quand même, sans prix', async () => {
    const h = monde({ idees: [SCENARIOS[2]!.idee] });
    await h.dit('creuse cette idée cette nuit');
    await h.jusqua(at(7, 0, 31));
    expect((await h.service.pourLeTopo()).texte).toContain('sans rien trouver de sûr');
    const page = (await h.dit('montre-moi l’idée de cette nuit'))!;
    // Il l'a lue : le topo n'en parle plus.
    expect((await h.service.pourLeTopo()).texte).toBe('');
    expect(page).toContain('Je n’ai trouvé aucun prix sûr');
    expect(page).toContain('- Étape 2 : Essaie-les avec des cartes en papier.');
  });
  it('tous les liens de toutes les pages ont été lus cette nuit-là', async () => {
    for (const { idee } of SCENARIOS) {
      const h = monde({ idees: [idee] });
      await h.dit('creuse cette idée cette nuit');
      await h.jusqua(at(7, 0, 31));
      const liens = [...(await h.dit('montre-moi l’idée de cette nuit'))!.matchAll(/\]\((https?:[^)]+)\)/g)].map((one) => one[1]!);
      for (const lien of liens) expect(Object.keys(PAGES)).toContain(lien);
    }
  });
});

describe('la carte graphique se partage', () => {
  it('le jour, ou si elle sert : rien', async () => {
    const h = monde();
    await h.dit('creuse cette idée cette nuit');
    await h.jusqua(at(22, 50));
    h.world.libre = false;
    await h.jusqua(at(6, 0, 31));
    expect(h.demandes).toEqual([]);
  });
  it('un jeu commence au milieu : il s’arrête net, garde ce qu’il a, et finit après', async () => {
    const h = monde({ now: at(23, 5) });
    await h.dit('creuse cette idée cette nuit');
    // Coupé pendant la deuxième question.
    h.world.avantReponse = () => {
      if (h.demandes.at(-1)!.includes('Question : Combien')) {
        h.service.cancel();
        h.world.libre = false;
      }
    };
    await h.service.tick();
    const avant = h.demandes.length;
    await h.jusqua(at(23, 55));
    expect(h.demandes).toHaveLength(avant);
    h.world.avantReponse = () => undefined;
    h.world.libre = true;
    // Même après un redémarrage de Jarvis.
    await h.jusqua(at(1, 0, 31), h.make());
    expect(h.demandes.filter((one) => one.startsWith('Idée :') && !one.includes('Déjà trouvé'))).toHaveLength(1);
    expect(h.demandes.filter((one) => one.includes('Question : Comment marche') && one.includes('=== Page'))).toHaveLength(1);
    expect(await h.dit('montre-moi l’idée de cette nuit')).toContain('7,90 €');
  });
  it('le matin arrive avant la fin : la page dit ce qu’il manque', async () => {
    const h = monde({ now: at(6, 0, 31) });
    await h.dit('creuse cette idée cette nuit');
    h.world.avantReponse = () => {
      if (h.demandes.at(-1)!.includes('Question : Combien')) h.service.cancel();
    };
    await h.service.tick();
    h.world.libre = false;
    await h.jusqua(at(6, 40, 31));
    expect(await h.dit('montre-moi l’idée de cette nuit')).toContain('sans pouvoir tout chercher');
  });
});

describe('elle rend la place tout de suite', () => {
  it('une discussion commence pendant qu’il demande la place : le modèle n’est jamais appelé', async () => {
    const h = monde({ now: at(23, 5) });
    await h.dit('creuse cette idée cette nuit');
    h.world.pendantLibre = () => h.service.cancel();
    await h.service.tick();
    expect(h.demandes).toEqual([]);
  });
  it('une mission commence pendant une réponse : vue sans qu’on le lui dise', async () => {
    const h = monde({ now: at(23, 5) });
    await h.dit('creuse cette idée cette nuit');
    h.world.avantReponse = async () => {
      h.world.pris = true;
      await new Promise((resolve) => setTimeout(resolve, 30));
    };
    await h.service.tick();
    expect(h.demandes).toHaveLength(1);
  });
  it('un topo de nuit n’attend pas la recherche', async () => {
    const h = monde({ now: at(23, 5) });
    await h.dit('creuse cette idée cette nuit');
    let finir: () => void = () => undefined;
    h.world.avantReponse = () => new Promise<void>((resolve) => (finir = resolve));
    const passage = h.service.tick();
    // Le modèle est vraiment en train de répondre : un délai fixe ratait sur un PC occupé.
    while (!h.demandes.length) await new Promise((resolve) => setTimeout(resolve, 5));
    expect((await h.service.pourLeTopo()).texte).toBe('');
    h.service.cancel();
    finir();
    await passage;
  });
});

describe('le matin', () => {
  it('une ligne, une fois, sans l’idée : elle passe par le téléphone', async () => {
    const h = monde();
    await h.dit('creuse cette idée cette nuit');
    expect((await h.service.pourLeTopo()).texte).toBe('');
    await h.jusqua(at(7, 0, 31));
    const ligne = await h.service.pourLeTopo();
    expect(ligne.texte).toBe('Cette nuit : j’ai creusé ton idée, avec 2 réponses, dont une pas sûre. Dis « montre-moi l’idée de cette nuit ».');
    expect(await h.service.motDuMatin()).toBe(ligne.texte);
    await ligne.dit();
    expect([(await h.service.pourLeTopo()).texte, await h.service.motDuMatin()]).toEqual(['', '']);
  });
  it('pas pu : dit, réessayé, abandonné à la troisième nuit', async () => {
    const h = monde();
    await h.dit('creuse cette idée cette nuit');
    h.world.libre = false;
    const mots: string[] = [];
    for (const day of [31, 32, 33]) {
      await h.jusqua(at(7, 0, day));
      const ligne = await h.service.pourLeTopo();
      mots.push(ligne.texte);
      await ligne.dit();
    }
    expect(mots[0]).toBe('Cette nuit : je n’ai pas pu creuser ton idée, le PC était éteint, ou servait à autre chose. Je réessaie la nuit prochaine.');
    expect(mots[2]).toContain('J’arrête d’essayer ; elle reste dans tes idées.');
    expect(await h.dit('tu creuses quoi cette nuit ?')).toContain('Rien pour l’instant');
  });
  it('Internet en panne : l’idée n’est pas perdue, le matin dit pourquoi, la nuit d’après la finit', async () => {
    const h = monde();
    await h.dit('creuse cette idée cette nuit');
    h.world.panne = true;
    await h.jusqua(at(7, 0, 31));
    expect((await h.service.pourLeTopo()).texte).toBe('Cette nuit : je n’ai pas pu creuser ton idée, la recherche n’a pas répondu. Je réessaie la nuit prochaine.');
    // Trois essais, pas toute la nuit.
    expect(h.requetes.length).toBeLessThan(30);
    h.world.panne = false;
    await h.jusqua(at(7, 0, 32));
    expect(await h.dit('montre-moi l’idée de cette nuit')).toContain('7,90 €');
  });
  it('Internet coupé au milieu : ce qui manque est refait la nuit d’après, rien n’est dit « pas trouvé »', async () => {
    const h = monde({ idees: [SCENARIOS[1]!.idee] });
    await h.dit('creuse cette idée cette nuit');
    // La première question ne trouve rien de sûr, puis plus d'Internet.
    h.world.avantReponse = () => {
      if (h.demandes.at(-1)!.includes('Question : Quel est le couple')) h.world.panne = true;
    };
    await h.jusqua(at(7, 0, 31));
    expect((await h.service.pourLeTopo()).texte).toContain('la recherche n’a pas répondu. Je réessaie');
    h.world.panne = false;
    h.world.avantReponse = () => undefined;
    await h.jusqua(at(7, 0, 32));
    expect(await h.dit('montre-moi l’idée de cette nuit')).toContain('12,50 €');
  });
  it('Jarvis fermé toute la journée : la nuit d’après repart quand même', async () => {
    const h = monde({ now: at(23, 5) });
    await h.dit('creuse cette idée cette nuit');
    h.world.panne = true;
    await h.jusqua(at(5, 0, 31));
    h.world.panne = false;
    h.world.now = at(23, 5, 31);
    await h.make().tick();
    expect(await h.dit('montre-moi l’idée de cette nuit')).toContain('7,90 €');
  });
  it('fini à 23 h 05, premier mot à 13 h 30 : il est encore dit', async () => {
    const h = monde({ now: at(23, 5) });
    await h.dit('creuse cette idée cette nuit');
    await h.service.tick();
    h.world.now = at(13, 30, 31);
    expect(await h.service.motDuMatin()).toContain('j’ai creusé ton idée');
  });
  it('un mot trop vieux ne se dit plus ; sans topo, il ne se répète pas dans la journée', async () => {
    const h = monde();
    await h.dit('creuse cette idée cette nuit');
    await h.jusqua(at(7, 0, 31));
    expect(await h.service.motDuMatin()).toContain('j’ai creusé ton idée');
    h.world.now += 5 * MINUTE;
    expect(await h.service.motDuMatin()).toContain('j’ai creusé ton idée');
    h.world.now += 60 * MINUTE;
    expect(await h.service.motDuMatin()).toBe('');
    h.world.now = at(16, 0, 32);
    expect((await h.service.pourLeTopo()).texte).toBe('');
  });
  it('une ancienne page se dit ancienne ; celle qui attend passe devant', async () => {
    const h = monde({ idees: [SCENARIOS[0]!.idee, SCENARIOS[1]!.idee] });
    await h.dit('creuse l’idée du porte-clés cette nuit');
    await h.jusqua(at(7, 0, 31));
    h.world.now = at(20, 0, 34);
    await h.dit('creuse l’idée du bras cette nuit');
    expect(await h.dit('montre-moi l’idée de cette nuit')).toMatch(/^« Un petit bras qui arrose les plantes » n’est pas encore creusée\. Voici la page du 30\/12\. J’ai creusé/);
  });
  it('écartée dans la soirée : elle n’est pas creusée', async () => {
    const h = monde();
    await h.dit('creuse cette idée cette nuit');
    h.idees[0]!.etat = 'ecartee';
    await h.jusqua(at(7, 0, 31));
    expect([h.demandes, (await h.service.pourLeTopo()).texte]).toEqual([[], '']);
  });
});

describe('ce qu’il demande', () => {
  it('une idée par nuit : la nouvelle prend la place, et c’est dit ; annuler', async () => {
    const h = monde({ idees: [SCENARIOS[0]!.idee, SCENARIOS[1]!.idee] });
    await h.dit('creuse l’idée du porte-clés cette nuit');
    expect(await h.dit('creuse l’idée du bras cette nuit')).toContain('Elle prend la place de « Un porte-clés');
    expect(await h.dit('tu creuses quoi cette nuit ?')).toBe('Cette nuit, je creuse « Un petit bras qui arrose les plantes ».');
    expect(await h.dit('annule l’idée de cette nuit')).toContain('je ne la creuse pas');
    await h.jusqua(at(7, 0, 31));
    expect(h.demandes).toEqual([]);
  });
  it('« ne la creuse pas » ne vaut que si une idée attend', async () => {
    const h = monde();
    expect(await h.dit('finalement ne la creuse pas')).toBeNull();
    await h.dit('creuse cette idée cette nuit');
    expect(await h.dit('finalement ne la creuse pas')).toContain('je ne la creuse pas');
  });
  it('sans recherche vérifiée ou sans Qwen 4 : dit tout de suite, rien n’est promis', async () => {
    const h = monde();
    h.world.internet = false;
    expect(await h.dit('creuse cette idée cette nuit')).toContain('Réponses vérifiées');
    h.world.internet = true;
    h.world.tete = false;
    expect(await h.dit('creuse cette idée cette nuit')).toContain('il me faut ma tête');
    expect(await h.dit('tu creuses quoi cette nuit ?')).toContain('Rien');
  });
  it('à l’enceinte : une phrase, jamais la page', async () => {
    const h = monde();
    await h.dit('creuse cette idée cette nuit');
    await h.jusqua(at(7, 0, 31));
    const dite = (await h.dit('montre-moi l’idée de cette nuit', true))!;
    expect(dite).toBe('J’ai creusé ton idée. J’ai vérifié 2 réponses, dont un prix. Demande-la-moi sur le PC ou le téléphone pour la lire.');
  });
  it('la nuit : de 23 h à 6 h 30', () => expect([at(22, 59), at(23), at(3), at(6, 29), at(6, 30), at(14)].map(laNuit)).toEqual([false, true, true, true, false, false]));
});
