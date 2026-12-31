import { createHash } from 'node:crypto';
import { mkdir, open, readFile, readdir, rm, stat, writeFile, rename } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import {
  admitSkill,
  applyImport,
  applyIncoming,
  applyRetained,
  confirmRetained,
  correctRetained,
  markStale,
  relevantRecords,
  retrieveExperiences,
  retrieveMethods,
  correctMethod,
  noteSkillUse,
  restoreSkillVersion,
  reviseSkill,
  selectPromptRecords,
  settleSkill,
  buildFinetuneDataset,
  datasetSourceFromRecord,
  skillTrainRows,
  randomId,
  resolveLocalOllamaBase,
  type ImportResult,
  type KnowledgeStats,
  type RecallAsked,
  toldByUser,
  addsNothing,
  canAnswer,
  saysSomething,
  type RecalledQuote,
  type LearningRecord,
  type Preview,
  type RetainResult,
  type Settings,
  type SkillTrainRow,
  type ToldMemory,
  writtenByClaude,
} from '@jarvis/core';

export interface KnowledgeChunk {
  id: string;
  source: string;
  title: string;
  text: string;
  kind: 'file' | 'conversation' | 'memory';
  updatedAt: number;
  embedding?: number[];
  /** Fiche d’apprentissage continu, dans le même index. Absente pour un document. */
  learning?: LearningRecord;
}

interface KnowledgeIndex {
  version: 1;
  chunks: KnowledgeChunk[];
}

export interface KnowledgeStoreOptions {
  getUserDataPath: () => string;
  fetchImpl?: typeof fetch;
}

const FILE = 'knowledge-index.json';
const EMBED_MODEL = 'nomic-embed-text';
const MAX_FILE_BYTES = 2_000_000;
const CHUNK_CHARS = 2200;
const OVERLAP = 250;
const MAX_FILES = 200;
const MAX_WALK_DEPTH = 8;
const MAX_CHUNKS = 4_000;
/** Un passage de discussion : des échanges entiers, jusqu'à cette taille. Un échange plus long est coupé. */
const EXCHANGE_CHARS = 1_200;
/** Le titre d'un passage daté. Ceux d'avant la carte 04l portaient la date de leur dernier rangement : jour inconnu. */
const DATED = 'Discussion du ';

/** Un échange d'une discussion, avec sa date et l'appareil : ce que l'armoire garde (carte 04l). */
export interface ExchangeToKeep {
  /** « user: … » puis « assistant: … ». */
  text: string;
  at: number;
  /** « le téléphone », « l'enceinte »… Absent : le PC. */
  from?: string;
}
const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.json',
  '.csv',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.yaml',
  '.yml',
  '.xml',
  '.log',
  '.ini',
  '.toml',
  '.sql',
  '.pdf',
]);

export type MemorySection = 'profile' | 'preferences' | 'projects' | 'conversations';

export const MEMORY_SECTIONS: MemorySection[] = [
  'profile',
  'preferences',
  'projects',
  'conversations',
];

/**
 * Dossiers système refusés à l'indexation.
 *
 * - Noms Windows (`Windows`, `Program Files`, `System32`, `ProgramData`…) : refusés **où qu'ils
 *   soient** dans le chemin (contrôle par segment, revue 5.0.64 point 6), ce qui couvre les vues
 *   WSL (`/mnt/c/Windows`) et UNC (`\\serveur\c$\Windows`, `\\?\C:\Windows`).
 * - Noms POSIX (`etc`, `usr`, `bin`, `dev`, `root`…) : refusés **à la racine d'un système de
 *   fichiers** seulement — `/etc`, et la racine d'une distribution WSL (`\\wsl$\Ubuntu\etc`,
 *   `\\wsl.localhost\Ubuntu\usr`). Pas ailleurs : `dev`, `bin`, `lib` sont des noms courants de
 *   dossiers d'utilisateur (`C:\dev\Jarvis`, le chemin proposé par Jarvis lui-même ; audit 5.0.64,
 *   point 16).
 */
const BLOCKED_WINDOWS_NAMES = new Set([
  'windows',
  'program files',
  'program files (x86)',
  'programdata',
  'system32',
  'syswow64',
  '$recycle.bin',
  'system volume information',
]);
/** Hôtes UNC qui donnent la racine d'une distribution WSL. */
const WSL_HOSTS = new Set(['wsl$', 'wsl.localhost']);
const BLOCKED_POSIX_ROOTS = new Set([
  'etc',
  'usr',
  'bin',
  'sbin',
  'lib',
  'lib64',
  'sys',
  'proc',
  'dev',
  'root',
  'boot',
]);

export class KnowledgeStore {
  private index: KnowledgeIndex | null = null;
  private indexMtime = -1;

  constructor(private readonly options: KnowledgeStoreOptions) {}

  private get fetch(): typeof fetch {
    return this.options.fetchImpl ?? globalThis.fetch;
  }

  private indexPath(): string {
    return join(this.options.getUserDataPath(), FILE);
  }

  async load(): Promise<KnowledgeIndex> {
    const info = await stat(this.indexPath()).catch(() => null);
    const mtime = info?.mtimeMs ?? -1;
    if (this.index && this.indexMtime === mtime) return this.index;
    this.index = await this.readDisk();
    this.indexMtime = mtime;
    return this.index;
  }

