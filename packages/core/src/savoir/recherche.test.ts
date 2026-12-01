/**
 * Essais de la recherche vérifiée, de la lecture et de la réponse, sans réseau et sans vrai modèle.
 * **Pages, valeurs et questions inventées pour les essais** (`fauxWeb.testkit.ts`).
 */
import { describe, expect, it } from 'vitest';
import { fauxModele, fauxWeb, PAGES_FUSIBLE, type FaussePage } from './fauxWeb.testkit.js';
import { lireParRegle, lireReponseLecture, passagesSavoir, verifierProposition, VALEUR_ABSENTE } from './lecture.js';
import type { ElementMonde } from './monde.js';
import { analyserQuestion } from './questions.js';
import { chercherSavoir, ECART_HORS_SUJET, ECART_PAS_LE_MODELE, ECART_PDF_SANS_TEXTE, PHRASE_PAS_DE_PAGE, PHRASE_PAS_LU, PHRASE_RIEN } from './recherche.js';
import { blocSources, composerReponse, gabaritReponse, lireExplication, lireRedaction, phraseEchec, PHRASE_PAS_D_EXPLICATION, verifierRedaction } from './reponse.js';
import { EXTRAIT_INTROUVABLE } from './verification.js';
import { stripSourcesFooter } from '../agent/citations.js';

const QUESTION = 'Quel fusible pour la clim de ma voiture ?';
const VOITURE: ElementMonde = { rubrique: 'vehicules', id: 'modele-5', nom: 'Modèle 5', contexte: 'Exemple Auto Modèle 5 2016' };
const P = PAGES_FUSIBLE;

/** Ce qu'un modèle soigneux proposerait pour chaque page (extraits recopiés des pages inventées). */
const LECTURES: Record<string, object[]> = {
  [P.specialiseUn.url]: [{ reponse: 'Le fusible de la climatisation est le F23, de 15 A.', valeur: 15, unite: 'A', extrait: 'Fusible F23 : 15 A, climatisation et ventilation.' }],
  [P.specialiseDeux.url]: [{ reponse: 'C’est le fusible 23, de 15 ampères.', valeur: '15', unite: 'ampères', extrait: 'Le fusible de la climatisation est le fusible 23, de 15 ampères.' }],
  [P.forum.url]: [{ reponse: 'Un fusible de 20 A.', valeur: 20, unite: 'A', extrait: 'Chez moi le fusible de la climatisation est un 20 A.' }],
  [P.officiel.url]: [{ reponse: 'Fusible F23 de 15 A.', valeur: 15, unite: 'A', extrait: 'F23 15 A Climatisation, fusible de l’habitacle' }],
};

async function chercher(pages: readonly FaussePage[], modele?: (s: string, d: string) => string, element: ElementMonde | null = VOITURE) {
  const web = fauxWeb({ pages, ...(modele ? { modele } : {}) });
  const r = await chercherSavoir({ question: QUESTION, element }, web);
  return { web, r, trouve: r.produit! };
}

