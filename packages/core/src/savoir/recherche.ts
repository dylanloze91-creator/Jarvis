/**
 * `chercherSavoir` : la recherche vérifiée de « l'assistant qui sait »
 * (`docs/specs/assistant-qui-sait.md`, § 2.4).
 *
 * Étape appelable (cap « chef de projet », § 5) : une question et, s'il y en a un, l'élément de la
 * fiche « mon monde » en entrée ; un `ResultatEtape` honnête en sortie (faits retenus avec leurs
 * sources, confiance calculée par du code, désaccords, ce qui n'a pas été trouvé).
 *
 * Même chemin que la recherche des cotes de l'atelier (`chercherCotes`), généralisé : les
 * documents de l'utilisateur d'abord, puis plusieurs requêtes écrites par des règles, 3 à 5 pages
 * lues en commençant par les meilleures sources (PDF compris), le modèle local qui **propose** avec
 * la phrase exacte de la page, et Jarvis qui **vérifie** chaque proposition. Rien n'est deviné.
 *
 * Les appels réseau et le modèle sont donnés par l'appelant (`DepsSavoir`) : les mêmes fonctions
 * que celles de l'atelier (`rechercheCotesPC`) conviennent telles quelles.
 */
import { resultatEtape, type Avancement, type ResultatEtape } from '../atelier/etape.js';
import { aJuger, attendUneValeur, conformite } from './attendu.js';
import { consigneJugeSavoir, consigneLectureSavoir, demandeJugeSavoir, demandeLectureSavoir, lireJugeSavoir, REJET_DU_JUGE, lireParRegle, lireReponseLecture, pageDuDomaine, pageNommeLesReferences, pageUtile, passagesSavoir, verifierProposition } from './lecture.js';
import type { ElementMonde } from './monde.js';
import { sansAccents } from './verification.js';
import { analyserQuestion, requetesSavoir, sujetDangereux, type QuestionSavoir, type SujetDangereux } from './questions.js';
import { evaluerFaits, niveauSource, NOM_NIVEAU, rangNiveau, siteSavoir, type Evaluation, type FaitSavoir, type NiveauSource, type SourceSavoir } from './sources.js';

export interface PageSavoir {
  texte: string;
  liens?: { url: string; texte: string }[];
}

export interface DocumentSavoir {
  /** Nom du document, tel que l'utilisateur le voit. */
  nom: string;
  texte: string;
}

export interface DepsSavoir {
  /** Résultats d'une recherche : adresses, de la plus pertinente à la moins pertinente. */
  chercher(requete: string, signal?: AbortSignal): Promise<string[]>;
  /**
   * Texte lisible d'une page publique, ou `null` (refusée, illisible, mur anti-robot). `dire`, s'il
   * est donné, reçoit la raison d'un refus en quelques mots (pour le journal de la recherche).
   */
  lire(url: string, signal?: AbortSignal, dire?: (raison: string) => void): Promise<string | PageSavoir | null>;
  /** Un PDF : son texte. Même contrat que l'atelier (`lirePlan`) ; seul le genre `pdf` sert ici. */
  lirePlan?(url: string, signal?: AbortSignal): Promise<{ genre: 'dxf' | 'pdf'; texte: string } | null>;
  /** Le modèle local qui propose (consigne système, demande) : sa réponse brute. */
  modele(systeme: string, demande: string, signal?: AbortSignal): Promise<string>;
  /**
   * Documents de l'utilisateur rattachés à cet élément (§ 2.5), lus **avant** Internet : pour chacun,
   * les morceaux qui parlent de la question (`extraitsDuDocument`).
   */
  documents?(elementId: string | null, question: QuestionSavoir): Promise<DocumentSavoir[]>;
  /** Niveau d'une adresse. Défaut : `niveauSource` (les essais donnent le leur). */
  niveau?(url: string): NiveauSource;
  /**
   * Le juge : après les règles, une question oui/non au modèle local sur chaque phrase gardée (« cette
   * phrase répond-elle à la question ? »), seulement pour les questions de `aJuger`. Absent ou faux :
   * les règles seules.
   */
  juge?: boolean;
  /** Durée totale au plus (ms). Défaut : 2 minutes. */
  delaiMs?: number;
  maintenant?: () => number;
}