  async search(
    query: string,
    settings: Settings,
    limit = 6,
    kind?: KnowledgeChunk['kind'],
  ): Promise<KnowledgeChunk[]> {
    const index = await this.load();
    const q = query.trim();
    if (!q) return [];

    const embedding = await this.embed(q, settings).catch(() => null);
    const terms = tokenize(q);
    const pool = (kind ? index.chunks.filter((chunk) => chunk.kind === kind) : index.chunks).filter(servable).flatMap(onlyTold);
    const scored = pool.map((chunk) => {
      const lexical = lexicalScore(terms, `${chunk.title} ${chunk.text}`);
      const semantic = embedding && chunk.embedding ? cosine(embedding, chunk.embedding) : 0;
      // Sans vecteur (vieux passage, modèle arrêté ce jour-là), seuls ses mots parlent pour lui.
      const score = embedding ? (chunk.embedding ? semantic * 0.78 + lexical * 0.22 : lexical * 0.9) : lexical;
      return { chunk, score };
    });

    return scored
      .filter((item) => item.score > (embedding ? 0.18 : 0))
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(1, Math.min(limit, 8)))
      .map((item) => item.chunk);
  }

  /** Ce qui a été effacé pendant qu'un rangement attendait ses vecteurs : il ne doit pas le remettre. */
  private readonly forgotten = new Map<string, number>();
  private forgottenAll = 0;
  private lastTurn = 0;
  private readonly storedTurn = new Map<string, number>();
  private era(source: string): number {
    return this.forgottenAll + (this.forgotten.get(source) ?? 0);
  }

  /**
   * Carte 04l — le bon tiroir : les phrases de l'utilisateur qui parlent du sujet, au moment dit, la plus récente d'abord. Un mot
   * rare compte plus qu'un mot courant. Sans sujet (« de quoi on a parlé hier ? ») : celles du moment. `here` : ce qu'il vient de
   * dire dans cette discussion, peut-être pas encore rangé.
   */
  async recallTalk(question: string, asked: RecallAsked, settings: Settings, here: readonly RecalledQuote[] = [], limit = 3): Promise<RecalledQuote[]> {
    const { moment } = asked;
    const seen = new Set<string>();
    const pool = [
      ...here.filter((one) => saysSomething(one.text)).map((one) => ({ ...one, embedding: undefined as number[] | undefined })),
      ...(await this.load()).chunks
        .filter((item) => item.kind === 'conversation' && !item.learning)
        .flatMap((item) => toldByUser(item.text).map((text) => ({ text, at: item.title.startsWith(DATED) ? item.updatedAt : null, embedding: item.embedding }))),
    ].filter(({ text, at }) => {
      const key = tokenize(text).join(' ');
      if (seen.has(key) || addsNothing(text, question) || !canAnswer(text, asked) || (moment && (at === null || at < moment.from || at >= moment.to))) return false;
      seen.add(key);
      return true;
    });
    const recent = (quotes: typeof pool): RecalledQuote[] => [...quotes].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).map(({ text, at }) => ({ text, at }));
    if (!asked.subjects.length) {
      const dated = pool.filter((one) => one.at !== null).sort((a, b) => a.at! - b.at!);
      if (asked.latest || dated.length <= limit) return recent(dated.slice(-limit));
      // Une journée peut être longue : des phrases réparties sur tout le moment, pas seulement sa fin.
      return recent(Array.from({ length: limit }, (_, i) => dated[Math.round((i * (dated.length - 1)) / (limit - 1))]!));
    }
    const subjects = [...new Set(asked.subjects.map(shortWord))];
    const words = pool.map((one) => new Set(tokenize(one.text).map(shortWord)));
    const weight = new Map(subjects.map((word) => [word, Math.log(1 + pool.length / (1 + words.filter((set) => set.has(word)).length))]));
    const total = [...weight.values()].reduce((sum, value) => sum + value, 0) || 1;
    const vector = await this.embed(question, settings).catch(() => null);
    const scored = pool.map((one, i) => {
      const lexical = subjects.reduce((sum, word) => sum + (words[i]!.has(word) ? weight.get(word)! : 0), 0) / total;
      const semantic = vector && one.embedding ? cosine(vector, one.embedding) : 0;
      const hinted = asked.hints?.some((word) => words[i]!.has(shortWord(word))) ? 0.5 : 0;
      return { one, lexical, score: lexical + semantic * 0.4 + hinted };
    });
    const found = scored.filter((item) => item.lexical >= ENOUGH_WORDS[asked.kind]).sort((a, b) => b.score - a.score || (b.one.at ?? 0) - (a.one.at ?? 0));
    const best = found[0]?.score ?? 0;
    return recent(found.filter((item) => item.score >= best * 0.75).slice(0, limit).map((item) => item.one));
  }

  /**
   * Ce que la mémoire en a noté (« souviens-toi que… », les fiches), à citer. `imported` : seule une ligne du fichier donné par
   * l'utilisateur en parle ; elle garde son chemin et ses protections (carte 09i).
   */
  async memoryFacts(asked: RecallAsked, limit = 3): Promise<{ facts: string[]; imported: boolean }> {
    const subjects = [...new Set(asked.subjects.map(shortWord))];
    const found = (await this.load()).chunks
      .filter((item) => item.kind === 'memory' && servable(item) && item.title !== 'Vidéo en mémoire' && canAnswer(item.text, asked) && (!item.learning || item.learning.retained))
      .map((item) => {
        const words = new Set(tokenize(item.text).map(shortWord));
        return { item, score: subjects.filter((word) => words.has(word)).length };
      })
      .filter(({ score }) => score >= Math.max(1, subjects.length * 0.6))
      .sort((a, b) => b.score - a.score || b.item.updatedAt - a.item.updatedAt);
    const own = found.filter(({ item }) => !item.learning?.retained?.author);
    return { facts: own.filter(({ score }) => score === own[0]!.score).slice(0, limit).map(({ item }) => item.text), imported: found.length > own.length };
  }

  /** Au démarrage : les passages de discussions supprimées avant que l'armoire sache les oublier. */
  async pruneConversations(existing: readonly string[]): Promise<void> {
    const kept = new Set(existing.map((id) => `conversation:${id}`));
    const orphan = (item: KnowledgeChunk): boolean => item.kind === 'conversation' && item.source.startsWith('conversation:') && !kept.has(item.source);
    if (!(await this.load()).chunks.some(orphan)) return;
    await this.mutate((index) => {
      index.chunks = index.chunks.filter((item) => !orphan(item));
    });
  }

  /** Les oublis faits depuis le démarrage : un rangement commencé avant ne remet pas ce qu'ils ont ôté. */
  private readonly forgets: { turn: number; gone: (exchange: string, conversationId: string) => boolean }[] = [];

  /** « Oublie ça » : les échanges visés sortent des passages de discussion ; les autres échanges du passage restent. */
  async forgetTalk(gone: (exchange: string, conversationId: string) => boolean): Promise<boolean> {
    this.forgets.push({ turn: this.lastTurn, gone });
    const strip = (item: KnowledgeChunk): KnowledgeChunk[] => (item.kind === 'conversation' && !item.learning ? withoutExchanges(item, gone) : [item]);
    // Rien à ôter (« oublie ça » dit pour « laisse tomber ») : le fichier n'est pas réécrit.
    if ((await this.load()).chunks.every((item) => strip(item)[0] === item)) return false;
    await this.mutate((index) => {
      index.chunks = index.chunks.flatMap(strip);
    });
    return true;
  }

  /** Les « souviens-toi que… » visés par un oubli : dans l'index et dans `memory/*.json`. Rend leurs textes. */
  async forgetTold(gone: (text: string) => boolean): Promise<string[]> {
    if (!toldOf(await this.load()).some((item) => gone(item.text))) return [];
    let texts: string[] = [];
    await this.mutate((index) => {
      const out = toldOf(index).filter((item) => gone(item.text));
      const ids = new Set(out.map((item) => item.id));
      texts = out.map((item) => item.text);
      index.chunks = index.chunks.filter((item) => !ids.has(item.id));
    });
    if (texts.length) await this.forgetMemoryTexts(texts);
    return texts;
  }

  /** Discussion supprimée (ou toutes) : l'armoire l'oublie aussi. */
  async forgetConversation(id?: string): Promise<void> {
    if (id === undefined) this.forgottenAll += 1;
    else this.forgotten.set(`conversation:${id}`, (this.forgotten.get(`conversation:${id}`) ?? 0) + 1);
    await this.mutate((index) => {
      index.chunks = index.chunks.filter((item) => item.kind !== 'conversation' || (id !== undefined && item.source !== `conversation:${id}`));
    });
  }

  async searchDocuments(query: string, settings: Settings, limit = 6): Promise<KnowledgeChunk[]> {
    return this.search(query, settings, limit, 'file');
  }

  async readDocument(source: string): Promise<string> {
    const index = await this.load();
    const needle = source.trim();
    if (!needle) return '';
    const chunks = index.chunks.filter(
      (chunk) => chunk.kind === 'file' && (chunk.source === needle || chunk.title === needle),
    );
    return chunks
      .map((chunk) => chunk.text)
      .join('\n\n')
      .slice(0, 8_000);
  }

  async remember(
    text: string,
    settings: Settings,
    title = 'Mémoire Jarvis',
    section: MemorySection = 'projects',
  ): Promise<KnowledgeChunk> {
    const normalized = text.trim();
    if (!normalized) throw new Error('La mémoire à enregistrer est vide.');
    const chunk: KnowledgeChunk = {
      id: hash(`memory:${title}:${normalized}`),
      source: 'jarvis-memory',
      title,
      text: normalized.slice(0, 8_000),
      kind: 'memory',
      updatedAt: Date.now(),
    };
    chunk.embedding = (await this.embed(chunk.text, settings).catch(() => null)) ?? undefined;
    await this.mutate((index) => {
      index.chunks = [chunk, ...index.chunks.filter((item) => item.id !== chunk.id)];
      capIndex(index);
    });
    await this.appendMemorySection(section, { title, text: chunk.text, updatedAt: chunk.updatedAt });
    // § 8 (24 décembre 2026) : « mémorisé » n'est dit que si le fichier relu porte bien le souvenir.
    if (!(await this.readDisk(true)).chunks.some((item) => item.id === chunk.id)) {
      throw new Error("La mémoire n'a pas été enregistrée : je ne la retrouve pas dans le fichier.");
    }
    return chunk;
  }

  async indexFolder(
    folder: string,
    settings: Settings,
  ): Promise<{ files: number; chunks: number }> {
    const root = await assertIndexableFolder(folder);
    const files = await collectFiles(root);
    const produced: KnowledgeChunk[] = [];
    for (const file of files) produced.push(...(await this.indexFile(file, settings)));
    await this.mutate((index) => {
      const sources = new Set(files);
      index.chunks = index.chunks.filter((item) => !sources.has(item.source));
      index.chunks.push(...produced);
      capIndex(index);
    });
    await this.writeDocumentManifest(files);
    return { files: files.length, chunks: produced.length };
  }

  /**
   * Carte 04l — la discussion entière est rangée, du premier au dernier échange (avant : ses quarante mille derniers
   * caractères). Les passages partent du début : ils ne bougent plus une fois pleins, et un passage déjà rangé garde
   * son vecteur. Un tour de plus n'en calcule donc qu'un ou deux ; avant, tous glissaient et étaient recalculés.
   */
  async indexConversation(source: string, text: string, settings: Settings, exchanges: readonly ExchangeToKeep[] = []): Promise<number> {
    const parts = exchanges.length ? groupExchanges(exchanges) : splitText(text).map((part): { text: string; at?: number; title?: string } => ({ text: part }));
    if (!parts.length) return 0;
    const era = this.era(source);
    const turn = (this.lastTurn += 1);
    const all = (await this.load()).chunks;
    // Par le texte : un échange retiré au début ne fait pas tout recalculer.
    const known = new Map(all.filter((item) => item.source === source).map((item) => [item.text, item]));
    /** Les passages rangés modèle arrêté reçoivent leur vecteur aux tours suivants, quelques-uns à la fois. */
    let late = all.filter((item) => item.embedding).length < MAX_CHUNKS ? 5 : 0;
    const built: KnowledgeChunk[] = [];
    /** Modèle absent (jeu en cours, Ollama arrêté) : une seule tentative, pas une par passage. */
    let reachable = true;
    for (const [i, part] of parts.entries()) {
      const chunk: KnowledgeChunk = {
        id: hash(`${source}:${i}:${part.text}`),
        source,
        title: part.title ?? 'Conversation Jarvis',
        text: part.text,
        kind: 'conversation',
        updatedAt: part.at ?? Date.now(),
      };
      const before = known.get(chunk.text);
      if (before && (before.embedding || !reachable || late <= 0)) {
        // Le même objet de date : un passage rangé ne rajeunit pas à chaque tour.
        chunk.embedding = before.embedding;
        if (part.at === undefined) chunk.updatedAt = before.updatedAt;
      } else if (reachable) {
        if (before) late -= 1;
        chunk.embedding = (await this.embed(part.text, settings).catch(() => null)) ?? undefined;
        reachable = chunk.embedding !== undefined;
      }
      built.push(chunk);
    }
    await this.mutate((index) => {
      // Supprimée pendant l'attente : elle ne revient pas.
      if (this.era(source) !== era) return;
      // Deux tours rapprochés : le plus ancien, fini après, n'écrase pas le plus récent.
      if ((this.storedTurn.get(source) ?? 0) > turn) return;
      this.storedTurn.set(source, turn);
      // Modèle indisponible (jeu en cours, Ollama arrêté) : le vecteur déjà calculé pour ce passage est gardé.
      const before = new Map(index.chunks.filter((item) => item.source === source && item.embedding).map((item) => [item.text, item.embedding]));
      for (const chunk of built) chunk.embedding ??= before.get(chunk.text);
      const kept = this.forgets.filter((one) => one.turn >= turn).reduce((chunks, { gone }) => chunks.flatMap((item) => withoutExchanges(item, gone)), built);
      index.chunks = [...index.chunks.filter((item) => item.source !== source), ...kept];
      capIndex(index);
    });
    return built.length;
  }

  /** Après une partie : les passages gardés sans vecteur le reçoivent, les plus récents d'abord. S'arrête au premier échec. */
  async fillEmbeddings(settings: Settings, max = 200): Promise<number> {
    const chunks = (await this.load()).chunks;
    // Au-delà du plafond, les vieux passages de discussion vivent sans vecteur : ne pas les recalculer pour les perdre encore.
    const room = MAX_CHUNKS - chunks.filter((item) => item.embedding).length;
    const missing = chunks.filter((item) => !item.embedding && !item.learning).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, Math.max(0, Math.min(max, room)));
    const found = new Map<string, number[]>();
    for (const chunk of missing) {
      const vector = await this.embed(chunk.text, settings).catch(() => null);
      if (!vector) break;
      found.set(chunk.id, vector);
    }
    if (found.size) {
      await this.mutate((index) => {
        for (const chunk of index.chunks) chunk.embedding ??= found.get(chunk.id);
      });
    }
    return found.size;
  }

  async listLearning(): Promise<LearningRecord[]> {
    const records = learningOf(await this.load());
    const fresh = markStale(records, Date.now());
    const changed = fresh.some((item, i) => item.status !== records[i]?.status);
    if (!changed) return records;
    let stored = fresh;
    await this.mutate((index) => {
      stored = markStale(learningOf(index), Date.now());
      replaceLearning(index, stored);
    });
    return stored;
  }

  async applyLearning(incoming: LearningRecord | null): Promise<LearningRecord[]> {
    let records: LearningRecord[] = [];
    await this.mutate((index) => {
      const current = markStale(learningOf(index), Date.now());
      records =
        incoming?.type === 'procedure' && incoming.skill
          ? admitSkill(current, incoming).records
          : applyIncoming(current, incoming).records;
      replaceLearning(index, records);
    });
    return records;
  }

  /** Ce que Jarvis vient de retenir tout seul (`autoMemory.ts`) : contrôlé et rangé sous un seul verrou. */
  async retain(incoming: readonly LearningRecord[]): Promise<RetainResult[]> {
    const results: RetainResult[] = [];
    if (!incoming.length) return results;
    await this.mutate((index) => {
      results.length = 0;
      const said = index.chunks.filter((chunk) => chunk.kind === 'memory' && !chunk.learning).map((chunk) => chunk.text);
      let records = learningOf(index);
      for (const record of incoming) {
        const result = applyRetained(records, record, said);
        records = result.records;
        results.push(result);
      }
      replaceLearning(index, records);
    });
    return results;
  }

  /** Les « souviens-toi que… » de l'utilisateur, hors des fiches. */
  async toldMemories(): Promise<ToldMemory[]> {
    return toldOf(await this.load());
  }

  /** Les lignes validées d'un fichier de souvenirs (`importFacts.ts`), contrôlées et rangées sous un seul verrou. */
  async importSouvenirs(preview: Preview, picked: ReadonlySet<string>): Promise<ImportResult> {
    let result: ImportResult | null = null;
    let dropped: string[] = [];
    await this.mutate((index) => {
      const told = toldOf(index);
      result = applyImport(learningOf(index), preview, picked, { now: Date.now(), newId: () => randomId(), told });
      const gone = new Set(result.dropped);
      dropped = told.filter((item) => gone.has(item.id)).map((item) => item.text);
      index.chunks = index.chunks.filter((chunk) => !gone.has(chunk.id));
      replaceLearning(index, result.records);
    });
    if (dropped.length) await this.forgetMemoryTexts(dropped);
    return result!;
  }

  /** `remember_jarvis` recopie ses textes dans `memory/*.json` : un souvenir remplacé en sort aussi. */
  private async forgetMemoryTexts(texts: readonly string[]): Promise<void> {
    for (const section of MEMORY_SECTIONS) {
      const path = join(this.memoryRoot(), `${section}.json`);
      const current = await readJsonArray(path);
      const left = current.filter((item) => !texts.includes((item as { text?: string } | null)?.text ?? ''));
      if (left.length < current.length) await writeFile(path, JSON.stringify(left), { encoding: 'utf8', mode: 0o600 });
    }
  }

  async promptLearning(query: string, limit = 4): Promise<LearningRecord[]> {
    const hits = selectPromptRecords(await this.listLearning(), query, limit);
    if (!hits.length) return hits;
    try {
      let fresh = hits;
      await this.mutate((index) => {
        const records = markStale(learningOf(index), Date.now());
        fresh = selectPromptRecords(records, query, limit);
        const byId = new Map(fresh.map((item) => [item.id, item]));
        replaceLearning(
          index,
          records.map((item) => byId.get(item.id) ?? item),
        );
      });
      return fresh;
    } catch {
      return hits;
    }
  }

  async ruleLearning(query: string, limit = 4): Promise<LearningRecord[]> {
    const hits = await this.promptLearning(query, limit);
    return hits.filter((item) => !item.retained && (item.type === 'preference' || item.type === 'correction'));
  }

  async applicableLearning(query: string, limit = 4): Promise<LearningRecord[]> {
    const records = await this.listLearning();
    const found = retrieveExperiences(records, { query, version: process.version, limit });
    const methods = retrieveMethods(records, { query, version: process.version, limit });
    return [...found.applicable, ...methods.applicable];
  }

  async settleMethod(
    id: string,
    outcome: { ok: boolean; uncertain?: boolean; context: string; cause?: string; now: number },
  ): Promise<void> {
    await this.mutate((index) => {
      const records = learningOf(index);
      const found = records.find((item) => item.id === id);
      if (!found) return;
      const next =
        !outcome.ok && !outcome.uncertain && found.skill && found.status === 'validated'
          ? noteSkillUse(found, {
              ok: false,
              context: outcome.context,
              now: outcome.now,
              ...(outcome.cause ? { cause: outcome.cause } : {}),
            }).record
          : settleSkill(found, {
              ok: outcome.ok,
              now: outcome.now,
              context: outcome.context,
              ...(outcome.uncertain ? { uncertain: true } : {}),
              ...(outcome.cause ? { cause: outcome.cause } : {}),
            });
      replaceLearning(
        index,
        records.map((item) => (item.id === id ? next : item)),
      );
    });
  }

  async correctLearning(id: string, content: string): Promise<LearningRecord[]> {
    let records: LearningRecord[] = [];
    await this.mutate((index) => {
      const current = learningOf(index);
      const found = current.find((item) => item.id === id);
      if (found?.skill && found.status === 'validated') {
        const { created } = reviseSkill(found, content, Date.now(), randomId());
        records = created ? [created, ...current] : current;
      } else if (found?.retained) {
        records = correctRetained(current, id, content, Date.now());
      } else if (found?.skill) {
        records = current.map((item) => (item.id === id ? reviseSkill(item, content, Date.now(), randomId()).kept : item));
      } else {
        records = current.map((item) => (item.id === id ? correctMethod(item, content, Date.now()) : item));
      }
      replaceLearning(index, records);
    });
    return records;
  }

  async restoreLearning(id: string): Promise<LearningRecord[]> {
    let records: LearningRecord[] = [];
    await this.mutate((index) => {
      const current = learningOf(index);
      records = current.map((item) => {
        if (item.id !== id || !item.skill?.history.length) return item;
        const revision = item.skill.history.at(-1)?.revision;
        return revision === undefined ? item : restoreSkillVersion(item, revision);
      });
      replaceLearning(index, records);
    });
    return records;
  }

  async exportSkillRows(): Promise<SkillTrainRow[]> {
    return skillTrainRows(await this.listLearning());
  }

  /** Jeu régénéré depuis l’index déjà là. Les missions et les bancs se relisent à part. */
  async exportFinetuneDataset(): Promise<ReturnType<typeof buildFinetuneDataset>> {
    const records = await this.listLearning();
    return buildFinetuneDataset(records.filter((record) => !writtenByClaude(record)).map(datasetSourceFromRecord));
  }

  async relevantLearning(query: string, limit = 4): Promise<LearningRecord[]> {
    const hits = relevantRecords(await this.listLearning(), query, limit);
    if (!hits.length) return hits;
    try {
      let fresh = hits;
      await this.mutate((index) => {
        const records = markStale(learningOf(index), Date.now());
        fresh = relevantRecords(records, query, limit);
        const byId = new Map(fresh.map((item) => [item.id, item]));
        replaceLearning(
          index,
          records.map((item) => byId.get(item.id) ?? item),
        );
      });
      return fresh;
    } catch {
      // Le compteur de réutilisation ne doit pas empêcher d’utiliser la fiche déjà trouvée.
      return hits;
    }
  }

  async setLearningStatus(id: string, status: LearningRecord['status']): Promise<LearningRecord[]> {
    let records: LearningRecord[] = [];
    await this.mutate((index) => {
      const current = learningOf(index);
      records =
        status === 'validated' && current.some((item) => item.id === id && item.retained)
          ? confirmRetained(current, id, Date.now())
          : current.map((item) => (item.id === id ? { ...item, status, lastCheckedAt: Date.now() } : item));
      replaceLearning(index, records);
    });
    return records;
  }

  async deleteLearning(id: string): Promise<LearningRecord[]> {
    let records: LearningRecord[] = [];
    await this.mutate((index) => {
      records = learningOf(index).filter((item) => item.id !== id);
      replaceLearning(index, records);
    });
    return records;
  }

  async clear(): Promise<void> {
    await this.mutate((index) => {
      index.chunks = [];
    });
    // 5.0.64 : les textes de `remember_jarvis` sont aussi copiés dans `memory/*.json` ;
    // « effacer la mémoire » les retirait de l'index mais les laissait sur le disque.
    await rm(this.memoryRoot(), { recursive: true, force: true }).catch(() => undefined);
    // § 8 (24 décembre 2026) : « effacée » n'est dit que si le disque ne porte plus rien.
    const left = (await this.readDisk(true)).chunks.length;
    const files = await readdir(this.memoryRoot()).catch(() => [] as string[]);
    if (left > 0 || files.length > 0) {
      throw new Error("La mémoire n'est pas entièrement effacée : il reste des fichiers sur le disque.");
    }
  }

  async listChunks(): Promise<KnowledgeChunk[]> {
    return (await this.load()).chunks.map((chunk) => ({ ...chunk }));
  }

  async replaceChunks(chunks: KnowledgeChunk[]): Promise<void> {
    await this.mutate((index) => {
      index.chunks = chunks;
    });
  }

  async clearMemoryFiles(): Promise<void> {
    await rm(this.memoryRoot(), { recursive: true, force: true }).catch(() => undefined);
  }

  async stats(): Promise<KnowledgeStats> {
    const index = await this.load();
    return {
      chunks: index.chunks.length,
      sources: new Set(index.chunks.map((item) => item.source)).size,
      embedded: index.chunks.filter((item) => item.embedding?.length).length,
    };
  }

  private async indexFile(file: string, settings: Settings): Promise<KnowledgeChunk[]> {
    const info = await stat(file);
    if (!info.isFile() || info.size > MAX_FILE_BYTES) return [];
    const ext = extname(file).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) return [];
    const text =
      ext === '.pdf' ? extractPdfText(await readFile(file)) : await this.readUtf8Document(file);
    if (!text.trim()) return [];
    const parts = splitText(text);
    const chunks: KnowledgeChunk[] = [];
    for (const [i, part] of parts.entries()) {
      const chunk: KnowledgeChunk = {
        id: hash(`${file}:${info.mtimeMs}:${i}:${part}`),
        source: file,
        title: file.split(/[\\/]/).pop() || file,
        text: part,
        kind: 'file',
        updatedAt: info.mtimeMs,
      };
      chunk.embedding = (await this.embed(part, settings).catch(() => null)) ?? undefined;
      chunks.push(chunk);
    }
    return chunks;
  }

  private async readUtf8Document(file: string): Promise<string> {
    const raw = await readFile(file, 'utf8').catch(() => '');
    if (!raw.trim() || raw.includes('\0')) return '';
    return normalizeText(raw, file);
  }

  private memoryRoot(): string {
    return join(this.options.getUserDataPath(), 'memory');
  }

  private async appendMemorySection(
    section: MemorySection,
    entry: { title: string; text: string; updatedAt: number },
  ): Promise<void> {
    const dir = this.memoryRoot();
    await mkdir(dir, { recursive: true });
    const path = join(dir, `${section}.json`);
    const current = await readJsonArray(path);
    const next = [
      entry,
      ...current.filter(
        (item) =>
          !(
            item &&
            typeof item === 'object' &&
            (item as { title?: string; text?: string }).title === entry.title &&
            (item as { text?: string }).text === entry.text
          ),
      ),
    ].slice(0, 200);
    await writeFile(path, JSON.stringify(next), { encoding: 'utf8', mode: 0o600 });
  }

  private async writeDocumentManifest(files: string[]): Promise<void> {
    const dir = join(this.options.getUserDataPath(), 'knowledge');
    await mkdir(dir, { recursive: true });
    await mkdir(join(this.options.getUserDataPath(), 'index'), { recursive: true });
    await writeFile(join(dir, 'documents.json'), JSON.stringify({ files }, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
  }

  private async embed(text: string, settings: Settings): Promise<number[]> {
    const base = resolveLocalOllamaBase(settings);
    const body = { model: EMBED_MODEL, input: text.slice(0, 8000) };
    const modern = await this.fetch(`${base}/api/embed`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    }).catch(() => null);
    if (modern?.ok) {
      const data = (await modern.json()) as { embeddings?: number[][] };
      const vector = data.embeddings?.[0];
      // Quatre décimales suffisent à comparer, et le fichier, réécrit à chaque tour, pèse deux fois moins.
      if (Array.isArray(vector) && vector.length >= 16) return vector.map((value) => Math.round(value * 1e4) / 1e4);
    }

    const legacy = await this.fetch(`${base}/api/embeddings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: EMBED_MODEL, prompt: text.slice(0, 8000) }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!legacy.ok) throw new Error(`Ollama embeddings HTTP ${legacy.status}`);
    const data = (await legacy.json()) as { embedding?: number[] };
    if (!Array.isArray(data.embedding) || data.embedding.length < 16) {
      throw new Error('Embedding invalide.');
    }
    return data.embedding;
  }

  private lockPath(): string {
    return `${this.indexPath()}.lock`;
  }

  /** Relit le fichier sous un verrou, applique le changement, réécrit. Deux processus ne s’écrasent plus. */
  private async mutate(change: (index: KnowledgeIndex) => void): Promise<void> {
    const release = await acquireIndexLock(this.lockPath());
    try {
      const index = await this.readDisk(true);
      change(index);
      await this.writeDisk(index);
      const info = await stat(this.indexPath()).catch(() => null);
      this.index = index;
      this.indexMtime = info?.mtimeMs ?? Date.now();
    } finally {
      await release();
    }
  }

  /**
   * `strict` (écriture sous verrou) : une lecture qui échoue pour une autre raison que « fichier
   * absent » est réessayée puis remonte, au lieu de rendre un index vide qui serait réécrit par-dessus
   * l'ancien (toute la mémoire perdue après un refus passager de Windows ou de l'antivirus).
   */
  private async readDisk(strict = false): Promise<KnowledgeIndex> {
    let raw: string;
    try {
      raw = await readIndexText(this.indexPath());
    } catch (error) {
      if (strict && (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return { version: 1, chunks: [] };
    }
    try {
      const parsed = JSON.parse(raw) as Partial<KnowledgeIndex>;
      return {
        version: 1,
        chunks: Array.isArray(parsed.chunks) ? parsed.chunks.filter(validChunk) : [],
      };
    } catch {
      return { version: 1, chunks: [] };
    }
  }

  private async writeDisk(index: KnowledgeIndex): Promise<void> {
    await mkdir(this.options.getUserDataPath(), { recursive: true });
    const path = this.indexPath();
    const tmp = `${path}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
    await writeFile(tmp, JSON.stringify(index), { encoding: 'utf8', mode: 0o600 });
    try {
      await replaceIndex(tmp, path);
    } catch (error) {
      await rm(tmp, { force: true }).catch(() => undefined);
      throw error;
    }
  }
}

function toldOf(index: KnowledgeIndex): ToldMemory[] {
  return index.chunks.flatMap(({ id, kind, learning, text }) => (kind === 'memory' && !learning ? [{ id, text }] : []));
}

function learningOf(index: KnowledgeIndex): LearningRecord[] {
  return index.chunks.flatMap((chunk) => (chunk.learning ? [chunk.learning] : []));
}

/** Une ancienne réponse remplacée, ou un fait dit à une enceinte et pas confirmé, n'est jamais donné comme vrai. */
function servable(chunk: KnowledgeChunk): boolean {
  const { learning } = chunk;
  if (!learning) return true;
  return learning.status !== 'rejected' && !learning.retained?.toConfirm;
}

function replaceLearning(index: KnowledgeIndex, records: readonly LearningRecord[]): void {
  const rest = index.chunks.filter((chunk) => !chunk.learning);
  const chunks: KnowledgeChunk[] = records.map((record) => ({
    id: record.id,
    source: `learning:${record.id}`,
    // « Qu'est-ce que tu sais sur moi ? » cherche « informations sur l'utilisateur » (`forcedReads.ts`).
    title: record.retained?.author ? 'Information sur l’utilisateur, validée par lui' : record.retained ? 'Information sur l’utilisateur, dite par lui' : record.type,
    text: record.content.slice(0, 4_000),
    kind: 'memory',
    updatedAt: record.lastCheckedAt,
    learning: record,
  }));
  index.chunks = [...chunks, ...rest];
  capIndex(index);
}

const LOCK_STALE_MS = 8_000;

const TRANSIENT_ERRORS = new Set(['EBUSY', 'EPERM', 'EACCES']);

async function readIndexText(path: string): Promise<string> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await readFile(path, 'utf8');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? '';
      if (attempt >= 4 || !TRANSIENT_ERRORS.has(code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
    }
  }
}

