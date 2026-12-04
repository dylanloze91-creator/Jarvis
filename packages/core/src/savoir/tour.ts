/**
 * Un tour de « l'assistant qui sait » (`docs/specs/assistant-qui-sait.md`) : de la phrase à la
 * réponse, sans Electron. Le bureau donne le stockage, le réseau, le modèle et la carte de
 * confirmation ; les essais donnent des faux.
 *
 * Dans l'ordre :
 * 1. la réponse à une question que Jarvis vient de poser (valeur d'un calcul, « la Clio ou la Golf ? ») ;
 * 2. un calcul exact, sans modèle (§ 2.7) ;
 * 3. « Pourquoi ? », « Explique-moi » juste après une réponse ;
 * 4. « Demande à Claude » ;
 * 5. une question de savoir : l'élément de la fiche, le carnet, puis la recherche vérifiée, la
 *    réponse courte, le carnet mis à jour, et Claude proposé seulement dans ses trois cas.
 *
 * `null` : la phrase n'est pas pour le savoir, elle suit son chemin d'avant.
 */
import type { Avancement } from '../atelier/etape.js';
import type { ClaudeCaller, RenfortLedger } from '../developer/renfort/renfort.js';
import { calculSavoir, type CalculEnAttente } from './calculs.js';
import { ajouterAuCarnet, consulterCarnet, normaliserQuestion, type CarnetSavoir, type EntreeCarnet, marquerRetour } from './carnet.js';
import { choisirDansReponse, choisirElement, elementsDeLaFiche, type ElementMonde, type FicheMonde } from './monde.js';
import { analyserQuestion, correctionSavoir, demandeDePiece, estDemandeClaude, estDemandeExplication, estQuestionSavoir, mesuresDites, questionCorrigee, sujetDangereux } from './questions.js';
import { chercherSavoir, type DepsSavoir, type SavoirTrouve } from './recherche.js';
import {
  capsSavoir,
  carteRenfortSavoir,
  colisSavoir,
  demanderClaude,
  modeleSavoir,
  noterQuestion,
  raisonRenfortSavoir,
  SAVOIR_DEPUIS_ENCEINTE,
  SAVOIR_ECRIT_PAR_CLAUDE,
  type RaisonRenfortSavoir,
  type StatsSavoir,
} from './renfortSavoir.js';
import { ajouterAvantSources, composerReponse, consigneExplication, consigneRedaction, demandeExplication, demandeRedaction, lireExplication, lireRedaction, phraseEchec, separerSources } from './reponse.js';
import type { SavoirMessage } from './message.js';
import type { SourceSavoir } from './sources.js';

export type { SavoirMessage } from './message.js';

/** Ce que Jarvis garde d'un tour à l'autre, par discussion (en mémoire). */
export interface EtatSavoir {
  /** Jarvis vient de poser une question : la phrase suivante y répond peut-être. */
  attente?:
    | { kind: 'calcul'; enAttente: CalculEnAttente }
    | { kind: 'element'; question: string; choix: ElementMonde[] };
  /** La dernière réponse de savoir, pour « Pourquoi ? » et « Demande à Claude ». */
  dernier?: {
    question: string;
    reponse: string;
    extraits: string[];
    element: ElementMonde | null;
    /** Heure de la réponse (ms). */
    quand: number;
    trouve: boolean;
    /** L'entrée du carnet de cette réponse, pour la marquer fausse si l'utilisateur la refuse. */
    entreeId?: string;
  };
}

/** Une suite (« Pourquoi ? ») ne vaut que juste après : dix minutes. */
export const SAVOIR_SUITE_MS = 10 * 60 * 1000;

export interface EntreeTour {
  texte: string;
  place: 'fenetre' | 'telephone' | 'enceinte';
  /** Réponse dite (enceinte, ou voix dans la fenêtre) : deux phrases au plus. */
  oral: boolean;
  etat: EtatSavoir;
  signal?: AbortSignal;
}

