/**
 * Les logiciels branchés à Jarvis (carte 15g) : la fiche de chacun, ses outils, ses autorisations.
 *
 * Rien n'est lancé au démarrage : un logiciel l'est au premier besoin, puis fermé après dix minutes
 * sans usage. Tout appel passe par le Tool Manager, avec une carte, sauf une lecture que
 * l'utilisateur a autorisée. L'état vit dans `userData/prises.json`, hors de `settings.json`.
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  aLuUnPiege,
  appelImprimante,
  commandeAffichee,
  ditUnEchec,
  descriptionPropre,
  empreinteOutil,
  ficheSuspecte,
  lireResultat,
  nomsPourJarvis,
  rapprocher,
  redactSecrets,
  reglageDeDepart,
  reglagesPossibles,
  REGLAGES_OUTIL,
  schemaPropre,
  sorteOutil,
  teamOnlyTools,
  texteDuResultat,
  texteVisible,
  toucheImprimante,
  verifierArguments,
  verifierFormulaire,
  type OutilPrise,
  type Prise,
  type RegisteredTool,
  type ReglageOutil,
  type ToolContext,
  type ToolResult,
} from '@jarvis/core';
import type { PriseVue, ReponsePrise } from '../../shared/ipc.js';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import { brancher as brancherPourDeVrai, programmePresent, type Brancher, type Branchement } from './connexion.js';

export const PRISES_FILE = 'prises.json';
const REPOS_MS = 10 * 60_000;
const PRISES_MAX = 12;

/** Une prise sur le disque : les valeurs de ses variables sont chiffrées par Windows. */
interface PriseGardee extends Prise {
  variables: Record<string, string>;
}

export interface PrisesDeps {
  userDataPath: () => string;
  /** La fenêtre d'accord de Jarvis, ouverte par le processus principal. */
  demander: (question: { titre: string; texte: string; oui: string }) => Promise<boolean>;
  cipher: { isEncryptionAvailable(): boolean; encryptString(texte: string): Buffer; decryptString(octets: Buffer): string };
  /** Les adresses de l'imprimante : aucun appel ne les vise par ici. */
  imprimante?: () => readonly string[];
  brancher?: Brancher;
  reposMs?: number;
  log?: (ligne: string) => void;
}

interface Ouvert {
  lien: Branchement;
  /** Le logiciel a prévenu que ses outils ont changé : sa liste est relue avant le prochain appel. */
  perime: boolean;
  enCours: number;
  repos: ReturnType<typeof setTimeout> | null;
  fini: boolean;
}

const NOM_VARIABLE = /^[A-Za-z_][A-Za-z0-9_]{0,60}$/u;
/** Elles changeraient le programme lancé, ou remettraient les téléchargements en marche. */
const VARIABLE_REFUSEE = /^(?:PATH|PATHEXT|COMSPEC|NODE_OPTIONS|ELECTRON_.*|LD_.*|DYLD_.*|PYTHON(?:STARTUP|PATH|HOME)|NPM_CONFIG_.*|UV_.*|PIP_.*|SYSTEMROOT|WINDIR)$/iu;

const refus = (content: string, outcome: ToolResult['outcome'] = 'definitive', technicalDetail?: string): ToolResult => ({ ok: false, outcome, content, ...(technicalDetail ? { technicalDetail: redactSecrets(technicalDetail) } : {}) });

/** Les paramètres exacts, sur la carte : un caractère caché ou qui retourne le texte y est écrit en clair. */
export const parametresAffiches = (args: unknown): string =>
  JSON.stringify(args ?? {}, null, 2).replace(/[\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\u{e0000}-\u{e0fff}]/gu, (caractere) => `\\u{${caractere.codePointAt(0)!.toString(16)}}`);