/** Bien moins que `LOCK_STALE_MS` : pendant les essais, le verrou reste à nous. */
const REPLACE_LIMIT_MS = 2_000;

/**
 * Windows refuse de remplacer un fichier que quelqu'un lit (nous-mêmes, l'antivirus, une sauvegarde). Sans nouvel
 * essai, le tour n'était pas rangé, et rien ne le disait. Les
 * premiers se suivent, une lecture dure peu ; les autres attendent un peu.
 */
async function replaceIndex(from: string, to: string): Promise<void> {
  const started = Date.now();
  for (let attempt = 1; ; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      if (!TRANSIENT_ERRORS.has((error as NodeJS.ErrnoException).code ?? '') || Date.now() - started > REPLACE_LIMIT_MS) throw error;
      // Au hasard : des attentes égales tomberaient toujours en même temps qu'un lecteur régulier.
      await new Promise((resolve) => (attempt <= 5 ? setImmediate(resolve) : setTimeout(resolve, 5 + Math.random() * 45)));
    }
  }
}

/** Attente maximale du verrou de l'index (exportée pour les tests). */
export let LOCK_WAIT_MS = 10_000;
/** Réservé aux tests : raccourcit l'attente du verrou. */
export function setLockWaitMsForTests(ms: number): void {
  LOCK_WAIT_MS = ms;
}