describe('lecture : le modèle propose, Jarvis vérifie', () => {
  const source = { url: P.specialiseUn.url, titre: 'Page inventée', niveau: 'specialise' as const };
  const page = P.specialiseUn.texte;

  it('garde une proposition dont l’extrait est dans la page et la valeur dans l’extrait', () => {
    const r = verifierProposition(page, { reponse: 'F23, 15 A.', valeur: 15, unite: 'A', extrait: 'Fusible F23 : 15 A, climatisation et ventilation.' }, source);
    expect('fait' in r && r.fait.valeur?.cle).toBe('courant:15');
  });

  it('extrait absent de la page → jeté', () => {
    const r = verifierProposition(page, { reponse: 'x', valeur: 15, unite: 'A', extrait: 'Le fusible de la clim fait 15 A sur ce modèle.' }, source);
    expect(r).toEqual({ rejet: EXTRAIT_INTROUVABLE });
  });

  it('valeur absente de l’extrait → jetée', () => {
    const r = verifierProposition(page, { reponse: 'x', valeur: 20, unite: 'A', extrait: 'Fusible F23 : 15 A, climatisation et ventilation.' }, source);
    expect(r).toEqual({ rejet: VALEUR_ABSENTE });
  });

  it('sans valeur annoncée, une réponse qui glisse un nombre absent de l’extrait est jetée', () => {
    const r = verifierProposition(page, { reponse: 'Il fait 30 A.', extrait: 'La boîte à fusibles de l’habitacle est sous le volant.' }, source);
    expect(r).toEqual({ rejet: VALEUR_ABSENTE });
  });

  it('une phrase qui porte un autre nombre que l’extrait est remplacée par la valeur seule', () => {
    const r = verifierProposition(page, { reponse: 'C’est un 15 A, ou un 25 A selon l’année.', valeur: 15, unite: 'A', extrait: 'Fusible F23 : 15 A, climatisation et ventilation.' }, source);
    expect('fait' in r && r.fait.reponse).toBe('15 A');
  });

  it('lit une réponse de modèle tolérante, et rien d’une réponse vide', () => {
    expect(lireReponseLecture('```json\n{"faits":[{"reponse":"a","valeur":15,"unite":"A","extrait":"b c d"}]}\n```')).toHaveLength(1);
    expect(lireReponseLecture('{"answer":"a","excerpt":"b c d","extrait":"b c d"}')).toHaveLength(1);
    expect(lireReponseLecture('')).toEqual([]);
    expect(lireReponseLecture('Je ne sais pas.')).toEqual([]);
  });

  it('ne garde que les passages qui parlent de la question', () => {
    const passages = passagesSavoir(`${page}\nUne ligne sur les pneus.\nUne ligne sur la peinture.\nEncore autre chose.\nEt la fin.`, analyserQuestion(QUESTION));
    expect(passages).toContain('F23');
    // Les deux lignes qui suivent une ligne utile sont gardées (le contexte), pas les suivantes.
    expect(passages).not.toContain('Et la fin');
  });

  it('sans modèle : une ligne qui porte les mots de la question et une seule valeur attendue', () => {
    const faits = lireParRegle(page, analyserQuestion(QUESTION), source);
    expect(faits.map((f) => f.valeur?.cle).sort()).toEqual(['courant:15', 'repere:F23']);
    expect(faits.every((f) => f.parRegle)).toBe(true);
  });

  it('sans modèle : deux lignes qui se contredisent → la règle ne choisit pas', () => {
    const tableau = 'Fusible climatisation essence : 15 A\nFusible climatisation diesel : 20 A';
    expect(lireParRegle(tableau, analyserQuestion(QUESTION), source)).toEqual([]);
  });
});

