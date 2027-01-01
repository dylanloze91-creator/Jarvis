/**
 * Les commandes notées à la voix (carte 15b) : `userData/commandes/commandes.json`. Seul le rappel de livraison en sort
 * (l'article et le nom), vers les rappels du PC.
 *
 * - Lues par règles, avant tout modèle ; les totaux sont calculés par du code, en centimes.
 * - Ce qui est flou est demandé, une chose à la fois ; la question ne vaut que pour la phrase d'après, sur le même appareil.
 * - La commande dont on parle, elle, reste celle de la discussion : une correction y revient plus tard, même après « merci ».
 *   Si la phrase désigne la commande (« pas 30 », le client), c'est corrigé ; sinon Jarvis demande si c'est bien elle.
 * - « C'est noté » n'est dit qu'après avoir relu le fichier. Rien n'est effacé pour de bon.
 * - Aucun nom, article ni prix dans un journal ; la session marque le tour privé (ni service en ligne, ni mémoire, ni
 *   entraînement).
 */
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  bilanCommandes,
  carnetCommandesSchema,
  changerCommande,
  chercherCommandes,
  commandesALivrer,
  completerVente,
  contenuVente,
  corrigerCommande,
  direBilan,
  direCommande,
  demandeUneReponse,
  demandeUnTexte,
  demandeSiCestFait,
  lireEnVeut,
  demandeSaCommande,
  demandeSansNom,
  demandeSonEtat,
  demandeLesDus,
  apporteUnSujet,
  mieuxNommees,
  designe,
  type EtatDemande,
  demandeMiseAJour,
  ditOui,
  lireGeste,
  lireOrdreDuClient,
  nommeClient,
  toucheSaCommande,
  lirePaiement,
  questionNue,
  demandeSiCestSur,
  VENTE_PAS_NOTEE,
  nommeCommande,
  type CommandesIci,
  ditFaux,
  isThanks,
  direJourLivraison,
  direLignes,
  choisirPrixOuNombre,
  lireBonneValeur,
  lireChampFaux,
  lireCommande,
  lireOuiNon,
  revientDessus,
  viseCommande,
  lireSortePrix,
  toPhrase,
  moisDe,
  questionVente,
  recaler,
  tableauCsv,
  totalCommande,
  type BilanCommandes,
  type ChampCommande,
  type Brouillon,
  type CarnetCommandes,
  type Commande,
  type Changement,
  type ContenuCommande,
  type OrdreCommande,
  type PeriodeCommandes,
  type QuestionCommande,
} from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';

const lire = jsonParser((data) => carnetCommandesSchema.parse(data));
const QUESTION_MS = 5 * 60_000;
const CORRECTION_MS = 10 * 60_000;
const DITES = 5;
/** Ce qu'on demande d'un client et que le carnet sait. */
const EUROS = /(?<!\p{L})euros?(?!\p{L})|€/iu;
export const DOSSIER_EXPORT = 'Commandes de Jarvis';

export interface CommandesDeps {
  dir(): string;
  /** Le dossier Documents. */
  documents(): string;
  /** Pose un rappel et rend son identifiant ; `null` : pas posé. */
  rappeler(at: number, texte: string): Promise<string | null>;
  oublierRappel(id: string): Promise<void>;
  now?(): number;
  log?(line: string): void;
}

/** Ce que Jarvis attend sur un appareil. */
interface Suite {
  conversation: string;
  jusqua: number;
  /** Une vente à compléter. */
  vente?: { brouillon: Brouillon; question: QuestionCommande };
  /** La commande qu'il vient de noter ou de changer : « non, quarante euros » parle d'elle. */
  derniere?: string;
  /** « Non, quarante euros » : en tout, ou chacun ? */
  prix?: number;
  /** Le reste de cette correction (« …, à livrer samedi »), appliqué avec la réponse. */
  change?: Changement;
  /** « Non, 35 » : le prix, ou le nombre ? */
  nombre?: number;
  /** « Non, c'est faux » : qu'est-ce qui l'est ? `null` : pas encore dit. */
  faux?: ChampCommande | null;
  /** « Tu parles de cette commande ? », ou « laquelle ? » : la correction à appliquer, et les commandes possibles. */
  laquelle?: Laquelle;
}

/** `geste` : « remets-la », « annule-la » ; sans lui, `dit` est une correction. */
interface Laquelle {
  ids: string[];
  dit: string;
  geste?: 'annuler' | 'reprendre' | 'livree';
  /** La correction déjà lue, quand la phrase ne se relit pas seule. */
  ordre?: Correction;
}

type Correction = Extract<OrdreCommande, { sorte: 'corriger' | 'pas-compris' }>;

export type PhraseCommande = { sorte: 'suite'; brouillon: Brouillon | 'laisse' }
  /** Une réponse pas comprise : la question est redite. */
  | { sorte: 'encore' } | { sorte: 'ordre'; ordre: OrdreCommande }
  /** Une correction pour cette commande, connue par son contenu ou par sa réponse à « laquelle ? ». */
  | { sorte: 'sur'; id: string; ordre: Correction; reponse?: true; /** Son client est dit, pas ce qui change. */ nommee?: true }
  /** Une correction qui peut parler de ces commandes : demander. */
  | ({ sorte: 'laquelle' } & Laquelle)
  /** « Remets-la » : celle dont on parle, ou celle qu'il a nommée. */
  | { sorte: 'geste'; id: string; geste: 'annuler' | 'reprendre' | 'livree'; reponse?: true }
  /** « Non » à « tu parles de cette commande ? ». */
  | { sorte: 'aucune' }
  /** « C'est corrigé ? », « combien me doit Nadège ? » : ce qui est écrit, tel quel. */
  | { sorte: 'carnet'; ids: string[]; paye: boolean; /** « Elle est annulée ? » */ etat?: EtatDemande; /** « Lina a payé » : il le dit, il ne le demande pas. */ paiement?: true }
  /** « Le prix », après « qu'est-ce qui est faux ? ». */
  | { sorte: 'champ'; champ: ChampCommande | null; id?: string };

/** Ce que dit le rappel : un prix corrigé ne le change pas. */
const sansPrix = ({ lignes, client }: ContenuCommande): string => JSON.stringify([lignes.map(({ quantite, quoi }) => [quantite, quoi]), client]);

export class CommandesService {
  private carnet: CarnetCommandes | null = null;
  private illisible = false;
  private file: Promise<unknown> = Promise.resolve();
  private readonly suites = new Map<string, Suite>();
  /**
   * Ce qui s'est passé dans la discussion depuis la dernière commande : `calme`, rien ou « merci » ; `parole`, on a parlé
   * d'autre chose sans rien faire ; absent, autre chose a été fait (musique, rappel…). `suspens` : le tour en cours.
   */
  private readonly depuis = new Map<string, { etat: 'calme' | 'parole'; suspens: boolean; /** Le dernier refus dit par la relecture. */ le?: number; /** Un autre sujet est venu : un train, un colis. */ sujet?: boolean }>();