async function acquireIndexLock(lockPath: string): Promise<() => Promise<void>> {
  const started = Date.now();
  for (;;) {
    try {
      const handle = await open(lockPath, 'wx');
      await handle.writeFile(String(process.pid)).catch(() => undefined);
      return async () => {
        await handle.close().catch(() => undefined);
        await rm(lockPath, { force: true }).catch(() => undefined);
      };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'EEXIST' && code !== 'EPERM') throw error;
      // Délai vérifié avant tout nouvel essai : un EPERM qui dure (droits du dossier, antivirus)
      // ne doit pas faire tourner cette boucle sans fin.
      if (Date.now() - started > LOCK_WAIT_MS) {
        if (code === 'EPERM') throw error;
        throw new Error('Le magasin de connaissances est occupé.');
      }
      const info = await stat(lockPath).catch(() => null);
      if (info && Date.now() - info.mtimeMs > LOCK_STALE_MS) {
        // Verrou abandonné (processus arrêté) : seul cas où on le retire.
        await rm(lockPath, { force: true }).catch(() => undefined);
        continue;
      }
      // Verrou introuvable ou illisible (sous Windows, EPERM = verrou en cours de suppression) :
      // ne jamais le supprimer. Un autre magasin a pu en poser un neuf entre-temps ; le retirer
      // ferait écrire deux magasins en même temps, et une fiche serait perdue sans erreur.
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
}

export async function assertIndexableFolder(folder: string): Promise<string> {
  const trimmed = folder.trim();
  if (!trimmed) throw new Error('Le chemin du dossier est vide.');
  if (!isAbsolutePath(trimmed)) {
    throw new Error('Le dossier à indexer doit être un chemin absolu.');
  }
  if (isBlockedFolder(trimmed)) {
    throw new Error('Ce dossier système ne peut pas être indexé.');
  }
  const root = isAbsolute(trimmed) ? resolve(trimmed) : trimmed;
  if (isBlockedFolder(root)) {
    throw new Error('Ce dossier système ne peut pas être indexé.');
  }
  const info = await stat(root).catch(() => null);
  if (!info?.isDirectory()) {
    throw new Error(`Dossier introuvable : ${root}`);
  }
  return root;
}

function isAbsolutePath(value: string): boolean {
  return isAbsolute(value) || /^[a-zA-Z]:[\\/]/.test(value);
}

export function isBlockedFolder(folder: string): boolean {
  const normalized = folder
    .replace(/\\/g, '/')
    // Préfixes de chemin long Windows : `\\?\C:\…`, `\\?\UNC\serveur\partage\…`.
    .replace(/^\/\/\?\/UNC\//i, '//')
    .replace(/^\/\/\?\//, '');
  const unc = normalized.startsWith('//');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) return true;
  if (parts.some((part) => BLOCKED_WINDOWS_NAMES.has(part.toLowerCase()))) return true;
  if (unc) {
    const [host = '', share = '', ...rest] = parts;
    if (!host || !share) return true;
    if (WSL_HOSTS.has(host.toLowerCase())) return isBlockedPosixPath(rest);
    // Partage administratif `\\serveur\c$` : tout un disque, comme `C:\`.
    return /^[a-zA-Z]\$$/.test(share) && rest.length === 0;
  }
  if (/^[a-zA-Z]:$/.test(parts[0] ?? '')) return parts.length === 1;
  // WSL : `/mnt/c` est la racine d'un disque Windows.
  if ((parts[0] ?? '').toLowerCase() === 'mnt' && /^[a-zA-Z]$/.test(parts[1] ?? '')) return parts.length === 2;
  return isBlockedPosixPath(parts);
}

/** Chemin relatif à la racine d'un système de fichiers POSIX (`/` ou une distribution WSL). */
function isBlockedPosixPath(parts: readonly string[]): boolean {
  if (parts.length === 0) return true;
  return BLOCKED_POSIX_ROOTS.has((parts[0] ?? '').toLowerCase());
}

function validChunk(value: unknown): value is KnowledgeChunk {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<KnowledgeChunk>;
  return (
    typeof item.id === 'string' &&
    typeof item.source === 'string' &&
    typeof item.text === 'string' &&
    typeof item.title === 'string' &&
    (item.kind === 'file' || item.kind === 'conversation' || item.kind === 'memory')
  );
}

async function collectFiles(root: string): Promise<string[]> {
  const out: string[] = [];
  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > MAX_WALK_DEPTH || out.length >= MAX_FILES) return;
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (out.length >= MAX_FILES) return;
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') {
        continue;
      }
      const full = join(dir, entry.name);
      const rel = relative(root, full);
      if (rel.startsWith('..') || (rel && isAbsolute(rel))) continue;
      if (entry.isDirectory()) await walk(full, depth + 1);
      else if (TEXT_EXTENSIONS.has(extname(entry.name).toLowerCase())) out.push(full);
    }
  }
  await walk(root, 0);
  return out;
}