export interface DepsTour {
  /** Internet, documents, modèle local : les mêmes fonctions que `chercherSavoir`. */
  recherche: DepsSavoir;
  fiche(): Promise<FicheMonde>;
  carnet: {
    lire(): Promise<CarnetSavoir>;
    ecrire(carnet: CarnetSavoir): Promise<void>;
  };
  /** Compteur des questions du mois. */
  stats?: {
    lire(): Promise<StatsSavoir>;
    ecrire(stats: StatsSavoir): Promise<void>;
  };
  /** Claude en renfort. Absent : jamais proposé. */
  renfort?: {
    /** La clé est-elle réglée ? (Jamais la clé elle-même.) */
    cle(): boolean;
    /** L'appel, avec la clé du coffre. `null` : pas de clé. */
    caller(): ClaudeCaller | null;
    registre: {
      lire(): Promise<RenfortLedger>;
      ecrire(ledger: RenfortLedger): Promise<void>;
    };
    reglage(): { claudeCapPerMonthEur?: number } | undefined;
    usdToEur?: number;
  };
  /** La carte de confirmation (jamais acceptée depuis une enceinte : l'appelant la refuse). */
  confirmer(details: string): Promise<boolean>;
  avancement?(a: Avancement): void;
  maintenant?: () => number;
  identifiant?: () => string;
  timeZone?: string;
}

export interface SortieTour {
  texte: string;
  savoir?: SavoirMessage;
  etat: EtatSavoir;
  /** La recherche de ce tour, s'il y en a eu une (pour le journal du bureau ; jamais montrée telle quelle). */
  recherche?: SavoirTrouve;
}