  /** La commande dont on parle, par discussion : la dernière notée, changée ou dite. */
  private readonly courantes = new Map<string, string>();

  /** Les ventes commencées et jamais finies, par discussion : quand. */
  private readonly inachevees = new Map<string, number>();

  constructor(private readonly deps: CommandesDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private suite(appareil: string, conversation: string | null): Suite | null {
    const suite = this.suites.get(appareil);
    return suite && this.now() < suite.jusqua && (!conversation || conversation === suite.conversation) ? suite : null;
  }

  /** Lit le carnet s'il ne l'est pas encore : après un redémarrage, une correction retrouve sa commande. */
  async prepare(): Promise<void> {
    if (!this.illisible) await this.charger().catch(() => { this.illisible = true; });
  }

  /** Les commandes dites dans cette discussion, la dernière dont on a parlé d'abord. */
  private deLaDiscussion(conversation: string | null, annulees = false): Commande[] {
    if (!conversation || !this.carnet) return [];
    return this.carnet.commandes.filter((one) => one.discussion?.id === conversation && (annulees || one.etat !== 'annulee')).reverse().sort((a, b) => b.discussion!.le - a.discussion!.le);
  }

  /** « Merci » à part, rien n'a été dit depuis la commande, il y a peu. */
  private calme(conversation: string, ici: readonly Commande[]): boolean {
    return this.depuis.get(conversation)?.etat === 'calme' && ici.length > 0 && this.now() - Math.max(ici[0]!.discussion!.le, this.depuis.get(conversation)?.le ?? 0) < CORRECTION_MS;
  }

  /**
   * La phrase part à un modèle, et une vente est dans la discussion : sa réponse sera relue face au carnet, quoi qu'il ait
   * dit (`garde.ts`). `null` : aucune vente ici.
   */
  concerne(dit: string, conversation: string): CommandesIci | null {
    const ici = this.deLaDiscussion(conversation, true);
    const inachevee = this.estInachevee(conversation);
    // Un client du carnet est nommé, dans une discussion neuve : ce qui est dit de sa commande est relu aussi, quelle que soit la phrase.
    const nommees = (this.carnet?.commandes ?? []).filter((one) => !ici.includes(one) && nommeClient(dit, one));
    const calme = this.calme(conversation, ici);
    const dites = ici.length;
    ici.push(...nommees);
    if (!ici.length && !inachevee) return null;
    const visees = nommees.length ? nommees : ici.filter((one) => viseCommande(dit, one));
    return {
      commandes: visees.length ? visees : ici, toutes: ici, dit, sujet: this.depuis.get(conversation)?.sujet, now: this.now(), inachevee,
      calme, present: inachevee || this.depuis.has(conversation),
      refuse: () => void (dites && this.depuis.set(conversation, { etat: 'calme', suspens: false, le: this.now() })),
    };
  }

  /** La phrase nomme un client du carnet et touche à sa commande. */
  touche(dit: string): boolean {
    return toucheSaCommande(dit, this.carnet?.commandes ?? []) !== null;
  }

  /** Une vente commencée il y a peu, dont la question est restée sans réponse : rien n'est au carnet. */
  private estInachevee(conversation: string | null): boolean {
    return conversation !== null && this.now() - (this.inachevees.get(conversation) ?? -Infinity) < CORRECTION_MS;
  }

  /** Un autre tour commence dans cette discussion. */
  autreTour(conversation: string | null): void {
    const avant = conversation ? this.depuis.get(conversation) : undefined;
    if (!conversation || !avant) return;
    if (avant.suspens) this.depuis.delete(conversation);
    else this.depuis.set(conversation, { ...avant, suspens: true });
  }

  /** Ce tour n'a fait que parler. « Merci » ne change pas de sujet ; le reste, peut-être. */
  bavardage(conversation: string, dit: string): void {
    const avant = this.depuis.get(conversation);
    if (avant?.suspens) this.depuis.set(conversation, { ...avant, etat: isThanks(dit) ? avant.etat : 'parole', suspens: false, sujet: avant.sujet || apporteUnSujet(dit, this.deLaDiscussion(conversation, true)) });
  }

  /** Cette phrase parle-t-elle des commandes ? Rien n'est changé. */
  regarde(dit: string, appareil: string, conversation: string | null): PhraseCommande | null {
    const suite = this.suite(appareil, conversation);
    if (suite?.vente) {
      const brouillon = completerVente(suite.vente.brouillon, suite.vente.question, dit, new Date(this.now()));
      if (brouillon === 'encore') return { sorte: 'encore' };
      if (brouillon) return { sorte: 'suite', brouillon };
    }
    const ecrit = this.demandeLeCarnet(dit, conversation ?? suite?.conversation ?? null);
    if (ecrit) return ecrit;
    const geste = this.gesteSurElle(dit, conversation ?? suite?.conversation ?? null);
    if (geste) return geste;
    const sorte = suite?.prix !== undefined ? lireSortePrix(toPhrase(dit).plain) : null;
    if (sorte) return { sorte: 'ordre', ordre: { sorte: 'corriger', cible: '', change: { ...suite!.change, nombre: undefined, prix: { centimes: suite!.prix!, sorte } } } };
    const choix = suite?.nombre !== undefined ? choisirPrixOuNombre(dit, suite.nombre) : null;
    if (choix) return { sorte: 'ordre', ordre: { sorte: 'corriger', cible: '', change: { ...suite!.change, nombre: undefined, ...choix } } };
    const jour = suite?.change?.jourFlou ? this.jourRepondu(suite, dit) : null;
    if (jour) return { sorte: 'ordre', ordre: jour };
    if (suite?.laquelle) {
      const choisie = this.choisie(suite.laquelle, dit);
      if (choisie) return choisie;
    }
    const contenu = this.contenu(suite?.derniere);
    if (suite?.faux !== undefined && typeof contenu === 'object') {
      const champ = lireChampFaux(dit);
      if (champ) return { sorte: 'champ', champ };
      const valeur = lireBonneValeur(dit, suite.faux, new Date(this.now()), contenu);
      if (valeur) return { sorte: 'ordre', ordre: valeur };
    }
    // « Le prix est faux », juste après.
    const fausse = typeof contenu === 'object' && /faux|fausse|pas (?:le |la )?bon/iu.test(dit) ? lireChampFaux(dit) : null;
    if (fausse) return { sorte: 'champ', champ: fausse };
    // « Tu peux me dire quelles commandes j'ai ? »
    const nue = questionNue(dit);
    const ordre = (nue === dit ? null : lireCommande(nue, new Date(this.now()))) ?? lireCommande(dit, new Date(this.now()), contenu);
    // « 35 euros, pas 80 », « pour Camille c'est 85 euros », juste après celle de Karim à 30 : elle parle peut-être d'une
    // autre, notée avant dans la discussion. Changer seulement le client reste pour celle-ci.
    const seulClient = ordre?.sorte === 'corriger' && Object.keys(ordre.change).join() === 'client';
    const ailleurs = !ordre || ordre.sorte === 'pas-compris' || (ordre.sorte === 'corriger' && !ordre.cible && !seulClient && typeof contenu === 'object' && !viseCommande(dit, contenu));
    const plusTard = ailleurs ? this.plusTard(dit, conversation ?? suite?.conversation ?? null, suite?.derniere) : null;
    if (plusTard && !(plusTard.sorte === 'sur' && plusTard.ordre.sorte === 'pas-compris')) return plusTard;
    // « Ulysse m'a commandé 3 bandeaux au lieu de 2 » n'est pas une vente de plus.
    const souhait = ordre?.sorte === 'vente' && (ordre.souhait === true || /(?<!\p{L})au lieu d/iu.test(dit));
    // « La commande de madame Dupont », notée « Mme Dupont » ; « … de Nadège hier » : le client y est, autrement dit.
    const introuvable = ordre !== null && 'cible' in ordre && ordre.cible !== '' && !chercherCommandes(this.carnet?.commandes ?? [], ordre.cible, ordre.sorte === 'reprendre' ? ['annulee'] : ordre.sorte === 'livree' ? ['prise'] : ['prise', 'livree']).length;
    const duClient = introuvable || !ordre || ordre.sorte === 'pas-compris' || souhait ? this.duClient(dit) : null;
    return duClient ?? plusTard ?? (ordre && { sorte: 'ordre', ordre });
  }

  /**
   * Un client du carnet est nommé, même dans une discussion neuve, et la phrase change sa commande. Changé si elle est dite,
   * demandé sinon ; pas compris, c'est dit. Jamais un modèle derrière : il répondait « c'est décalé » sans rien écrire.
   */
  private duClient(dit: string): PhraseCommande | null {
    const now = new Date(this.now());
    const nommees = mieuxNommees(dit, (this.carnet?.commandes ?? []).filter((one) => nommeClient(dit, one)));
    const lues = nommees.flatMap((one) => {
      const ordre = lireOrdreDuClient(dit, now, one);
      return ordre ? [{ one, ordre }] : [];
    });
    // Celles à livrer d'abord, puis les livrées ; une annulée ne se corrige pas, elle se dit.
    const vives = (['prise', 'livree'] as const).map((etat) => lues.filter((lue) => lue.one.etat === etat)).find((groupe) => groupe.length) ?? [];
    if (!vives.length) {
      const annulees = lues.filter((lue) => !('sur' in lue.ordre) || lue.ordre.sur).map((lue) => lue.one.id);
      return annulees.length ? { sorte: 'carnet', ids: annulees, paye: false, etat: 'annulee' } : null;
    }
    const geste = vives.find((lue) => lue.ordre.sorte === 'annuler' || lue.ordre.sorte === 'livree')?.ordre;
    if (geste && (geste.sorte === 'annuler' || geste.sorte === 'livree')) {
      const ids = vives.map((lue) => lue.one.id);
      if (geste.sorte === 'livree' && vives[0]!.one.etat === 'livree') return { sorte: 'carnet', ids, paye: false, etat: 'livree' };
      return geste.sur && ids.length === 1 ? { sorte: 'geste', id: ids[0]!, geste: geste.sorte } : { sorte: 'laquelle', ids, dit, geste: geste.sorte };
    }
    const comprises = vives.filter((lue) => lue.ordre.sorte === 'corriger');
    // « Au lieu de 2 », l'article : ce qu'il dit choisit entre ses commandes.
    const designees = comprises.filter((lue) => viseCommande(dit, { ...lue.one, client: null }));
    const possibles = designees.length ? designees : comprises.length ? comprises : vives;
    const [seule] = possibles;
    if (possibles.length > 1) return { sorte: 'laquelle', ids: possibles.map((lue) => lue.one.id), dit };
    const { one, ordre } = seule!;
    // Déjà livrée, ou pas dite : demandé.
    if (ordre.sorte === 'corriger') return ordre.sur && one.etat === 'prise' ? { sorte: 'sur', id: one.id, ordre: { sorte: 'corriger', cible: '', change: ordre.change } } : { sorte: 'laquelle', ids: [one.id], dit };
    return { sorte: 'sur', id: one.id, ordre: { sorte: 'pas-compris' }, nommee: true };
  }

  /** La correction relue pour la commande choisie. */
  private relire(dit: string, commande: Commande): Correction | null {
    const lu = nommeClient(dit, commande) ? lireOrdreDuClient(dit, new Date(this.now()), commande) : null;
    return lu?.sorte === 'corriger' ? { sorte: 'corriger', cible: '', change: lu.change } : (this.correction(dit, commande) ?? (lu?.sorte === 'pas-compris' ? lu : null));
  }

  /** Une question à laquelle le carnet répond mieux qu'un modèle. */
  private demandeLeCarnet(dite: string, conversation: string | null): PhraseCommande | null {
    const dit = questionNue(dite);
    const ici = this.deLaDiscussion(conversation, true);
    const depuis = conversation ? this.depuis.get(conversation) : undefined;
    const parole = depuis?.suspens === false;
    // « Il », « elle », « c'est » : la commande, tant qu'aucun autre sujet n'est venu.
    const delle = parole && !depuis.sujet;
    const courante = this.carnet?.commandes.find((one) => one.id === this.courantes.get(conversation ?? '')) ?? ici[0];
    if (demandeSiCestFait(dit) && this.estInachevee(conversation)) return { sorte: 'carnet', ids: [], paye: false };
    const sonEtat = demandeSonEtat(dit);
    if (sonEtat) {
      const { etat, noms, explicite } = sonEtat;
      const etats = etat === 'payee' ? { paye: true } : { paye: false, etat };
      if (noms.length) {
        // Sans « la commande de… », le client doit être celui d'une vente d'ici : « Marie a annulé ? » peut parler d'un dîner.
        const siennes = explicite ? (this.carnet?.commandes ?? []).filter((one) => designe(noms, one)) : parole ? ici.filter((one) => designe(noms, one, !delle || etat === 'prise' || depuis.etat !== 'calme')) : [];
        if (siennes.length) return { sorte: 'carnet', ids: mieuxNommees(dit, siennes).map((one) => one.id), ...etats };
      } else if (this.estInachevee(conversation) && (delle || explicite)) return { sorte: 'carnet', ids: [], paye: false };
      else if (courante && (delle || (explicite && !depuis?.sujet && ici.length && (parole || this.now() - ici[0]!.discussion!.le < CORRECTION_MS)))) return { sorte: 'carnet', ids: [courante.id], ...etats };
    }
    const vendues = this.carnet?.commandes ?? [];
    const paiement = lirePaiement(dit);
    if (paiement) {
      const { noms } = paiement;
      // Le client est payé des jours après, dans une autre discussion : son nom suffit. Un article seul, ici seulement.
      const siennes = noms.length ? mieuxNommees(dit, vendues.filter((one) => designe(noms, one, !(delle && ici.includes(one))))) : delle && courante ? [courante] : [];
      const vives = siennes.filter((one) => one.etat !== 'annulee');
      if (siennes.length) return { sorte: 'carnet', ids: (vives.length ? vives : siennes).map((one) => one.id), paye: true, paiement: true };
    }
    if (vendues.length && demandeLesDus(dit)) {
      const vivantes = vendues.filter((one) => one.etat !== 'annulee');
      return { sorte: 'carnet', ids: (vivantes.length ? vivantes : vendues).map((one) => one.id), paye: true };
    }
    // « C'est noté ? » : rien d'autre n'a été fait depuis la commande, ou il la nomme.
    if (ici.length && (demandeSiCestFait(dit) || (demandeSiCestSur(dit) && this.calme(conversation!, ici)))) {
      const nommees = ici.filter((one) => nommeCommande(dit, one));
      if (nommees.length || parole) return { sorte: 'carnet', ids: (nommees.length ? nommees : ici.slice(0, 1)).map((one) => one.id), paye: false };
    }
    if (parole && ici.length && demandeMiseAJour(dit)) return { sorte: 'champ', champ: null, id: ici[0]!.id };
    const recente = ici.length > 0 && (parole || (this.now() - ici[0]!.discussion!.le < CORRECTION_MS && /(?<!\p{L})(?:ils?|elles?|livr\p{L}*)(?!\p{L})/iu.test(dit)));
    const pronom = /(?<!\p{L})(?:il|elle)s?(?!\p{L})/iu.test(dit);
    if (recente && demandeSansNom(dit) && !(pronom && depuis?.sujet)) {
      const vivantes = ici.filter((one) => one.etat !== 'annulee');
      // « Il me doit combien ? », juste après avoir annulé la sienne : c'est d'elle qu'il parle.
      if (pronom && courante?.etat === 'annulee') return { sorte: 'carnet', ids: [courante.id], paye: true };
      return { sorte: 'carnet', ids: (vivantes.length ? vivantes : ici).slice(0, DITES).map((one) => one.id), paye: /(?<!\p{L})doi(?:t|vent)(?!\p{L})/iu.test(dit) };
    }
    if (!demandeUneReponse(dit) || demandeUnTexte(dit)) return null;
    const toutes = mieuxNommees(dit, vendues.filter((one) => demandeSaCommande(dit, one)));
    // Une commande annulée se dit seulement s'il n'y en a pas d'autre : sans elle, la question partait à un modèle.
    const vivantes = toutes.filter((one) => one.etat !== 'annulee');
    const siennes = vivantes.length ? vivantes : toutes;
    return siennes.length ? { sorte: 'carnet', ids: siennes.map((one) => one.id), paye: /(?<!\p{L})(?:doi(?:t|vent)|dû|pay\p{L}*|régl\p{L}*)(?!\p{L})/iu.test(dit) } : null;
  }

  /**
   * « Remets-la », « annule celle de Gaël ». Nommée, ou rien d'autre n'a été dit depuis : c'est fait. On a parlé d'autre chose :
   * demandé. Autre chose a été fait (musique, lumière…) : « la » en parle, la phrase suit son chemin.
   */
  private gesteSurElle(dit: string, conversation: string | null): PhraseCommande | null {
    const lu = lireGeste(dit);
    if (!lu || !this.carnet) return null;
    const { geste, noms, large } = lu;
    const possible = (one: Commande): boolean => (one.etat === 'annulee') === (geste === 'reprendre');
    const demander = (ids: string[]): PhraseCommande => ({ sorte: 'laquelle', ids, dit, geste });
    const depuis = this.depuis.get(conversation ?? '');
    const ici = this.deLaDiscussion(conversation, true);
    const courante = this.carnet.commandes.find((one) => one.id === this.courantes.get(conversation ?? '')) ?? ici[0];
    const frais = depuis?.etat === 'calme' && !depuis.sujet && this.now() - Math.max(depuis.le ?? 0, courante?.discussion?.le ?? 0) < CORRECTION_MS;
    if (noms.length) {
      const nommees = this.carnet.commandes.filter((one) => designe(noms, one));
      const bonnes = mieuxNommees(dit, nommees.filter(possible));
      const siennes = bonnes.length ? bonnes : mieuxNommees(dit, nommees);
      // « Annule celle de Gaël », après une réunion avec lui : la réunion. « Remets celle de Paul », après une chanson : la chanson.
      const seule = siennes.length === 1 && depuis?.suspens === false && courante?.id === siennes[0]!.id && frais;
      const ailleurs = geste === 'reprendre' && !siennes.some((one) => ici.includes(one)) && !depuis;
      if (!siennes.length || !(seule || ailleurs || (depuis?.suspens === false && !(geste === 'annuler' && depuis.sujet)))) return null;
      if (bonnes.length) return seule ? { sorte: 'geste', id: bonnes[0]!.id, geste } : demander(bonnes.map((one) => one.id));
      return nommees.length ? { sorte: 'carnet', ids: mieuxNommees(dit, nommees).map((one) => one.id), paye: false, etat: 'annulee' } : null;
    }
    if (depuis?.suspens !== false || !courante || (large && !frais)) return null;
    if (possible(courante)) return frais ? { sorte: 'geste', id: courante.id, geste } : geste === 'annuler' && depuis.sujet ? null : demander([courante.id]);
    const autres = geste === 'reprendre' ? ici.filter(possible) : [];
    if (autres.length) return demander(autres.map((one) => one.id));
    return frais ? { sorte: 'carnet', ids: [courante.id], paye: false, etat: 'annulee' } : null;
  }

  /** Une correction pour une commande de la discussion qui n'est plus celle du tour d'avant. */
  private plusTard(dit: string, conversation: string | null, derniere?: string): PhraseCommande | null {
    const toutes = this.deLaDiscussion(conversation);
    if (!conversation || !toutes.length) return null;
    // Le tour d'avant n'a pas fait que parler : son geste, s'il est corrigé, passe devant.
    const parole = this.depuis.get(conversation)?.suspens === false;
    const calme = derniere === undefined && parole && this.calme(conversation, toutes);
    // Il vient d'en annuler une : « c'est faux » ne parle pas du prix d'une autre.
    if (calme && ditFaux(dit) && this.deLaDiscussion(conversation, true)[0]!.etat !== 'annulee') return { sorte: 'champ', champ: null, id: toutes[0]!.id };
    const lues = toutes.flatMap((one) => {
      const ordre = one.id === derniere ? null : this.correction(dit, one);
      return ordre ? [{ one, ordre, visee: viseCommande(dit, one) }] : [];
    });
    const visees = lues.filter((lue) => lue.visee && lue.ordre.sorte === 'corriger');
    // Rien d'autre que « merci » depuis, et une seule possible : c'est elle.
    if (calme && visees.length === 1) return { sorte: 'sur', id: visees[0]!.one.id, ordre: visees[0]!.ordre };
    // Autre chose a été fait depuis (volume, rappel, image…) : « non, 35 pas 30 » en parle. Il faut des euros pour demander.
    const parle = derniere !== undefined || parole || EUROS.test(dit);
    if (visees.length) return parle ? { sorte: 'laquelle', ids: visees.map((lue) => lue.one.id), dit } : null;
    // « Elle en veut 4 en fait » : un nombre, et personne n'est nommé. Demandé, jamais deviné.
    if (derniere === undefined && parole && lireEnVeut(dit) !== null && lues.length) return { sorte: 'laquelle', ids: lues.map((lue) => lue.one.id), dit };
    const [premiere] = lues;
    if (!calme || !premiere) return null;
    // Une correction de prix qu'on n'a pas su lire se dit ; « non, 35 euros », « non, samedi » : rien ne la désigne, demandé.
    if (premiere.ordre.sorte === 'pas-compris') return EUROS.test(dit) && premiere.visee ? { sorte: 'sur', id: premiere.one.id, ordre: premiere.ordre } : null;
    return revientDessus(dit) ? { sorte: 'laquelle', ids: [premiere.one.id], dit } : null;
  }

  private correction(dit: string, commande: Commande): Correction | null {
    const ordre = lireCommande(dit, new Date(this.now()), commande);
    return ordre?.sorte === 'pas-compris' || (ordre?.sorte === 'corriger' && !ordre.cible) ? ordre : null;
  }

  /** « Oui », « celle d'Igor », « le logo » : la réponse à « laquelle ? ». `null` : la phrase parle d'autre chose. */
  private choisie({ ids, dit: correction, geste, ordre: prevu }: NonNullable<Suite['laquelle']>, dit: string): PhraseCommande | null {
    const possibles = (this.carnet?.commandes ?? []).filter((one) => ids.includes(one.id));
    const lu = geste ? lireGeste(dit) : null;
    const reponse = geste && (ditOui(dit) || (lu?.geste === geste && !lu.noms.length)) ? 'oui' : lireOuiNon(dit);
    if (reponse === 'non') return { sorte: 'aucune' };
    // « Oui, 40 chacun » : la même commande, et une autre valeur.
    const suite = /^\s*(?:oui|ouais|si)[\s,]+(.+)$/iu.exec(dit)?.[1];
    if (!geste && suite && reponse === null && possibles.length === 1) {
      const valeur = lireBonneValeur(suite, null, new Date(this.now()), possibles[0]!);
      if (valeur?.sorte === 'corriger') return { sorte: 'sur', id: possibles[0]!.id, ordre: valeur, reponse: true };
    }
    const mots = dit.trim().replace(/[.!]+$/u, '').replace(/^(?:non[\s,]+|oui[\s,]+|c['’]est )*(?:(?:celle|la commande|la vente|pour)(?: (?:de|du|des|d['’]|pour|avec))?\s*)?(?:(?:le|la|les|l['’])\s*)?/iu, '');
    const nommees = reponse === 'oui' ? possibles : mots && mots.split(/\s+/u).length <= 4 ? chercherCommandes(possibles, mots, geste === 'reprendre' ? ['annulee'] : ['prise', 'livree']) : [];
    if (nommees.length !== 1) return reponse === 'oui' && possibles.length > 1 ? { sorte: 'laquelle', ids, dit: correction, ...(geste ? { geste } : {}), ...(prevu ? { ordre: prevu } : {}) } : null;
    if (geste) return { sorte: 'geste', id: nommees[0]!.id, geste, reponse: true };
    const ordre = prevu ?? this.relire(correction, nommees[0]!);
    return ordre && { sorte: 'sur', id: nommees[0]!.id, ordre, reponse: true };
  }

  /**
   * La réponse à « quel jour exactement ? » d'une correction : « jeudi » ou « non, jeudi », compté à partir de ce qui
   * avait été dit (« la semaine prochaine »), avec le reste de la correction. `null` : la phrase parle d'autre chose.
   */
  private jourRepondu(suite: Suite, dit: string): OrdreCommande | null {
    const now = new Date(this.now());
    const correction = /^\s*(?:non|en fait|plut[ôo]t)(?![\p{L}])/iu.test(dit) ? dit : `non, ${dit}`;
    const ordre = lireCommande(correction, now, this.contenu(suite.derniere));
    if (ordre?.sorte !== 'corriger' || !ordre.change.livraison) return null;
    const { jourFlou, ...reste } = suite.change!;
    return { ...ordre, change: { ...reste, ...ordre.change, livraison: recaler(jourFlou!, ordre.change.livraison, dit, now) } };
  }

  /** La commande dont on vient de parler, déjà lue du disque par le tour d'avant. */
  private contenu(id: string | undefined): ContenuCommande | boolean {
    return id === undefined ? false : (this.carnet?.commandes.find((one) => one.id === id) ?? true);
  }

  /** Une autre phrase est passée : la question ne vaut plus, et « non, quarante euros » non plus. */
  oublie(appareil: string): void {
    this.suites.delete(appareil);
  }

  /** `null` : rien à en faire ici, la phrase suit son chemin (« annule la commande » quand il n'y en a aucune). */
  repond(phrase: PhraseCommande, appareil: string, conversation: string): Promise<string | null> {
    // « Non, quarante euros », « annule » : celle dont on vient de parler, pas la dernière vendue.
    const avant = this.suite(appareil, conversation);
    const derniere = avant?.derniere;
    this.suites.delete(appareil);
    // Une à la fois : deux appareils ne se marchent pas dessus.
    const suivant = this.file.then(async () => {
      try {
        if (phrase.sorte === 'encore') return avant?.vente ? `Je n’ai pas compris ta réponse. ${await this.vente(avant.vente.brouillon, appareil, conversation)}` : null;
        if (phrase.sorte === 'suite' && phrase.brouillon === 'laisse') this.inachevees.delete(conversation);
        if (phrase.sorte === 'suite') return phrase.brouillon === 'laisse' ? 'D’accord, je n’ai rien noté. Redis-la-moi en entier si tu veux que je la note.' : await this.vente(phrase.brouillon, appareil, conversation);
        if (phrase.sorte === 'aucune') {
          if (avant?.laquelle?.geste) this.depuis.set(conversation, { etat: 'parole', suspens: false });
          else this.depuis.delete(conversation);
          return 'D’accord, je n’y touche pas : tes commandes n’ont pas changé.';
        }
        if (phrase.sorte === 'carnet') return await this.direLeCarnet(phrase, conversation);
        if (phrase.sorte === 'laquelle') return await this.demanderLaquelle(phrase, appareil, conversation);
        if (phrase.sorte === 'champ') return this.demanderChamp(phrase.champ, appareil, conversation, phrase.id ?? derniere!);
        if (phrase.sorte === 'geste') {
          const visee = (await this.charger()).commandes.find((one) => one.id === phrase.id);
          return visee ? await this.changer(visee, { sorte: phrase.geste, cible: '' }, appareil, conversation) : null;
        }
        if (phrase.sorte === 'sur') {
          const visee = (await this.charger()).commandes.find((one) => one.id === phrase.id);
          if (!visee) return null;
          if (phrase.nommee) {
            this.juste(appareil, conversation, visee.id);
            return `Je n’ai pas compris ce qui change, donc rien n’a changé. Dans ton carnet, il y a : ${direCommande(visee, this.now())}. Redis juste ce qui est bon, « non, trois » ou « non, samedi » par exemple. Une nouvelle commande ? Dis « ${visee.client} m’a commandé… ».`;
          }
          return phrase.ordre.sorte === 'corriger' ? await this.changer(visee, phrase.ordre, appareil, conversation) : await this.ordre(phrase.ordre, appareil, conversation, visee.id);
        }
        return await this.ordre(phrase.ordre, appareil, conversation, derniere);
      } catch (error) {
        this.deps.log?.(`[commandes] ${error instanceof Error ? `${error.name} ${(error as NodeJS.ErrnoException).code ?? ''}`.trim() : 'erreur'}`);
        this.carnet = null;
        return 'Je n’ai pas réussi : le fichier de tes commandes ne s’est pas écrit ou ne se lit pas. Rien n’a changé.';
      }
    });
    this.file = suivant;
    return suivant;
  }

  private async direLeCarnet({ ids, paye, etat, paiement }: Extract<PhraseCommande, { sorte: 'carnet' }>, conversation: string): Promise<string> {
    if (!ids.length) return VENTE_PAS_NOTEE;
    const siennes = (await this.charger()).commandes.filter((one) => ids.includes(one.id));
    this.depuis.set(conversation, { etat: 'calme', suspens: false, le: this.now() });
    const [une] = siennes;
    if (une && siennes.length === 1) this.courantes.set(conversation, une.id);
    if (etat && une && siennes.length === 1) {
      const quoi = direCommande(une, this.now());
      if (une.etat === 'annulee') return `Elle est annulée : ${quoi}. Dis « remets la commande » pour la reprendre.`;
      if (une.etat === 'livree') return `Elle est livrée${etat === 'annulee' ? ', pas annulée' : ''} : ${quoi}.`;
      return `${etat === 'annulee' ? 'Elle n’est pas annulée' : etat === 'livree' ? 'Elle n’est pas encore notée comme livrée' : 'Elle est en cours'} : ${quoi}.`;
    }
    if (paye && siennes.every((one) => one.etat === 'annulee')) return `Rien à payer dans ton carnet : ${siennes.length > 1 ? 'ces commandes sont annulées' : 'cette commande est annulée'}, ${siennes.slice(-DITES).map((one) => direCommande(one, this.now())).join(' ; ')}.`;
    const suite = siennes.length - DITES;
    const dites = siennes.slice(-DITES).map((one) => `${direCommande(one, this.now())}${one.etat === 'livree' ? ' (livrée)' : one.etat === 'annulee' ? ' (annulée)' : ''}`).join(' ; ');
    return `${paiement ? 'Je ne note pas les paiements, donc rien n’a changé. ' : ''}Dans ton carnet, il y a : ${dites}${suite > 0 ? ` ; et ${suite} de plus, dans le tableau (« exporte mes commandes »)` : ''}.${paye && !paiement ? ' Je ne note pas les paiements : je ne sais pas ce qui est déjà réglé.' : ''}`;
  }

  private async demanderLaquelle({ ids, dit, geste, ordre }: Laquelle, appareil: string, conversation: string): Promise<string | null> {
    const possibles = (await this.charger()).commandes.filter((one) => ids.includes(one.id));
    if (!possibles.length) return null;
    this.suites.set(appareil, { conversation, jusqua: this.now() + QUESTION_MS, laquelle: { ids, dit, ...(geste ? { geste } : {}), ...(ordre ? { ordre } : {}) } });
    this.depuis.set(conversation, { etat: 'calme', suspens: false });
    if (possibles.length === 1) return `Rien n’a changé pour l’instant. Tu parles de cette commande${geste === 'reprendre' ? ' annulée' : possibles[0]!.etat === 'livree' ? ' déjà livrée' : ''} : ${direCommande(possibles[0]!, this.now())} ?`;
    return `Rien n’a changé pour l’instant. Laquelle : ${possibles.slice(0, 4).map((one) => direCommande(one, this.now())).join(' ; ')} ? Dis le nom ou l’article.`;
  }

  private demanderChamp(champ: ChampCommande | null, appareil: string, conversation: string, derniere: string): string {
    this.suites.set(appareil, { conversation, jusqua: this.now() + QUESTION_MS, derniere, faux: champ });
    this.depuis.set(conversation, { etat: 'calme', suspens: false });
    if (champ === null) return 'Qu’est-ce qui est faux : le prix, le nombre, le jour ou le client ? Rien n’a changé pour l’instant.';
    return { prix: 'Quel est le bon prix ?', nombre: 'Combien, alors ?', jour: 'Quel jour, alors ?', client: 'C’est pour qui, alors ?' }[champ];
  }

  private async charger(): Promise<CarnetCommandes> {
    if (this.carnet) return this.carnet;
    // Lu d'avance et illisible (le fichier est alors mis de côté) : l'échec est dit à la première demande, jamais avalé.
    if (this.illisible) {
      this.illisible = false;
      throw new Error('carnet illisible');
    }
    const lu = await readStateFile(join(this.deps.dir(), 'commandes.json'), lire);
    // Illisible et sans copie : le dire, plutôt que repartir d'un carnet vide avec un total faux.
    if (lu.status === 'damaged') throw new Error('carnet illisible');
    return (this.carnet = lu.status === 'absent' ? { version: 1, commandes: [] } : lu.value);
  }

  /** Écrit, puis relit sur le disque : « c'est noté » est vrai ou n'est pas dit. */
  private async garder(commande: Commande): Promise<void> {
    const carnet = await this.charger();
    const connue = carnet.commandes.some((one) => one.id === commande.id);
    const neuf: CarnetCommandes = { version: 1, commandes: connue ? carnet.commandes.map((one) => (one.id === commande.id ? commande : one)) : [...carnet.commandes, commande] };
    const fichier = join(this.deps.dir(), 'commandes.json');
    await mkdir(this.deps.dir(), { recursive: true });
    await writeStateFile(fichier, `${JSON.stringify(neuf, null, 2)}\n`, { parse: lire });
    const relu = await readStateFile(fichier, lire);
    if (relu.status !== 'ok' || JSON.stringify(relu.value.commandes.find((one) => one.id === commande.id)) !== JSON.stringify(commande)) throw new Error('carnet non relu');
    this.carnet = relu.value;
  }

  private async vente(brouillon: Brouillon, appareil: string, conversation: string): Promise<string> {
    const manque = questionVente(brouillon, new Date(this.now()));
    if (manque) {
      this.inachevees.set(conversation, this.now());
      this.suites.set(appareil, { conversation, jusqua: this.now() + QUESTION_MS, vente: { brouillon, question: manque.question } });
      return manque.dite;
    }
    // Lu avant tout : un carnet illisible n'est jamais remplacé.
    await this.charger();
    const now = this.now();
    const contenu = contenuVente(brouillon);
    const commande: Commande = { ...contenu, id: randomBytes(6).toString('hex'), priseLe: brouillon.ilYA ? new Date(new Date(now).setDate(new Date(now).getDate() - brouillon.ilYA)).getTime() : now, etat: 'prise', dit: brouillon.dit, rappel: null, avant: [], discussion: { id: conversation, le: now } };
    await this.garder(commande);
    const rappel = await this.rappel(commande);
    this.juste(appareil, conversation, commande.id);
    return `C’est noté : ${direCommande(contenu, now)}${brouillon.ilYA ? `, vendu ${brouillon.ilYA === 1 ? 'hier' : 'avant-hier'}` : ''}.${rappel} ${await this.ceMois()}`.trim();
  }

  private juste(appareil: string, conversation: string, derniere: string): void {
    this.inachevees.delete(conversation);
    this.courantes.set(conversation, derniere);
    this.suites.set(appareil, { conversation, jusqua: this.now() + CORRECTION_MS, derniere });
    this.depuis.set(conversation, { etat: 'calme', suspens: false });
  }

  /** Carte 15f — les ventes notées, pour « ce qui rentre et ce qui sort ». */
  async bilan(periode: PeriodeCommandes): Promise<BilanCommandes> {
    return bilanCommandes((await this.charger()).commandes, periode);
  }

  private async ceMois(): Promise<string> {
    const date = new Date(this.now());
    return direBilan(bilanCommandes((await this.charger()).commandes, moisDe(date.getFullYear(), date.getMonth(), this.now())), 'ce mois-ci');
  }

  /** Le jour de la livraison à 9 h, ou une heure avant l'heure dite si elle est plus tôt. Remplace celui d'avant. */
  private async rappel(commande: Commande): Promise<string> {
    if (commande.rappel) await this.deps.oublierRappel(commande.rappel).catch(() => undefined);
    let pose: string | null = null;
    let dit = '';
    if (commande.livraison && commande.etat === 'prise') {
      const jour = new Date(commande.livraison.at);
      const neuf = new Date(jour.getFullYear(), jour.getMonth(), jour.getDate(), 9).getTime();
      const avant = commande.livraison.heure ? commande.livraison.at - 3_600_000 : neuf;
      const at = [Math.min(neuf, avant), avant].find((one) => one > this.now());
      if (at === undefined) dit = ' C’est trop proche pour un rappel : je n’en pose pas.';
      else {
        pose = await this.deps.rappeler(at, `livrer ${direLignes(commande.lignes.map((one) => ({ ...one, prix: null })))}${commande.client ? ` (${commande.client})` : ''}`).catch(() => null);
        const heure = new Date(at);
        dit = pose ? ` Je te le rappelle ${direJourLivraison(at, this.now())} à ${heure.getHours()} h${heure.getMinutes() ? ` ${String(heure.getMinutes()).padStart(2, '0')}` : ''}.` : ' Mais je n’ai pas réussi à poser le rappel.';
      }
    }
    if (pose === commande.rappel) return dit;
    try {
      await this.garder({ ...commande, rappel: pose });
    } catch {
      // La commande, elle, est déjà écrite : seul le rappel manque.
      if (pose) await this.deps.oublierRappel(pose).catch(() => undefined);
      return ' Mais je n’ai pas réussi à poser le rappel.';
    }
    return dit;
  }

  private async ordre(ordre: OrdreCommande, appareil: string, conversation: string, derniere?: string): Promise<string | null> {
    const { commandes } = await this.charger();
    const now = this.now();
    switch (ordre.sorte) {
      case 'vente':
        return this.vente(ordre.brouillon, appareil, conversation);
      case 'bilan': {
        const periode = this.periode(ordre.mois);
        return direBilan(bilanCommandes(commandes, periode), periode.nom);
      }
      case 'liste': {
        if (ordre.etat) {
          const nom = ordre.etat === 'annulee' ? 'annulée' : 'livrée';
          const elles = commandes.filter((one) => one.etat === ordre.etat).reverse();
          if (!elles.length) return `Aucune commande ${nom} dans ton carnet.`;
          const autres = elles.length - DITES;
          return `${elles.length > 1 ? `${elles.length} commandes ${nom}s` : `Une commande ${nom}`} : ${elles.slice(0, DITES).map((one) => direCommande(one, now)).join(' ; ')}${autres > 0 ? ` ; et ${autres} de plus, dans le tableau (« exporte mes commandes »)` : ''}.`;
        }
        const reste = commandesALivrer(commandes);
        if (!reste.length) return commandes.length ? 'Tu n’as plus rien à livrer.' : 'Tu n’as encore noté aucune commande. Dis par exemple « j’ai vendu deux bandeaux, trente euros en tout, à livrer vendredi ».';
        const suite = reste.length - DITES;
        return `${reste.length > 1 ? `${reste.length} commandes à livrer` : 'Une commande à livrer'} : ${reste.slice(0, DITES).map((one) => direCommande(one, now)).join(' ; ')}${suite > 0 ? ` ; et ${suite} de plus, dans le tableau (« exporte mes commandes »)` : ''}.`;
      }
      case 'exporter':
        return this.exporter(commandes);
      case 'faux':
        return derniere ? this.demanderChamp(null, appareil, conversation, derniere) : null;
      case 'pas-compris':
        // La commande reste celle dont on parle : il peut redire.
        if (derniere) this.juste(appareil, conversation, derniere);
        return 'Je n’ai pas compris la correction : rien n’a changé. Redis juste ce qui est bon, « non, 35 euros » ou « non, samedi » par exemple.';
      default: {
        // Aucune commande notée : « annule la commande » parle d'autre chose.
        if (!commandes.length) return null;
        // « Ma commande est livrée », sans dire laquelle : un colis reçu, peut-être.
        if (ordre.sorte === 'livree' && !ordre.cible && !derniere) return null;
        const visee = this.viser(commandes, ordre, conversation, derniere);
        if (typeof visee === 'string') return visee;
        if (Array.isArray(visee)) {
          // La question est retenue : « les stickers » y répond.
          const geste = ordre.sorte === 'corriger' ? { ordre } : { geste: ordre.sorte };
          this.suites.set(appareil, { conversation, jusqua: now + QUESTION_MS, laquelle: { ids: visee.map((one) => one.id), dit: '', ...geste } });
          return `Tu en as ${visee.length} : ${visee.slice(0, 4).map((one) => direCommande(one, now)).join(' ; ')}. Laquelle ? Redis-le avec le nom ou l’article.`;
        }
        return this.changer(visee, ordre, appareil, conversation);
      }
    }
  }

  private periode(mois: Extract<OrdreCommande, { sorte: 'bilan' }>['mois']): PeriodeCommandes {
    const date = new Date(this.now());
    if (mois === 'jour' || mois === 'semaine') {
      // La semaine commence le lundi.
      const recul = mois === 'jour' ? 0 : (date.getDay() + 6) % 7;
      return { de: new Date(date.getFullYear(), date.getMonth(), date.getDate() - recul).getTime(), a: this.now() + 1, nom: mois === 'jour' ? 'aujourd’hui' : 'cette semaine' };
    }
    if ('ecart' in mois) return moisDe(date.getFullYear(), date.getMonth() + mois.ecart, this.now());
    // « En novembre » : le dernier passé.
    return moisDe(date.getFullYear() - (mois.mois > date.getMonth() ? 1 : 0), mois.mois, this.now());
  }

  /** La commande visée, ou ce qu'il faut répondre. Plusieurs possibles : jamais devinée. */
  private viser(commandes: readonly Commande[], ordre: Exclude<OrdreCommande, { sorte: 'vente' | 'bilan' | 'liste' | 'exporter' | 'pas-compris' | 'faux' }>, conversation: string, derniere?: string): Commande | Commande[] | string {
    const etats: Commande['etat'][] = ordre.sorte === 'reprendre' ? ['annulee'] : ordre.sorte === 'annuler' ? ['prise', 'livree'] : ordre.sorte === 'livree' ? ['prise'] : ['prise', 'livree'];
    const trouvees = chercherCommandes(commandes, ordre.cible, etats);
    const sorte = ordre.sorte === 'reprendre' ? 'commande annulée' : 'commande';
    if (!trouvees.length) return ordre.cible ? `Je ne trouve pas de ${sorte} pour « ${ordre.cible} ».` : `Je ne trouve pas de ${sorte}.`;
    if (trouvees.length === 1) return trouvees[0]!;
    if (!ordre.cible) {
      const changee = (one: Commande): number => one.avant.at(-1)?.jusqua ?? one.priseLe;
      const dite = 'derniere' in ordre && ordre.derniere;
      // Celle dont on vient de parler passe avant la dernière annulée.
      const courante = ordre.sorte === 'reprendre' && !dite ? trouvees.find((one) => one.id === this.courantes.get(conversation)) : undefined;
      if (courante) return courante;
      if (dite || ordre.sorte === 'reprendre') return ordre.sorte === 'reprendre' ? [...trouvees].sort((a, b) => changee(b) - changee(a))[0]! : trouvees[0]!;
      const celleCi = trouvees.find((one) => one.id === derniere);
      if (celleCi) return celleCi;
    }
    return trouvees;
  }

  private async changer(commande: Commande, ordre: Exclude<OrdreCommande, { sorte: 'vente' | 'bilan' | 'liste' | 'exporter' | 'pas-compris' | 'faux' }>, appareil: string, conversation: string): Promise<string> {
    const now = this.now();
    const discussion = { id: conversation, le: now };
    let neuve: Commande;
    let dit: string;
    if (ordre.sorte === 'corriger') {
      const lu = corrigerCommande(commande, ordre.change);
      this.juste(appareil, conversation, commande.id);
      if ('flou' in lu) {
        if (lu.prix !== undefined) this.suites.set(appareil, { conversation, jusqua: now + QUESTION_MS, derniere: commande.id, prix: lu.prix, change: ordre.change });
        else if (ordre.change.jourFlou) this.suites.set(appareil, { conversation, jusqua: now + QUESTION_MS, derniere: commande.id, change: ordre.change });
        else if (ordre.change.nombre !== undefined) this.suites.set(appareil, { conversation, jusqua: now + QUESTION_MS, derniere: commande.id, nombre: ordre.change.nombre, change: ordre.change });
        return lu.flou;
      }
      neuve = changerCommande(commande, { ...(lu.contenu satisfies ContenuCommande), discussion }, now);
      dit = `C’est corrigé : ${direCommande(neuve, now)}.`;
    } else {
      neuve = changerCommande(commande, { etat: ordre.sorte === 'annuler' ? 'annulee' : ordre.sorte === 'reprendre' ? (commande.avant.at(-1)?.etat === 'livree' ? 'livree' : 'prise') : 'livree', discussion }, now);
      const quoi = direCommande(commande, now);
      dit = ordre.sorte === 'annuler' ? `C’est annulé : ${quoi}. Elle reste dans le carnet : dis « remets la commande » pour la reprendre.` : ordre.sorte === 'reprendre' ? `Elle est de retour : ${quoi}.` : `Livrée : ${quoi}.`;
    }
    await this.garder(neuve);
    const memeJour = neuve.livraison?.at === commande.livraison?.at && neuve.etat === commande.etat && sansPrix(neuve) === sansPrix(commande);
    const rappel = memeJour ? '' : await this.rappel(neuve);
    if (ordre.sorte !== 'annuler') this.juste(appareil, conversation, commande.id);
    // Annulée, elle reste celle dont on parle (« elle est annulée ? »), mais « non, 35 euros » ne la corrige plus.
    else {
      this.courantes.set(conversation, commande.id);
      this.depuis.set(conversation, { etat: 'calme', suspens: false });
    }
    return `${dit}${rappel}${ordre.sorte === 'livree' || totalCommande(neuve) === totalCommande(commande) && neuve.etat === commande.etat ? '' : ` ${await this.ceMois()}`}`;
  }

  private async exporter(commandes: readonly Commande[]): Promise<string> {
    if (!commandes.length) return 'Tu n’as encore noté aucune commande : il n’y a rien à mettre dans un tableau.';
    const dossier = join(this.deps.documents(), DOSSIER_EXPORT);
    const date = new Date(this.now());
    const deux = (value: number): string => String(value).padStart(2, '0');
    const nom = `commandes-${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}-${deux(date.getHours())}h${deux(date.getMinutes())}.csv`;
    await mkdir(dossier, { recursive: true });
    await writeFile(join(dossier, nom), tableauCsv(commandes), 'utf8');
    return `Le tableau est prêt : « ${nom} », dans Documents, dossier « ${DOSSIER_EXPORT} ». C’est ton carnet, pas une comptabilité officielle.`;
  }
}