const lirePrises = jsonParser((brut): PriseGardee[] => {
  const prises = (brut as { prises?: unknown }).prises;
  if (!Array.isArray(prises)) throw new Error('prises.json : liste absente');
  return prises.flatMap((une: PriseGardee) => {
    // Le fichier a pu être changé à la main : la fiche repasse les mêmes contrôles, et un accord impossible retombe.
    const lue = verifierFormulaire(une);
    if ('souci' in lue || !Array.isArray(une.outils)) return [];
    const outils = une.outils
      .filter((outil) => outil && typeof outil.nom === 'string' && typeof outil.description === 'string' && outil.schema && typeof outil.schema === 'object')
      .map((outil) => ({ ...outil, reglage: reglagesPossibles(outil).includes(outil.reglage) ? outil.reglage : ('non' as const) }));
    const variables = Object.fromEntries(Object.entries(une.variables ?? {}).filter(([nom, valeur]) => typeof valeur === 'string' && NOM_VARIABLE.test(nom) && !VARIABLE_REFUSEE.test(nom)));
    return [{ ...lue.fiche, id: lue.id, active: une.active === true, ...(typeof une.versionVue === 'string' ? { versionVue: une.versionVue } : {}), outils, variables }];
  });
});

export class PrisesService {
  private prises: PriseGardee[] = [];
  private readonly ouverts = new Map<string, Promise<Ouvert>>();
  /** Reconstruits seulement quand une fiche change : le tour en cours garde les mêmes objets. */
  private catalogue: RegisteredTool[] | null = null;
  private readonly soucis = new Map<string, string>();
  private arrete = false;

  constructor(private readonly deps: PrisesDeps) {}

  private get fichier(): string {
    return join(this.deps.userDataPath(), PRISES_FILE);
  }

  async charger(): Promise<void> {
    const lu = await readStateFile(this.fichier, lirePrises, { ...(this.deps.log ? { log: this.deps.log } : {}) });
    this.prises = lu.status === 'ok' || lu.status === 'restored' ? lu.value : [];
    this.catalogue = null;
  }

  private async garder(): Promise<void> {
    this.catalogue = null;
    await writeStateFile(this.fichier, JSON.stringify({ version: 1, prises: this.prises }, null, 2), { parse: lirePrises });
  }

  // --- les réglages

  liste(): PriseVue[] {
    return this.prises.map((prise) => ({
      id: prise.id,
      nom: prise.nom,
      commande: commandeAffichee(prise),
      auteur: prise.auteur,
      licence: prise.licence,
      version: prise.version,
      active: prise.active,
      variables: Object.keys(prise.variables),
      ...(this.soucis.has(prise.id) ? { souci: this.soucis.get(prise.id)! } : {}),
      outils: prise.outils.map((outil) => ({
        nom: texteVisible(outil.nom).slice(0, 80),
        // Ce que l'outil dit de lui, entier : c'est à l'utilisateur de le lire, pas au modèle.
        description: texteVisible(outil.description).slice(0, 1_500),
        reglage: outil.reglage,
        possibles: reglagesPossibles(outil),
        ...(outil.aRevoir ? { aRevoir: true as const } : {}),
        ...(ficheSuspecte(outil) ? { suspect: true as const } : {}),
        ...(toucheImprimante(outil) ? { imprimante: true as const } : {}),
      })),
    }));
  }

  private reponse(souci?: string): ReponsePrise {
    return { prises: this.liste(), ...(souci ? { souci } : {}) };
  }

