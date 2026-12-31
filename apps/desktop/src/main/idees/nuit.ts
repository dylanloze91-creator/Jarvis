/**
 * « Creuse cette idée cette nuit » (carte 15c) : une idée par nuit, une page le matin.
 *
 * - La nuit seulement, quand Jarvis est au calme et que la carte graphique ne sert à personne : un jeu, une discussion, une
 *   mission de Jarvis ou du testeur passent avant, et l'arrêtent net. Ce qui est trouvé est gardé après chaque question.
 * - Il cherche et écrit. Il n'a aucun outil : rien n'est acheté, installé ni modifié.
 * - Une valeur vient de la recherche vérifiée (carte 10), avec son lien et sa date ; le reste est dit « de mémoire ».
 * - L'idée reste sur le PC. Seules les questions partent dans une recherche, sans nom propre ; ni l'idée ni son titre ne
 *   passent par le téléphone ni par un journal.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import {
  choisirIdee,
  createMessage,
  demandeMemoire,
  direPageNuit,
  ecrirePageNuit,
  enqueter,
  faitDe,
  lireDemandeNuit,
  lireMemoire,
  lirePlanNuit,
  MEMOIRE_NUIT_PROMPT,
  pageUtileNuit,
  PLAN_NUIT_PROMPT,
  RUBRIQUES,
  type DepsEnquete,
  type FaitNuit,
  type Idee,
  type LLMProvider,
  type PageNuit,
} from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import type { LigneTopo } from '../topo/service.js';

const MINUTE = 60_000;
const TICK_MS = 2 * MINUTE;
const DEBUT = 23;
/** Le premier topo se prépare à 6 h 40. */
const FIN_MINUTES = 6 * 60 + 30;
const NUITS_MAX = 3;
const REPONSE_JETONS = 1_500;
/** Qwen 4 peut mettre plusieurs minutes à se charger et à lire cinq pages. */
const MODELE_MS = 15 * MINUTE;
const RATES_MAX = 3;
const PLANS_MAX = 5;
/** Le mot d'une nuit ne se dit plus le lendemain. */
/** Une page de plus d'une journée n'est plus « cette nuit ». */
const PAGE_FRAICHE_MS = 24 * 60 * MINUTE;
const SERVI_MS = 10 * MINUTE;
const VEILLE_MS = 3_000;

const rubrique = z.enum(RUBRIQUES);
const faitSchema = z.object({
  rubrique,
  question: z.string().max(400),
  texte: z.string().max(4_000).nullable(),
  confiance: z.enum(['Sûr', 'Probable', 'Pas sûr']).nullable(),
  sources: z.array(z.object({ url: z.string().max(2_000), titre: z.string().max(400) })).max(8),
  le: z.number(),
});
const memoireSchema = z.object({ quoi: z.array(z.string()), comment: z.array(z.string()), bloque: z.array(z.string()) });
const pageSchema = z.object({ idee: z.string(), faits: z.array(faitSchema), memoire: memoireSchema, incomplete: z.boolean().optional() });
const etatSchema = z.object({
  version: z.literal(1),
  choisie: z
    .object({
      id: z.string(),
      texte: z.string(),
      /** Quand il l'a demandée. */
      le: z.number(),
      /** Les nuits où elle a été commencée ou attendue, au matin. */
      nuits: z.number().int(),
      plan: z.object({ titre: z.string(), questions: z.array(z.object({ rubrique, question: z.string() })) }).nullable(),
      faits: z.array(faitSchema),
      rates: z.number().int(),
      /** La nuit où ces ratés ont été comptés. */
      nuit: z.string().optional(),
    })
    .nullable(),
  page: pageSchema.extend({ le: z.number() }).nullable(),
  /** Ce que le matin a à dire, et si c'est dit. */
  mot: z.object({ texte: z.string(), dit: z.boolean(), le: z.number(), /** Donné au premier mot de la journée. */ servi: z.number().optional() }).nullable(),
  /** La dernière nuit dont le matin a été fait. */
  matin: z.string(),
});
type Etat = z.infer<typeof etatSchema>;
const VIDE: Etat = { version: 1, choisie: null, page: null, mot: null, matin: '' };
const parse = jsonParser((data) => etatSchema.parse(data));