describe('chercherSavoir', () => {
  it('ajoute le véhicule de la fiche à la requête', async () => {
    const { web } = await chercher([P.specialiseUn], fauxModele(LECTURES));
    expect(web.requetes[0]).toBe('Exemple Auto Modèle 5 2016 fusible climatisation boîte à fusibles');
    expect(web.requetes.every((q) => q.startsWith('Exemple Auto Modèle 5 2016'))).toBe(true);
  });

  it('deux sites spécialisés d’accord sur « 15 A » → sûr', async () => {
    const { r, trouve } = await chercher([P.specialiseUn, P.specialiseDeux], fauxModele(LECTURES));
    expect(r.ok).toBe(true);
    expect(trouve.issue).toBe('trouve');
    expect(trouve.evaluation.confiance).toBe('sur');
    expect(trouve.evaluation.retenu?.valeur?.affichage).toBe('15 A');
    expect(trouve.evaluation.complements.map((g) => g.valeur.affichage)).toContain('F23');
    expect(r.sources).toHaveLength(2);
  });

  it('un seul forum → pas sûr', async () => {
    const { trouve, r } = await chercher([P.forum], fauxModele(LECTURES));
    expect(trouve.evaluation.confiance).toBe('pas-sur');
    expect(trouve.evaluation.retenu?.valeur?.affichage).toBe('20 A');
    expect(r.incertitudes).toHaveLength(1);
  });

  it('un officiel (PDF) contre un forum en désaccord : celle de l’officiel retenue, les deux dites', async () => {
    const { trouve, web } = await chercher([P.forum, P.officiel], fauxModele(LECTURES));
    // Le meilleur niveau est lu d'abord, même s'il arrive après dans les résultats.
    expect(web.lues[0]).toBe(P.officiel.url);
    expect(trouve.evaluation.retenu?.valeur?.affichage).toBe('15 A');
    expect(trouve.evaluation.retenu?.source.niveau).toBe('officiel');
    expect(trouve.evaluation.confiance).toBe('sur');
    expect(trouve.evaluation.desaccord?.autres.map((g) => g.valeur.affichage)).toEqual(['20 A']);
    const texte = composerReponse(trouve, 'Le fusible de la climatisation est le F23, de 15 A.', { quand: new Date('2026-11-29T10:00:00Z'), timeZone: 'UTC' });
    expect(texte).toContain('15 A d’après officiel.test');
    expect(texte).toContain('20 A d’après forum-un.test');
    expect(texte).toContain('meilleure source');
  });

  it('un modèle qui invente (extrait absent, valeur absente) : tout est jeté', async () => {
    const menteur = fauxModele({
      [P.specialiseUn.url]: [
        { reponse: 'C’est un 30 A.', valeur: 30, unite: 'A', extrait: 'Le fusible de la climatisation est un 30 A.' },
        { reponse: 'C’est un 40 A.', valeur: 40, unite: 'A', extrait: 'Fusible F23 : 15 A, climatisation et ventilation.' },
      ],
    });
    const { trouve } = await chercher([P.specialiseUn], menteur);
    // Les règles ont quand même lu la page : 15 A et F23, jamais 30 ni 40.
    expect(trouve.faits.map((f) => f.valeur?.affichage).sort()).toEqual(['15 A', 'F23']);
  });

  it('faux modèle muet, page sans valeur simple → « je n’ai pas pu lire les pages », jamais inventé', async () => {
    const prose: FaussePage = {
      url: 'https://specialise-un.test/exemple-auto/climatisation',
      niveau: 'specialise',
      texte: 'Exemple Auto Modèle 5 : la climatisation (page inventée)\nLe fusible de la climatisation se trouve dans la boîte de l’habitacle, voir le schéma du couvercle.',
    };
    const { r, trouve } = await chercher([prose]);
    expect(r.ok).toBe(false);
    expect(trouve.issue).toBe('pas-lu');
    expect(r.raison).toBe(PHRASE_PAS_LU);
    expect(trouve.faits).toEqual([]);
    expect(phraseEchec(trouve)).toBe(PHRASE_PAS_LU);
  });

  it('faux modèle muet, valeurs simples : le travail se fait sans modèle', async () => {
    const { r, trouve } = await chercher([P.specialiseUn, P.officiel]);
    expect(r.ok).toBe(true);
    expect(trouve.evaluation.retenu?.valeur?.affichage).toBe('15 A');
    expect(trouve.faits.every((f) => f.parRegle)).toBe(true);
    expect(trouve.evaluation.confiance).toBe('sur');
  });

  it('le modèle répond mais rien ne tient → « rien trouvé de sûr »', async () => {
    const prose: FaussePage = { url: 'https://site-un.test/clim', niveau: 'site', texte: 'Exemple Auto Modèle 5 (page inventée)\nLa climatisation a un fusible, voir la notice.' };
    const { r, trouve } = await chercher([prose], () => '{"faits":[]}');
    expect(trouve.issue).toBe('rien');
    expect(r.raison).toBe(PHRASE_RIEN);
  });

  it('aucune page lisible → dit tel quel', async () => {
    const web = fauxWeb({ pages: [], rechercheVide: true });
    const r = await chercherSavoir({ question: QUESTION, element: VOITURE }, web);
    expect(r.produit?.issue).toBe('pas-de-page');
    expect(r.raison).toBe(PHRASE_PAS_DE_PAGE);
    expect(web.requetes.length).toBeLessThanOrEqual(4);
  });

  it('une page hors sujet n’est pas lue par le modèle', async () => {
    const { web, trouve } = await chercher([P.horsSujet, P.specialiseUn], fauxModele(LECTURES));
    expect(web.demandes.some((d) => d.includes(P.horsSujet.url))).toBe(false);
    expect(trouve.pages).toEqual([P.specialiseUn.url]);
  });

  it('lit 5 pages au plus, 2 par site au plus', async () => {
    const pages: FaussePage[] = Array.from({ length: 9 }, (_, i) => ({
      url: `https://site-${i % 3}.test/page-${i}`,
      niveau: 'site',
      texte: `Exemple Auto Modèle 5 (page inventée ${i})\nLe fusible de la climatisation dépend de la version.`,
    }));
    const { trouve } = await chercher(pages, () => '{"faits":[]}');
    expect(trouve.pages.length).toBeLessThanOrEqual(5);
    for (const site of ['site-0.test', 'site-1.test', 'site-2.test']) expect(trouve.pages.filter((u) => u.includes(site)).length).toBeLessThanOrEqual(2);
  });

  it('le document de l’utilisateur est lu avant Internet, et suffit', async () => {
    const web = fauxWeb({
      pages: [P.forum],
      modele: fauxModele(LECTURES),
      documents: { 'modele-5': [{ nom: 'Manuel inventé.pdf', texte: 'Manuel inventé de l’Exemple Auto Modèle 5\nFusible de la climatisation : F23, 15 A.' }] },
    });
    const r = await chercherSavoir({ question: QUESTION, element: VOITURE }, web);
    expect(r.produit?.evaluation.retenu?.source.niveau).toBe('document');
    expect(r.produit?.evaluation.confiance).toBe('sur');
    expect(web.requetes).toEqual([]);
    expect(web.lues).toEqual([]);
  });

  it('sujet dangereux : avertissement présent, jamais sûr sans officiel ni document', async () => {
    const pagesFrein: FaussePage[] = [
      { url: 'https://specialise-un.test/freins', niveau: 'specialise', texte: 'Freins de l’Exemple Auto Modèle 5 (page inventée)\nCouple de serrage des vis d’étrier de frein : 30 N·m.' },
      { url: 'https://specialise-deux.test/freins', niveau: 'specialise', texte: 'Exemple Auto Modèle 5 (page inventée)\nLe couple de serrage de l’étrier de frein est de 30 N·m.' },
    ];
    const web = fauxWeb({ pages: pagesFrein });
    const r = await chercherSavoir({ question: 'Quel couple de serrage pour l’étrier de frein ?', element: VOITURE }, web);
    const trouve = r.produit!;
    expect(trouve.dangereux?.sujet).toBe('freins');
    expect(trouve.evaluation.retenu?.valeur?.affichage).toBe('30 N·m');
    expect(trouve.evaluation.confiance).toBe('probable');
    expect(r.avertissements[0]).toMatch(/^Attention/);
    expect(composerReponse(trouve, gabaritReponse(trouve))).toMatch(/^Attention/);
    expect(composerReponse(trouve, gabaritReponse(trouve), { oral: true })).toMatch(/^Attention/);
  });
});

