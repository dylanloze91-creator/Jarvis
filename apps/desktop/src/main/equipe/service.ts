/**
 * Piloter l'équipe en parlant à Jarvis (carte 11a) : l'état et les questions sont lus sur le dépôt public, sans modèle et
 * sans jeton ; les réponses et les ordres vont dans un dossier du PC (`boite.ts`), jamais dans le dépôt.
 *
 * - Actif seulement si le dossier de l'équipe existe : ailleurs, aucune phrase n'est prise.
 * - Un « oui » ne compte que pour la question que Jarvis vient de poser, dans la même discussion et sur le même appareil,
 *   à la phrase d'après. Sinon il suit son chemin et n'accorde rien.
 * - Une enceinte (ou Siri) écoute l'état et garde une idée ; elle ne répond pas et ne donne pas d'ordre.
 * - Jarvis ne relance aucun agent et ne dit « lu » que sur un reçu.
 */
import {
  attentesDe,
  demandeUnAccord,
  direArret,
  direAttente,
  direEtat,
  direLecture,
  lirePhraseEquipe,
  NOM_DU_POSTE,
  pauseDepuis,
  POSTES_DU_PC,
  quand,
  type Attente,
  type MotEquipe,
  type PhraseEquipe,
  type Poste,
  type SensReponse,
  type TeamState,
} from '@jarvis/core';
import type { BoiteEquipe } from './boite.js';

/** Deux questions rapprochées ne relisent pas GitHub. */
const FRAIS_MS = 60_000;
const LECTURE_MS = 25_000;
/** Le temps de réfléchir à une question. */
const QUESTION_MS = 10 * 60_000;
const MOT_RECENT_MS = 15 * 60_000;

export interface EquipeDeps {
  /** Le dossier de l'équipe sur ce PC ; `null` : pas d'équipe ici. */
  dossier(): string | null;
  boite: BoiteEquipe;
  read(): Promise<TeamState>;
  /** « Ajoute ça aux tâches : … » (carte 09e) : la phrase à dire. */
  idee(texte: string): Promise<string>;
  now?(): number;
  log?(line: string): void;
}

export interface LieuEquipe {
  /** Appareil (`deviceKey`). */
  appareil: string;
  conversation: string | null;
  /** Une enceinte ou Siri. */
  ecoute: boolean;
}

export interface ReponseEquipe {
  dit: string;
  /** « Qu'est-ce qui m'attend ? » et rien n'attend : une autre nouvelle peut suivre. */
  rien?: boolean;
  /** Jarvis attend sa réponse. */
  question?: boolean;
}

/** Ce qu'une phrase a donné ; `pose` : la question que Jarvis pose maintenant. */
interface Faite extends ReponseEquipe {
  pose?: Posee;
}

interface Posee {
  attente: Attente;
  /** Celles déjà passées pendant cette suite de questions. */
  vues: Set<string>;
  conversation: string;
  jusqua: number;
  /** Une réponse douteuse, que le « oui » suivant confirme. */
  aConfirmer?: { sens: SensReponse; dit: string };
}

export class EquipeService {
  private readonly posees = new Map<string, Posee>();
  private lu: { state: TeamState; at: number } | null = null;
  private enLecture: Promise<TeamState> | null = null;
  private dernierMot = new Map<string, number>();
  private pause = false;