export type IssueSavoir =
  /** Au moins un fait vérifié. */
  | 'trouve'
  /** Des pages lues, le modèle a répondu, aucun fait ne tient. */
  | 'rien'
  /** Des pages lues, mais ni le modèle ni les règles n'ont pu en tirer quoi que ce soit. */
  | 'pas-lu'
  /** Aucune page n'a pu être lue. */
  | 'pas-de-page';

/** Une page lue : ce que les règles et le modèle en ont tiré. */
export interface LectureSavoir {
  url: string;
  niveau: NiveauSource;
  /** Faits lus par règle, sans modèle. */
  parRegle: number;
  /** Propositions du modèle, et celles qui ont tenu à la vérification. */
  proposes: number;
  gardes: number;
  /** Raisons des propositions jetées. */
  rejets: string[];
  /** Le modèle a-t-il répondu ? `muet` : rien de lisible ; `erreur` : pas de réponse (délai, Ollama). */
  modele: 'ok' | 'muet' | 'erreur' | 'sans-passage';
  /** Temps passé sur cette page (ms). */
  ms: number;
}

/**
 * Le journal d'une recherche : ce qui a été demandé aux moteurs, ce qui a été écarté et pourquoi,
 * ce qui a été lu. Il ne change rien à la réponse : il sert à dire honnêtement ce qui s'est passé.
 */
export interface JournalRecherche {
  requetes: { requete: string; resultats: number; erreur?: string }[];
  /** Pages et PDF écartés avant lecture, avec la raison. */
  ecartes: { url: string; raison: string }[];
  lectures: LectureSavoir[];
}

export const ECART_ILLISIBLE = 'page illisible';
export const ECART_PDF_NON_LU = 'PDF non téléchargé (refusé, trop gros ou trop lent)';
export const ECART_PDF_SANS_TEXTE = 'PDF sans texte lisible (fait d’images)';
export const ECART_HORS_SUJET = 'ne parle pas assez de la question';
export const ECART_PAS_LE_MODELE = 'ne nomme pas le modèle de la fiche';
export const ECART_SITE_DEJA_LU = 'déjà deux pages lues sur ce site';
export const ECART_HORS_DOMAINE = 'ne parle pas du domaine de la question';
export const ECART_PAS_LA_REFERENCE = 'ne nomme pas la référence de la question';
export const ECART_REFUSE = 'tu as dit que ce n’était pas ça';

export interface SavoirTrouve {
  question: string;
  analyse: QuestionSavoir;
  element: ElementMonde | null;
  faits: FaitSavoir[];
  evaluation: Evaluation;
  dangereux: SujetDangereux | null;
  /** Pages lues, dans l'ordre. */
  pages: string[];
  requetes: string[];
  issue: IssueSavoir;
  /** Ce qui s'est passé pendant la recherche (absent des résultats construits à la main). */
  journal?: JournalRecherche;
}

