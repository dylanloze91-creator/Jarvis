import {
  forgottenReply,
  lastRetained,
  MEMORY_SYSTEM_PROMPT,
  memoryRequest,
  memoryWork,
  randomId,
  readChosen,
  isRecallQuestion,
  readMemoryOrder,
  readRetainedQuestion,
  readTelling,
  retainedAbout,
  retainedAnswer,
  retainedLike,
  retainedOn,
  retainedRecord,
  retainedReply,
  retainedView,
  saysForgotten,
  talksOf,
  turnsOf,
  RECAP_SECTIONS,
  holdsSecret,
  type ChatDevice,
  type ChatMessage,
  type Conversation,
  type ConversationStore,
  type LearningRecord,
  type RetainedAction,
  type RetainedFact,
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
    /** L'armoire des discussions (carte 04l) : les échanges oubliés en sortent. Absent : il n'y en a pas. */
    forgetTalk?(gone: (exchange: string, conversationId: string) => boolean): Promise<boolean>;
    /** Les « souviens-toi que… » qui en parlent. Rend leurs textes. */
    forgetTold?(gone: (text: string) => boolean): Promise<string[]>;
  };
  /** Réglage `orchestra.retenir`, avec le chef d'orchestre. */
  on: () => boolean;
  /** Les discussions rangées servent-elles (chef d'orchestre actif) ? Absent : comme `on`. Alors « oublie » les nettoie, même si retenir est coupé. */
  recalls?: () => boolean;
  /** Le petit signe : quelque chose vient d'être retenu. */
  onRetained?: (records: LearningRecord[], conversationId: string) => void;
}

/** Le temps d'une suite : plusieurs échanges sont relus d'un coup, pas un par un. */
const QUIET_MS = 20_000;
/** « Oublie ce que je t'ai dit sur… » : au-delà, il annonce le nombre avant d'oublier. */
const ASK_ABOVE = 3;
/** Des numéros, ou « aucun ». */
const REPLY_TOKENS = 24;
/** Le petit signe reste offert ce temps-là sur la page du téléphone. */
const SIGN_MS = 2 * 60_000;

/**
 * Jarvis retient tout seul (outils manquants, lots 5b et 5b bis). Une forme courante (« mon chien s'appelle
 * Rex ») est lue par règles et écrite tout de suite (`learn`) ; pour le reste, après les échanges et en
 * arrière-plan, le cerveau dit seulement quelles phrases sont durables, par leurs numéros
 * (`learning/autoMemory.ts`). « Qu'est-ce que tu as retenu ? », « oublie ça », « non, c'est faux, mon
 * dentiste c'est… » et « comment s'appelle ma fille ? » se lisent par règles.
 */
export class SelfMemory extends IdleWork<SelfMemoryDeps> {
  private signed: { id: string; at: number }[] = [];

  constructor(deps: SelfMemoryDeps) {
    super(deps, QUIET_MS);
  }

  /**
   * Ce que l'utilisateur vient de dire de lui, sous une forme courante : écrit avant la réponse, sans modèle.
   * `true` : c'est vraiment dans le carnet. Dit à une enceinte, ça attend sa confirmation : `false`.
   */
  async learn(text: string, conversationId: string, from?: ChatDevice): Promise<boolean> {
    if (!this.deps.on()) return false;
    const { facts } = readTelling(text);
    if (!facts.length) return false;
    const said = { id: '', text: text.trim(), at: this.now(), ...(from ? { from } : {}) };
    const kept = await this.write(facts.map((fact) => ({ ...fact, from: said })), conversationId, said.at);
    return kept.length > 0 && kept.every((item) => item.status === 'validated');
  }