  constructor(private readonly deps: EquipeDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  /** Au démarrage : l'équipe est-elle en pause ? « Reprenez », tout seul, ne se comprend qu'alors. */
  async prepare(): Promise<void> {
    if (this.deps.dossier()) await this.mots();
  }

  private posee(lieu: LieuEquipe): Posee | null {
    const posee = this.posees.get(lieu.appareil);
    return posee && this.now() < posee.jusqua && (!lieu.conversation || lieu.conversation === posee.conversation) ? posee : null;
  }

  /** Cette phrase est-elle pour l'équipe ? Rien n'est changé. */
  regarde(dit: string, lieu: LieuEquipe, estUnOrdre?: (texte: string) => boolean): PhraseEquipe | null {
    if (!this.deps.dossier()) return null;
    return lirePhraseEquipe(dit, {
      question: this.posee(lieu) !== null,
      enPause: this.pause,
      motLaisse: this.now() - (this.dernierMot.get(lieu.appareil) ?? -Infinity) < MOT_RECENT_MS,
      ...(estUnOrdre ? { estUnOrdre } : {}),
    });
  }

  /** Une autre phrase est passée : la question ne vaut plus. */
  oublie(appareil: string): void {
    this.posees.delete(appareil);
  }

  /** `signal` : ce tour a été remplacé par un autre. `null` : la phrase suit son chemin d'avant. */
  async repond(phrase: PhraseEquipe, lieu: LieuEquipe & { conversation: string }, signal?: AbortSignal): Promise<ReponseEquipe | null> {
    // Relu ici : la question que cette phrase vise est celle posée juste avant, et ne sert qu'une fois.
    const posee = this.posee(lieu);
    this.posees.delete(lieu.appareil);
    // Une autre discussion vient de s'ouvrir : ce « oui » n'est pas pour l'équipe.
    if (!posee && ['reponse', 'douteuse', 'suivante', 'laisse'].includes(phrase.sorte)) return null;
    try {
      const reponse = await this.fait(phrase, lieu, posee);
      // Remplacé pendant la lecture : la question n'a pas été dite, un « oui » dit ensuite n'est pas pour elle.
      if (signal?.aborted) return { dit: reponse.dit };
      if (reponse.pose) this.posees.set(lieu.appareil, reponse.pose);
      return { dit: reponse.dit, ...(reponse.rien ? { rien: true } : {}), ...(reponse.pose ? { question: true } : {}) };
    } catch (error) {
      this.deps.log?.(`[equipe] ${phrase.sorte} : ${error instanceof Error ? `${error.name} ${(error as NodeJS.ErrnoException).code ?? ''}`.trim() : 'erreur'}`);
      if (phrase.sorte === 'reponse') return { dit: 'Je n’ai pas réussi à garder ta réponse : rien n’est noté. Redemande « qu’est-ce qui m’attend ? » dans un instant.' };
      if (phrase.sorte === 'ordre') return { dit: 'Je n’ai pas réussi à laisser ton mot à l’équipe : personne ne le lira. Redis-le-moi dans un instant.' };
      // 60 demandes par heure sans compte, partagées avec le bureau 3D.
      if (error instanceof Error && /\b(?:403|429)\b/.test(error.message)) return { dit: 'Je n’arrive pas à lire les cartes de l’équipe : GitHub limite les lectures. Réessaie dans une demi-heure.' };
      return { dit: 'Je n’arrive pas à lire les cartes de l’équipe : GitHub ne répond pas. Réessaie dans quelques minutes.' };
    }
  }

  private async fait(phrase: PhraseEquipe, lieu: LieuEquipe & { conversation: string }, posee: Posee | null): Promise<Faite> {
    switch (phrase.sorte) {
      case 'etat':
        return this.etat(lieu);
      case 'attente':
        return this.attente(lieu, new Set(), phrase.nue);
      case 'idee':
        return { dit: phrase.texte ? await this.deps.idee(phrase.texte) : 'Dis « ajoute ça aux tâches », deux-points, puis ton idée : je la garde et je la donne à l’équipe.' };
      case 'lu':
        return this.lecture(phrase.poste);
      case 'laisse':
        return { dit: 'D’accord, je n’ai rien noté : la question attend toujours.' };
      case 'douteuse':
        return posee
          ? { dit: `Je note « ${phrase.dit} » comme réponse${posee.attente.titre ? ` pour « ${posee.attente.titre} »` : ' à l’équipe'} ? Dis « oui » ou « non ».`, pose: { ...posee, aConfirmer: { sens: phrase.sens, dit: phrase.dit }, jusqua: this.now() + QUESTION_MS } }
          : { dit: '' };
      case 'suivante':
        return posee ? this.attente(lieu, new Set([...posee.vues, posee.attente.cle]), false, true) : { dit: 'Je ne t’ai pas posé de question.' };
      case 'reponse':
        if (posee?.aConfirmer) {
          if (phrase.sens === 'oui') return this.reponse(posee.aConfirmer, lieu, posee);
          if (phrase.sens === 'non') return { dit: 'D’accord, je n’ai rien noté : la question attend toujours.' };
        }
        return posee ? this.reponse(phrase, lieu, posee) : { dit: 'Je ne t’ai pas posé de question : rien n’est noté.' };
      case 'ordre':
        return this.ordre(phrase, lieu);
    }
  }

  /** L'état lu, au plus vieux d'une minute. `vieux` : GitHub ne répond pas, c'est celui d'avant. */
  private async state(): Promise<{ state: TeamState; vieux: number | null }> {
    if (this.lu && this.now() - this.lu.at < FRAIS_MS) return { state: this.lu.state, vieux: null };
    let minuterie: NodeJS.Timeout | undefined;
    const trop = new Promise<never>((_, rate) => {
      minuterie = setTimeout(() => rate(new Error('lecture trop longue')), LECTURE_MS);
    });
    this.enLecture ??= this.deps.read().finally(() => (this.enLecture = null));
    try {
      const state = await Promise.race([this.enLecture, trop]);
      this.lu = { state, at: this.now() };
      return { state, vieux: null };
    } catch (error) {
      if (!this.lu) throw error;
      return { state: this.lu.state, vieux: this.lu.at };
    } finally {
      clearTimeout(minuterie);
    }
  }

  /** Carte 15a — « où j'en étais sur Jarvis ? » : le même état, lu une seule fois. `null` : pas d'équipe ici. */
  async pourLePoint(): Promise<{ state: TeamState; vieux: number | null; repondues: ReadonlySet<string>; enPause: number | null } | null> {
    if (!this.deps.dossier()) return null;
    const [lu, { mots }] = await Promise.all([this.state(), this.mots()]);
    return { ...lu, repondues: repondues(mots), enPause: pauseDepuis(mots) };
  }

  private avertit(vieux: number | null): string {
    return vieux === null ? '' : `GitHub ne répond pas : voici ce que j’ai lu à ${quand(vieux, this.now())}. `;
  }

  private async mots(): Promise<Awaited<ReturnType<BoiteEquipe['lire']>>> {
    const lus = await this.deps.boite.lire();
    this.pause = pauseDepuis(lus.mots) !== null;
    return lus;
  }

  /** Pour le chef d'atelier (carte 11d) : l'équipe est-elle en pause, et à quoi il a déjà répondu. */
  async pourLAtelier(): Promise<{ pause: boolean; repondues: ReadonlySet<string> }> {
    const { mots } = await this.mots();
    return { pause: pauseDepuis(mots) !== null, repondues: repondues(mots) };
  }

  private async etat(lieu: LieuEquipe): Promise<ReponseEquipe> {
    const [{ state, vieux }, { mots }] = await Promise.all([this.state(), this.mots()]);
    return { dit: this.avertit(vieux) + direEtat(state, this.now(), { bref: lieu.ecoute, repondues: repondues(mots), enPause: pauseDepuis(mots) }) };
  }

  private async attente(lieu: LieuEquipe & { conversation: string }, vues: Set<string>, nue: boolean, suite = false): Promise<Faite> {
    const [{ state, vieux }, { mots, recus }] = await Promise.all([this.state(), this.mots()]);
    const deja = repondues(mots);
    const remises = new Set(mots.filter((mot) => mot.sens === 'plus-tard').map((mot) => mot.question?.cle));
    const toutes = attentesDe(state);
    const reste = toutes.filter((one) => !deja.has(one.cle) && !vues.has(one.cle)).sort((a, b) => Number(remises.has(a.cle)) - Number(remises.has(b.cle)));
    const [prochaine] = reste;
    if (!prochaine) {
      if (suite) return { dit: 'C’était la dernière.' };
      const donnees = mots.filter((mot) => mot.question && deja.has(mot.question.cle) && toutes.some((one) => one.cle === mot.question!.cle));
      if (!donnees.length) return { dit: `${this.avertit(vieux)}L’équipe n’attend rien de toi.`, ...(nue ? { rien: true } : {}) };
      const lues = donnees.filter((mot) => recus.some((one) => one.id === mot.id)).length;
      return { dit: `${this.avertit(vieux)}Rien d’autre ne t’attend. Tu as déjà répondu à ${donnees.length > 1 ? `${donnees.length} questions` : 'une question'}${lues === donnees.length ? ', et c’est lu' : ' ; ce n’est pas encore lu par l’équipe'}.` };
    }
    return { dit: this.avertit(vieux) + direAttente(prochaine, { reste: reste.length, premiere: !suite, repond: !lieu.ecoute }), ...(lieu.ecoute ? {} : { pose: { attente: prochaine, vues, conversation: lieu.conversation, jusqua: this.now() + QUESTION_MS } }) };
  }

  private async reponse(phrase: { sens: SensReponse; dit: string }, lieu: LieuEquipe & { conversation: string }, posee: Posee): Promise<Faite> {
    const { attente } = posee;
    const quoi = attente.titre ? `« ${attente.titre} »` : `la question ${attente.de ? `(${attente.de})` : 'de l’équipe'}`;
    const seul = /^\S+(?: \S+){0,2}[.!]*$/.test(phrase.dit);
    const compris = phrase.sens === 'plus-tard' ? 'plus tard' : phrase.sens === 'autre' || !seul ? `« ${phrase.dit} »` : phrase.sens;
    await this.deps.boite.laisser(
      {
        sorte: 'reponse',
        // Tous ceux du PC : le premier qui le lit débloque la carte, même si celui qui demande travaille dans le cloud.
        pour: [...POSTES_DU_PC],
        dit: phrase.dit.slice(0, 2_000),
        compris: compris.slice(0, 600),
        sens: phrase.sens,
        question: { cle: attente.cle, carte: attente.carte, titre: attente.titre, texte: attente.question, de: attente.de },
        aRedire: attente.aRedire || demandeUnAccord(phrase.dit),
      },
      this.now(),
    );
    this.dernierMot.set(lieu.appareil, this.now());
    const redire = phrase.sens !== 'plus-tard' && phrase.sens !== 'non' && (attente.aRedire || demandeUnAccord(phrase.dit)) ? ' Ça ne suffit pas pour ce genre de chose : écris-le aussi dans la session de l’agent.' : '';
    const suite = await this.attente(lieu, new Set([...posee.vues, attente.cle]), false, true).catch(() => ({ dit: '' }) as Faite);
    return { ...suite, dit: `J’ai noté ${compris} pour ${quoi}.${redire} ${suite.dit}`.trim() };
  }

  private async ordre(phrase: Extract<PhraseEquipe, { sorte: 'ordre' }>, lieu: LieuEquipe): Promise<ReponseEquipe> {
    if (lieu.ecoute) return { dit: 'D’ici, je peux te dire où en est l’équipe ou garder une idée. Pour lui donner un ordre, passe par le PC ou le téléphone.' };
    const { poste } = phrase;
    const surLePc = poste === null ? [...POSTES_DU_PC] : POSTES_DU_PC.filter((one) => one === poste);
    if (!surLePc.length) return { dit: `${majuscule(NOM_DU_POSTE[poste!])} travaille dans le cloud : il ne lit pas ce qui est laissé sur ce PC. Dis-le au chat. Je n’ai rien noté.` };
    const compris = phrase.ordre === 'pause' ? 'faire une pause' : phrase.ordre === 'reprise' ? 'reprendre' : phrase.texte;
    const aRedire = phrase.ordre === 'mot' && demandeUnAccord(phrase.texte);
    await this.deps.boite.laisser({ sorte: phrase.ordre, pour: surLePc, dit: phrase.texte.slice(0, 2_000), compris: compris.slice(0, 600), aRedire }, this.now());
    if (phrase.ordre !== 'mot') this.pause = phrase.ordre === 'pause';
    this.dernierMot.set(lieu.appareil, this.now());
    const states = (await this.state().catch(() => null))?.state.report.states ?? [];
    const qui = poste ? AU_POSTE[poste] : 'au senior et aux deux testeurs';
    const arret = surLePc.map((one) => direArret(one, states, this.now())).join('');
    const redire = aRedire ? ' Pour ce genre de chose, il lui faut aussi ton oui écrit dans sa session.' : '';
    const cloud = poste ? '' : ' Ceux du cloud ne lisent pas ce PC : pour eux, passe par le chat.';
    const duree = phrase.ordre === 'pause' ? ' La pause dure jusqu’à ce que tu dises « l’équipe, reprenez ».' : '';
    return { dit: `C’est laissé ${qui} : « ${compris} ».${duree} ${surLePc.length > 1 ? 'Ils le liront' : 'Il le lira'} entre deux étapes ; demande « ${surLePc.length > 1 ? 'ils l’ont lu' : 'il l’a lu'} ? » pour savoir.${arret}${redire}${cloud}` };
  }

  private async lecture(poste: Poste | null): Promise<ReponseEquipe> {
    const { mots, recus } = await this.mots();
    if (poste && !(POSTES_DU_PC as readonly Poste[]).includes(poste)) return { dit: `${majuscule(NOM_DU_POSTE[poste])} travaille dans le cloud : il ne lit pas ce qui est laissé sur ce PC.` };
    const dernier = mots.findLast((mot) => !poste || (mot.pour as readonly Poste[]).includes(poste));
    if (!dernier) return { dit: poste ? `Tu n’as laissé aucun mot ${AU_POSTE[poste]}.` : 'Tu n’as laissé aucun mot à l’équipe.' };
    const states = (await this.state().catch(() => null))?.state.report.states ?? [];
    const demandes = poste ? dernier.pour.filter((one) => one === poste) : dernier.pour;
    const absents = demandes.filter((qui) => !recus.some((one) => one.id === dernier.id && one.poste === qui));
    return { dit: `${direLecture({ ...dernier, pour: demandes }, recus, this.now())}${absents.map((qui) => direArret(qui, states, this.now())).join('')}` };
  }
}

const AU_POSTE: Record<Poste, string> = { senior: 'au senior', testeur: 'au testeur', 'testeur-windows': 'au testeur Windows', verificateur: 'au vérificateur', correcteur: 'au correcteur', bureau: 'au développeur du bureau' };

const majuscule = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** « Plus tard » n'est pas une réponse : la question revient. La dernière réponse compte. */
function repondues(mots: readonly MotEquipe[]): Set<string> {
  const sens = new Map(mots.filter((mot) => mot.question).map((mot) => [mot.question!.cle, mot.sens]));
  return new Set([...sens].filter(([, one]) => one !== 'plus-tard').map(([cle]) => cle));
}