export interface NuitDeps {
  dir(): string;
  idees: { toutes(): Promise<readonly Idee[]> };
  /** Internet pour la recherche vérifiée ; `null` : elle est coupée dans les réglages. */
  internet(): Pick<DepsEnquete, 'chercher' | 'lire' | 'lirePlan'> | null;
  /** La tête (Qwen 4) ; `null` : pas installée, ou coupée. */
  modele(): Promise<{ provider: LLMProvider } | null>;
  /** Rien d'autre ne se sert du PC : ni discussion, ni mission, ni jeu, ni image, ni une autre fenêtre sur la carte graphique. */
  libre(): Promise<boolean>;
  /** Un jeu, une discussion, une mission, une image vient de commencer : relu toutes les trois secondes pendant le travail. */
  pris(): boolean;
  now?(): number;
  tickMs?: number;
  veilleMs?: number;
  log?(line: string): void;
}

const PAS_DE_RECHERCHE = 'Pour creuser une idée, il me faut la recherche vérifiée : allume-la dans Réglages, « Réponses vérifiées ».';
const PAS_DE_TETE = 'Pour creuser une idée, il me faut ma tête, le modèle du travail lourd : il n’est pas installé, ou il est coupé dans les réglages.';

export class NuitService {
  private timer: NodeJS.Timeout | null = null;
  private enCours: AbortController | null = null;
  private passage: Promise<void> | null = null;
  private file: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: NuitDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  start(): void {
    this.stop();
    this.timer = setInterval(() => void this.tick(), this.deps.tickMs ?? TICK_MS);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.cancel();
  }

  get working(): boolean {
    return this.enCours !== null;
  }

  /** Quelqu'un a besoin de la carte graphique. Les réponses déjà trouvées sont gardées. */
  cancel(): void {
    this.enCours?.abort();
  }

  /* ---------------------------------------------------------------- */
  /* Ce qu'il demande                                                   */
  /* ---------------------------------------------------------------- */

