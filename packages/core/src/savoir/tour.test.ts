/**
 * Essais d'un tour complet de « l'assistant qui sait » et de Claude en renfort, sans réseau, sans
 * vrai modèle et sans vraie clé (faux Claude).
 * **Fiches, pages, questions et réponses inventées pour les essais.**
 */
import { describe, expect, it } from 'vitest';
import { isClaudeModel, emptyRenfortLedger, parseRenfortLedger, type ClaudeCaller, type RenfortLedger } from '../developer/renfort/renfort.js';
import { carnetVide, normaliserQuestion, type CarnetSavoir } from './carnet.js';
import { fauxModele, fauxWeb, PAGES_FUSIBLE, type FauxWeb, type FaussePage } from './fauxWeb.testkit.js';
import { controlerFiche, type FicheMonde } from './monde.js';
import {
  capsSavoir,
  carteRenfortSavoir,
  colisSavoir,
  compteurSavoir,
  modeleSavoir,
  noterQuestion,
  raisonRenfortSavoir,
  SAVOIR_CAP_DEFAUT_EUR,
  SAVOIR_DEPUIS_ENCEINTE,
  SAVOIR_ECRIT_PAR_CLAUDE,
  SAVOIR_RENFORT_ID,
  SAVOIR_SANS_CLE,
  statsVides,
  type StatsSavoir,
} from './renfortSavoir.js';
import { correctionSavoir, questionCorrigee } from './questions.js';
import { ECART_REFUSE, motsRefuses, pageRefusee, PHRASE_PAS_DE_PAGE, PHRASE_PAS_LU } from './recherche.js';
import { SAVOIR_PAS_CA, sansReponsesDeClaude, tourSavoir, type DepsTour, type EtatSavoir, type SortieTour } from './tour.js';

const P = PAGES_FUSIBLE;
const QUESTION = 'Quel fusible pour la clim de ma voiture ?';
const T0 = Date.UTC(2026, 10, 29, 10, 0, 0);

const LECTURES: Record<string, object[]> = {
  [P.specialiseUn.url]: [{ reponse: 'Le fusible de la climatisation est le F23, de 15 A.', valeur: 15, unite: 'A', extrait: 'Fusible F23 : 15 A, climatisation et ventilation.' }],
  [P.specialiseDeux.url]: [{ reponse: 'C’est le fusible 23, de 15 ampères.', valeur: 15, unite: 'A', extrait: 'Le fusible de la climatisation est le fusible 23, de 15 ampères.' }],
  [P.forum.url]: [{ reponse: 'Un fusible de 20 A.', valeur: 20, unite: 'A', extrait: 'Chez moi le fusible de la climatisation est un 20 A.' }],
};

function fiche(vehicules: object[] = [{ id: 'modele-5', marque: 'Exemple Auto', modele: 'Modèle 5', annee: 2016 }]): FicheMonde {
  const r = controlerFiche({ vehicules });
  if (!r.ok) throw new Error('fiche d’essai refusée');
  return r.fiche;
}

interface Banc {
  deps: DepsTour;
  web: FauxWeb;
  carnet: () => CarnetSavoir;
  stats: () => StatsSavoir;
  registre: () => RenfortLedger;
  cartes: string[];
  appelsClaude: { model: string; system: string; prompt: string; maxTokens: number }[];
  horloge: { t: number };
}

