import {
  forgottenReply,
  lastRetained,
  MEMORY_SYSTEM_PROMPT,
  memoryRequest,
  memoryWork,
  randomId,
  readMemoryOrder,
  readRetained,
  retainedAbout,
  retainedRecord,
  retainedReply,
  retainedView,
  holdsSecret,
  type ConversationStore,
  type LearningRecord,
  type RetainedAction,
  type RetainedView,
  type RetainResult,
} from '@jarvis/core';
import { IdleWork, type IdleWorkDeps } from './idleWork.js';

export interface SelfMemoryDeps extends IdleWorkDeps {
  store: ConversationStore;
  /** Le même rangement que les corrections et les préférences (`KnowledgeStore`). */
  knowledge: {
    listLearning(): Promise<LearningRecord[]>;
    retain(records: readonly LearningRecord[]): Promise<RetainResult[]>;
    deleteLearning(id: string): Promise<LearningRecord[]>;
    correctLearning(id: string, content: string): Promise<LearningRecord[]>;
    setLearningStatus(id: string, status: LearningRecord['status']): Promise<LearningRecord[]>;
  };
  /** Réglage `orchestra.retenir`, avec le chef d'orchestre. */
  on: () => boolean;
  /** Le petit signe : quelque chose vient d'être retenu. */
  onRetained?: (records: LearningRecord[], conversationId: string) => void;
}

/** Le temps d'une suite : plusieurs échanges sont relus d'un coup, pas un par un. */
const QUIET_MS = 20_000;
const REPLY_TOKENS = 160;
/** Le petit signe reste offert ce temps-là sur la page du téléphone. */
const SIGN_MS = 2 * 60_000;

/**
 * Jarvis retient tout seul (outils manquants, lot 5b) : après les échanges, en arrière-plan, une question
 * courte au cerveau, sur les phrases de l'utilisateur seulement, puis des contrôles sans modèle
 * (`learning/autoMemory.ts`). « Qu'est-ce que tu as retenu ? », « oublie ça » et « non, c'est faux, mon
 * dentiste c'est… » se lisent par règles.
 */
export class SelfMemory extends IdleWork<SelfMemoryDeps> {
  private signed: { id: string; at: number }[] = [];

  constructor(deps: SelfMemoryDeps) {
    super(deps, QUIET_MS);
  }

  protected async update(id: string, signal: AbortSignal): Promise<boolean> {
    if (!this.deps.on()) return false;
    const now = this.now();
    const conversation = await this.deps.store.get(id);
    const work = conversation && memoryWork(conversation, now);
    if (!work) return false;
    if (work.statements.length) {
      const model = this.deps.model();
      if (!model || !(await model.loaded())) return false;
      const reply = await this.ask(model.provider, MEMORY_SYSTEM_PROMPT, memoryRequest(work), REPLY_TOKENS, signal);
      if (signal.aborted) return true;
      // Le modèle n'a pas répondu : ces phrases seront relues avec les suivantes.
      if (reply === null) return false;
      const read = readRetained(reply, work);
      if (read?.refused.length) this.deps.log?.(`[jarvis] retenir tout seul : ${read.refused.length} ligne(s) écartée(s).`);
      if (read?.facts.length) {
        // « Oublie ça », ou la discussion supprimée, pendant la question : rien n'est écrit.
        const still = await this.deps.store.get(id);
        if (signal.aborted) return true;
        if (!this.deps.on() || !still?.messages.some((message) => message.id === work.upTo) || (still.remembered?.at ?? 0) >= now) return false;
        const results = await this.deps.knowledge.retain(read.facts.map((fact) => retainedRecord(fact, { id: randomId(), now, conversationId: id })));
        const fresh = results.flatMap(({ action, kept }) => (kept && (action === 'stored' || action === 'replaced') ? [kept] : []));
        if (fresh.length) {
          this.signed = fresh.filter((item) => !item.retained?.toConfirm).map((item) => ({ id: item.id, at: this.now() }));
          this.deps.onRetained?.(fresh, id);
        }
        if (results.some(({ action }) => action === 'full')) this.deps.log?.('[jarvis] retenir tout seul : le carnet est plein, plus rien n’est ajouté.');
      }
    }
    await this.mark(id, work.upTo, now);
    return false;
  }

