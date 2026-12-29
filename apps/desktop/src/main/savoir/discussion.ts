import { randomUUID } from 'node:crypto';
import {
  choixDit,
  completer,
  conditionDite,
  dejaDiteFausse,
  deQuoi,
  direDoute,
  direDuCarnet,
  doute,
  garder,
  modeleDit,
  nomsDeLaFiche,
  pourLeCarnet,
  preciser,
  reactionSeule,
  suiteSavoir,
  type ElementMonde,
  type Enquete,
} from '@jarvis/core';
import type { SavoirStore } from './store.js';

/** Une question de Jarvis (« La Clio ou la Golf ? ») attend une réponse cinq minutes. */
const ASK_MS = 5 * 60_000;
/** « Ça a marché » se dit en revenant du garage. */
const LAST_MS = 24 * 3_600_000;
/** « Et en hiver ? » ne complète que la question dont on parle encore. */
const FOLLOW_MS = 10 * 60_000;

interface Kept {
  question: string;
  at: number;
  /** Jarvis a demandé laquelle, ou quel modèle. */
  choix?: ElementMonde[];
  asks?: 'choix' | 'modele';
  /** Rien n'a été trouvé : aucune réponse à noter, mais la recherche peut être relancée. */
  rate?: true;
  /** L'entrée du carnet que Jarvis vient de donner. */
  entree?: string;
  /** Elle venait du carnet : aucune page n'a été relue. */
  duCarnet?: true;
  /** Il vient de la dire fausse. */
  fausse?: true;
}

export interface Search {
  question: string;
  element: ElementMonde | null;
  /** Sans la motorisation : elle ferait écarter de bonnes pages. */
  pourChercher: string;
}

const NOTE_LA = 'Note-la dans Réglages, « Mon monde », et je ne te le demanderai plus.';

/** Autour de la recherche vérifiée : la fiche, le carnet, et la phrase qui suit une réponse. Aucun modèle. */
export class SavoirDiscussion {
  /** Par appareil et par discussion : seulement la phrase d'après. */
  private readonly kept = new Map<string, Kept>();
  /** « Cherche à nouveau » : cette fois, sans le carnet. */
  private readonly again = new Set<string>();

  constructor(private readonly store: Pick<SavoirStore, 'fiche' | 'carnet' | 'change' | 'act'>) {}

  names(): Promise<string[]> {
    return this.store.fiche().then(nomsDeLaFiche, () => []);
  }

  /** La phrase suit-elle une réponse ou une question de la recherche ? Toute phrase, même prise ailleurs, efface ce qui était attendu. */
  async follow(key: string, said: string): Promise<{ reply: string } | { text: string } | null> {
    const kept = this.kept.get(key);
    this.kept.delete(key);
    this.again.delete(key);
    if (!kept) return null;
    const age = Date.now() - kept.at;
    if (kept.asks) {
      if (age > ASK_MS) return null;
      const chosen = kept.asks === 'choix' ? choixDit(said, kept.choix ?? []) : null;
      const model = chosen?.contexte ?? (kept.asks === 'modele' ? modeleDit(said) : null);
      return model && said.length <= 80 ? { text: preciser(kept.question, model) } : null;
    }
    const what = age > LAST_MS ? null : suiteSavoir(said);
    if (age > LAST_MS || (!kept.entree && !kept.rate)) return null;
    if (!what) {
      // Le petit modèle répondait seul, de tête (29 décembre) : c'est la même question, cherchée avec sa condition.
      const condition = age > FOLLOW_MS ? null : conditionDite(said);
      if (condition) return { text: completer(kept.question, condition) };
      if (reactionSeule(said)) this.kept.set(key, kept);
      return null;
    }
    // « T'es sûr ? » : la question d'avant reste, « réessaie » la relance (elle était perdue, le 29 décembre).
    if (what === 'doute') {
      this.kept.set(key, kept);
      return {
        reply: kept.rate
          ? 'Non : je n’ai rien trouvé de sûr, donc je ne t’affirme rien. Dis « réessaie » et je recommence la recherche.'
          : kept.fausse
            ? 'Non : tu m’as dit que cette réponse était fausse. Dis « cherche à nouveau » et je recommence.'
            : kept.duCarnet
              ? 'C’est ce qu’il y a dans ton carnet, je ne l’ai pas revérifié aujourd’hui. Dis « cherche à nouveau » et je regarde sur Internet.'
              : 'C’est ce que disent les pages que je t’ai citées, je ne l’ai pas vérifié autrement. Dis « cherche à nouveau » et je recommence.',
      };
    }
    // « Ça a marché » après « je n'ai rien trouvé » : le modèle donnait une pression de mémoire (29 décembre).
    if (kept.rate && what !== 'encore') {
      this.kept.set(key, kept);
      return { reply: `Je n’avais pas de réponse sûre, donc je n’ai rien à noter${what === 'marche' ? ' : tant mieux si c’est réglé' : ''}. Dis « cherche à nouveau » et je recommence.` };
    }
    if (what === 'encore') {
      this.again.add(key);
      return { text: kept.question };
    }
    const entries = await this.store.act({ kind: 'retour', id: kept.entree!, retour: what });
    // Effacée du carnet entre-temps : ne pas dire « noté ».
    if (!entries.some((entry) => entry.id === kept.entree && entry.retour === what)) return { reply: 'Cette réponse n’est plus dans ton carnet : je n’ai rien pu noter.' };
    if (what === 'faux') this.kept.set(key, { ...kept, at: Date.now(), fausse: true });
    return {
      reply:
        what === 'marche'
          ? 'C’est noté dans ton carnet : ça a marché. La prochaine fois, je te réponds tout de suite.'
          : 'C’est noté : je ne te redonnerai plus cette réponse. Dis « cherche à nouveau » et je recommence.',
    };
  }