function splitText(text: string): string[] {
  const clean = text.replace(/\r/g, '').trim();
  if (!clean) return [];
  const result: string[] = [];
  for (let start = 0; start < clean.length; start += CHUNK_CHARS - OVERLAP) {
    const part = clean.slice(start, start + CHUNK_CHARS).trim();
    if (part) result.push(part);
    if (start + CHUNK_CHARS >= clean.length) break;
  }
  return result;
}

function normalizeText(text: string, file: string): string {
  if (/\.html?$/i.test(file)) {
    return text
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ');
  }
  return text;
}

/** « La clé », « les clés » : le même mot. */
const shortWord = (word: string): string => word.slice(0, 5).replace(/[sx]$/u, '');
/**
 * Assez de mots du sujet, les plus rares surtout : un mot courant en commun, ou le sens seul, ramènerait n'importe quoi. Une
 * question « … déjà ? » peut être de culture générale : il les faut tous.
 */
const ENOUGH_WORDS: Record<RecallAsked['kind'], number> = { ours: 0.45, souviens: 0.45, perso: 0.6, deja: 0.999 };

/** Des discussions passées, seul sort ce que l'utilisateur a dit : une réponse de Jarvis n'est pas une preuve. */
function onlyTold(item: KnowledgeChunk): KnowledgeChunk[] {
  if (item.kind !== 'conversation' || item.learning) return [item];
  const told = toldByUser(item.text);
  return told.length ? [{ ...item, text: told.map((text) => `user: ${text}`).join('\n') }] : [];
}