describe('réponse', () => {
  it('garde la rédaction du modèle si la valeur retenue y est, sinon le gabarit fixe', async () => {
    const { trouve } = await chercher([P.specialiseUn, P.specialiseDeux], fauxModele(LECTURES));
    expect(lireRedaction('{"reponse":"C’est le fusible F23, de 15 A, dans l’habitacle."}', trouve)).toEqual({ texte: 'C’est le fusible F23, de 15 A, dans l’habitacle.', parGabarit: false });
    // La valeur n'y est pas.
    expect(lireRedaction('{"reponse":"C’est un fusible dans l’habitacle."}', trouve).parGabarit).toBe(true);
    // Une valeur étrangère aux faits s'y est glissée.
    expect(verifierRedaction('C’est un 15 A, ou un 25 A sur les diesels.', trouve)).toContain('étrangère');
    // Modèle muet.
    const secours = lireRedaction('', trouve);
    expect(secours.parGabarit).toBe(true);
    expect(secours.texte).toContain('15 A');
    expect(secours.texte).toContain('F23');
  });

  it('à l’écrit : réponse, confiance, source principale, puis les sources (retirées de la voix)', async () => {
    const { trouve } = await chercher([P.specialiseUn, P.specialiseDeux], fauxModele(LECTURES));
    const texte = composerReponse(trouve, 'C’est le fusible F23, de 15 A.', { quand: new Date('2026-11-29T10:00:00Z'), timeZone: 'UTC' });
    expect(texte).toMatch(/^C’est le fusible F23, de 15 A\.\n\n\*\*Sûr\*\* : deux sites spécialisés disent la même chose\. Source principale : /);
    expect(texte).toContain('\n\nSources (recherche web du dimanche 29 novembre 2026');
    expect(texte).toContain(P.specialiseUn.url);
    expect(stripSourcesFooter(texte)).not.toContain('https://');
    expect(stripSourcesFooter(texte)).toContain('**Sûr**');
  });

  it('à l’oral : deux phrases de réponse au plus, pas de sources', async () => {
    const { trouve } = await chercher([P.specialiseUn, P.specialiseDeux], fauxModele(LECTURES));
    const dit = composerReponse(trouve, 'C’est le fusible F23. Il fait 15 A. Il est sous le volant. Pense à couper le contact.', { oral: true });
    expect(dit).toBe('C’est le fusible F23. Il fait 15 A. Sûr, d’après specialise-un.test.');
    expect(dit).not.toContain('Sources');
  });

  it('le bloc des sources nomme le document de l’utilisateur sans adresse', () => {
    const bloc = blocSources([{ reponse: 'x', extrait: 'y', source: { url: 'document:Manuel inventé.pdf', titre: 'Manuel inventé.pdf', niveau: 'document' } }], new Date('2026-11-29T10:00:00Z'), 'UTC');
    expect(bloc).toContain('- [1] Manuel inventé.pdf — ton document');
    expect(bloc).not.toContain('document:Manuel');
  });

  it('« Pourquoi ? » : l’explication du modèle si elle reste dans les extraits, sinon la phrase fixe', () => {
    const dernier = { question: QUESTION, reponse: 'C’est le F23, de 15 A.', extraits: ['Fusible F23 : 15 A, climatisation et ventilation.'] };
    const bonne = 'Un fusible, c’est comme un disjoncteur à usage unique : au-delà de 15 A, il fond et coupe le courant.';
    expect(lireExplication(JSON.stringify({ explication: bonne }), dernier)).toBe(bonne);
    expect(lireExplication(JSON.stringify({ explication: 'Parce que le moteur de la climatisation tire 40 A au démarrage.' }), dernier)).toContain(PHRASE_PAS_D_EXPLICATION);
    expect(lireExplication('', dernier)).toContain('« Fusible F23 : 15 A');
  });
});

