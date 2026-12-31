/**
 * Les tickets et factures en photo (carte 15f) : `userData/depenses/depenses.json`, et les photos à côté, sur ce PC.
 *
 * - Rien n'est rangé sans son oui ; un montant douteux est demandé, jamais deviné (`packages/core/src/depenses/controle.ts`).
 * - « C'est rangé » n'est dit qu'après avoir relu le fichier et la photo. Rien n'est effacé pour de bon.
 * - Avant ce oui, la photo n'est qu'en mémoire, dix minutes au plus. S'il parle d'autre chose, le ticket attend « range le
 *   ticket » : un « oui » dit plus tard ne le range pas. Une correction après coup est relue avant d'être écrite.
 * - Aucun nom ni montant dans un journal ; la session marque le tour privé.
 */
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  bilanDepenses,
  carnetDepensesSchema,
  changerDepense,
  chercherDepenses,
  completerDepense,
  confronter,
  depenseSchema,
  direBilanDepenses,
  direDepense,
  direSolde,
  doublonDe,
  lireCorrection,
  lireOrdreDepense,
  appliquerDit,
  periodeDepenses,
  plainOf,
  questionDepense,
  tableauDepenses,
  type BrouillonDepense,
  type CarnetDepenses,
  type Depense,
  type OrdreDepense,
  type PeriodeCommandes,
  type QuestionDepense,
  type TypeImage,
} from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import type { LireTicket } from './lireTicket.js';

const lire = jsonParser((data) => carnetDepensesSchema.parse(data));
const QUESTION_MS = 10 * 60_000;
const DITES = 5;
const REPRENDRE = /^(?:(?:jarvis|et|bon|alors|maintenant) )*(?:range|reprends|montre)(?: moi)? (?:le |ce |mon |la |cette )?(?:ticket|facture|recu|depense)(?: (?:maintenant|s il te plait|merci|jarvis))*$/;
export const DOSSIER_DEPENSES = 'Dépenses de Jarvis';
const ORIGINAUX = 'Garde bien le papier : ma photo ne le remplace pas.';

export interface DepensesDeps {
  dir(): string;
  /** Le dossier Documents. */
  documents(): string;
  lireTicket: LireTicket;
  /** Les ventes notées (carte 15b) sur la même période. */
  ventes(periode: PeriodeCommandes): Promise<{ centimes: number; sansPrix: number }>;
  now?(): number;
  log?(line: string): void;
}

interface Photo {
  octets: Uint8Array;
  type: TypeImage;
  empreinte: string;
}

/** Ce que Jarvis attend sur un appareil. */
interface Suite {
  conversation: string;
  jusqua: number;
  /** Un ticket lu, pas encore rangé. */
  ticket?: { brouillon: BrouillonDepense; question: QuestionDepense; photo: Photo; /** La dépense ressemblante déjà montrée. */ vu: string | null };
  /** Il a parlé d'autre chose : seul « range le ticket » le reprend. */
  enAttente?: true;
  /** Une correction de `derniere`, à confirmer. */
  change?: Correction;
  /** La dépense qu'il vient de ranger : « le total, c'est 40 euros » parle d'elle. */
  derniere?: string;
}

type Correction = Exclude<ReturnType<typeof lireCorrection>, 'faux' | null>;
export type PhraseDepense =
  | { sorte: 'suite'; reponse: Exclude<ReturnType<typeof completerDepense>, null> }
  | { sorte: 'reprendre' }
  | { sorte: 'corriger'; change: Correction }
  | { sorte: 'confirmer'; oui: boolean }
  | { sorte: 'ordre'; ordre: OrdreDepense };

export class DepensesService {
  private carnet: CarnetDepenses | null = null;
  private file: Promise<unknown> = Promise.resolve();
  private readonly suites = new Map<string, Suite>();