function tokenize(text: string): string[] {
  return (
    text
      .toLocaleLowerCase('fr-FR')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      // « Sœur » et « soeur » : le même mot, au rangement comme à la recherche.
      .replace(/œ/g, 'oe')
      .replace(/æ/g, 'ae')
      .match(/[\p{L}\p{N}]{2,}/gu) ?? []
  );
}

function lexicalScore(terms: string[], text: string): number {
  const tokens = new Set(tokenize(text));
  if (!terms.length) return 0;
  return terms.reduce((score, term) => score + (tokens.has(term) ? 1 : 0), 0) / terms.length;
}

function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    aa += av ** 2;
    bb += bv ** 2;
  }
  return aa && bb ? Math.max(0, dot / Math.sqrt(aa * bb)) : 0;
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 24);
}

export function extractPdfText(buffer: Buffer): string {
  const raw = buffer.toString('latin1');
  const parts: string[] = [];
  const pattern = /\((?:\\.|[^\\)]){2,}\)\s*Tj/g;
  for (const match of raw.matchAll(pattern)) {
    const inner = match[0].replace(/\)\s*Tj$/, '').slice(1);
    const text = inner
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '')
      .replace(/\\([()\\])/g, '$1')
      // eslint-disable-next-line no-control-regex -- garde tabulation et retours à la ligne, efface les autres octets.
      .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length >= 2) parts.push(text);
  }
  return parts.join('\n').slice(0, 200_000);
}