function idAuHasard(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Les assistants dont la réponse a été écrite par Claude, et la question qui la précède : jamais dans l'apprentissage. */
export function sansReponsesDeClaude<T extends { role: string; savoir?: SavoirMessage; yeux?: { parClaude?: boolean } }>(messages: readonly T[]): T[] {
  const retirer = new Set<number>();
  messages.forEach((m, i) => {
    // Renfort des yeux : la marque est sur la question (avec la photo) ; la réponse qui suit part avec.
    if (m.role === 'user' && m.yeux?.parClaude) {
      retirer.add(i);
      for (let j = i + 1; j < messages.length && messages[j]!.role !== 'user'; j += 1) retirer.add(j);
      return;
    }
    if (m.role !== 'assistant' || !m.savoir?.ia) return;
    retirer.add(i);
    for (let j = i - 1; j >= 0; j -= 1) {
      if (messages[j]!.role === 'user') {
        retirer.add(j);
        break;
      }
      if (messages[j]!.role === 'assistant') break;
    }
  });
  return messages.filter((_, i) => !retirer.has(i));
}

/**
 * Un tour. `actif` (réglage et édition) est contrôlé par l'appelant : ici, la phrase seule décide.
 */
export const SAVOIR_PAS_CA = 'D’accord, ce n’est pas ça. Dis-moi ce que tu cherches à la place, ou ce qui ne va pas : « pas le capteur », « plutôt la pompe ».';

/**
 * Un tour de savoir. Juste après une réponse, « non, pas ça », « je veux pas le capteur mais la
 * pièce », « plutôt le thermostat » restent sur le même sujet : la réponse refusée est marquée fausse
 * au carnet et la même recherche repart, sans les pages qui parlent de ce qui est refusé. Sans cela,
 * la phrase partait au tri du chef d'orchestre, et une autre équipe répétait la réponse refusée
 * (Jarvis Test, 3 décembre 2026).
 */
export async function tourSavoir(entree: EntreeTour, deps: DepsTour): Promise<SortieTour | null> {
  const maintenant = deps.maintenant ?? Date.now;
  const recent = !entree.etat.attente && entree.etat.dernier && maintenant() - entree.etat.dernier.quand <= SAVOIR_SUITE_MS ? entree.etat.dernier : undefined;
  const correction = recent ? correctionSavoir(entree.texte) : null;
  if (!recent || !correction) return tourInterne(entree, deps);
  if (recent.entreeId) {
    const id = recent.entreeId;
    await deps.carnet
      .lire()
      .then((c) => deps.carnet.ecrire(marquerRetour(c, id, 'faux')))
      .catch(() => undefined);
  }
  // Un refus sec : on reste sur le sujet, et la phrase suivante dira quoi.
  if (!correction.exclure.length && !correction.vouloir) return { texte: SAVOIR_PAS_CA, etat: { ...entree.etat, dernier: { ...recent, quand: maintenant() } } };
  // « l'arbre, pas le capteur » : ce qui est voulu est déjà dans la question, elle ne change pas.
  const mots = (x: string): string[] => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((m) => m.length > 2);
  const dejaDemande = correction.vouloir !== null && mots(correction.vouloir).every((m) => mots(recent.question).includes(m));
  const question = questionCorrigee(recent.question, dejaDemande ? null : correction.vouloir);
  const suite = await tourInterne({ ...entree, texte: question }, deps, { element: recent.element, exclure: correction.exclure });
  const dAbord = `D’accord${correction.vouloir ? `, ${correction.vouloir}` : ''}${correction.exclure.length ? `, sans ${correction.exclure.join(', ')}` : ''}.`;
  if (!suite) return { texte: `${dAbord} Mais je ne sais pas chercher ça : redis-moi ta question en entier.`, etat: entree.etat };
  return { ...suite, texte: `${dAbord} ${suite.texte}` };
}

async function tourInterne(entree: EntreeTour, deps: DepsTour, repris?: { element: ElementMonde | null; exclure: readonly string[] }): Promise<SortieTour | null> {
  const maintenant = deps.maintenant ?? Date.now;
  const texte = entree.texte.trim();
  if (!texte) return null;
  let etat: EtatSavoir = { ...entree.etat };
  const attente = etat.attente;
  delete etat.attente;

  // 1. La réponse à une question posée par Jarvis.
  if (attente?.kind === 'calcul') {
    const suite = calculSavoir(texte, attente.enAttente);
    if (suite) return sortieCalcul(suite, etat);
  }
  let question = texte;
  let elementChoisi: ElementMonde | null | undefined;
  if (attente?.kind === 'element') {
    const choisi = choisirDansReponse(texte, attente.choix);
    if (choisi) {
      question = attente.question;
      elementChoisi = choisi;
    }
  }
  // Une question reprise après « non, pas ça » : même élément, pas de nouvelle analyse de la phrase.
  if (repris) elementChoisi = repris.element;

  if (elementChoisi === undefined) {
    // 2. Un calcul exact.
    const calcul = calculSavoir(texte);
    if (calcul) return sortieCalcul(calcul, etat);

    const recent = etat.dernier && maintenant() - etat.dernier.quand <= SAVOIR_SUITE_MS ? etat.dernier : undefined;
    // 3. « Pourquoi ? »
    if (recent && estDemandeExplication(texte)) {
      if (!recent.trouve || recent.extraits.length === 0) return { texte: 'Je n’ai pas de source pour l’expliquer.', etat };
      let brut = '';
      try {
        brut = await deps.recherche.modele(consigneExplication(), demandeExplication(recent), entree.signal);
      } catch {
        /* modèle absent : la phrase fixe et les extraits */
      }
      return { texte: lireExplication(brut, recent), etat };
    }
    // 4. « Demande à Claude »
    if (estDemandeClaude(texte)) {
      if (!recent) return { texte: 'Pose-moi d’abord ta question, et je demanderai à Claude si je ne trouve pas.', etat };
      return await renfort({ raison: 'demande', question: recent.question, element: recent.element, extraits: recent.extraits, raisonnement: false }, entree, deps, etat);
    }
  }

  // 5. Une question de savoir.
  const fiche = await deps.fiche().catch((): FicheMonde => ({ version: 1, vehicules: [], machines: [], materiel: [], projets: [], metier: '', sujets: [] }));
  // Une pièce demandée comme un ordre (« trouve une pompe à eau pour ma voiture ») : remise en question.
  const piece = elementChoisi === undefined ? demandeDePiece(texte) : null;
  if (piece && estQuestionSavoir(piece, { nomsDeLaFiche: elementsDeLaFiche(fiche).map((e) => e.nom), now: new Date(maintenant()) })) question = piece;
  else if (elementChoisi === undefined && !estQuestionSavoir(texte, { nomsDeLaFiche: elementsDeLaFiche(fiche).map((e) => e.nom), now: new Date(maintenant()) })) return null;

  let element: ElementMonde | null;
  if (elementChoisi !== undefined) element = elementChoisi;
  else {
    const analyse = analyserQuestion(question);
    const choix = choisirElement(question, fiche, { domaineVoiture: analyse.domaine === 'voiture' });
    if (choix.kind === 'question') {
      // La seule question que Jarvis pose.
      return { texte: choix.texte, etat: { ...etat, attente: { kind: 'element', question, choix: choix.choix } } };
    }
    element = choix.kind === 'element' ? choix.element : null;
  }
  const analyse = analyserQuestion(question, element ? [element.nom, element.contexte] : []);
  const dateCompte = analyse.prix || analyse.nouveaute;

  // Le compteur des questions du mois.
  if (deps.stats) {
    await deps.stats
      .lire()
      .then((s) => deps.stats!.ecrire(noterQuestion(s, maintenant())))
      .catch(() => undefined);
  }

  // Avant toute recherche : le carnet.
  const carnet = await deps.carnet.lire().catch((): CarnetSavoir => ({ version: 1, entrees: [] }));
  const consulte = consulterCarnet(carnet, question, element, new Date(maintenant()), { dateCompte, ...(deps.timeZone ? { timeZone: deps.timeZone } : {}) });
  if (consulte.kind === 'reponse') {
    const e = consulte.entree;
    const danger = sujetDangereux(question);
    etat = { ...etat, dernier: { question, reponse: e.reponse, extraits: [], element, quand: maintenant(), trouve: true, entreeId: e.id } };
    return {
      texte: [danger?.avertissement ?? '', consulte.texte].filter(Boolean).join(' '),
      savoir: { entreeId: e.id, confiance: e.confiance, carnet: true, ...(e.ia ? { ia: true } : {}), ...(e.retour ? { retour: e.retour } : {}) },
      etat,
    };
  }

  // La recherche vérifiée.
  const resultat = await chercherSavoir({ question, element, ...(repris?.exclure.length ? { exclure: repris.exclure } : {}) }, deps.recherche, deps.avancement, entree.signal);
  const trouve = resultat.produit!;
  const mesures = mesuresDites(question);
  const noteMesure = mesures.length ? `Ta mesure, notée comme telle : ${mesures.map((m) => m.affichage).join(', ')}.` : '';

  if (trouve.issue !== 'trouve') {
    etat = { ...etat, dernier: { question, reponse: '', extraits: [], element, quand: maintenant(), trouve: false } };
    const echec = [phraseEchec(trouve), noteMesure].filter(Boolean).join(' ');
    const suite = await renfort({ raison: 'rien-trouve', question, element, extraits: [], raisonnement: false, dAbord: echec }, entree, deps, etat);
    return { ...suite, recherche: trouve };
  }

  // La réponse courte : rédigée par le modèle à partir des seuls faits, vérifiée, sinon le gabarit.
  let brut = '';
  try {
    brut = await deps.recherche.modele(consigneRedaction(entree.oral), demandeRedaction(trouve), entree.signal);
  } catch {
    /* modèle absent : le gabarit */
  }
  const courte = lireRedaction(brut, trouve).texte;
  const quand = new Date(maintenant());
  const reponse = composerReponse(trouve, courte, { oral: entree.oral, quand, ...(deps.timeZone ? { timeZone: deps.timeZone } : {}) });
  const entreeCarnet = entreeDuCarnet(trouve, question, courte, element, dateCompte, quand, deps.identifiant ?? idAuHasard);
  await deps.carnet.ecrire(ajouterAuCarnet(carnet, entreeCarnet)).catch(() => undefined);
  const extraits = trouve.faits.map((f) => f.extrait);
  etat = { ...etat, dernier: { question, reponse: courte, extraits, element, quand: maintenant(), trouve: true, entreeId: entreeCarnet.id } };
  const sortie: SortieTour = {
    texte: ajouterAvantSources(reponse, noteMesure),
    savoir: { entreeId: entreeCarnet.id, confiance: trouve.evaluation.confiance },
    etat,
    recherche: trouve,
  };

  // Claude, seulement sur un désaccord qui touche un sujet dangereux ou une dépense.
  const raison = raisonRenfortSavoir({ issue: trouve.issue, desaccord: Boolean(trouve.evaluation.desaccord), dangereux: Boolean(trouve.dangereux), prix: analyse.prix });
  if (raison) return { ...(await renfort({ raison, question, element, extraits, raisonnement: true, dAbord: sortie.texte, savoir: sortie.savoir }, entree, deps, etat)), recherche: trouve };
  return sortie;
}

function sortieCalcul(calcul: NonNullable<ReturnType<typeof calculSavoir>>, etat: EtatSavoir): SortieTour {
  if (calcul.kind === 'question') return { texte: calcul.texte, savoir: { calcul: true }, etat: { ...etat, attente: { kind: 'calcul', enAttente: calcul.enAttente } } };
  return { texte: calcul.texte, savoir: { calcul: true }, etat };
}

function entreeDuCarnet(
  trouve: SavoirTrouve,
  question: string,
  reponse: string,
  element: ElementMonde | null,
  dateCompte: boolean,
  quand: Date,
  identifiant: () => string,
): EntreeCarnet {
  const sources: SourceSavoir[] = [...new Map(trouve.faits.map((f) => [f.source.url, f.source])).values()].slice(0, 6);
  return {
    id: identifiant(),
    question: normaliserQuestion(question),
    titre: question,
    reponse,
    sources,
    niveau: trouve.evaluation.retenu?.source.niveau ?? 'site',
    confiance: trouve.evaluation.confiance,
    element: element ? { id: element.id, nom: element.nom } : null,
    date: quand.toISOString(),
    retour: null,
    date_compte: dateCompte,
  };
}

/**
 * Propose Claude (carte), et l'appelle si l'utilisateur dit oui. `dAbord` : ce que Jarvis a déjà
 * à dire (la réponse trouvée, ou « rien trouvé ») ; il est toujours dit, que Claude soit appelé ou non.
 */
async function renfort(
  demande: {
    raison: RaisonRenfortSavoir;
    question: string;
    element: ElementMonde | null;
    extraits: readonly string[];
    raisonnement: boolean;
    dAbord?: string;
    savoir?: SavoirMessage;
  },
  entree: EntreeTour,
  deps: DepsTour,
  etat: EtatSavoir,
): Promise<SortieTour> {
  const dAbord = demande.dAbord ?? '';
  const avec = (suite: string, savoir?: SavoirMessage): SortieTour => ({
    texte: ajouterAvantSources(dAbord, suite),
    ...(savoir ?? demande.savoir ? { savoir: savoir ?? demande.savoir! } : {}),
    etat,
  });
  const maintenant = deps.maintenant ?? Date.now;
  if (!deps.renfort) return avec(demande.raison === 'demande' ? 'Le renfort de Claude n’est pas branché ici.' : '');
  // Jamais depuis l'enceinte.
  if (entree.place === 'enceinte') return avec(demande.raison === 'demande' ? SAVOIR_DEPUIS_ENCEINTE : dAbord ? 'Je peux demander à Claude : dis-le-moi sur le PC ou le téléphone.' : SAVOIR_DEPUIS_ENCEINTE);

  const modele = modeleSavoir(demande.raison, demande.raisonnement);
  const caps = capsSavoir(deps.renfort.reglage());
  let ledger: RenfortLedger;
  try {
    ledger = await deps.renfort.registre.lire();
  } catch {
    // Un registre des dépenses illisible bloque l'appel (comme pour les applis).
    return avec('Je ne demande pas à Claude : le registre des dépenses est illisible.');
  }
  const colis = colisSavoir({ question: demande.question, element: demande.element, extraits: demande.extraits });
  const carte = carteRenfortSavoir({
    raison: demande.raison,
    modele,
    colis,
    ledger,
    caps,
    now: maintenant(),
    cle: deps.renfort.cle(),
    ...(deps.renfort.usdToEur !== undefined ? { usdToEur: deps.renfort.usdToEur } : {}),
  });
  if (carte.etat !== 'propose' || !colis) return avec(carte.texte);
  const oui = await deps.confirmer([separerSources(dAbord).corps, carte.texte].filter(Boolean).join('\n\n')).catch(() => false);
  if (!oui) return avec(demande.raison === 'demande' ? 'D’accord, je ne demande pas à Claude.' : '');
  const caller = deps.renfort.caller();
  if (!caller) return avec(carteRenfortSavoir({ raison: demande.raison, modele, colis, ledger, caps, now: maintenant(), cle: false }).texte);
  const r = await demanderClaude({
    colis,
    modele,
    ledger,
    caps,
    caller,
    now: maintenant,
    ...(deps.renfort.usdToEur !== undefined ? { usdToEur: deps.renfort.usdToEur } : {}),
    ...(entree.signal ? { signal: entree.signal } : {}),
  });
  // Le coût réel est écrit même si la réponse est vide.
  if (r.ledger !== ledger) await deps.renfort.registre.ecrire(r.ledger).catch(() => undefined);
  if (!r.ok) return avec(`Claude n’a pas pu répondre : ${r.raison}`);

  // Sa réponse : niveau `ia`, jamais au-dessus d'un forum, marquée, gardée au carnet comme telle.
  const quand = new Date(maintenant());
  const id = (deps.identifiant ?? idAuHasard)();
  const analyse = analyserQuestion(demande.question);
  const entreeCarnet: EntreeCarnet = {
    id,
    question: normaliserQuestion(demande.question),
    titre: demande.question,
    reponse: r.texte,
    sources: [{ url: 'claude', titre: modele.nom, niveau: 'ia' }],
    niveau: 'ia',
    confiance: 'pas-sur',
    element: demande.element ? { id: demande.element.id, nom: demande.element.nom } : null,
    date: quand.toISOString(),
    retour: null,
    date_compte: analyse.prix || analyse.nouveaute,
    ia: true,
  };
  // Une réponse trouvée par Jarvis reste au carnet : celle de Claude ne la remplace que s'il n'y avait rien.
  if (!demande.savoir?.entreeId) {
    const carnet = await deps.carnet.lire().catch((): CarnetSavoir => ({ version: 1, entrees: [] }));
    await deps.carnet.ecrire(ajouterAuCarnet(carnet, entreeCarnet)).catch(() => undefined);
  }
  const texteClaude = `Claude (${modele.nom}) répond : ${r.texte}\n\n**Pas sûr** : ${SAVOIR_ECRIT_PAR_CLAUDE}`;
  const nouvelEtat: EtatSavoir = { ...etat, dernier: { question: demande.question, reponse: r.texte, extraits: [...demande.extraits], element: demande.element, quand: maintenant(), trouve: true } };
  return {
    texte: ajouterAvantSources(dAbord, texteClaude),
    savoir: { ...(demande.savoir?.entreeId ? { entreeId: demande.savoir.entreeId } : { entreeId: id }), confiance: demande.savoir?.confiance ?? 'pas-sur', ia: true },
    etat: nouvelEtat,
  };
}