  /** `null` : une autre phrase, elle suit son chemin. `oral` : rien à l'écran. */
  async answer(dit: string, how: { oral: boolean }): Promise<string | null> {
    const demande = lireDemandeNuit(dit);
    if (!demande) return null;
    const etat = await this.etat();
    switch (demande.sorte) {
      case 'quoi':
        return etat.choisie ? `Cette nuit, je creuse « ${etat.choisie.texte} ».` : 'Rien pour l’instant. Dis « creuse cette idée cette nuit ».';
      case 'annuler':
        if (!etat.choisie) return demande.nuit ? 'Aucune idée n’attend cette nuit.' : null;
        this.cancel();
        await this.change((avant) => ({ ...avant, choisie: null }));
        return 'D’accord, je ne la creuse pas. Elle reste dans tes idées.';
      case 'montrer': {
        if (!etat.page) return etat.choisie ? 'La page n’est pas encore faite : je m’y mets cette nuit, quand le PC est au calme.' : 'Je n’ai creusé aucune idée. Dis « creuse cette idée cette nuit ».';
        const { page, choisie } = etat;
        await this.dejaDit();
        // Une page d'une autre nuit se dit telle quelle : ce n'est pas « cette nuit ».
        const vieille = choisie !== null || this.now() - page.le > PAGE_FRAICHE_MS;
        const date = new Date(page.le);
        const devant = `${choisie ? `« ${court(choisie.texte)} » n’est pas encore creusée. ` : ''}${vieille ? `Voici la page du ${date.getDate()}/${date.getMonth() + 1}. ` : ''}`;
        return how.oral ? `${devant}${direPageNuit(page).replace('Le détail est à l’écran.', 'Demande-la-moi sur le PC ou le téléphone pour la lire.')}` : `${devant}${direPageNuit(page).replace(' Le détail est à l’écran.', '')}\n\n${ecrirePageNuit(page)}`;
      }
      case 'creuser': {
        const choix = choisirIdee(await this.deps.idees.toutes(), demande, this.now());
        if (!choix) return demande.nuit ? (demande.sujet ? 'Je ne retrouve pas cette idée. Redis-la avec « idée : … », puis « creuse cette idée cette nuit ».' : 'Je n’ai aucune idée gardée. Dis « idée : … », puis « creuse cette idée cette nuit ».') : null;
        if ('plusieurs' in choix) return `J’ai plusieurs idées qui y ressemblent : ${choix.plusieurs.map((one) => `« ${court(one.texte)} »`).join(', ')}. Redis-moi avec un mot de celle que tu veux.`;
        if (!this.deps.internet()) return PAS_DE_RECHERCHE;
        if (!(await this.deps.modele().catch(() => null))) return PAS_DE_TETE;
        const { idee } = choix;
        const avant = etat.choisie;
        if (avant?.id !== idee.id) {
          this.cancel();
          await this.change((lu) => ({ ...lu, choisie: { id: idee.id, texte: idee.texte.slice(0, 2_000), le: this.now(), nuits: 0, plan: null, faits: [], rates: 0 } }));
          // Relu : « je la creuse » est vrai, ou n'est pas dit.
          if ((await this.etat()).choisie?.id !== idee.id) return 'Je n’ai pas réussi à le noter. Redis-le-moi dans un instant.';
        }
        const place = avant && avant.id !== idee.id ? ` Elle prend la place de « ${court(avant.texte)} » : une seule idée par nuit.` : '';
        return `Cette nuit, je creuse « ${court(idee.texte)} » : ce que c’est, comment faire, ce que ça coûte et ce qui bloque.${place} Laisse le PC allumé ; la page sera prête au matin.`;
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* La nuit                                                            */
  /* ---------------------------------------------------------------- */

  tick(): Promise<void> {
    return (this.passage ??= this.pas()
      .catch((error: unknown) => this.deps.log?.(`[nuit] ${error instanceof Error ? error.name : 'erreur'}`))
      .finally(() => (this.passage = null)));
  }

  private async pas(): Promise<void> {
    if (!laNuit(this.now())) return this.auMatin();
    const { choisie } = await this.etat();
    if (!choisie) return;
    // Posé avant de demander la place : ce qui commence pendant cette question l'arrête aussi.
    const stop = new AbortController();
    this.enCours = stop;
    const veille = setInterval(() => (this.deps.pris() || !laNuit(this.now())) && stop.abort(), this.deps.veilleMs ?? VEILLE_MS);
    veille.unref?.();
    try {
      // Écartée ou effacée depuis : elle ne l'intéresse plus.
      const idee = (await this.deps.idees.toutes()).find((one) => one.id === choisie.id);
      if (!idee || idee.etat === 'ecartee') return await this.change((etat) => (etat.choisie?.id === choisie.id ? { ...etat, choisie: null } : etat));
      if ((await this.deps.libre()) && !stop.signal.aborted) await this.creuser(stop.signal);
    } finally {
      clearInterval(veille);
      this.enCours = null;
    }
  }

  /** Une étape à la fois ; chacune est gardée, et la place est redemandée avant la suivante. */
  private async creuser(signal: AbortSignal): Promise<void> {
    const internet = this.deps.internet();
    const modele = await this.deps.modele().catch(() => null);
    if (!internet || !modele) return;
    const demander = async (systeme: string, demande: string, abort: AbortSignal = signal): Promise<string> => {
      let reponse = '';
      for await (const event of modele.provider.streamChat({ system: systeme, messages: [createMessage('user', demande)], temperature: 0, maxTokens: REPONSE_JETONS, signal: AbortSignal.any([signal, abort, AbortSignal.timeout(MODELE_MS)]) })) {
        if (event.type === 'text') reponse += event.delta;
        if (event.type === 'error') throw new Error('modèle en erreur');
      }
      return reponse;
    };
    /** Encore à lui, et toujours la même idée. */
    const encore = async (): Promise<Etat['choisie']> => {
      if (signal.aborted || !laNuit(this.now())) return null;
      return (await this.etat()).choisie;
    };

    let ici = await encore();
    if (!ici) return;
    const { id } = ici;
    const nuit = cleDeNuit(this.now());
    if (ici.nuit !== nuit) {
      await this.pourElle(id, (one) => ({ ...one, nuit, rates: 0 }));
      ici = { ...ici, rates: 0 };
    }
    if (!ici.plan) {
      // Le modèle répond à côté depuis cinq passages : assez pour cette nuit.
      if (ici.rates >= PLANS_MAX) return;
      const texte = ici.texte;
      const plan = lirePlanNuit(await demander(PLAN_NUIT_PROMPT, `Idée : « ${texte.slice(0, 1_000)} »`).catch(() => ''), texte);
      if (signal.aborted) return;
      if (!plan) return this.rate(id);
      await this.pourElle(id, (one) => ({ ...one, plan, rates: 0 }));
    }
    for (;;) {
      ici = await encore();
      if (!ici?.plan || ici.id !== id) return;
      const { plan, faits, rates } = ici;
      const restent = plan.questions.filter((one) => !faits.some((fait) => fait.question === one.question));
      if (!restent.length) break;
      // Trois pannes de suite : assez pour cette nuit. Une question qui rate laisse d'abord passer les autres.
      if (rates >= RATES_MAX) return;
      const suivante = restent[rates % restent.length]!;
      if (!(await this.deps.libre())) return;
      let adresses = 0;
      const chercher: DepsEnquete['chercher'] = async (requete, abort) => {
        const trouvees = await internet.chercher(requete, abort);
        adresses += trouvees.length;
        return trouvees;
      };
      const enquete = await enqueter(suivante.question, { ...internet, chercher, modele: demander, maintenant: () => new Date(this.now()) }, { signal }).catch(() => null);
      if (signal.aborted) return;
      // Une panne d'Internet ou du modèle n'est pas « rien trouvé » : à refaire au prochain passage.
      if (!enquete || enquete.issue === 'pas-lu' || (enquete.issue === 'pas-de-page' && !adresses)) return this.rate(id);
      const fait: FaitNuit = faitDe(suivante, enquete, this.now());
      await this.pourElle(id, (one) => ({ ...one, faits: [...one.faits, fait], rates: 0 }));
    }
    if (!(await this.deps.libre()) || signal.aborted) return;
    const ecrite = await demander(MEMOIRE_NUIT_PROMPT, demandeMemoire(ici.texte, ici.faits)).catch(() => null);
    if (signal.aborted) return;
    if (ecrite === null && ici.rates < RATES_MAX) return this.rate(id);
    // Le modèle ne répond plus et rien n'est trouvé : l'idée attend la nuit prochaine.
    if (ecrite === null && !ici.faits.some((one) => one.texte)) return;
    const memoire = lireMemoire(ecrite ?? '');
    await this.finir(id, { idee: ici.texte, faits: ici.faits, memoire });
  }

  private rate(id: string): Promise<void> {
    return this.pourElle(id, (one) => ({ ...one, rates: one.rates + 1 }));
  }

  private async finir(id: string, page: PageNuit): Promise<void> {
    const utile = pageUtileNuit(page);
    const surs = page.faits.filter((one) => one.texte).length;
    const texte = !utile
      ? 'Cette nuit : j’ai creusé ton idée, mais je n’ai rien trouvé d’utile.'
      : `Cette nuit : j’ai creusé ton idée${surs ? `, avec ${surs > 1 ? `${surs} réponses vérifiées` : 'une réponse vérifiée'}` : ', mais sans rien trouver de sûr'}${page.incomplete ? ', sans pouvoir tout chercher' : ''}. Dis « montre-moi l’idée de cette nuit ».`;
    // Écrite aussi en clair : elle se retrouve sans Jarvis.
    if (utile) {
      const dossier = join(this.deps.dir(), 'nuits');
      await mkdir(dossier, { recursive: true });
      await writeFile(join(dossier, `${new Date(this.now()).toISOString().slice(0, 10)}-${id.replace(/[^\w-]/g, '').slice(0, 40)}.md`), `${ecrirePageNuit(page)}\n`, 'utf8');
    }
    await this.change((etat) => (etat.choisie?.id === id ? { ...etat, choisie: null, page: utile ? { ...page, le: this.now() } : etat.page, mot: { texte, dit: false, le: this.now() } } : etat));
    this.deps.log?.(`[nuit] page ${utile ? 'faite' : 'vide'} : ${surs} réponse(s) vérifiée(s) sur ${page.faits.length}.`);
  }

  /** Une fois, au matin : ce qui n'a pas pu être fini est dit, ou remis à la nuit d'après. */
  private async auMatin(): Promise<void> {
    const etat = await this.etat();
    const maintenant = new Date(this.now());
    const cle = `${maintenant.getFullYear()}-${maintenant.getMonth() + 1}-${maintenant.getDate()}`;
    const { choisie } = etat;
    if (!choisie || etat.matin === cle || maintenant.getHours() >= DEBUT) return;
    // Demandée ce matin, après la nuit : elle attend la prochaine.
    if (choisie.le > new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate(), 0, FIN_MINUTES).getTime()) return;
    if (choisie.faits.some((one) => one.texte)) return void (await this.finir(choisie.id, { idee: choisie.texte, faits: choisie.faits, memoire: { quoi: [], comment: [], bloque: [] }, incomplete: true }), await this.change((lu) => ({ ...lu, matin: cle })));
    const nuits = choisie.nuits + 1;
    const abandon = nuits >= NUITS_MAX;
    const raison = choisie.rates ? 'la recherche n’a pas répondu' : 'le PC était éteint, ou servait à autre chose';
    await this.change((lu) => ({
      ...lu,
      matin: cle,
      choisie: abandon ? null : { ...choisie, nuits, rates: 0 },
      mot: { texte: `Cette nuit : je n’ai pas pu creuser ton idée, ${raison}. ${abandon ? 'J’arrête d’essayer ; elle reste dans tes idées.' : 'Je réessaie la nuit prochaine.'}`, dit: false, le: this.now() },
    }));
  }

  /* ---------------------------------------------------------------- */
  /* Le matin                                                           */
  /* ---------------------------------------------------------------- */

  /** La ligne du topo : jamais l'idée ni son titre, elle passe par le téléphone. */
  async pourLeTopo(): Promise<LigneTopo> {
    // Sans attendre le travail de la nuit : le topo ne se retient pour personne.
    if (!laNuit(this.now())) {
      this.cancel();
      await this.auMatin();
    }
    const { mot } = await this.etat();
    return { texte: mot && !mot.dit && this.now() < finDuMot(mot.le) ? mot.texte : '', dit: () => this.dejaDit() };
  }

  /** Sans topo : la même phrase, dans le premier mot de la journée. Dix minutes après l'avoir donnée, elle ne revient plus. */
  async motDuMatin(): Promise<string> {
    const { mot } = await this.etat();
    const now = this.now();
    if (!mot || mot.dit || now >= finDuMot(mot.le) || (mot.servi !== undefined && now - mot.servi > SERVI_MS)) return '';
    if (mot.servi === undefined) await this.change((etat) => (etat.mot ? { ...etat, mot: { ...etat.mot, servi: now } } : etat));
    return mot.texte;
  }

  private dejaDit(): Promise<void> {
    return this.change((etat) => (etat.mot && !etat.mot.dit ? { ...etat, mot: { ...etat.mot, dit: true } } : etat));
  }

  /* ---------------------------------------------------------------- */

  private pourElle(id: string, comment: (one: NonNullable<Etat['choisie']>) => NonNullable<Etat['choisie']>): Promise<void> {
    return this.change((etat) => (etat.choisie?.id === id ? { ...etat, choisie: comment(etat.choisie) } : etat));
  }

  private async etat(): Promise<Etat> {
    const lu = await readStateFile(join(this.deps.dir(), 'nuit.json'), parse);
    return 'value' in lu ? lu.value : VIDE;
  }

  private change(comment: (etat: Etat) => Etat): Promise<void> {
    const suivant = this.file.then(async () => {
      const avant = await this.etat();
      const apres = comment(avant);
      if (apres === avant) return;
      await mkdir(this.deps.dir(), { recursive: true });
      await writeStateFile(join(this.deps.dir(), 'nuit.json'), JSON.stringify(apres), { parse });
    });
    this.file = suivant.catch(() => undefined);
    return suivant;
  }
}

const court = (texte: string): string => (texte.length > 110 ? `${texte.slice(0, 109).replace(/\s+\S*$/, '')}…` : texte);

/** « 2026-12-31 » de 7 h à 7 h : une nuit garde la même clé après minuit. */
function cleDeNuit(now: number): string {
  const date = new Date(now - 7 * 60 * MINUTE);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** Le mot d'une nuit vaut toute la journée qui suit, jusqu'à 23 h. */
function finDuMot(le: number): number {
  const date = new Date(le);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + (date.getHours() >= DEBUT ? 1 : 0), DEBUT).getTime();
}

/** De 23 h à 6 h 30. */
export function laNuit(now: number): boolean {
  const date = new Date(now);
  return date.getHours() >= DEBUT || date.getHours() * 60 + date.getMinutes() < FIN_MINUTES;
}