  /** Les fiches qui le disent maintenant, écrites ou déjà là. */
  private async write(facts: readonly RetainedFact[], conversationId: string, now: number): Promise<LearningRecord[]> {
    const results = await this.deps.knowledge.retain(facts.map((fact) => retainedRecord(fact, { id: randomId(), now, conversationId })));
    const fresh = results.flatMap(({ action, kept }) => (kept && (action === 'stored' || action === 'replaced') ? [kept] : []));
    if (fresh.length) {
      this.signed = fresh.filter((item) => !item.retained?.toConfirm).map((item) => ({ id: item.id, at: this.now() }));
      this.deps.onRetained?.(fresh, conversationId);
    }
    if (results.some(({ action }) => action === 'full')) this.deps.log?.('[jarvis] retenir tout seul : le carnet est plein, plus rien n’est ajouté.');
    return results.flatMap(({ kept }) => (kept ? [kept] : []));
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
      const chosen = readChosen(reply, work);
      if (!chosen) this.deps.log?.('[jarvis] retenir tout seul : réponse illisible, rien n’est retenu.');
      if (chosen?.length) {
        // « Oublie ça », ou la discussion supprimée, pendant la question : rien n'est écrit.
        const still = await this.deps.store.get(id);
        if (signal.aborted) return true;
        if (!this.deps.on() || !still?.messages.some((message) => message.id === work.upTo) || (still.remembered?.at ?? 0) >= now) return false;
        await this.write(chosen, id, now);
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
    const question = order ? null : readRetainedQuestion(text);
    if (!order && !question) return null;
    const records = await this.deps.knowledge.listLearning();
    if (!order) return this.deps.on() ? retainedAnswer(records, question!) : null;
    const now = this.now();
    if (order.kind === 'list') return this.deps.on() || records.some((item) => item.retained) ? retainedReply(records, order.since, now, aloud) : null;
    if (order.kind === 'forget') {
      if (!this.recalls()) return null;
      // « Oublie ça », c'est d'abord ce qui vient d'être dit, retenu en fiche ou non.
      await this.forgetSaid([], conversationId);
      const items = lastRetained(records, conversationId, now);
      // Pas encore relu : « oublie ça » veut dire que ça ne le sera pas.
      await this.mark(conversationId, undefined, now);
      return forgottenReply(await this.erase(items));
    }
    const about = order.kind === 'correct' ? retainedLike(records, order) : order.talks ? retainedOn(records, order.about, order.all) : retainedAbout(records, order.about);
    const talks = order.kind === 'forgetAbout' && order.talks === true && this.recalls();
    if (talks && (about.length < 2 || order.all)) return this.forgetAbout(about, order.about, order.all === true);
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

  private recalls(): boolean {
    return (this.deps.recalls ?? this.deps.on)();
  }

  /** « Oublie ce que je t'ai dit sur la terrasse » : les fiches, les « souviens-toi que… » et les échanges qui en parlent. Il dit ce qui est parti, ou qu'il n'y avait rien. */
  private async forgetAbout(items: readonly LearningRecord[], about: string, all: boolean): Promise<string> {
    if (!all) {
      // Un mot courant (« la musique ») peut viser beaucoup d'échanges : il le dit d'abord, et « tout » vaut accord.
      const found = await this.countTalks((text) => talksOf(text, about));
      if (found > ASK_ABOVE) return `J’ai ${found} échanges qui en parlent. Pour que je les oublie tous, dis : « oublie tout ce que je t’ai dit sur ${about} ».`;
    }
    const gone = await this.erase(items);
    const told = (await this.deps.knowledge.forgetTold?.((text) => talksOf(text, about))) ?? [];
    const talks = await this.forgetWhere((text) => talksOf(text, about));
    const kept = [...gone.map((item) => item.content), ...told].map((text) => `« ${text} »`);
    if (!kept.length && !talks) return `Je n’ai rien retrouvé sur « ${about} » : je n’ai rien effacé.`;
    const said = talks === 0 ? '' : talks === 1 ? 'un échange qui en parlait' : `${talks} échanges qui en parlaient`;
    if (!kept.length) return `C’est oublié : ${said}. ${talks === 1 ? 'Il reste lisible' : 'Ils restent lisibles'} dans l’historique, mais je ne m’en servirai plus.`;
    return `C’est oublié : ${kept.join(', ')}${said ? `, et ${said}` : ''}.`;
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

  /** Une fiche effacée depuis les réglages : ce qui a été dit d'elle part aussi. */
  async remove(id: string): Promise<LearningRecord[]> {
    const item = (await this.deps.knowledge.listLearning()).find((record) => record.id === id && record.retained);
    if (!item) return this.deps.knowledge.deleteLearning(id);
    await this.erase([item]);
    return this.deps.knowledge.listLearning();
  }

  /**
   * Carte 04l — ce qui est oublié ne revient jamais : les échanges qui le disent, dans toutes les discussions, sont marqués
   * dans leur fichier (plus rien ne les relit), leurs lignes quittent le résumé, puis ils sortent de l'armoire. `lastOf` : le
   * dernier échange de cette discussion.
   */
  private async forgetSaid(items: readonly LearningRecord[], lastOf?: string): Promise<void> {
    const facts = items.flatMap(({ retained }) => (retained ? [retained] : []));
    if (facts.length) await this.forgetWhere((text, id) => facts.some((fact) => saysForgotten(text, fact, fact.conversationId === id)), lastOf);
    else if (lastOf !== undefined) await this.forgetWhere(null, lastOf);
  }

  /** Combien d'échanges encore relus en parlent. */
  private async countTalks(says: (text: string) => boolean): Promise<number> {
    let count = 0;
    for (const { id } of await this.deps.store.list()) {
      const stored = await this.deps.store.get(id);
      count += stored ? turnsOf(stored.messages).filter((turn) => stillTold(turn) && says(spokenIn(turn))).length : 0;
    }
    return count;
  }

  /** `about` : ce qui vise un échange ou une ligne de résumé ; `null` : seulement le dernier échange de `lastOf`. Rend le nombre d'échanges oubliés. */
  private async forgetWhere(about: ((text: string, conversationId: string) => boolean) | null, lastOf?: string): Promise<number> {
    const says = (text: string, id: string): boolean => about?.(text, id) === true;
    let count = 0;
    const gone = new Map<string, string[]>();
    const change = (stored: Conversation | null): Conversation | null => {
      if (!stored) return null;
      const turns = turnsOf(stored.messages);
      const last = stored.id === lastOf ? turns.findLast((turn) => !turn[0]!.pending) : undefined;
      const marked = turns.filter((turn) => turn === last || says(spokenIn(turn), stored.id));
      const fresh = marked.filter(stillTold).length;
      if (marked.length) gone.set(stored.id, marked.map(spokenIn));
      const ids = new Set(marked.flat().filter((message) => !message.forgotten).map((message) => message.id));
      const recap = stored.recap && { ...stored.recap, ...Object.fromEntries(RECAP_SECTIONS.map(({ key }) => [key, stored.recap![key].filter((line) => !says(line, stored.id))])) };
      const shorter = recap !== undefined && RECAP_SECTIONS.some(({ key }) => recap[key].length < stored.recap![key].length);
      if (!ids.size && !shorter) return null;
      count += Math.max(fresh, shorter ? 1 : 0);
      return { ...stored, ...(recap ? { recap } : {}), messages: stored.messages.map((message) => (ids.has(message.id) ? { ...message, forgotten: true as const } : message)) };
    };
    const talks = about ? (await this.deps.store.list()).map(({ id }) => id) : [lastOf!];
    for (const id of new Set([...talks, ...(lastOf === undefined ? [] : [lastOf])])) await this.deps.store.update(id, change);
    const left = await this.deps.knowledge.forgetTalk?.((exchange, id) => {
      // Ligne par ligne : l'armoire n'a pas l'annonce « Je passe la main à Qwen 4… », la discussion si.
      const lines = exchange.split('\n').map((line) => line.replace(/^(?:user|assistant): /u, '').trim());
      return says(exchange, id) || (gone.get(id) ?? []).some((turn) => lines.every((line) => turn.includes(line)));
    });
    return count || (left ? 1 : 0);
  }

  /** Efface, puis relit : « c'est oublié » n'est dit que de ce qui n'est plus là. */
  private async erase(items: readonly LearningRecord[]): Promise<LearningRecord[]> {
    await this.forgetSaid(items);
    for (const item of items) await this.deps.knowledge.deleteLearning(item.id);
    const left = new Set((await this.deps.knowledge.listLearning()).map((item) => item.id));
    if (items.some((item) => left.has(item.id))) throw new Error('la fiche est encore dans le fichier');
    return [...items];
  }
}

/** « On avait dit quoi pour la terrasse ? » : oublié aussi, mais ce n'est pas un échange qui en disait quelque chose. */
const asksToRecall = (said: ChatMessage): boolean => said.role === 'user' && isRecallQuestion(said.content, new Date(said.createdAt));
const stillTold = (turn: readonly ChatMessage[]): boolean => turn.some((message) => !message.forgotten) && !asksToRecall(turn[0]!);

/** Un échange, écrit comme dans l'armoire. */
const spokenIn = (turn: readonly ChatMessage[]): string =>
  turn.filter((message) => message.role !== 'tool' && message.content.trim()).map((message) => `${message.role}: ${message.content}`).join('\n').replace(/\r/gu, '');