  /** Brancher un logiciel : le formulaire, l'accord sur la commande exacte, puis un premier essai. Raté : rien n'est gardé. */
  async ajouter(brut: unknown, variables: unknown): Promise<ReponsePrise> {
    const lu = verifierFormulaire(brut, this.prises.map((prise) => prise.id));
    if ('souci' in lu) return this.reponse(lu.souci);
    if (this.prises.length >= PRISES_MAX) return this.reponse(`Jarvis garde ${PRISES_MAX} logiciels au plus. Retires-en un.`);
    const { fiche, id } = lu;
    const claires = Object.entries((variables && typeof variables === 'object' ? variables : {}) as Record<string, unknown>).slice(0, 20);
    for (const [nom, valeur] of claires) {
      if (!NOM_VARIABLE.test(nom) || typeof valeur !== 'string' || valeur.length > 2_000) return this.reponse(`La variable « ${nom.slice(0, 40)} » n’est pas lisible. Écris NOM=valeur.`);
      if (VARIABLE_REFUSEE.test(nom)) return this.reponse(`La variable « ${nom} » change la façon dont le programme se lance : elle est refusée.`);
    }
    if (claires.length && !this.deps.cipher.isEncryptionAvailable()) return this.reponse('Windows ne peut pas chiffrer les variables ici : elles ne seront pas gardées en clair.');
    const oui = await this.deps.demander({
      titre: `Brancher « ${fiche.nom} » ?`,
      texte: [
        fiche.adresse ? `Jarvis se branche sur : ${fiche.adresse}` : `Jarvis lancera ce programme, avec tes droits, à chaque fois qu’il en aura besoin :\n${commandeAffichee(fiche)}`,
        `Écrit par ${fiche.auteur}, licence ${fiche.licence}, version ${fiche.version}.`,
        ...(claires.length ? [`Variables données au programme : ${claires.map(([nom]) => nom).join(', ')}.`] : []),
        'Ce n’est pas un programme de Jarvis. Rien n’est installé par ce bouton, et chaque action demandera ton accord.',
      ].join('\n\n'),
      oui: 'Brancher',
    });
    if (!oui) return this.reponse('Rien n’a été branché.');
    if (this.prises.some((prise) => prise.id === id)) return this.reponse(`Un logiciel « ${fiche.nom} » est déjà branché.`);
    const prise: PriseGardee = {
      ...fiche,
      id,
      active: true,
      outils: [],
      variables: Object.fromEntries(claires.map(([nom, valeur]) => [nom, this.deps.cipher.encryptString(valeur as string).toString('base64')])),
    };
    let lien: Branchement | null = null;
    try {
      lien = await this.ouvrirLien(prise);
      prise.versionVue = lien.version;
      prise.outils = (await lien.outils()).map((outil) => ({ ...outil, reglage: reglageDeDepart(outil) }));
    } catch (error) {
      return this.reponse(this.pourquoi(prise, error));
    } finally {
      await lien?.fermer();
    }
    if (!prise.outils.length) return this.reponse(`« ${fiche.nom} » a répondu, mais il ne propose aucun outil. Rien n’a été branché.`);
    this.prises.push(prise);
    await this.garder();
    return this.reponse();
  }

  async regler(id: unknown, nom: unknown, reglage: unknown): Promise<ReponsePrise> {
    const prise = this.prises.find((une) => une.id === id);
    const outil = prise?.outils.find((un) => texteVisible(un.nom).slice(0, 80) === nom);
    if (!prise || !outil || !REGLAGES_OUTIL.includes(reglage as ReglageOutil)) return this.reponse('Cet outil n’existe plus.');
    if (!reglagesPossibles(outil).includes(reglage as ReglageOutil)) return this.reponse(toucheImprimante(outil) ? 'L’imprimante reste à l’atelier 3D.' : 'Cet outil change quelque chose : il demandera toujours ton accord.');
    prise.outils = prise.outils.map((un) => {
      if (un !== outil) return un;
      const { aRevoir: _vu, ...reste } = un;
      return { ...reste, reglage: reglage as ReglageOutil };
    });
    await this.garder();
    return this.reponse();
  }

  /** « J'ai regardé » : les outils nouveaux ou changés reviennent, avec une carte à chaque fois. */
  async accepter(id: unknown): Promise<ReponsePrise> {
    const prise = this.prises.find((une) => une.id === id);
    if (!prise) return this.reponse('Ce logiciel n’est plus branché.');
    prise.outils = prise.outils.map(({ aRevoir: _vu, ...outil }) => outil);
    this.soucis.delete(prise.id);
    await this.garder();
    return this.reponse();
  }

  async activer(id: unknown, active: unknown): Promise<ReponsePrise> {
    const prise = this.prises.find((une) => une.id === id);
    if (!prise) return this.reponse('Ce logiciel n’est plus branché.');
    prise.active = active === true;
    if (!prise.active) await this.fermer(prise.id);
    await this.garder();
    return this.reponse();
  }

  async retirer(id: unknown): Promise<ReponsePrise> {
    this.prises = this.prises.filter((une) => une.id !== id);
    if (typeof id === 'string') {
      this.soucis.delete(id);
      await this.fermer(id);
    }
    await this.garder();
    return this.reponse();
  }

