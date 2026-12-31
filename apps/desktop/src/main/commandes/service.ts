/**
 * Les commandes notées à la voix (carte 15b) : `userData/commandes/commandes.json`. Seul le rappel de livraison en sort
 * (l'article et le nom), vers les rappels du PC.
 *
 * - Lues par règles, avant tout modèle ; les totaux sont calculés par du code, en centimes.
 * - Ce qui est flou est demandé, une chose à la fois ; la question ne vaut que pour la phrase d'après, sur le même appareil.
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
  direJourLivraison,
  direLignes,
  choisirPrixOuNombre,
  lireCommande,
  lireSortePrix,
  toPhrase,
  moisDe,
  questionVente,
  recaler,
  tableauCsv,
  totalCommande,
  type BilanCommandes,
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
}

export type PhraseCommande = { sorte: 'suite'; brouillon: Brouillon | 'laisse' }
  /** Une réponse pas comprise : la question est redite. */
  | { sorte: 'encore' } | { sorte: 'ordre'; ordre: OrdreCommande };

/** Ce que dit le rappel : un prix corrigé ne le change pas. */
const sansPrix = ({ lignes, client }: ContenuCommande): string => JSON.stringify([lignes.map(({ quantite, quoi }) => [quantite, quoi]), client]);

export class CommandesService {
  private carnet: CarnetCommandes | null = null;
  private file: Promise<unknown> = Promise.resolve();
  private readonly suites = new Map<string, Suite>();