  constructor(private readonly deps: DepensesDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private suite(appareil: string, conversation: string | null): Suite | null {
    const suite = this.suites.get(appareil);
    return suite && this.now() < suite.jusqua && (!conversation || conversation === suite.conversation) ? suite : null;
  }

  /** Cette phrase parle-t-elle des dépenses ? Rien n'est changé. */
  regarde(dit: string, appareil: string, conversation: string | null, estUnOrdre?: (text: string) => boolean): PhraseDepense | null {
    const suite = this.suite(appareil, conversation);
    if (suite?.ticket && REPRENDRE.test(plainOf(dit))) return { sorte: 'reprendre' };
    if (suite?.ticket && !suite.enAttente) {
      const reponse = completerDepense(suite.ticket.brouillon, suite.ticket.question, dit, this.now(), estUnOrdre);
      if (reponse) return { sorte: 'suite', reponse };
    }
    if (suite?.change && /^(?:oui|ouais|ok|c est (?:bon|ca)|d accord|vas y|non|nan)(?: (?:merci|jarvis))*$/.test(plainOf(dit))) return { sorte: 'confirmer', oui: !/^(?:non|nan)/.test(plainOf(dit)) };
    const change = suite?.derniere && !estUnOrdre?.(dit) ? lireCorrection(dit, this.now(), this.carnet?.depenses.find((one) => one.id === suite.derniere)?.total ?? null) : null;
    if (change && change !== 'faux') return { sorte: 'corriger', change };
    const ordre = lireOrdreDepense(dit);
    return ordre && { sorte: 'ordre', ordre };
  }

  /** Une autre phrase est passée : la question ne vaut plus. Le ticket lu attend encore un peu « range le ticket ». */
  oublie(appareil: string): void {
    const suite = this.suites.get(appareil);
    if (suite?.ticket) suite.enAttente = true;
    else this.suites.delete(appareil);
  }

  /** La lecture a été arrêtée : rien ne reste. */
  jette(appareil: string): void {
    this.suites.delete(appareil);
  }

  private poser(appareil: string, suite: Suite): void {
    this.suites.set(appareil, suite);
    // La photo quitte la mémoire à l'heure, même si plus personne ne parle.
    setTimeout(() => this.suites.get(appareil) === suite && this.suites.delete(appareil), QUESTION_MS).unref();
  }

  /** Une photo de ticket : lue deux fois, contrôlée, montrée. Rien n'est écrit. `signal` coupé : rien n'est demandé. */
  async photo(octets: Uint8Array, type: TypeImage, lieu: { appareil: string; conversation: string }, avance: (message: string) => void, signal?: AbortSignal): Promise<string> {
    this.suites.delete(lieu.appareil);
    const empreinte = createHash('sha256').update(octets).digest('hex');
    const { depenses } = await this.charger();
    const deja = depenses.find((one) => one.etat === 'rangee' && one.empreinte === empreinte);
    if (deja) return `Cette photo est déjà rangée : ${direDepense(deja)}. Je n’ai rien ajouté.`;
    const lu = await this.deps.lireTicket(octets, avance, signal);
    if (signal?.aborted) return '';
    if (!lu) return 'Je n’arrive pas à lire ce ticket. Reprends la photo bien à plat, de près, avec de la lumière.';
    return this.demander({ brouillon: confronter(lu.a, lu.b, this.now()), photo: { octets, type, empreinte } }, lieu.appareil, lieu.conversation);
  }

  /** `null` : rien à en faire ici, la phrase suit son chemin. */
  repond(phrase: PhraseDepense, appareil: string, conversation: string): Promise<string | null> {
    const avant = this.suite(appareil, conversation);
    this.suites.delete(appareil);
    // Une à la fois : deux appareils ne se marchent pas dessus.
    const suivant = this.file.then(async () => {
      try {
        if (phrase.sorte === 'ordre') {
          const dit = await this.ordre(phrase.ordre, appareil, conversation);
          if (!avant?.ticket) return dit;
          this.suites.set(appareil, { ...avant, enAttente: true });
          return dit && `${dit} Ton ticket n’est pas encore rangé : dis « range le ticket » pour y revenir.`;
        }
        if (phrase.sorte === 'reprendre') return avant?.ticket ? await this.demander(avant.ticket, appareil, conversation) : null;
        if (phrase.sorte === 'confirmer') return avant?.derniere && avant.change ? (phrase.oui ? await this.corriger(avant.derniere, avant.change, appareil, conversation) : 'D’accord, rien n’a changé.') : null;
        if (phrase.sorte === 'corriger') return avant?.derniere ? await this.proposer(avant.derniere, phrase.change, appareil, conversation) : null;
        return avant?.ticket ? await this.suivre(phrase.reponse, avant.ticket, appareil, conversation) : null;
      } catch (error) {
        this.deps.log?.(`[depenses] ${error instanceof Error ? `${error.name} ${(error as NodeJS.ErrnoException).code ?? ''}`.trim() : 'erreur'}`);
        this.carnet = null;
        // Le ticket lu n'est pas perdu : « range » réessaie.
        if (avant?.ticket) this.suites.set(appareil, avant);
        return `Je n’ai pas réussi : le fichier de tes dépenses ne s’est pas écrit ou ne se lit pas. Rien n’a changé.${avant?.ticket ? ' Dis « range » pour réessayer.' : ''}`;
      }
    });
    this.file = suivant;
    return suivant;
  }

  private async demander(ticket: { brouillon: BrouillonDepense; photo: Photo }, appareil: string, conversation: string, avant = ''): Promise<string> {
    const pareil = doublonDe((await this.charger()).depenses, ticket.brouillon);
    const { question, dite } = questionDepense(ticket.brouillon, pareil ? direDepense(pareil) : null);
    this.poser(appareil, { conversation, jusqua: this.now() + QUESTION_MS, ticket: { brouillon: ticket.brouillon, photo: ticket.photo, question, vu: pareil?.id ?? null } });
    return `${avant}${dite}`;
  }

  private async suivre(reponse: Extract<PhraseDepense, { sorte: 'suite' }>['reponse'], ticket: NonNullable<Suite['ticket']>, appareil: string, conversation: string): Promise<string> {
    if (reponse === 'laisse') return 'D’accord, je n’ai rien rangé et je ne garde pas la photo.';
    if (reponse === 'encore') return this.demander(ticket, appareil, conversation, 'Je n’ai pas compris ta réponse. ');
    if (reponse === 'quoi') {
      this.poser(appareil, { conversation, jusqua: this.now() + QUESTION_MS, ticket: { ...ticket, question: 'quoi' } });
      return 'Qu’est-ce qui est faux ? Dis par exemple « le total, c’est 42,90 », « la date, c’est hier », ou « laisse tomber ».';
    }
    if (reponse === 'ranger') return this.ranger(ticket, appareil, conversation);
    return this.demander({ ...ticket, brouillon: reponse }, appareil, conversation);
  }

  private async charger(): Promise<CarnetDepenses> {
    if (this.carnet) return this.carnet;
    const lu = await readStateFile(join(this.deps.dir(), 'depenses.json'), lire);
    // Illisible et sans copie : le dire, plutôt que repartir d'un carnet vide avec un total faux.
    if (lu.status === 'damaged') throw new Error('carnet illisible');
    return (this.carnet = lu.status === 'absent' ? { version: 1, depenses: [] } : lu.value);
  }

  /** Écrit, puis relit sur le disque : « c'est rangé » est vrai ou n'est pas dit. */
  private async garder(depense: Depense): Promise<void> {
    const { depenses } = await this.charger();
    const connue = depenses.some((one) => one.id === depense.id);
    const neuf: CarnetDepenses = { version: 1, depenses: connue ? depenses.map((one) => (one.id === depense.id ? depense : one)) : [...depenses, depense] };
    const fichier = join(this.deps.dir(), 'depenses.json');
    await mkdir(this.deps.dir(), { recursive: true });
    await writeStateFile(fichier, `${JSON.stringify(neuf, null, 2)}\n`, { parse: lire });
    const relu = await readStateFile(fichier, lire);
    if (relu.status !== 'ok' || JSON.stringify(relu.value.depenses.find((one) => one.id === depense.id)) !== JSON.stringify(depenseSchema.parse(depense))) throw new Error('carnet non relu');
    this.carnet = relu.value;
  }

  private async ranger({ brouillon, photo, vu }: NonNullable<Suite['ticket']>, appareil: string, conversation: string): Promise<string> {
    const { fournisseur, date, total, tva, prouve, tvaDouteuse } = brouillon;
    if (fournisseur === null || date === null || total === null || tvaDouteuse) return this.demander({ brouillon, photo }, appareil, conversation);
    // Lu avant tout : un carnet illisible n'est jamais remplacé.
    const { depenses } = await this.charger();
    // Rangé entre-temps depuis un autre appareil.
    const deja = depenses.find((one) => one.etat === 'rangee' && one.empreinte === photo.empreinte);
    if (deja) return `Cette photo est déjà rangée : ${direDepense(deja)}. Je n’ai rien ajouté.`;
    const pareil = doublonDe(depenses, brouillon);
    if (pareil && pareil.id !== vu) return this.demander({ brouillon, photo }, appareil, conversation);
    const premiere = !depenses.length;
    const id = randomBytes(6).toString('hex');
    const nom = `${id}.${photo.type === 'image/png' ? 'png' : 'jpg'}`;
    const dossier = join(this.deps.dir(), 'photos');
    await mkdir(dossier, { recursive: true });
    await writeFile(join(dossier, nom), photo.octets, { flag: 'wx' });
    if (createHash('sha256').update(await readFile(join(dossier, nom))).digest('hex') !== photo.empreinte) throw new Error('photo non relue');
    const depense: Depense = { id, fournisseur, date, total, tva, etat: 'rangee', rangeeLe: this.now(), prouve, photo: nom, empreinte: photo.empreinte, avant: [] };
    await this.garder(depense);
    this.poser(appareil, { conversation, jusqua: this.now() + QUESTION_MS, derniere: id });
    return `C’est rangé, avec sa photo : ${direDepense(depense)}. ${await this.duMois(date)}${premiere ? ` ${ORIGINAUX}` : ''}`;
  }

  /** Le total du mois du ticket. */
  private async duMois(date: number): Promise<string> {
    const now = new Date(this.now());
    const jour = new Date(date);
    const periode = periodeDepenses({ ecart: (jour.getFullYear() - now.getFullYear()) * 12 + jour.getMonth() - now.getMonth() }, this.now());
    return direBilanDepenses(bilanDepenses((await this.charger()).depenses, periode), periode.nom);
  }

  /** La dépense telle qu'elle serait, ou ce qu'il faut répondre. */
  private async corrigee(id: string, change: Correction): Promise<{ avant: Depense; apres: Depense } | string> {
    const avant = (await this.charger()).depenses.find((one) => one.id === id && one.etat === 'rangee');
    if (!avant) return 'Je ne retrouve plus cette dépense : rien n’a changé.';
    const lu = appliquerDit({ ...avant, totauxLus: [], pourquoi: null, tvaDouteuse: false, taxes: null, autreMonnaie: null, avoir: false }, change);
    if (change.tva && lu.tva === null) return 'Cette TVA est trop grande pour ce total : rien n’a changé.';
    return { avant, apres: changerDepense(avant, { fournisseur: lu.fournisseur!, date: lu.date!, total: lu.total!, tva: lu.tva, prouve: lu.prouve }, this.now()) };
  }

  /** Déjà rangée : la phrase parlait peut-être d'autre chose, rien ne change sans son oui. */
  private async proposer(id: string, change: Correction, appareil: string, conversation: string): Promise<string> {
    const lu = await this.corrigee(id, change);
    if (typeof lu === 'string') return lu;
    this.poser(appareil, { conversation, jusqua: this.now() + QUESTION_MS, derniere: id, change });
    // Une TVA qui ne va plus avec le total devient inconnue : c'est dit.
    return `Je corrige la dépense que tu viens de ranger ? Elle devient : ${direDepense(lu.apres)}${lu.avant.tva !== null && lu.apres.tva === null ? ', TVA inconnue (celle d’avant n’irait plus avec ce total)' : ''}.`;
  }

  private async corriger(id: string, change: Correction, appareil: string, conversation: string): Promise<string> {
    const lu = await this.corrigee(id, change);
    if (typeof lu === 'string') return lu;
    await this.garder(lu.apres);
    this.poser(appareil, { conversation, jusqua: this.now() + QUESTION_MS, derniere: id });
    return `C’est corrigé : ${direDepense(lu.apres)}. ${await this.duMois(lu.apres.date)}`;
  }

  private async ordre(ordre: OrdreDepense, appareil: string, conversation: string): Promise<string | null> {
    const { depenses } = await this.charger();
    const now = this.now();
    switch (ordre.sorte) {
      case 'bilan': {
        const periode = periodeDepenses(ordre.periode, now);
        return depenses.length ? direBilanDepenses(bilanDepenses(depenses, periode), periode.nom) : 'Tu n’as encore rangé aucun ticket. Envoie-moi une photo avec « range ce ticket ».';
      }
      case 'solde': {
        const periode = periodeDepenses(ordre.periode, now);
        return direSolde(await this.deps.ventes(periode), bilanDepenses(depenses, periode), periode.nom);
      }
      case 'liste': {
        const vues = depenses.filter((one) => one.etat === 'rangee').sort((a, b) => b.date - a.date);
        if (!vues.length) return 'Tu n’as encore rangé aucun ticket. Envoie-moi une photo avec « range ce ticket ».';
        const reste = vues.length - DITES;
        return `${vues.length > 1 ? 'Tes dernières dépenses' : 'Ta seule dépense'} : ${vues.slice(0, DITES).map(direDepense).join(' ; ')}${reste > 0 ? ` ; et ${reste} de plus, dans le tableau (« exporte mes dépenses »)` : ''}.`;
      }
      case 'exporter':
        return this.exporter(depenses);
      default: {
        // Aucune dépense rangée : la phrase parle d'autre chose.
        if (!depenses.length) return null;
        const annule = ordre.sorte === 'annuler';
        const trouvees = chercherDepenses(depenses, ordre.cible, annule ? 'rangee' : 'annulee');
        const sorte = annule ? 'dépense' : 'dépense annulée';
        if (!trouvees.length) return ordre.cible ? `Je ne trouve pas de ${sorte} pour « ${ordre.cible} ».` : `Je ne trouve pas de ${sorte}.`;
        if (ordre.cible && trouvees.length > 1) return `Tu en as ${trouvees.length} : ${trouvees.slice(0, 4).map(direDepense).join(' ; ')}. Je n’ai rien changé : je ne sais ${annule ? 'annuler' : 'remettre'} que la dernière, ou celle d’un fournisseur qui n’en a qu’une.`;
        // La dernière rangée ; pour la reprise, la dernière annulée.
        const visee = annule ? trouvees[0]! : [...trouvees].sort((a, b) => b.avant.at(-1)!.jusqua - a.avant.at(-1)!.jusqua)[0]!;
        const neuve = changerDepense(visee, { etat: annule ? 'annulee' : 'rangee' }, now);
        await this.garder(neuve);
        if (!annule) this.poser(appareil, { conversation, jusqua: now + QUESTION_MS, derniere: neuve.id });
        return `${annule ? `C’est annulé : ${direDepense(visee)}. Elle reste dans le carnet : dis « remets la dépense » pour la reprendre.` : `Elle est de retour : ${direDepense(visee)}.`} ${await this.duMois(visee.date)}`;
      }
    }
  }

  private async exporter(depenses: readonly Depense[]): Promise<string> {
    if (!depenses.length) return 'Tu n’as encore rangé aucun ticket : il n’y a rien à mettre dans un tableau.';
    const dossier = join(this.deps.documents(), DOSSIER_DEPENSES);
    const date = new Date(this.now());
    const deux = (value: number): string => String(value).padStart(2, '0');
    const nom = `depenses-${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}-${deux(date.getHours())}h${deux(date.getMinutes())}.csv`;
    await mkdir(dossier, { recursive: true });
    await writeFile(join(dossier, nom), tableauDepenses(depenses), 'utf8');
    return `Le tableau est prêt : « ${nom} », dans Documents, dossier « ${DOSSIER_DEPENSES} ». C’est ton carnet, pas une comptabilité officielle : garde les originaux.`;
  }
}