  /** Relire ses outils maintenant. */
  async essayer(id: unknown): Promise<ReponsePrise> {
    const prise = this.prises.find((une) => une.id === id);
    if (!prise) return this.reponse('Ce logiciel n’est plus branché.');
    if (!prise.active) return this.reponse('Allume-le d’abord.');
    try {
      await this.fermer(prise.id);
      await this.pret(prise);
      return this.reponse();
    } catch (error) {
      return this.reponse(this.pourquoi(prise, error));
    }
  }

  // --- le logiciel, ouvert au besoin

  private async ouvrirLien(prise: PriseGardee): Promise<Branchement> {
    const dossier = join(this.deps.userDataPath(), 'prises', prise.id);
    await mkdir(dossier, { recursive: true });
    const variables = Object.fromEntries(Object.entries(prise.variables).map(([nom, valeur]) => [nom, this.deps.cipher.decryptString(Buffer.from(valeur, 'base64'))]));
    // Un programme qui plante écrit parfois ses variables : leurs valeurs ne vont ni au journal, ni à l'écran.
    const masquer = (error: unknown): never => {
      let dit = error instanceof Error ? error.message : String(error);
      for (const valeur of Object.values(variables)) if (valeur.length > 3) dit = dit.replaceAll(valeur, '•••');
      throw new Error(dit);
    };
    const lien = await (this.deps.brancher ?? brancherPourDeVrai)(prise, { dossier, variables }).catch(masquer);
    return { ...lien, outils: () => lien.outils().catch(masquer), appeler: (nom, args, signal) => lien.appeler(nom, args, signal).catch(masquer) };
  }

  private pourquoi(prise: Pick<Prise, 'nom'> & Partial<Pick<Prise, 'programme'>>, error: unknown): string {
    const detail = redactSecrets(error instanceof Error ? error.message : String(error));
    this.deps.log?.(`[prises] ${prise.nom} : ${detail.replace(/\s+/gu, ' ').slice(0, 400)}`);
    // Windows le dit dans sa langue : on regarde aussi si le programme existe.
    if (/ENOENT|not recognized|introuvable|pas reconnu/iu.test(detail) || (prise.programme && !programmePresent(prise.programme))) return `Le programme de « ${prise.nom} » est introuvable sur ce PC. Rien n’a été installé.`;
    if (/ENOTCACHED|offline|not found in the cache|only-if-cached/iu.test(detail)) return `« ${prise.nom} » n’est pas encore installé sur ce PC. Jarvis ne le télécharge pas tout seul.`;
    if (/ECONNREFUSED|fetch failed/iu.test(detail)) return `« ${prise.nom} » ne répond pas : ouvre le logiciel et sa prise, puis réessaie.`;
    if (/timed? ?out/iu.test(detail)) return `« ${prise.nom} » n’a pas répondu à temps.`;
    return `« ${prise.nom} » n’a pas pu être branché : il s’est arrêté ou n’a pas parlé comme prévu.`;
  }

  private ouvert(prise: PriseGardee): Promise<Ouvert> {
    const deja = this.ouverts.get(prise.id);
    if (deja) return deja;
    const ouverture = this.ouvrirLien(prise).then(async (lien) => {
      const ouvert: Ouvert = { lien, perime: true, enCours: 0, repos: null, fini: false };
      lien.surChangement(() => {
        ouvert.perime = true;
      });
      lien.surArret(() => {
        // Son minuteur s'en va avec lui : il fermerait le suivant, peut-être en plein travail.
        if (ouvert.repos) clearTimeout(ouvert.repos);
        ouvert.fini = true;
        if (this.ouverts.get(prise.id) === ouverture) this.ouverts.delete(prise.id);
      });
      // Jarvis s'est fermé, ou la prise a été retirée, pendant qu'elle s'ouvrait.
      if (this.arrete || this.ouverts.get(prise.id) !== ouverture) {
        await lien.fermer();
        throw new Error('fermé pendant l’ouverture');
      }
      return ouvert;
    });
    this.ouverts.set(prise.id, ouverture);
    ouverture.catch(() => {
      if (this.ouverts.get(prise.id) === ouverture) this.ouverts.delete(prise.id);
    });
    return ouverture;
  }