  /** Avant de chercher : une question à poser, une réponse du carnet, ou ce qu'il faut chercher. */
  async before(key: string, question: string): Promise<{ reply: string; label: 'Carnet' | 'Mon monde' } | Search> {
    const about = deQuoi(question, await this.store.fiche());
    if ('choix' in about) {
      this.kept.set(key, { question, at: Date.now(), asks: 'choix', choix: about.choix });
      return { reply: about.question, label: 'Mon monde' };
    }
    const { element } = about;
    const fresh = this.again.delete(key);
    const known = fresh ? null : direDuCarnet(await this.store.carnet(), question, element, new Date());
    if (known) {
      this.kept.set(key, { question, at: Date.now(), entree: known.entree.id, duCarnet: true });
      return { reply: known.texte, label: 'Carnet' };
    }
    if (!element) return { question, element, pourChercher: question };
    const vehicle = element.rubrique === 'vehicules' ? (await this.store.fiche()).vehicules.find((one) => one.id === element.id) : undefined;
    const short = vehicle ? [vehicle.marque, vehicle.modele, vehicle.annee].filter(Boolean).join(' ') : element.contexte;
    return { question: preciser(question, element.contexte), element, pourChercher: preciser(question, short) };
  }

  /** Après : la réponse prouvée va au carnet. Rend ce qui se dit. */
  async after(key: string, question: string, element: ElementMonde | null, found: Enquete, aloud: boolean): Promise<string> {
    if (found.issue === 'quel-modele') {
      this.kept.set(key, { question, at: Date.now(), asks: 'modele' });
      return aloud ? found.texte : `${found.texte} ${NOTE_LA}`;
    }
    const entry = pourLeCarnet(found, question, element, randomUUID(), new Date());
    if (!entry) {
      this.kept.set(key, { question, at: Date.now(), rate: true });
      return found.texte;
    }
    const book = await this.store.carnet();
    const faux = dejaDiteFausse(book, entry, element);
    if (faux) {
      // « Ça a marché » ou « cherche à nouveau » valent aussi après cet avertissement.
      this.kept.set(key, { question, at: Date.now(), entree: faux.id, fausse: true });
      return `Attention : c’est la réponse que tu m’as déjà dite fausse, et je ne trouve rien d’autre.\n\n${found.texte}`;
    }
    const ailleurs = doute(book, entry, element);
    if (ailleurs) found = { ...found, texte: `${direDoute(ailleurs)}\n\n${found.texte}` };
    // Une panne du disque n'enlève pas la réponse.
    const saved = await this.store.change((carnet) => garder(carnet, entry, element)).then(() => true, () => false);
    if (!saved) return found.texte;
    this.kept.set(key, { question, at: Date.now(), entree: entry.id });
    if (aloud || book.entrees.some((one) => one.retour)) return found.texte;
    // Une seule fois : tant qu'il ne s'en est jamais servi.
    const cut = found.texte.indexOf('\n\nSources (');
    const hint = '\n\nSi ça marche, dis-moi « ça a marché » : je m’en souviendrai. Sinon, « c’était faux ».';
    return cut < 0 ? found.texte + hint : found.texte.slice(0, cut) + hint + found.texte.slice(cut);
  }
}