  constructor(private readonly deps: CommandesDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private suite(appareil: string, conversation: string | null): Suite | null {
    const suite = this.suites.get(appareil);
    return suite && this.now() < suite.jusqua && (!conversation || conversation === suite.conversation) ? suite : null;
  }

  /** Cette phrase parle-t-elle des commandes ? Rien n'est changé. */
  regarde(dit: string, appareil: string, conversation: string | null): PhraseCommande | null {
    const suite = this.suite(appareil, conversation);
    if (suite?.vente) {
      const brouillon = completerVente(suite.vente.brouillon, suite.vente.question, dit, new Date(this.now()));
      if (brouillon === 'encore') return { sorte: 'encore' };
      if (brouillon) return { sorte: 'suite', brouillon };
    }
    const sorte = suite?.prix !== undefined ? lireSortePrix(toPhrase(dit).plain) : null;
    if (sorte) return { sorte: 'ordre', ordre: { sorte: 'corriger', cible: '', change: { ...suite!.change, nombre: undefined, prix: { centimes: suite!.prix!, sorte } } } };
    const choix = suite?.nombre !== undefined ? choisirPrixOuNombre(dit, suite.nombre) : null;
    if (choix) return { sorte: 'ordre', ordre: { sorte: 'corriger', cible: '', change: { ...suite!.change, nombre: undefined, ...choix } } };
    const jour = suite?.change?.jourFlou ? this.jourRepondu(suite, dit) : null;
    if (jour) return { sorte: 'ordre', ordre: jour };
    const ordre = lireCommande(dit, new Date(this.now()), this.contenu(suite?.derniere));
    return ordre && { sorte: 'ordre', ordre };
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
        if (phrase.sorte === 'suite') return phrase.brouillon === 'laisse' ? 'D’accord, je n’ai rien noté. Redis-la-moi en entier si tu veux que je la note.' : await this.vente(phrase.brouillon, appareil, conversation);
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

  private async charger(): Promise<CarnetCommandes> {
    if (this.carnet) return this.carnet;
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
      this.suites.set(appareil, { conversation, jusqua: this.now() + QUESTION_MS, vente: { brouillon, question: manque.question } });
      return manque.dite;
    }
    // Lu avant tout : un carnet illisible n'est jamais remplacé.
    await this.charger();
    const now = this.now();
    const contenu = contenuVente(brouillon);
    const commande: Commande = { ...contenu, id: randomBytes(6).toString('hex'), priseLe: brouillon.ilYA ? new Date(new Date(now).setDate(new Date(now).getDate() - brouillon.ilYA)).getTime() : now, etat: 'prise', dit: brouillon.dit, rappel: null, avant: [] };
    await this.garder(commande);
    const rappel = await this.rappel(commande);
    this.juste(appareil, conversation, commande.id);
    return `C’est noté : ${direCommande(contenu, now)}${brouillon.ilYA ? `, vendu ${brouillon.ilYA === 1 ? 'hier' : 'avant-hier'}` : ''}.${rappel} ${await this.ceMois()}`.trim();
  }

  private juste(appareil: string, conversation: string, derniere: string): void {
    this.suites.set(appareil, { conversation, jusqua: this.now() + CORRECTION_MS, derniere });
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
        const reste = commandesALivrer(commandes);
        if (!reste.length) return commandes.length ? 'Tu n’as plus rien à livrer.' : 'Tu n’as encore noté aucune commande. Dis par exemple « j’ai vendu deux bandeaux, trente euros en tout, à livrer vendredi ».';
        const suite = reste.length - DITES;
        return `${reste.length > 1 ? `${reste.length} commandes à livrer` : 'Une commande à livrer'} : ${reste.slice(0, DITES).map((one) => direCommande(one, now)).join(' ; ')}${suite > 0 ? ` ; et ${suite} de plus, dans le tableau (« exporte mes commandes »)` : ''}.`;
      }
      case 'exporter':
        return this.exporter(commandes);
      case 'pas-compris':
        // La commande reste celle dont on parle : il peut redire.
        if (derniere) this.juste(appareil, conversation, derniere);
        return 'Je n’ai pas compris la correction : rien n’a changé. Redis juste ce qui est bon, « non, 35 euros » ou « non, samedi » par exemple.';
      default: {
        // Aucune commande notée : « annule la commande » parle d'autre chose.
        if (!commandes.length) return null;
        // « Ma commande est livrée », sans dire laquelle : un colis reçu, peut-être.
        if (ordre.sorte === 'livree' && !ordre.cible && !derniere) return null;
        const visee = this.viser(commandes, ordre, derniere);
        if (typeof visee === 'string') return visee;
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
  private viser(commandes: readonly Commande[], ordre: Exclude<OrdreCommande, { sorte: 'vente' | 'bilan' | 'liste' | 'exporter' | 'pas-compris' }>, derniere?: string): Commande | string {
    const etats: Commande['etat'][] = ordre.sorte === 'reprendre' ? ['annulee'] : ordre.sorte === 'annuler' ? ['prise', 'livree'] : ordre.sorte === 'livree' ? ['prise'] : ['prise', 'livree'];
    const trouvees = chercherCommandes(commandes, ordre.cible, etats);
    const sorte = ordre.sorte === 'reprendre' ? 'commande annulée' : 'commande';
    if (!trouvees.length) return ordre.cible ? `Je ne trouve pas de ${sorte} pour « ${ordre.cible} ».` : `Je ne trouve pas de ${sorte}.`;
    if (trouvees.length === 1) return trouvees[0]!;
    if (!ordre.cible) {
      const changee = (one: Commande): number => one.avant.at(-1)?.jusqua ?? one.priseLe;
      const dite = 'derniere' in ordre && ordre.derniere;
      if (dite || ordre.sorte === 'reprendre') return ordre.sorte === 'reprendre' ? [...trouvees].sort((a, b) => changee(b) - changee(a))[0]! : trouvees[0]!;
      const celleCi = trouvees.find((one) => one.id === derniere);
      if (celleCi) return celleCi;
    }
    return `Tu en as ${trouvees.length} : ${trouvees.slice(0, 4).map((one) => direCommande(one, this.now())).join(' ; ')}. Laquelle ? Redis-le avec le nom ou l’article.`;
  }

  private async changer(commande: Commande, ordre: Exclude<OrdreCommande, { sorte: 'vente' | 'bilan' | 'liste' | 'exporter' | 'pas-compris' }>, appareil: string, conversation: string): Promise<string> {
    const now = this.now();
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
      neuve = changerCommande(commande, lu.contenu satisfies ContenuCommande, now);
      dit = `C’est corrigé : ${direCommande(neuve, now)}.`;
    } else {
      neuve = changerCommande(commande, { etat: ordre.sorte === 'annuler' ? 'annulee' : ordre.sorte === 'reprendre' ? (commande.avant.at(-1)?.etat === 'livree' ? 'livree' : 'prise') : 'livree' }, now);
      const quoi = direCommande(commande, now);
      dit = ordre.sorte === 'annuler' ? `C’est annulé : ${quoi}. Elle reste dans le carnet : dis « remets la commande » pour la reprendre.` : ordre.sorte === 'reprendre' ? `Elle est de retour : ${quoi}.` : `Livrée : ${quoi}.`;
    }
    await this.garder(neuve);
    const memeJour = neuve.livraison?.at === commande.livraison?.at && neuve.etat === commande.etat && sansPrix(neuve) === sansPrix(commande);
    const rappel = memeJour ? '' : await this.rappel(neuve);
    if (ordre.sorte !== 'annuler') this.juste(appareil, conversation, commande.id);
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