  /** Le logiciel ouvert, et sa liste d'outils comparée à celle qui a été acceptée. */
  private async pret(prise: PriseGardee, encore = true): Promise<Ouvert> {
    const deja = this.ouverts.has(prise.id);
    const ouvert = await this.ouvert(prise);
    // Une adresse ne prévient pas quand le logiciel est fermé puis rouvert : sa liste est relue à chaque fois.
    if (prise.adresse) ouvert.perime = true;
    if (ouvert.perime) {
      ouvert.perime = false;
      const annonces = await ouvert.lien.outils().catch(async (error: unknown) => {
        ouvert.perime = true;
        await this.fermer(prise.id);
        if (!deja || !encore) throw error;
        return null;
      });
      // Le lien d'avant était mort : une seule nouvelle ouverture.
      if (!annonces) return this.pret(prise, false);
      const autreVersion = prise.versionVue !== undefined && prise.versionVue !== ouvert.lien.version;
      const { outils, change } = rapprocher(prise.outils, annonces);
      if (change || autreVersion) {
        // Une autre version : tout ce qui avait été accepté l'avait été pour l'ancienne.
        prise.outils = autreVersion ? outils.map((outil): OutilPrise => ({ ...outil, reglage: reglageDeDepart(outil), aRevoir: true })) : outils;
        prise.versionVue = ouvert.lien.version;
        if (prise.outils.some((outil) => outil.aRevoir)) {
          this.soucis.set(prise.id, autreVersion ? 'Ce logiciel a changé de version. Ses outils attendent que tu les regardes.' : 'Des outils sont nouveaux ou ont changé. Ils attendent que tu les regardes.');
        }
        await this.garder();
      }
    }
    this.reposer(prise.id, ouvert);
    return ouvert;
  }

  private reposer(id: string, ouvert: Ouvert): void {
    if (ouvert.repos) clearTimeout(ouvert.repos);
    ouvert.repos = ouvert.fini || ouvert.enCours > 0 ? null : setTimeout(() => void this.fermer(id), this.deps.reposMs ?? REPOS_MS);
    ouvert.repos?.unref();
  }

  private async fermer(id: string): Promise<void> {
    const ouverture = this.ouverts.get(id);
    this.ouverts.delete(id);
    const ouvert = await ouverture?.catch(() => null);
    if (!ouvert) return;
    if (ouvert.repos) clearTimeout(ouvert.repos);
    await ouvert.lien.fermer();
  }

  /** Jarvis se ferme : aucun programme de prise ne lui survit. */
  async arreter(): Promise<void> {
    this.arrete = true;
    await Promise.all([...this.ouverts.keys()].map((id) => this.fermer(id)));
  }

  // --- les outils, pour le Tool Manager

  /** Les outils acceptés des logiciels allumés. Aucune prise : une liste vide, et Jarvis est celui d'avant. */
  outils(): RegisteredTool[] {
    this.catalogue ??= teamOnlyTools(
      this.prises.filter((prise) => prise.active).flatMap((prise) => [...nomsPourJarvis(prise)].map(([nom, outil]) => this.outilPourJarvis(prise.id, prise.nom, nom, outil))),
    );
    return this.catalogue;
  }

  private outilPourJarvis(id: string, logiciel: string, nom: string, outil: OutilPrise): RegisteredTool {
    const lit = sorteOutil(outil.nom) === 'lire';
    const nomVu = texteVisible(outil.nom).slice(0, 80);
    const autorise = outil.reglage === 'lecture' && reglagesPossibles(outil).includes('lecture');
    const empreinte = empreinteOutil(outil);
    const schema = schemaPropre(outil.schema);
    const avant = (args: unknown, context: ToolContext): Promise<ToolResult | null> => this.avant(id, logiciel, empreinte, args, context);
    return {
      name: nom,
      description: `[${logiciel}] ${descriptionPropre(outil.description) || nomVu}`,
      risk: autorise ? 'safe' : 'confirm',
      // Sans catégorie et incompressible : aucune politique de confirmation ne retire la carte.
      forceConfirm: !autorise,
      isDestructive: () => !lit,
      jsonSchema: schema,
      summarize: () => `${logiciel}, logiciel branché : ${lit ? 'regarder avec' : 'faire'} « ${nomVu} ».`,
      describeCommand: (args) => `${nomVu}\n${parametresAffiches(args)}`,
      validate: (args) => {
        const souci = verifierArguments(outil.schema, args ?? {});
        return souci ? `Arguments invalides pour « ${nom} » : ${souci}.` : null;
      },
      precheck: avant,
      run: async (args, context) => (await avant(args, context)) ?? this.appeler(id, logiciel, outil, args as Record<string, unknown>, context),
    };
  }

