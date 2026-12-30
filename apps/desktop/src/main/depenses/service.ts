/**
 * Les tickets et factures en photo (carte 15f) : `userData/depenses/depenses.json`, et les photos à côté, sur ce PC.
 *
 * - Rien n'est rangé sans son oui ; un montant douteux est demandé, jamais deviné (`packages/core/src/depenses/controle.ts`).
 * - « C'est rangé » n'est dit qu'après avoir relu le fichier et la photo. Rien n'est effacé pour de bon.
 * - Avant ce oui, la photo n'est qu'en mémoire. Aucun nom ni montant dans un journal ; la session marque le tour privé.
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
  ticket?: { brouillon: BrouillonDepense; question: QuestionDepense; photo: Photo };
  /** La dépense qu'il vient de ranger : « le total, c'est 40 euros » parle d'elle. */
  derniere?: string;
}

type Correction = Exclude<ReturnType<typeof lireCorrection>, 'faux' | null>;
export type PhraseDepense =
  | { sorte: 'suite'; reponse: Exclude<ReturnType<typeof completerDepense>, null> }
  | { sorte: 'corriger'; change: Correction | 'faux' }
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
    if (suite?.ticket) {
      const reponse = completerDepense(suite.ticket.brouillon, suite.ticket.question, dit, this.now(), estUnOrdre);
      if (reponse) return { sorte: 'suite', reponse };
    }
    const change = suite?.derniere ? lireCorrection(dit, this.now()) : null;
    if (change) return { sorte: 'corriger', change };
    const ordre = lireOrdreDepense(dit);
    return ordre && { sorte: 'ordre', ordre };
  }

  /** Une autre phrase est passée : la question ne vaut plus, et la photo quitte la mémoire. */
  oublie(appareil: string): void {
    this.suites.delete(appareil);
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
        if (phrase.sorte === 'ordre') return await this.ordre(phrase.ordre, appareil, conversation);
        if (phrase.sorte === 'corriger') return avant?.derniere ? await this.corriger(avant.derniere, phrase.change, appareil, conversation) : null;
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
    this.suites.set(appareil, { conversation, jusqua: this.now() + QUESTION_MS, ticket: { ...ticket, question } });
    return `${avant}${dite}`;
  }

  private async suivre(reponse: Extract<PhraseDepense, { sorte: 'suite' }>['reponse'], ticket: NonNullable<Suite['ticket']>, appareil: string, conversation: string): Promise<string> {
    if (reponse === 'laisse') return 'D’accord, je n’ai rien rangé et je ne garde pas la photo.';
    if (reponse === 'encore') return this.demander(ticket, appareil, conversation, 'Je n’ai pas compris ta réponse. ');
    if (reponse === 'quoi') {
      this.suites.set(appareil, { conversation, jusqua: this.now() + QUESTION_MS, ticket: { ...ticket, question: 'quoi' } });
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

  private async ranger({ brouillon, photo }: { brouillon: BrouillonDepense; photo: Photo }, appareil: string, conversation: string): Promise<string> {
    const { fournisseur, date, total, tva, prouve, tvaDouteuse } = brouillon;
    if (fournisseur === null || date === null || total === null || tvaDouteuse) return this.demander({ brouillon, photo }, appareil, conversation);
    // Lu avant tout : un carnet illisible n'est jamais remplacé.
    const premiere = !(await this.charger()).depenses.length;
    const id = randomBytes(6).toString('hex');
    const nom = `${id}.${photo.type === 'image/png' ? 'png' : 'jpg'}`;
    const dossier = join(this.deps.dir(), 'photos');
    await mkdir(dossier, { recursive: true });
    await writeFile(join(dossier, nom), photo.octets, { flag: 'wx' });
    if (createHash('sha256').update(await readFile(join(dossier, nom))).digest('hex') !== photo.empreinte) throw new Error('photo non relue');
    const depense: Depense = { id, fournisseur, date, total, tva, etat: 'rangee', rangeeLe: this.now(), prouve, photo: nom, empreinte: photo.empreinte, avant: [] };
    await this.garder(depense);
    this.suites.set(appareil, { conversation, jusqua: this.now() + QUESTION_MS, derniere: id });
    return `C’est rangé, avec sa photo : ${direDepense(depense)}. ${await this.duMois(date)}${premiere ? ` ${ORIGINAUX}` : ''}`;
  }

  /** Le total du mois du ticket. */
  private async duMois(date: number): Promise<string> {
    const now = new Date(this.now());
    const jour = new Date(date);
    const periode = periodeDepenses({ ecart: (jour.getFullYear() - now.getFullYear()) * 12 + jour.getMonth() - now.getMonth() }, this.now());
    return direBilanDepenses(bilanDepenses((await this.charger()).depenses, periode), periode.nom);
  }

  private async corriger(id: string, change: Correction | 'faux', appareil: string, conversation: string): Promise<string> {
    const depense = (await this.charger()).depenses.find((one) => one.id === id && one.etat === 'rangee');
    if (!depense) return 'Je ne retrouve plus cette dépense : rien n’a changé.';
    this.suites.set(appareil, { conversation, jusqua: this.now() + QUESTION_MS, derniere: id });
    if (change === 'faux') return 'Je n’ai pas compris la valeur : rien n’a changé. Dis par exemple « le total, c’est 42,90 ».';
    const lu = appliquerDit({ ...depense, totauxLus: [], pourquoi: null, tvaDouteuse: false, taxes: null, autreMonnaie: null }, change);
    // Une TVA qui ne va plus avec le total devient inconnue : c'est dit.
    if (change.tva && lu.tva === null) return 'Cette TVA est trop grande pour ce total : rien n’a changé.';
    const neuve = changerDepense(depense, { fournisseur: lu.fournisseur!, date: lu.date!, total: lu.total!, tva: lu.tva, prouve: lu.prouve }, this.now());
    await this.garder(neuve);
    return `C’est corrigé : ${direDepense(neuve)}.${depense.tva !== null && neuve.tva === null ? ' La TVA d’avant n’allait plus avec ce total : elle est inconnue.' : ''} ${await this.duMois(neuve.date)}`;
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
        if (!annule) this.suites.set(appareil, { conversation, jusqua: now + QUESTION_MS, derniere: neuve.id });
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