async function readJsonArray(path: string): Promise<unknown[]> {
  try {
    const parsed = JSON.parse(await readFile(path, 'utf8')) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Un passage sans les échanges oubliés : le même objet si rien n'y est visé, aucun s'il ne reste rien. Son vecteur, calculé avec eux, part aussi. */
function withoutExchanges(item: KnowledgeChunk, gone: (exchange: string, conversationId: string) => boolean): KnowledgeChunk[] {
  const parts = item.text.split(/\n(?=user: )/u);
  const kept = parts.filter((part) => !gone(part, item.source.replace(/^conversation:/u, '')));
  if (kept.length === parts.length) return [item];
  if (!kept.length) return [];
  const { embedding: _embedding, ...rest } = item;
  const text = kept.join('\n');
  return [{ ...rest, id: hash(`${item.source}:${item.id}:${text}`), text }];
}

/** Des échanges entiers mis bout à bout. Le titre dit quand, et depuis quel appareil si ce n'est pas le PC. */
function groupExchanges(exchanges: readonly ExchangeToKeep[]): Array<{ text: string; at: number; title: string }> {
  const groups: Array<{ text: string; at: number; title: string }> = [];
  let day = '';
  for (const { text, at, from } of exchanges) {
    const clean = text.replace(/\r/g, '').trim();
    if (!clean) continue;
    const title = `${DATED}${new Date(at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${from ? `, depuis ${from}` : ''}`;
    const last = groups.at(-1);
    // Une heure au plus par passage : « hier soir » ne doit pas manquer ce qui suit une discussion commencée à 17 h 30.
    if (last && title === day && at - last.at < 3_600_000 && last.text.length + clean.length < EXCHANGE_CHARS) last.text += `\n${clean}`;
    else if (clean.length <= CHUNK_CHARS) groups.push({ text: clean, at, title });
    // Chaque morceau d'un long message garde son auteur : sans lui, il ne sortirait plus.
    else for (const [i, piece] of splitText(clean).entries()) groups.push({ text: i > 0 && clean.startsWith('user: ') && !clean.includes('\nassistant: ') ? `user: ${piece}` : piece, at, title });
    day = title;
  }
  return groups;
}

/**
 * Carte 04l — rien ne tombe de l'armoire. Le poids du fichier vient des vecteurs : au-delà du plafond, les plus vieux
 * passages de discussion perdent le leur et gardent leurs mots, encore trouvables. Les documents gardent leur place : une
 * longue discussion ne les chasse pas (au moins six places sur dix pour eux s'ils en ont besoin).
 */
function capIndex(index: KnowledgeIndex): void {
  if (index.chunks.length <= MAX_CHUNKS) return;
  const recent = (kind: KnowledgeChunk['kind']): KnowledgeChunk[] => index.chunks.filter((item) => item.kind === kind).sort((a, b) => b.updatedAt - a.updatedAt);
  const memories = index.chunks.filter((item) => item.kind === 'memory');
  const talks = recent('conversation');
  const budget = Math.max(0, MAX_CHUNKS - memories.length);
  const files = recent('file').slice(0, Math.max(budget - talks.length, Math.floor(budget * 0.6)));
  for (const item of talks.slice(Math.max(0, budget - files.length))) delete item.embedding;
  index.chunks = [...memories, ...files, ...talks];
}