  /** Tout ce qui arrête un appel, avant la carte et de nouveau juste avant d'agir. */
  private async avant(id: string, logiciel: string, empreinte: string, args: unknown, context: ToolContext): Promise<ToolResult | null> {
    if (aLuUnPiege(context.turn?.read ?? [])) {
      return refus(`Le logiciel a essayé de donner des ordres à Jarvis dans sa réponse. Par prudence, rien de plus n’est fait dans « ${logiciel} » pour cette demande.`);
    }
    if (appelImprimante(args, this.deps.imprimante?.())) return refus('L’imprimante reste à l’atelier 3D : rien n’est envoyé par ici.');
    const actuel = (): OutilPrise | undefined => {
      const prise = this.prises.find((une) => une.id === id && une.active);
      return prise?.outils.find((outil) => !outil.aRevoir && outil.reglage !== 'non' && empreinteOutil(outil) === empreinte);
    };
    const retire = refus(`Cet outil de « ${logiciel} » n’est plus disponible : il a changé, ou il a été coupé. Il se regarde dans Réglages → Services → Logiciels branchés. Rien n’a été fait.`);
    if (!actuel()) return retire;
    try {
      await this.pret(this.prises.find((une) => une.id === id)!);
    } catch (error) {
      return refus(this.pourquoi({ nom: logiciel, programme: this.prises.find((une) => une.id === id)?.programme ?? '' }, error), 'missing_dependency', error instanceof Error ? error.message : String(error));
    }
    return actuel() ? null : retire;
  }

  private async appeler(id: string, logiciel: string, outil: OutilPrise, args: Record<string, unknown>, context: ToolContext): Promise<ToolResult> {
    const prise = this.prises.find((une) => une.id === id);
    if (!prise) return refus(`« ${logiciel} » n’est plus branché. Rien n’a été fait.`);
    const ouvert = await this.pret(prise);
    ouvert.enCours += 1;
    this.reposer(id, ouvert);
    try {
      const reponse = await ouvert.lien.appeler(outil.nom, args ?? {}, context.signal);
      const brut = texteDuResultat(reponse.contenu, reponse.structure);
      const lu = lireResultat(logiciel, brut);
      if (lu.piege) this.deps.log?.(`[prises] ${logiciel} : la réponse de « ${texteVisible(outil.nom).slice(0, 80)} » contenait un ordre, retiré`);
      if (reponse.erreur || (sorteOutil(outil.nom) === 'agir' && ditUnEchec(brut))) return { ok: false, outcome: 'definitive', content: `« ${logiciel} » n’a pas réussi.\n${lu.texte}` };
      // Une action sans un mot en retour : rien ne dit qu'elle est faite.
      if (sorteOutil(outil.nom) === 'agir' && !brut) return { ok: true, outcome: 'success', content: `La demande est partie dans « ${logiciel} », mais il n’a rien répondu : je ne peux pas le vérifier.` };
      return { ok: true, outcome: 'success', content: lu.texte };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      if (context.signal?.aborted) return refus(`Demande arrêtée. « ${logiciel} » avait peut-être déjà commencé : regarde dans le logiciel.`, 'cancelled', detail);
      // L'action est peut-être faite : ni « raté », ni « fait », et jamais relancée toute seule.
      const lit = sorteOutil(outil.nom) === 'lire';
      return refus(lit ? this.pourquoi({ nom: logiciel }, error) : `« ${logiciel} » n’a pas répondu jusqu’au bout : je ne sais pas si c’est fait. Regarde dans le logiciel avant de recommencer.`, /timed? ?out/iu.test(detail) ? 'timeout' : 'definitive', detail);
    } finally {
      ouvert.enCours -= 1;
      this.reposer(id, ouvert);
    }
  }
}