describe('le journal de la recherche : ce qui a été écarté, et pourquoi', () => {
  it('note les requêtes, les pages écartées avec leur raison, et les propositions jetées', async () => {
    const pdfImages: FaussePage = { url: 'https://site-deux.test/notice-scannee.pdf', niveau: 'site', pdf: true, texte: '' };
    const autreModele: FaussePage = {
      url: 'https://site-trois.test/fusibles-autre',
      niveau: 'site',
      texte: ['Fusibles d’une autre voiture (page inventée)', 'Le fusible de la climatisation est un 30 A.'].join('\n'),
    };
    const mur = 'https://site-quatre.test/mur';
    const pages: FaussePage[] = [P.horsSujet, pdfImages, autreModele, { url: mur, niveau: 'site', texte: 'x' }, P.specialiseUn, P.forum];
    const web = fauxWeb({
      pages,
      modele: fauxModele({
        [P.specialiseUn.url]: LECTURES[P.specialiseUn.url]!,
        // Une phrase que la page ne porte pas : jetée, et notée.
        [P.forum.url]: [{ reponse: 'Un 25 A.', valeur: 25, unite: 'A', extrait: 'Le fusible de la climatisation fait 25 A sur ce modèle.' }],
      }),
    });
    const lire = web.lire;
    web.lire = async (url, signal, dire) => {
      if (url === mur) {
        dire?.('mur anti-robot');
        return null;
      }
      return lire(url, signal);
    };
    const r = await chercherSavoir({ question: QUESTION, element: VOITURE }, web);
    const journal = r.produit!.journal!;
    expect(journal.requetes.length).toBeGreaterThan(0);
    expect(journal.requetes[0]).toMatchObject({ resultats: pages.length });
    const raison = (url: string) => journal.ecartes.find((e) => e.url === url)?.raison;
    expect(raison(P.horsSujet.url)).toBe(ECART_HORS_SUJET);
    expect(raison(pdfImages.url)).toBe(ECART_PDF_SANS_TEXTE);
    expect(raison(autreModele.url)).toBe(ECART_PAS_LE_MODELE);
    expect(raison(mur)).toBe('mur anti-robot');
    const lue = journal.lectures.find((l) => l.url === P.specialiseUn.url)!;
    expect(lue).toMatchObject({ niveau: 'specialise', modele: 'ok', proposes: 1, gardes: 1, rejets: [] });
    const forum = journal.lectures.find((l) => l.url === P.forum.url)!;
    expect(forum).toMatchObject({ proposes: 1, gardes: 0, rejets: [EXTRAIT_INTROUVABLE] });
    // Le journal ne change rien à la réponse.
    expect(r.produit!.evaluation.retenu?.valeur?.cle).toBe('courant:15');
  });

  it('un moteur de recherche en panne et un modèle muet sont notés', async () => {
    const web = fauxWeb({ pages: [P.specialiseDeux] });
    let n = 0;
    const chercherFaux = web.chercher;
    web.chercher = async (requete, signal) => {
      n += 1;
      if (n === 1) throw new Error('moteur bloqué');
      return chercherFaux(requete, signal);
    };
    const journal = (await chercherSavoir({ question: QUESTION, element: VOITURE }, web)).produit!.journal!;
    expect(journal.requetes[0]).toMatchObject({ resultats: 0, erreur: 'moteur bloqué' });
    expect(journal.lectures[0]).toMatchObject({ url: P.specialiseDeux.url, modele: 'muet', proposes: 0 });
  });
});