function banc(options: {
  pages?: readonly FaussePage[];
  modele?: (s: string, d: string) => string;
  fiche?: FicheMonde;
  carnet?: CarnetSavoir;
  /** Réponse à la carte. Défaut : oui. */
  accord?: boolean;
  cle?: boolean;
  registre?: RenfortLedger;
  capEur?: number;
  sansRenfort?: boolean;
  reponseClaude?: string;
} = {}): Banc {
  const web = fauxWeb({ pages: options.pages ?? [P.specialiseUn, P.specialiseDeux], ...(options.modele ? { modele: options.modele } : {}) });
  let carnet = options.carnet ?? carnetVide();
  let stats = statsVides();
  let registre = options.registre ?? emptyRenfortLedger();
  const cartes: string[] = [];
  const appelsClaude: Banc['appelsClaude'] = [];
  const horloge = { t: T0 };
  let n = 0;
  const caller: ClaudeCaller = async (appel) => {
    appelsClaude.push({ model: appel.model, system: appel.system, prompt: appel.prompt, maxTokens: appel.maxTokens });
    return { text: options.reponseClaude ?? 'D’après moi, c’est sans doute un fusible de 15 A, mais vérifie sur le couvercle de la boîte.', usage: { inputTokens: 400, outputTokens: 80 }, stopReason: 'end_turn', model: appel.model };
  };
  const cle = options.cle ?? true;
  const deps: DepsTour = {
    recherche: web,
    fiche: async () => options.fiche ?? fiche(),
    carnet: { lire: async () => carnet, ecrire: async (c) => void (carnet = c) },
    stats: { lire: async () => stats, ecrire: async (s) => void (stats = s) },
    ...(options.sansRenfort
      ? {}
      : {
          renfort: {
            cle: () => cle,
            caller: () => (cle ? caller : null),
            registre: { lire: async () => registre, ecrire: async (l) => void (registre = l) },
            reglage: () => (options.capEur !== undefined ? { claudeCapPerMonthEur: options.capEur } : undefined),
          },
        }),
    confirmer: async (details) => {
      cartes.push(details);
      return options.accord ?? true;
    },
    maintenant: () => horloge.t,
    identifiant: () => `id-${(n += 1)}`,
    timeZone: 'UTC',
  };
  return { deps, web, carnet: () => carnet, stats: () => stats, registre: () => registre, cartes, appelsClaude, horloge };
}

async function tour(b: Banc, texte: string, etat: EtatSavoir = {}, place: 'fenetre' | 'telephone' | 'enceinte' = 'fenetre'): Promise<SortieTour | null> {
  return tourSavoir({ texte, place, oral: place === 'enceinte', etat }, b.deps);
}

