/**
 * « L'assistant qui sait », branché sur ce PC (`docs/specs/assistant-qui-sait.md`). Jarvis Test
 * seulement, et seulement si le réglage `savoir.enabled` est coché.
 *
 * Ce module donne au cœur (`@jarvis/core`, `savoir/`) ce qu'il lui faut : les fichiers d'état
 * (écriture sûre, hors de `settings.json`), Internet (les mêmes fonctions que la recherche des
 * cotes de l'atelier : moteurs de Jarvis, mêmes gardes que `fetch_page`, lecture de PDF), le modèle
 * local, et Claude en renfort (clé du coffre, registre des dépenses à part de celui des applis).
 *
 * Fichiers, tous dans `userData`, jamais dans le dépôt :
 * - `mon-monde.json` : la fiche ;
 * - `carnet-savoir.json` : le carnet de réponses ;
 * - `savoir/documents/` : les documents ajoutés (copie, texte lu, index) ;
 * - `savoir/renfort.json` et `savoir/compteur.json` : dépenses chez Claude et questions du mois ;
 * - `logs/savoir.jsonl` : le journal des recherches (durée, requêtes, pages écartées et pourquoi,
 *   propositions jetées, extraits retenus). Jamais la question elle-même.
 */
import { appendFile, copyFile, mkdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import {
  callClaude,
  capsSavoir,
  carnetVide,
  compteurSavoir,
  controlerFiche,
  corrigerEntree,
  defineTool,
  detailVeille,
  estDemandeVeille,
  etatVeilleVide,
  lireEtatVeille,
  passerVeille,
  resumeVeille,
  veilleDue,
  DOCUMENT_MAX_CARACTERES,
  DOCUMENTS_MAX,
  documentsPour,
  emptyRenfortLedger,
  exporterCarnet,
  extensionAcceptee,
  extraitsDuDocument,
  ficheVide,
  indexVide,
  lireCarnetSavoir,
  lireFicheMonde,
  lireIndexDocuments,
  lireStatsSavoir,
  marquerRetour,
  parseRenfortLedger,
  sansAccents,
  statsVides,
  supprimerEntree,
  ToolManager,
  tourSavoir,
  type Avancement,
  type CarnetSavoir,
  type ClaudeCaller,
  type CompteurSavoir,
  type ControleFiche,
  type DepsSavoir,
  type DocumentIndexe,
  type EtatVeille,
  type EtatSavoir,
  type FicheMonde,
  type IndexDocuments,
  type RenfortLedger,
  type RetourCarnet,
  type SavoirMessage,
  type Settings,
  type StatsSavoir,
  type ToolCallOutcome,
} from '@jarvis/core';
import { z } from 'zod';
import { texteDuPdf } from '../atelier/pdfTexte.js';
import { readStateFile, writeStateFile } from '../safeFile.js';

export const FICHIER_MONDE = 'mon-monde.json';
export const FICHIER_CARNET_SAVOIR = 'carnet-savoir.json';
export const DOSSIER_SAVOIR = 'savoir';
export const OUTIL_DOCUMENT = 'savoir_indexer_document';

/** Un document : 40 Mo au plus sur le disque. */
const DOCUMENT_MAX_OCTETS = 40_000_000;
/** Le journal des recherches : au-delà, l'ancien est gardé une fois (`.1`) et un nouveau commence. */
const JOURNAL_MAX_OCTETS = 2_000_000;
export const JOURNAL_SAVOIR = join('logs', 'savoir.jsonl');
/** États de discussion gardés en mémoire. */
const ETATS_MAX = 50;

export interface SavoirPCDeps {
  getSettings: () => Settings;
  userData: () => string;
  /** Internet et le modèle local : les fonctions de la recherche des cotes de l'atelier. */
  recherche: Pick<DepsSavoir, 'chercher' | 'lire' | 'lirePlan' | 'modele'>;
  /** « C'était faux » : le raté part aussi au carnet des ratés. */
  noterRate?: (input: { conversationId: string; userText: string; replyText: string }) => Promise<void> | void;
  /** Journal d'audit des outils du savoir. */
  audit?: (outcome: ToolCallOutcome) => void;
  /**
   * Envoie le court résumé de la veille (la notification déjà en place sur le PC). Absent, ou sans
   * adresse réglée : rien n'est envoyé, le détail reste lisible dans la discussion.
   */
  notifier?: (texte: string) => Promise<void>;
  /** L'appel à Claude avec une clé (défaut : la Messages API). Les essais passent un faux. */
  claude?: (apiKey: string) => ClaudeCaller;
  maintenant?: () => number;
}

export interface EntreeTourPC {
  text: string;
  conversationId: string;
  place: 'fenetre' | 'telephone' | 'enceinte';
  voice: boolean;
  confirm: (details: string) => Promise<boolean>;
  progress?: (message: string) => void;
  signal?: AbortSignal;
}

function texteJson(valeur: unknown): string {
  return `${JSON.stringify(valeur, null, 2)}\n`;
}

/** Lit un fichier d'état ; absent : `vide`. Abîmé sans copie : `vide` aussi (le fichier abîmé est mis de côté). */
async function lireEtat<T>(chemin: string, parse: (text: string) => T, vide: () => T): Promise<T> {
  const lu = await readStateFile(chemin, (bytes) => parse(bytes.toString('utf8')));
  return lu.status === 'ok' || lu.status === 'restored' ? lu.value : vide();
}

async function ecrireEtat<T>(chemin: string, valeur: T, parse: (text: string) => unknown): Promise<void> {
  await writeStateFile(chemin, texteJson(valeur), { parse: (bytes) => parse(bytes.toString('utf8')) });
}

export class SavoirPC {
  private readonly etats = new Map<string, EtatSavoir>();
  /** Écritures du carnet et de la fiche en file : deux retours cliqués vite ne se marchent pas dessus. */
  private file: Promise<unknown> = Promise.resolve();
  private readonly outils: ToolManager;

  constructor(private readonly deps: SavoirPCDeps) {
    this.outils = new ToolManager().register(this.outilDocument());
  }

  /** Le réglage est-il coché ? (L'édition est contrôlée par celui qui crée ce module.) */
  actif(): boolean {
    return this.deps.getSettings().savoir?.enabled === true;
  }

  private chemin(...morceaux: string[]): string {
    return join(this.deps.userData(), ...morceaux);
  }

  private enFile<T>(travail: () => Promise<T>): Promise<T> {
    const suite = this.file.then(travail, travail);
    this.file = suite.catch(() => undefined);
    return suite;
  }

  // -------------------------------------------------------------------------------------------
  // La fiche « mon monde »

  fiche(): Promise<FicheMonde> {
    return lireEtat(this.chemin(FICHIER_MONDE), lireFicheMonde, ficheVide);
  }

  /** Enregistre la fiche venue de l'interface : contrôlée d'abord, refusée entière si elle porte un identifiant. */
  async ecrireFiche(data: unknown): Promise<ControleFiche> {
    const controle = controlerFiche(data);
    if (!controle.ok) return controle;
    await this.enFile(() => ecrireEtat(this.chemin(FICHIER_MONDE), controle.fiche, lireFicheMonde));
    return controle;
  }

  async effacerFiche(): Promise<void> {
    await this.enFile(() => ecrireEtat(this.chemin(FICHIER_MONDE), ficheVide(), lireFicheMonde));
  }

  // -------------------------------------------------------------------------------------------
  // Le carnet de réponses

  carnet(): Promise<CarnetSavoir> {
    return lireEtat(this.chemin(FICHIER_CARNET_SAVOIR), lireCarnetSavoir, carnetVide);
  }

  private modifierCarnet(change: (carnet: CarnetSavoir) => CarnetSavoir): Promise<CarnetSavoir> {
    return this.enFile(async () => {
      const suivant = change(await this.carnet());
      await ecrireEtat(this.chemin(FICHIER_CARNET_SAVOIR), suivant, lireCarnetSavoir);
      return suivant;
    });
  }

  /**
   * « Ça a marché » ou « C'était faux ». « Faux » : l'entrée n'est plus jamais donnée, et le raté
   * part au carnet des ratés.
   */
  async retour(id: string, retour: RetourCarnet | null, conversationId = ''): Promise<CarnetSavoir> {
    const avant = (await this.carnet()).entrees.find((e) => e.id === id);
    const carnet = await this.modifierCarnet((c) => marquerRetour(c, id, retour));
    if (avant && retour === 'faux' && avant.retour !== 'faux') {
      await Promise.resolve(this.deps.noterRate?.({ conversationId, userText: avant.titre, replyText: avant.reponse })).catch(() => undefined);
    }
    return carnet;
  }

  corriger(id: string, reponse: string): Promise<CarnetSavoir> {
    return this.modifierCarnet((c) => corrigerEntree(c, id, reponse, new Date(this.maintenant())));
  }

  supprimer(id: string): Promise<CarnetSavoir> {
    return this.modifierCarnet((c) => supprimerEntree(c, id));
  }

  async effacerCarnet(): Promise<void> {
    await this.modifierCarnet(() => carnetVide());
  }

  async exporter(): Promise<string> {
    return exporterCarnet(await this.carnet());
  }

  // -------------------------------------------------------------------------------------------
  // Claude en renfort : registre des dépenses et compteur

  private registre(): Promise<RenfortLedger> {
    return (async () => {
      const lu = await readStateFile(this.chemin(DOSSIER_SAVOIR, 'renfort.json'), (bytes) => parseRenfortLedger(bytes.toString('utf8')));
      if (lu.status === 'absent') return emptyRenfortLedger();
      // Abîmé et sans copie : mieux vaut ne pas appeler Claude que repartir d'un compteur à zéro.
      if (lu.status === 'damaged') throw new Error('registre des dépenses illisible');
      return lu.value;
    })();
  }

  private stats(): Promise<StatsSavoir> {
    return lireEtat(this.chemin(DOSSIER_SAVOIR, 'compteur.json'), lireStatsSavoir, statsVides);
  }

  /** « Ce mois-ci, Claude a été appelé N fois sur M questions (X €). » */
  async compteur(): Promise<CompteurSavoir> {
    const ledger = await this.registre().catch(() => emptyRenfortLedger());
    return compteurSavoir(ledger, await this.stats(), capsSavoir(this.deps.getSettings().savoir), this.maintenant());
  }

  // -------------------------------------------------------------------------------------------
  // Les documents

  private dossierDocuments(): string {
    return this.chemin(DOSSIER_SAVOIR, 'documents');
  }

  documents(): Promise<IndexDocuments> {
    return lireEtat(join(this.dossierDocuments(), 'index.json'), lireIndexDocuments, indexVide);
  }

  private ecrireIndex(index: IndexDocuments): Promise<void> {
    return ecrireEtat(join(this.dossierDocuments(), 'index.json'), index, lireIndexDocuments);
  }

  /** L'outil qui lit et range un document : toujours confirmé (`forceConfirm`), comme `index_jarvis_folder`. */
  private outilDocument() {
    return defineTool({
      name: OUTIL_DOCUMENT,
      description: 'Lit un document (PDF ou texte) choisi par l’utilisateur et le range pour les recherches de savoir.',
      risk: 'confirm',
      forceConfirm: true,
      internal: true,
      schema: z.object({ chemin: z.string().min(1).max(1000), elementId: z.string().max(80).nullable() }),
      summarize: ({ chemin }) => `Lire et ranger le document « ${basename(chemin)} » pour les recherches de Jarvis.`,
      execute: async ({ chemin, elementId }) => {
        const r = await this.rangerDocument(chemin, elementId);
        return r.ok ? { ok: true, content: `Document « ${r.document.nom} » rangé (${r.document.caracteres} caractères lus).` } : { ok: false, content: r.raison };
      },
    });
  }

  /**
   * Ajoute un document, par l'outil (donc avec sa carte de confirmation et le journal d'audit).
   * `confirmer` reçoit la phrase exacte. Refusé, illisible ou trop gros : la raison, rien n'est rangé.
   */
  async ajouterDocument(chemin: string, elementId: string | null, confirmer: (resume: string) => Promise<boolean>): Promise<{ ok: boolean; message: string }> {
    const outcome = await this.outils.execute(
      { id: `savoir-${this.maintenant()}`, name: OUTIL_DOCUMENT, arguments: { chemin, elementId } },
      { requestConfirmation: (demande) => confirmer(demande.details) },
    );
    this.deps.audit?.(outcome);
    return { ok: outcome.status === 'ok', message: outcome.content };
  }

  private async rangerDocument(chemin: string, elementId: string | null): Promise<{ ok: true; document: DocumentIndexe } | { ok: false; raison: string }> {
    const nom = basename(chemin);
    if (!extensionAcceptee(nom)) return { ok: false, raison: 'Je lis les PDF et les fichiers texte, pas ce genre de fichier.' };
    let taille: number;
    try {
      taille = (await stat(chemin)).size;
    } catch {
      return { ok: false, raison: `Je ne trouve pas le fichier « ${nom} ».` };
    }
    if (taille > DOCUMENT_MAX_OCTETS) return { ok: false, raison: `« ${nom} » est trop gros (40 Mo au plus).` };
    const octets = await readFile(chemin);
    const estPdf = octets.subarray(0, 1024).toString('latin1').includes('%PDF');
    const texte = (estPdf ? texteDuPdf(octets, DOCUMENT_MAX_CARACTERES) : octets.toString('utf8')).slice(0, DOCUMENT_MAX_CARACTERES);
    if (texte.replace(/\s+/g, '').length < 40) {
      return { ok: false, raison: `« ${nom} » n’a pas de texte que je sache lire (un PDF fait d’images, par exemple). Je ne le range pas.` };
    }
    return this.enFile(async () => {
      const index = await this.documents();
      if (index.documents.length >= DOCUMENTS_MAX) return { ok: false as const, raison: `Il y a déjà ${DOCUMENTS_MAX} documents : retires-en un d’abord.` };
      const base = sansAccents(nom.replace(/\.[^.]+$/, '')).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'document';
      let id = base;
      for (let n = 2; index.documents.some((d) => d.id === id); n += 1) id = `${base}-${n}`;
      const dossier = this.dossierDocuments();
      await mkdir(dossier, { recursive: true });
      await copyFile(chemin, join(dossier, `${id}${extname(nom).toLowerCase()}`));
      await writeStateFile(join(dossier, `${id}.texte.txt`), texte, { keepBackup: false });
      const document: DocumentIndexe = { id, nom, elementId, ajoute: new Date(this.maintenant()).toISOString(), caracteres: texte.length };
      await this.ecrireIndex({ version: 1, documents: [...index.documents, document] });
      return { ok: true as const, document };
    });
  }

  async retirerDocument(id: string): Promise<IndexDocuments> {
    return this.enFile(async () => {
      const index = await this.documents();
      const document = index.documents.find((d) => d.id === id);
      if (!document) return index;
      const suivant: IndexDocuments = { version: 1, documents: index.documents.filter((d) => d.id !== id) };
      await this.ecrireIndex(suivant);
      const dossier = this.dossierDocuments();
      // Seulement les fichiers de ce document, par leur nom exact (l'identifiant est sûr : lettres, chiffres, tirets).
      for (const fichier of [`${id}.texte.txt`, `${id}${extname(document.nom).toLowerCase()}`]) await rm(join(dossier, fichier), { force: true }).catch(() => undefined);
      return suivant;
    });
  }

  async effacerDocuments(): Promise<void> {
    for (const d of (await this.documents()).documents) await this.retirerDocument(d.id);
  }

  /** Les morceaux des documents d'un élément qui parlent de la question (lus avant Internet). */
  private lireDocuments: NonNullable<DepsSavoir['documents']> = async (elementId, question) => {
    const out: { nom: string; texte: string }[] = [];
    for (const d of documentsPour(await this.documents(), elementId)) {
      const texte = await readFile(join(this.dossierDocuments(), `${d.id}.texte.txt`), 'utf8').catch(() => '');
      const extraits = texte ? extraitsDuDocument(texte, question, 4) : '';
      if (extraits) out.push({ nom: d.nom, texte: `${d.nom}\n${extraits}` });
      if (out.length >= 3) break;
    }
    return out;
  };

  // -------------------------------------------------------------------------------------------
  // La veille de la semaine (§ 2.8) : coupée par défaut

  private veilleEnCours = false;

  etatVeille(): Promise<EtatVeille> {
    return lireEtat(this.chemin(DOSSIER_SAVOIR, 'veille.json'), lireEtatVeille, etatVeilleVide);
  }

  /**
   * Passe la veille si c'est l'heure (ou `force`). Rien de neuf : rien n'est envoyé. Rend le nombre
   * de nouveautés, ou `null` si la veille n'est pas passée (coupée, pas l'heure, déjà en cours).
   */
  async veille(force = false, signal?: AbortSignal): Promise<number | null> {
    const reglage = this.deps.getSettings().savoir?.veille;
    if (!this.actif() || reglage?.enabled !== true || this.veilleEnCours) return null;
    const avant = await this.etatVeille();
    const maintenant = new Date(this.maintenant());
    if (!force && !veilleDue(reglage, avant, maintenant)) return null;
    this.veilleEnCours = true;
    try {
      const sujets = (await this.fiche()).sujets;
      const { etat, nouveautes } = await passerVeille(sujets, avant, this.deps.recherche, maintenant, signal);
      await ecrireEtat(this.chemin(DOSSIER_SAVOIR, 'veille.json'), etat, lireEtatVeille);
      const resume = resumeVeille(nouveautes);
      if (resume) await Promise.resolve(this.deps.notifier?.(resume)).catch(() => undefined);
      return nouveautes.length;
    } finally {
      this.veilleEnCours = false;
    }
  }

  // -------------------------------------------------------------------------------------------
  // Le tour

  private maintenant(): number {
    return (this.deps.maintenant ?? Date.now)();
  }

  /**
   * Une ligne par tour dans `logs/savoir.jsonl` : ce que la recherche a demandé, écarté (et pourquoi),
   * lu et retenu. Sert à comprendre un raté sans rejouer la recherche. La question n'y est pas écrite
   * (les requêtes envoyées aux moteurs, si : elles sont déjà sorties du PC).
   */
  private async journaliser(sortie: NonNullable<Awaited<ReturnType<typeof tourSavoir>>>, dureeMs: number, place: string): Promise<void> {
    const r = sortie.recherche;
    const ligne: LigneJournalSavoir = {
      quand: new Date(this.maintenant()).toISOString(),
      place,
      dureeMs,
      genre: r ? 'recherche' : sortie.savoir?.calcul ? 'calcul' : sortie.savoir?.carnet ? 'carnet' : 'autre',
      ...(r
        ? {
            issue: r.issue,
            confiance: r.evaluation.confiance,
            requetes: r.journal?.requetes ?? [],
            ecartes: r.journal?.ecartes ?? [],
            lectures: r.journal?.lectures ?? [],
            faits: r.faits.map((f) => ({
              url: f.source.url,
              niveau: f.source.niveau,
              ...(f.valeur ? { valeur: f.valeur.affichage } : {}),
              extrait: f.extrait.slice(0, 300),
              ...(f.parRegle ? { parRegle: true } : {}),
            })),
          }
        : {}),
    };
    const chemin = this.chemin(JOURNAL_SAVOIR);
    await mkdir(this.chemin('logs'), { recursive: true });
    const taille = await stat(chemin).then((s) => s.size, () => 0);
    if (taille > JOURNAL_MAX_OCTETS) await rename(chemin, `${chemin}.1`).catch(() => undefined);
    await appendFile(chemin, `${JSON.stringify(ligne)}
`, 'utf8');
  }

  /**
   * Un tour de discussion. `null` : la phrase n'est pas pour le savoir (ou le réglage est coupé),
   * elle suit son chemin d'avant.
   */
  async tour(input: EntreeTourPC): Promise<{ texte: string; savoir?: SavoirMessage } | null> {
    if (!this.actif()) return null;
    // « Montre-moi la veille » : le détail du dernier passage, avec la source et la date de chaque prix.
    if (estDemandeVeille(input.text)) {
      if (this.deps.getSettings().savoir?.veille?.enabled !== true) return { texte: 'La veille est coupée. Pour l’activer : Réglages → Moi → « Mon monde » → Veille de la semaine.' };
      return { texte: detailVeille(await this.etatVeille()) };
    }
    const debut = this.maintenant();
    const settings = this.deps.getSettings();
    const cleClaude = (): string => settings.developer.renfort?.apiKey?.trim() ?? '';
    const sortie = await tourSavoir(
      { texte: input.text, place: input.place, oral: input.voice || input.place === 'enceinte', etat: this.etats.get(input.conversationId) ?? {}, ...(input.signal ? { signal: input.signal } : {}) },
      {
        recherche: { ...this.deps.recherche, documents: this.lireDocuments, maintenant: () => this.maintenant(), juge: true },
        fiche: () => this.fiche(),
        carnet: {
          lire: () => this.carnet(),
          ecrire: (carnet) => this.enFile(() => ecrireEtat(this.chemin(FICHIER_CARNET_SAVOIR), carnet, lireCarnetSavoir)),
        },
        stats: {
          lire: () => this.stats(),
          ecrire: (stats) => ecrireEtat(this.chemin(DOSSIER_SAVOIR, 'compteur.json'), stats, lireStatsSavoir),
        },
        renfort: {
          cle: () => cleClaude().length > 0,
          caller: () => (cleClaude() ? (this.deps.claude ?? ((cle: string) => callClaude(fetch, cle)))(cleClaude()) : null),
          registre: {
            lire: () => this.registre(),
            ecrire: (ledger) => writeStateFile(this.chemin(DOSSIER_SAVOIR, 'renfort.json'), texteJson(ledger), { parse: (bytes) => parseRenfortLedger(bytes.toString('utf8')) }),
          },
          reglage: () => this.deps.getSettings().savoir,
          ...(settings.developer.renfort?.usdToEur !== undefined ? { usdToEur: settings.developer.renfort.usdToEur } : {}),
        },
        // Depuis une enceinte, aucune carte n'est jamais acceptée (le tour ne la propose pas non plus).
        confirmer: (details) => (input.place === 'enceinte' ? Promise.resolve(false) : input.confirm(details)),
        avancement: (a: Avancement) => input.progress?.(a.message),
        maintenant: () => this.maintenant(),
      },
    );
    if (!sortie) return null;
    await this.journaliser(sortie, this.maintenant() - debut, input.place).catch(() => undefined);
    this.etats.delete(input.conversationId);
    this.etats.set(input.conversationId, sortie.etat);
    while (this.etats.size > ETATS_MAX) this.etats.delete(this.etats.keys().next().value!);
    return { texte: sortie.texte, ...(sortie.savoir ? { savoir: sortie.savoir } : {}) };
  }
}

/** Une ligne du journal des recherches (`logs/savoir.jsonl`). */
export interface LigneJournalSavoir {
  quand: string;
  place: string;
  dureeMs: number;
  genre: 'recherche' | 'carnet' | 'calcul' | 'autre';
  issue?: string;
  confiance?: string;
  requetes?: { requete: string; resultats: number; erreur?: string }[];
  ecartes?: { url: string; raison: string }[];
  lectures?: unknown[];
  faits?: { url: string; niveau: string; valeur?: string; extrait: string; parRegle?: boolean }[];
}

/** Ce que la sauvegarde et « Ce que Jarvis sait de moi » doivent connaître du savoir. */
export const FICHIERS_SAVOIR: readonly string[] = [FICHIER_MONDE, FICHIER_CARNET_SAVOIR];