  /** Jusqu'où la discussion est relue. Un passage plus récent garde la main. */
  private async mark(id: string, upTo: string | undefined, now: number): Promise<void> {
    await this.deps.store.update(id, (stored) => {
      const last = upTo ?? stored?.messages.at(-1)?.id;
      if (!stored || !last || (stored.remembered?.at ?? 0) > now || !stored.messages.some((message) => message.id === last)) return null;
      return { ...stored, remembered: { upTo: last, at: now } };
    });
  }

  /** La phrase parle de ce que Jarvis a retenu : sa réponse, sans modèle. `null` : elle suit son chemin. */
  async answer(text: string, conversationId: string, aloud: boolean): Promise<string | null> {
    const order = readMemoryOrder(text);
    if (!order) return null;
    const records = await this.deps.knowledge.listLearning();
    const now = this.now();
    if (order.kind === 'list') return this.deps.on() || records.some((item) => item.retained) ? retainedReply(records, order.since, now, aloud) : null;
    if (order.kind === 'forget') {
      if (!this.deps.on()) return null;
      const items = lastRetained(records, conversationId, now);
      // Pas encore relu : « oublie ça » veut dire que ça ne le sera pas.
      await this.mark(conversationId, undefined, now);
      return forgottenReply(await this.erase(items));
    }
    const about = retainedAbout(records, order.kind === 'correct' ? order.subject : order.about);
    if (!about.length) return null;
    if (about.length > 1) return `J’ai plusieurs choses là-dessus : ${about.map((item) => `« ${item.content} »`).join(', ')}. Dis-moi laquelle, avec ses mots.`;
    const old = about[0]!;
    if (order.kind === 'forgetAbout') return forgottenReply(await this.erase(about));
    const { subject } = old.retained!;
    const fact = { subject, value: order.value, from: { id: '', text: text.trim(), at: now } };
    const [result] = await this.deps.knowledge.retain([{ ...retainedRecord(fact, { id: randomId(), now, conversationId }), confidence: 0.9, confidenceReason: 'Corrigé par l’utilisateur.', links: [old.id] }]);
    if (!result?.kept) return null;
    return `C’est corrigé : ${subject.toLowerCase()}, ${order.value}. Avant, j’avais : ${old.retained!.value}.`;
  }

  /** La liste montrée dans la fenêtre et sur la page du téléphone. */
  async view(): Promise<RetainedView> {
    return retainedView(await this.deps.knowledge.listLearning(), this.deps.on());
  }

  /** Ce qui vient d'être retenu, pour le petit signe « Retenu : … · Oublie ça ». */
  async latest(): Promise<{ id: string; content: string }[]> {
    const { items } = await this.view();
    const now = this.now();
    return (this.signed.filter(({ at }) => now - at < SIGN_MS)).flatMap(({ id }) => items.filter((item) => item.id === id && item.state === 'retenu').map(({ content }) => ({ id, content })));
  }

  async act(action: RetainedAction): Promise<{ ok: boolean; text: string }> {
    const item = (await this.deps.knowledge.listLearning()).find((record) => record.id === action.id && record.retained);
    if (!item) return { ok: false, text: 'Cette fiche n’existe plus.' };
    if (action.type === 'forget') return { ok: true, text: forgottenReply(await this.erase([item])) };
    if (action.type === 'correct' && holdsSecret(action.text)) return { ok: false, text: 'Ça ressemble à un mot de passe ou à un code : je ne le garde pas.' };
    const records =
      action.type === 'confirm' ? await this.deps.knowledge.setLearningStatus(item.id, 'validated') : await this.deps.knowledge.correctLearning(item.id, action.text);
    const kept = records.find((record) => record.id === item.id);
    return kept?.status === 'validated' ? { ok: true, text: `C’est noté : « ${kept.content} ».` } : { ok: false, text: 'La fiche n’a pas pu être changée.' };
  }

  /** Efface, puis relit : « c'est oublié » n'est dit que de ce qui n'est plus là. */
  private async erase(items: readonly LearningRecord[]): Promise<LearningRecord[]> {
    for (const item of items) await this.deps.knowledge.deleteLearning(item.id);
    const left = new Set((await this.deps.knowledge.listLearning()).map((item) => item.id));
    if (items.some((item) => left.has(item.id))) throw new Error('la fiche est encore dans le fichier');
    return [...items];
  }
}