describe('tourSavoir : la recherche et le carnet', () => {
  it('une phrase qui n’est pas pour le savoir suit son chemin', async () => {
    const b = banc();
    expect(await tour(b, 'Quelle heure est-il ?')).toBeNull();
    expect(await tour(b, 'Mets de la musique')).toBeNull();
    expect(b.web.requetes).toEqual([]);
  });

  it('question de savoir : véhicule de la fiche dans la requête, réponse sûre, entrée au carnet', async () => {
    const b = banc({ modele: fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.') });
    const r = (await tour(b, QUESTION))!;
    expect(b.web.requetes[0]).toBe('Exemple Auto Modèle 5 2016 fusible climatisation boîte à fusibles');
    expect(r.texte).toMatch(/^C’est le fusible F23, de 15 A\.\n\n\*\*Sûr\*\*/);
    expect(r.texte).toContain('Sources (recherche web du');
    expect(r.savoir).toEqual({ entreeId: 'id-1', confiance: 'sur' });
    expect(b.carnet().entrees[0]).toMatchObject({ id: 'id-1', question: normaliserQuestion(QUESTION), reponse: 'C’est le fusible F23, de 15 A.', confiance: 'sur', retour: null, element: { id: 'modele-5' } });
    expect(b.stats().mois['2026-11']).toEqual({ questions: 1 });
    // Sûr, pas de désaccord : Claude n'est pas proposé.
    expect(b.cartes).toEqual([]);
  });

  it('la deuxième fois, le carnet répond sans recherche', async () => {
    const b = banc({ modele: fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.') });
    await tour(b, QUESTION);
    const lancees = b.web.requetes.length;
    const r = (await tour(b, 'Quel fusible pour la climatisation de ma voiture'))!;
    expect(b.web.requetes.length).toBe(lancees);
    expect(r.texte).toContain('D’après ton carnet');
    expect(r.savoir).toMatchObject({ entreeId: 'id-1', carnet: true });
  });

  it('une entrée « ça a marché » est donnée sans recherche ; une entrée « faux » relance la recherche', async () => {
    const base = banc({ modele: fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.') });
    await tour(base, QUESTION);
    const confirme: CarnetSavoir = { version: 1, entrees: base.carnet().entrees.map((e) => ({ ...e, retour: 'marche' as const })) };
    const b1 = banc({ carnet: confirme });
    const r1 = (await tour(b1, QUESTION))!;
    expect(r1.texte).toBe('D’après ton carnet, vérifié le 29 novembre 2026 : C’est le fusible F23, de 15 A.');
    expect(b1.web.requetes).toEqual([]);

    const faux: CarnetSavoir = { version: 1, entrees: base.carnet().entrees.map((e) => ({ ...e, retour: 'faux' as const, reponse: 'Réponse fausse.' })) };
    const b2 = banc({ carnet: faux, modele: fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.') });
    const r2 = (await tour(b2, QUESTION))!;
    expect(r2.texte).not.toContain('Réponse fausse');
    expect(b2.web.requetes.length).toBeGreaterThan(0);
    // L'entrée fausse reste au carnet (elle n'est plus jamais donnée), la nouvelle s'y ajoute.
    expect(b2.carnet().entrees.map((e) => e.retour).sort()).toEqual(['faux', null]);
  });

  it('deux véhicules sans précision : une seule question, puis la recherche avec le véhicule choisi', async () => {
    const deux = fiche([
      { id: 'modele-5', marque: 'Exemple Auto', modele: 'Modèle 5', annee: 2016 },
      { id: 'autre', marque: 'Autre Marque', modele: 'Berline 9' },
    ]);
    const b = banc({ fiche: deux, modele: fauxModele(LECTURES) });
    const q = (await tour(b, QUESTION))!;
    expect(q.texte).toBe('La Modèle 5 ou la Berline 9 ?');
    expect(b.web.requetes).toEqual([]);
    const r = (await tour(b, 'La Modèle 5', q.etat))!;
    expect(b.web.requetes[0]).toContain('Exemple Auto Modèle 5 2016 fusible climatisation');
    expect(r.savoir?.confiance).toBe('sur');
    expect(r.etat.attente).toBeUndefined();
  });

  it('à l’enceinte : deux phrases au plus, pas de bloc de sources', async () => {
    const b = banc({ modele: fauxModele(LECTURES, 'C’est le fusible F23. Il fait 15 A. Il est sous le volant.') });
    const r = (await tour(b, QUESTION, {}, 'enceinte'))!;
    expect(r.texte).toBe('C’est le fusible F23. Il fait 15 A. Sûr, d’après specialise-un.test.');
  });

  it('modèle muet et page sans valeur simple : « je n’ai pas pu lire les pages », rien au carnet', async () => {
    const prose: FaussePage = { url: 'https://specialise-un.test/clim', niveau: 'specialise', texte: 'Exemple Auto Modèle 5 (page inventée)\nLe fusible de la climatisation est dans la boîte de l’habitacle, voir le couvercle.' };
    const b = banc({ pages: [prose], sansRenfort: true });
    const r = (await tour(b, QUESTION))!;
    expect(r.texte).toBe(PHRASE_PAS_LU);
    expect(b.carnet().entrees).toEqual([]);
  });

  it('une mesure dite par l’utilisateur est notée comme telle dans la réponse', async () => {
    const b = banc({ modele: fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.') });
    const r = (await tour(b, 'J’ai 0,25 V aux bornes, quel fusible pour la clim de ma voiture ?'))!;
    expect(r.texte).toContain('Ta mesure, notée comme telle : 0,25 V.');
    expect(r.texte.indexOf('Ta mesure')).toBeLessThan(r.texte.indexOf('Sources ('));
  });

  it('« Pourquoi ? » juste après : une explication à partir des mêmes extraits', async () => {
    const explication = 'Un fusible, c’est un fil fait pour fondre : au-delà de 15 A, il coupe le circuit avant que les fils chauffent.';
    const b = banc({ modele: (s, d) => (d.includes('Extraits des pages') ? JSON.stringify({ explication }) : fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.')(s, d)) });
    const r = (await tour(b, QUESTION))!;
    expect((await tour(b, 'Pourquoi ?', r.etat))!.texte).toBe(explication);
    // Plus de dix minutes après, « Pourquoi ? » n'est plus une suite.
    b.horloge.t += 11 * 60 * 1000;
    expect(await tour(b, 'Pourquoi ?', r.etat)).toBeNull();
  });
});

describe('tourSavoir : les calculs exacts', () => {
  it('un calcul est résolu sans modèle ni recherche', async () => {
    const b = banc();
    const r = (await tour(b, 'Quelle résistance pour une LED rouge de 2 V à 20 mA sous 5 V ?'))!;
    expect(r.texte).toContain('150 Ω');
    expect(r.savoir).toEqual({ calcul: true });
    expect(b.web.requetes).toEqual([]);
    expect(b.web.demandes).toEqual([]);
  });

  it('une valeur qui manque est demandée, et la réponse suivante finit le calcul', async () => {
    const b = banc();
    const q = (await tour(b, 'Quelle résistance pour une LED de 2 V à 20 mA ?'))!;
    expect(q.texte).toMatch(/\?$/);
    expect(q.etat.attente?.kind).toBe('calcul');
    const r = (await tour(b, '5 volts', q.etat))!;
    expect(r.texte).toContain('150 Ω');
    expect(r.etat.attente).toBeUndefined();
  });
});

describe('Claude en renfort', () => {
  it('proposé seulement dans les trois cas', () => {
    expect(raisonRenfortSavoir({ issue: 'rien' })).toBe('rien-trouve');
    expect(raisonRenfortSavoir({ issue: 'pas-lu' })).toBe('rien-trouve');
    expect(raisonRenfortSavoir({ issue: 'trouve', desaccord: true, dangereux: true })).toBe('desaccord-danger');
    expect(raisonRenfortSavoir({ issue: 'trouve', desaccord: true, prix: true })).toBe('desaccord-depense');
    expect(raisonRenfortSavoir({ demande: true })).toBe('demande');
    // Jamais ailleurs.
    expect(raisonRenfortSavoir({ issue: 'trouve' })).toBeNull();
    expect(raisonRenfortSavoir({ issue: 'trouve', desaccord: true })).toBeNull();
    expect(raisonRenfortSavoir({ issue: 'trouve', dangereux: true, prix: true })).toBeNull();
    // Jamais pour une question à laquelle le carnet répond.
    expect(raisonRenfortSavoir({ carnet: true, issue: 'rien' })).toBeNull();
  });

  it('Haiku d’abord, Sonnet pour un raisonnement', () => {
    expect(modeleSavoir('rien-trouve').famille).toBe('haiku');
    expect(modeleSavoir('demande').famille).toBe('haiku');
    expect(modeleSavoir('desaccord-danger').famille).toBe('sonnet');
    expect(modeleSavoir('demande', true).famille).toBe('sonnet');
  });

  it('rien trouvé : la carte dit pourquoi, le modèle, le coût et la dépense du mois ; oui → Claude répond, marqué « ia »', async () => {
    const b = banc({ pages: [], modele: () => '{"faits":[]}' });
    const r = (await tour(b, QUESTION))!;
    expect(b.cartes).toHaveLength(1);
    expect(b.cartes[0]).toContain('Demander à Claude ? Pourquoi : je n’ai rien trouvé de sûr.');
    expect(b.cartes[0]).toContain('Modèle : Claude Haiku');
    expect(b.cartes[0]).toMatch(/Coût : (?:environ \d+ centimes?|moins d’un centime)/);
    expect(b.cartes[0]).toContain('Ce mois-ci : 0 appel, moins d’un centime dépensés sur 1,00 €');
    expect(b.appelsClaude).toHaveLength(1);
    expect(isClaudeModel(b.appelsClaude[0]!.model)).toBe(true);
    expect(b.appelsClaude[0]!.maxTokens).toBeLessThanOrEqual(900);
    expect(r.texte).toContain('Claude (Claude Haiku');
    expect(r.texte).toContain(`**Pas sûr** : ${SAVOIR_ECRIT_PAR_CLAUDE}`);
    expect(r.savoir).toMatchObject({ ia: true, confiance: 'pas-sur' });
    // Rangée au niveau « ia » dans le carnet, et comptée dans le registre.
    expect(b.carnet().entrees[0]).toMatchObject({ niveau: 'ia', confiance: 'pas-sur', ia: true });
    expect(b.registre().applis[SAVOIR_RENFORT_ID]?.appels).toHaveLength(1);
    expect(b.registre().mois['2026-11']).toBeGreaterThan(0);
  });

  it('ce qui part chez Claude : la question, l’élément sans rien d’identifiant, les extraits ; rien d’autre', async () => {
    const avecNote = fiche([{ id: 'modele-5', marque: 'Exemple Auto', modele: 'Modèle 5', annee: 2016, note: 'garée chez le voisin' }]);
    const b = banc({ pages: [], modele: () => '{"faits":[]}', fiche: avecNote });
    await tour(b, QUESTION);
    const envoi = `${b.appelsClaude[0]!.system}\n${b.appelsClaude[0]!.prompt}`;
    expect(envoi).toContain(`Question : ${QUESTION}`);
    expect(envoi).toContain('Exemple Auto Modèle 5 2016');
    expect(envoi).not.toContain('voisin');
    // Une question qui porte une plaque (inventée) ne part jamais.
    expect(colisSavoir({ question: 'Quel fusible pour la voiture AB-123-CD ?' })).toBeNull();
    const colis = colisSavoir({ question: QUESTION, extraits: Array.from({ length: 20 }, (_, i) => `extrait ${i} ${'x'.repeat(900)}`) })!;
    expect(colis.prompt.match(/- « extrait/g)).toHaveLength(8);
    expect(colis.chars).toBeLessThan(8 * 420 + 700);
  });

  it('refus sur la carte : Jarvis dit qu’il n’a rien trouvé, et n’appelle pas', async () => {
    const b = banc({ pages: [], modele: () => '{"faits":[]}', accord: false });
    const r = (await tour(b, QUESTION))!;
    expect(r.texte).toBe(PHRASE_PAS_DE_PAGE);
    expect(b.appelsClaude).toEqual([]);
    expect(b.carnet().entrees).toEqual([]);
  });

  it('sans clé : la phrase qui dit où la mettre, aucune carte', async () => {
    const b = banc({ pages: [], modele: () => '{"faits":[]}', cle: false });
    const r = (await tour(b, QUESTION))!;
    expect(r.texte).toContain(SAVOIR_SANS_CLE);
    expect(b.cartes).toEqual([]);
    expect(b.appelsClaude).toEqual([]);
  });

  it('plafond du mois respecté : 1 € par défaut, à part de celui des applis', async () => {
    expect(capsSavoir()).toEqual({ parAppli: Number.POSITIVE_INFINITY, parMois: SAVOIR_CAP_DEFAUT_EUR });
    expect(capsSavoir({ claudeCapPerMonthEur: 3 }).parMois).toBe(3);
    const plein: RenfortLedger = { version: 1, applis: { [SAVOIR_RENFORT_ID]: { nom: 'x', eur: 1, appels: [] } }, mois: { '2026-11': 1 } };
    const b = banc({ pages: [], modele: () => '{"faits":[]}', registre: plein });
    const r = (await tour(b, QUESTION))!;
    expect(r.texte).toContain('le plafond du mois pour le savoir est atteint');
    expect(b.cartes).toEqual([]);
    expect(b.appelsClaude).toEqual([]);
    // Le mois suivant, le compteur repart.
    b.horloge.t = Date.UTC(2026, 11, 2);
    await tour(b, QUESTION);
    expect(b.appelsClaude).toHaveLength(1);
  });

  it('rien depuis l’enceinte : ni carte, ni appel', async () => {
    const b = banc({ pages: [], modele: () => '{"faits":[]}' });
    const r = (await tour(b, QUESTION, {}, 'enceinte'))!;
    expect(b.cartes).toEqual([]);
    expect(b.appelsClaude).toEqual([]);
    expect(r.texte).toContain('sur le PC ou le téléphone');
    // « Demande à Claude » dit à l'enceinte : refusé avec sa phrase.
    const d = (await tour(b, 'Demande à Claude', r.etat, 'enceinte'))!;
    expect(d.texte).toBe(SAVOIR_DEPUIS_ENCEINTE);
    expect(b.appelsClaude).toEqual([]);
  });

  it('« Demande à Claude » après une réponse : proposé, avec les extraits lus', async () => {
    const b = banc({ modele: fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.') });
    const r = (await tour(b, QUESTION))!;
    expect(b.cartes).toEqual([]);
    const d = (await tour(b, 'Demande à Claude', r.etat))!;
    expect(b.cartes[0]).toContain('Pourquoi : tu me l’as demandé.');
    expect(b.appelsClaude[0]!.prompt).toContain('Fusible F23 : 15 A, climatisation et ventilation.');
    expect(d.savoir?.ia).toBe(true);
    // Sans question avant : rien à demander.
    expect((await tour(banc(), 'Demande à Claude'))!.texte).toContain('Pose-moi d’abord ta question');
  });

  it('désaccord sur un sujet dangereux : la réponse de Jarvis d’abord, puis Claude (Sonnet) sur carte', async () => {
    const pages: FaussePage[] = [
      { url: 'https://specialise-un.test/freins', niveau: 'specialise', texte: 'Freins de l’Exemple Auto Modèle 5 (page inventée)\nCouple de serrage des vis d’étrier de frein : 30 N·m.' },
      { url: 'https://forum-un.test/freins', niveau: 'forum', texte: 'Forum inventé, Exemple Auto Modèle 5\nMoi je serre les vis d’étrier de frein au couple de 50 N·m.' },
    ];
    const b = banc({ pages });
    const r = (await tour(b, 'Quel couple de serrage pour l’étrier de frein de ma voiture ?'))!;
    expect(r.texte).toMatch(/^Attention/);
    expect(r.texte).toContain('30 N·m d’après specialise-un.test');
    expect(r.texte).toContain('50 N·m d’après forum-un.test');
    expect(b.cartes[0]).toContain('sujet dangereux');
    expect(b.cartes[0]).toContain('Claude Sonnet');
    expect(r.texte).toContain('Claude (Claude Sonnet');
    // L'entrée du carnet reste celle de Jarvis (sources lues), pas celle de Claude.
    expect(b.carnet().entrees).toHaveLength(1);
    expect(b.carnet().entrees[0]!.niveau).toBe('specialise');
    expect(r.savoir).toMatchObject({ entreeId: 'id-1', ia: true });
    // Le bloc des sources reste en dernier.
    expect(r.texte.indexOf('Claude (Claude Sonnet')).toBeLessThan(r.texte.indexOf('Sources ('));
  });

  it('un registre des dépenses illisible bloque l’appel', async () => {
    const b = banc({ pages: [], modele: () => '{"faits":[]}' });
    b.deps.renfort!.registre.lire = async () => parseRenfortLedger('pas du json');
    const r = (await tour(b, QUESTION))!;
    expect(r.texte).toContain('registre des dépenses est illisible');
    expect(b.appelsClaude).toEqual([]);
  });

  it('le compteur : « Claude a été appelé N fois sur M questions »', async () => {
    const b = banc({ pages: [], modele: () => '{"faits":[]}' });
    await tour(b, QUESTION);
    let stats = b.stats();
    for (let i = 0; i < 9; i += 1) stats = noterQuestion(stats, T0);
    const c = compteurSavoir(b.registre(), stats, capsSavoir(), T0);
    expect(c).toMatchObject({ appels: 1, questions: 10, plafondEur: 1 });
    expect(c.texte).toMatch(/^Ce mois-ci, Claude a été appelé 1 fois sur 10 questions \(.+ sur 1,00 €\)\.$/);
  });

  it('la carte sans appel : états « sans clé » et « plafond »', () => {
    const colis = colisSavoir({ question: QUESTION })!;
    const base = { raison: 'rien-trouve' as const, modele: modeleSavoir('rien-trouve'), colis, ledger: emptyRenfortLedger(), caps: capsSavoir(), now: T0 };
    expect(carteRenfortSavoir({ ...base, cle: false }).etat).toBe('sans-cle');
    expect(carteRenfortSavoir({ ...base, cle: true }).etat).toBe('propose');
    expect(carteRenfortSavoir({ ...base, cle: true, caps: capsSavoir({ claudeCapPerMonthEur: 0 }) }).etat).toBe('plafond');
    expect(carteRenfortSavoir({ ...base, cle: true, colis: null }).etat).toBe('refuse-identifiant');
  });

  it('une réponse de Claude est exclue de l’apprentissage, avec sa question', () => {
    const messages = [
      { role: 'user', content: 'Bonjour' },
      { role: 'assistant', content: 'Bonjour.' },
      { role: 'user', content: QUESTION },
      { role: 'assistant', content: 'Claude répond : …', savoir: { ia: true } },
      { role: 'user', content: 'Merci' },
      { role: 'assistant', content: 'De rien.', savoir: { confiance: 'sur' as const } },
    ];
    expect(sansReponsesDeClaude(messages).map((m) => m.content)).toEqual(['Bonjour', 'Bonjour.', 'Merci', 'De rien.']);
  });
});

describe('« non, pas ça » juste après une réponse : on reste sur le sujet', () => {
  it('reconnaît un refus de la réponse, et pas une phrase quelconque', () => {
    expect(correctionSavoir('je veux pa le capteur mais la piece')).toEqual({ exclure: ['capteur'], vouloir: null });
    expect(correctionSavoir('Non, c’est pas ça.')).toEqual({ exclure: [], vouloir: null });
    expect(correctionSavoir('tu te trompes')).toEqual({ exclure: [], vouloir: null });
    expect(correctionSavoir('plutôt le thermostat')).toEqual({ exclure: [], vouloir: 'thermostat' });
    expect(correctionSavoir('non pas le capteur mais le joint de culasse')).toEqual({ exclure: ['capteur'], vouloir: 'joint de culasse' });
    expect(correctionSavoir('l’arbre, pas le capteur')).toEqual({ exclure: ['capteur'], vouloir: 'arbre' });
    expect(correctionSavoir('c’est pas le capteur que je veux')).toEqual({ exclure: ['capteur'], vouloir: null });
    expect(correctionSavoir('Je parlais de la courroie de distribution')).toEqual({ exclure: [], vouloir: 'courroie de distribution' });
    for (const phrase of ['non merci', 'Non, mets de la musique', 'pas de souci merci', 'Non, pas besoin', 'mais pourquoi ?', 'mais non', 'ok merci', 'Mets de la musique, pas la radio', 'Quelle heure est-il ?', 'je ne sais pas']) {
      expect(correctionSavoir(phrase), phrase).toBeNull();
    }
  });

  it('la question reprise garde son sujet, ou prend ce qui est voulu à la place', () => {
    expect(questionCorrigee('Quelle référence de pompe pour ma voiture ?', null)).toBe('Quelle référence de pompe pour ma voiture ?');
    expect(questionCorrigee('Quelle référence de pompe pour ma voiture ?', 'thermostat')).toBe('Quelle référence de thermostat pour ma voiture ?');
    expect(questionCorrigee(QUESTION, 'chauffage')).toBe('Quel fusible pour la clim de ma voiture chauffage ?');
  });

  it('une page est écartée par son titre ou son adresse, jamais à cause d’un mot de la question', () => {
    expect(motsRefuses(['capteur'], ['référence', 'arbre', 'cames'])).toEqual(['capteur']);
    expect(motsRefuses(['fusibles'], ['fusible', 'climatisation'])).toEqual([]);
    expect(pageRefusee('Capteur d’arbre à cames (page inventée)', 'https://pieces.test/a', ['capteur'])).toBe(true);
    expect(pageRefusee('Arbre à cames (page inventée)', 'https://pieces.test/capteurs/12', ['capteur'])).toBe(true);
    expect(pageRefusee('Arbre à cames (page inventée)', 'https://pieces.test/arbre', ['capteur'])).toBe(false);
    expect(pageRefusee('Capteur', 'https://pieces.test/a', [])).toBe(false);
  });

  it('« pas la boîte… » : même question, même voiture, la page refusée n’est plus lue, l’ancienne réponse est marquée fausse', async () => {
    const b = banc({ modele: fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.') });
    const r1 = (await tour(b, QUESTION))!;
    const requete = b.web.requetes[0];
    const luesAvant = b.web.lues.length;
    const r2 = (await tour(b, 'non je veux pas la boîte', r1.etat))!;
    expect(r2).not.toBeNull();
    expect(r2.texte.startsWith('D’accord, sans boite. ')).toBe(true);
    // La même recherche repart (même question, même voiture de la fiche) : le carnet ne ressert pas la réponse refusée.
    expect(b.web.requetes.slice(luesAvant ? b.web.requetes.indexOf(requete!) + 1 : 0)).toContain(requete);
    expect(b.carnet().entrees.find((e) => e.id === 'id-1')?.retour).toBe('faux');
    expect(r2.recherche?.journal.ecartes).toContainEqual({ url: P.specialiseUn.url, raison: ECART_REFUSE });
    expect(r2.recherche?.faits.some((f) => f.source.url === P.specialiseUn.url)).toBe(false);
  });

  it('un refus sec garde le sujet : la phrase suivante dit quoi, et la recherche repart avec', async () => {
    const b = banc({ modele: fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.') });
    const r1 = (await tour(b, QUESTION))!;
    const n = b.web.requetes.length;
    const r2 = (await tour(b, 'Non, c’est pas ça.', r1.etat))!;
    expect(r2.texte).toBe(SAVOIR_PAS_CA);
    expect(b.web.requetes).toHaveLength(n);
    const r3 = (await tour(b, 'plutôt le chauffage', r2.etat))!;
    expect(r3.texte.startsWith('D’accord, chauffage. ')).toBe(true);
    expect(b.web.requetes[n]).toContain('chauffage');
    expect(b.web.requetes[n]).toContain('Exemple Auto Modèle 5 2016');
  });

  it('pas une suite : « non merci », une autre demande, ou plus de dix minutes après', async () => {
    const b = banc({ modele: fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.') });
    const r1 = (await tour(b, QUESTION))!;
    expect(await tour(b, 'non merci', r1.etat)).toBeNull();
    expect(await tour(b, 'Non, mets de la musique', r1.etat)).toBeNull();
    expect(b.carnet().entrees[0]?.retour).toBeNull();
    b.horloge.t += 11 * 60 * 1000;
    expect(await tour(b, 'je veux pas la boîte', r1.etat)).toBeNull();
    // Sans réponse de savoir avant : rien non plus.
    expect(await tour(b, 'je veux pas le capteur mais la pièce')).toBeNull();
  });
});