export const SAVOIR_PAGES_MAX = 5;
export const SAVOIR_PAGES_MIN = 3;
const PAR_SITE = 2;
const EST_PDF = /\.pdf(?:$|[?#])/i;

export const PHRASE_RIEN = 'Je n’ai rien trouvé de sûr là-dessus.';
export const PHRASE_PAS_LU = 'Je n’ai pas pu lire les pages : je préfère ne rien affirmer.';
export const PHRASE_PAS_DE_PAGE = 'Je n’ai rien pu lire sur Internet cette fois : les moteurs de recherche n’ont rien rendu, ou leurs pages ne se laissent pas lire.';

/**
 * Les mots de ce que l'utilisateur a refusé (« pas le capteur »), pour écarter une page. Un mot de la
 * question elle-même n'écarte rien (sinon plus aucune page ne passerait).
 */
export function motsRefuses(exclure: readonly string[], motsDeLaQuestion: readonly string[]): string[] {
  const racine = (m: string): string => sansAccents(m).replace(/(?:s|x)$/, '');
  const question = new Set(motsDeLaQuestion.map(racine));
  return [...new Set(exclure.flatMap((e) => sansAccents(e).split(/[^a-z0-9]+/)).map(racine).filter((m) => m.length >= 4 && !question.has(m)))];
}

/** La page (son titre ou son adresse) porte-t-elle sur ce qui a été refusé ? */
export function pageRefusee(titre: string, url: string, refuses: readonly string[]): boolean {
  if (!refuses.length) return false;
  const ou = sansAccents(`${titre} ${url}`).replace(/[^a-z0-9]+/g, ' ');
  return refuses.some((m) => new RegExp(`\\b${m}`).test(ou));
}

function titreDe(texte: string, url: string): string {
  const premiere = texte.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? '';
  return premiere && premiere.length <= 120 ? premiere : siteSavoir(url);
}

export async function chercherSavoir(
  entree: { question: string; element?: ElementMonde | null; /** Ce que l'utilisateur vient de refuser (« pas le capteur »). */ exclure?: readonly string[] },
  deps: DepsSavoir,
  avancement: (a: Avancement) => void = () => undefined,
  signal?: AbortSignal,
): Promise<ResultatEtape<SavoirTrouve>> {
  const element = entree.element ?? null;
  const maintenant = deps.maintenant ?? Date.now;
  const fin = maintenant() + (deps.delaiMs ?? 120_000);
  const niveauDe = deps.niveau ?? niveauSource;
  // Les mots de l'élément ne sont pas des mots de la question : ils reviennent par le contexte.
  const analyse = analyserQuestion(entree.question, element ? [element.nom, element.contexte] : []);
  const dangereux = sujetDangereux(entree.question);
  // Une question générale ne dépend pas du modèle de la fiche : ni dans la requête, ni pour trier les pages.
  const contexte = analyse.sorte?.generale ? '' : (element?.contexte ?? '');
  const requetes = requetesSavoir(analyse, contexte);
  const refuses = motsRefuses(entree.exclure ?? [], analyse.mots);
  const faits: FaitSavoir[] = [];
  const pages: string[] = [];
  const avertissements: string[] = [];
  let modeleARepondu = false;
  const journal: JournalRecherche = { requetes: [], ecartes: [], lectures: [] };
  // « Sûr » : une source sûre ET une valeur de la sorte attendue (sinon une marche en dessous).
  const sorte = analyse.sorte;
  const evaluer = (): Evaluation =>
    evaluerFaits(faits, { dangereux: Boolean(dangereux), ...(sorte ? { sorteAttendue: (v) => attendUneValeur(sorte) && conformite(v, sorte) === 'ok' } : {}) });

  const ajouter = (f: FaitSavoir): void => {
    const site = siteSavoir(f.source.url);
    const double = faits.findIndex((x) => siteSavoir(x.source.url) === site && (x.valeur?.cle ?? x.extrait) === (f.valeur?.cle ?? f.extrait));
    if (double < 0) faits.push(f);
    // Le fait lu par le modèle (avec sa phrase) remplace celui de la règle.
    else if (faits[double]!.parRegle && !f.parRegle) faits[double] = f;
  };

  /** Lit un texte (page, PDF, document) : les règles, puis le modèle qui propose, et la vérification. */
  const lireTexte = async (texte: string, source: SourceSavoir): Promise<void> => {
    const debut = maintenant();
    const lecture: LectureSavoir = { url: source.url, niveau: source.niveau, parRegle: 0, proposes: 0, gardes: 0, rejets: [], modele: 'sans-passage', ms: 0 };
    journal.lectures.push(lecture);
    const passages = passagesSavoir(texte, analyse);
    if (!passages) return;
    for (const f of lireParRegle(passages, analyse, source)) {
      lecture.parRegle += 1;
      ajouter(f);
    }
    let reponse = '';
    try {
      reponse = await deps.modele(consigneLectureSavoir(), demandeLectureSavoir(entree.question, contexte, source.url, passages), signal);
    } catch (error) {
      lecture.modele = 'erreur';
      lecture.ms = maintenant() - debut;
      avertissements.push(`Le modèle local n’a pas pu lire ${source.titre} : ${error instanceof Error ? error.message : String(error)}.`);
      return;
    }
    const lisible = /\{[\s\S]*\}/.test(reponse);
    if (lisible) modeleARepondu = true;
    lecture.modele = lisible ? 'ok' : 'muet';
    for (const p of lireReponseLecture(reponse)) {
      lecture.proposes += 1;
      const v = verifierProposition(passages, p, source, analyse);
      if (!('fait' in v)) {
        lecture.rejets.push(v.rejet);
        continue;
      }
      if (deps.juge && analyse.sorte && aJuger(analyse.sorte)) {
        // Seul un « non » clair jette ; un modèle muet ou en erreur ne fait rien perdre.
        const avis = await deps.modele(consigneJugeSavoir(), demandeJugeSavoir(entree.question, contexte, v.fait.extrait), signal).catch(() => '');
        if (lireJugeSavoir(avis) === false) {
          lecture.rejets.push(REJET_DU_JUGE);
          continue;
        }
      }
      lecture.gardes += 1;
      ajouter(v.fait);
    }
    lecture.ms = maintenant() - debut;
  };

  // 1. Les documents de l'utilisateur, avant Internet.
  if (deps.documents) {
    const documents = await deps.documents(element?.id ?? null, analyse).catch(() => [] as DocumentSavoir[]);
    for (const d of documents) {
      if (signal?.aborted || maintenant() >= fin) break;
      if (!pageUtile(d.texte, analyse)) continue;
      avancement({ etape: 'document', message: `Je lis ton document « ${d.nom} »…` });
      pages.push(`document:${d.nom}`);
      await lireTexte(d.texte, { url: `document:${d.nom}`, titre: d.nom, niveau: 'document' });
    }
  }
  const dansDocument = (): boolean => faits.some((f) => f.source.niveau === 'document');

  // 2. Internet : deux requêtes d'abord, pour lire les meilleures sources en premier.
  const candidats: string[] = [];
  const vues = new Set<string>();
  const parSite = new Map<string, number>();
  let r = 0;
  const lancer = async (): Promise<void> => {
    const requete = requetes[r]!;
    r += 1;
    avancement({ etape: 'recherche', message: `Je cherche « ${requete} »…`, part: Math.min(0.9, pages.length / SAVOIR_PAGES_MAX) });
    try {
      const trouvees = await deps.chercher(requete, signal);
      journal.requetes.push({ requete, resultats: trouvees.length });
      for (const url of trouvees.slice(0, refuses.length ? 10 : 6)) if (!vues.has(url) && !candidats.includes(url)) candidats.push(url);
    } catch (error) {
      journal.requetes.push({ requete, resultats: 0, erreur: error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200) });
      avertissements.push(`La recherche « ${requete} » n’a pas abouti.`);
    }
    // Les meilleurs niveaux d'abord ; à niveau égal, l'ordre du moteur de recherche.
    candidats.sort((a, b) => rangNiveau(niveauDe(a)) - rangNiveau(niveauDe(b)));
  };
  let pagesWeb = 0;
  const assez = (): boolean => {
    if (dansDocument()) return true;
    const e = evaluer();
    return pagesWeb >= SAVOIR_PAGES_MIN && e.confiance === 'sur';
  };
  if (!dansDocument()) {
    while (r < Math.min(2, requetes.length) && !signal?.aborted) await lancer();
    while (maintenant() < fin && pagesWeb < SAVOIR_PAGES_MAX && !assez() && !signal?.aborted) {
      if (candidats.length === 0) {
        if (r >= requetes.length) break;
        await lancer();
        continue;
      }
      const url = candidats.shift()!;
      const site = siteSavoir(url);
      if (vues.has(url)) continue;
      if ((parSite.get(site) ?? 0) >= PAR_SITE) {
        journal.ecartes.push({ url, raison: ECART_SITE_DEJA_LU });
        continue;
      }
      vues.add(url);
      let texte: string | null = null;
      let raison = ECART_ILLISIBLE;
      if (EST_PDF.test(url)) {
        const plan = deps.lirePlan ? await deps.lirePlan(url, signal).catch(() => null) : null;
        texte = plan?.genre === 'pdf' && plan.texte.replace(/\s+/g, '').length >= 40 ? plan.texte : null;
        raison = plan?.genre === 'pdf' ? ECART_PDF_SANS_TEXTE : ECART_PDF_NON_LU;
      } else {
        const lu = await deps
          .lire(url, signal, (r) => {
            raison = r;
          })
          .catch(() => null);
        texte = lu === null ? null : typeof lu === 'string' ? lu : lu.texte;
      }
      if (!texte) {
        journal.ecartes.push({ url, raison });
        continue;
      }
      if (pageRefusee(titreDe(texte, url), url, refuses)) {
        journal.ecartes.push({ url, raison: ECART_REFUSE });
        continue;
      }
      if (!pageUtile(texte, analyse, contexte)) {
        // Sans le modèle de la fiche, la page parlait-elle de la question ? C'est alors le modèle qui manque.
        journal.ecartes.push({ url, raison: contexte && pageUtile(texte, analyse) ? ECART_PAS_LE_MODELE : ECART_HORS_SUJET });
        continue;
      }
      if (!pageDuDomaine(texte, analyse.domaine)) {
        journal.ecartes.push({ url, raison: ECART_HORS_DOMAINE });
        continue;
      }
      if (!pageNommeLesReferences(texte, analyse)) {
        journal.ecartes.push({ url, raison: ECART_PAS_LA_REFERENCE });
        continue;
      }
      parSite.set(site, (parSite.get(site) ?? 0) + 1);
      pages.push(url);
      pagesWeb += 1;
      avancement({ etape: 'lecture', message: `Je lis ${site}…`, part: Math.min(0.9, pagesWeb / SAVOIR_PAGES_MAX) });
      await lireTexte(texte, { url, titre: titreDe(texte, url), niveau: niveauDe(url) });
    }
    if (maintenant() >= fin) avertissements.push('Recherche arrêtée au bout du temps prévu.');
  }

  const evaluation = evaluer();
  const issue: IssueSavoir = faits.length ? 'trouve' : pages.length === 0 ? 'pas-de-page' : modeleARepondu ? 'rien' : 'pas-lu';
  if (dangereux) avertissements.unshift(dangereux.avertissement);
  avancement({ etape: 'fin', message: issue === 'trouve' ? 'J’ai trouvé.' : 'Rien de sûr.', part: 1 });
  const sourcesDites = [...new Map(faits.map((f) => [f.source.url, f.source])).values()].map((s) => `${s.titre} (${NOM_NIVEAU[s.niveau]}) : ${s.url}`);
  return resultatEtape({
    ok: issue === 'trouve',
    ...(issue === 'trouve' ? {} : { raison: issue === 'rien' ? PHRASE_RIEN : issue === 'pas-lu' ? PHRASE_PAS_LU : PHRASE_PAS_DE_PAGE }),
    produit: { question: entree.question, analyse, element, faits, evaluation, dangereux, pages, requetes, issue, journal },
    sources: sourcesDites,
    incertitudes: issue === 'trouve' && evaluation.confiance !== 'sur' ? [evaluation.raison] : [],
    avertissements,
  });
}
