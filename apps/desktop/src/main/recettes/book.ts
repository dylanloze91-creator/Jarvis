import { join } from 'node:path';
import {
  cleanName,
  freeName,
  MAX_RECIPES,
  randomId,
  recipeKey,
  recipeSchema,
  recipeView,
  type Recipe,
  type RecipeAction,
  type RecipeDraft,
  type RecipeView,
} from '@jarvis/core';
import { readStateFile, writeStateFile } from '../safeFile.js';

interface BookFile {
  recipes: Recipe[];
  /** Les suites d'étapes déjà proposées : une seule fois chacune, quelle que soit la réponse. */
  offered: string[];
}

const MAX_OFFERED = 500;

function parse(bytes: Buffer): BookFile {
  const raw = JSON.parse(bytes.toString('utf8')) as Partial<BookFile>;
  if (!raw || !Array.isArray(raw.recipes)) throw new Error('fichier des recettes illisible');
  return {
    recipes: raw.recipes.flatMap((recipe) => {
      const read = recipeSchema.safeParse(recipe);
      return read.success ? [read.data] : [];
    }),
    offered: Array.isArray(raw.offered) ? raw.offered.filter((key) => typeof key === 'string') : [],
  };
}

/**
 * Les recettes gardées (lot 5b), dans `userData/recettes/recettes.json`, communes à tous les appareils et
 * comprises dans la sauvegarde. Oublier une recette la range aux archives : elle se reprend dans les
 * réglages. Écritures en file, par `writeStateFile`.
 */
export class RecipeBook {
  private queue: Promise<unknown> = Promise.resolve();
  private cache: BookFile | null = null;

  constructor(private readonly deps: { userData: () => string; on: () => boolean; now?: () => number }) {}

  async all(): Promise<Recipe[]> {
    return (await this.read()).recipes;
  }

  /** Faut-il proposer de la garder ? Une seule fois par suite d'étapes, jamais une recette déjà connue. */
  offer(draft: RecipeDraft): Promise<boolean> {
    const key = recipeKey(draft);
    return this.change((book) => {
      if (book.offered.includes(key) || book.recipes.some((recipe) => recipeKey(recipe) === key)) return false;
      book.offered = [...book.offered, key].slice(-MAX_OFFERED);
      return true;
    });
  }

  /** La recette gardée, relue sur le disque ; `null` : il y en a déjà trop. */
  keep(draft: RecipeDraft, name?: string): Promise<Recipe | null> {
    const key = recipeKey(draft);
    return this.change((book) => {
      const known = book.recipes.find((recipe) => recipeKey(recipe) === key);
      if (known && !known.archivedAt) return known;
      if (book.recipes.filter((recipe) => !recipe.archivedAt).length >= MAX_RECIPES) return null;
      const others = book.recipes.filter((recipe) => recipe !== known && !recipe.archivedAt);
      const called = freeName((name && cleanName(name)) || known?.name || draft.name, others);
      const recipe: Recipe = { ...draft, name: called, id: known?.id ?? randomId(), createdAt: known?.createdAt ?? this.now(), uses: known?.uses ?? 0 };
      book.recipes = [...book.recipes.filter((other) => other !== known), recipe];
      return recipe;
    });
  }

  used(id: string): Promise<void> {
    return this.change((book) => {
      book.recipes = book.recipes.map((recipe) => (recipe.id === id ? { ...recipe, uses: recipe.uses + 1, usedAt: this.now() } : recipe));
    });
  }

  view(): Promise<RecipeView> {
    return this.all().then((recipes) => recipeView(recipes, this.deps.on()));
  }

  act(action: RecipeAction): Promise<{ ok: boolean; text: string }> {
    return this.change((book) => {
      const recipe = book.recipes.find((one) => one.id === action.id);
      if (!recipe) return { ok: false, text: 'Cette recette n’existe plus.' };
      const replace = (next: Recipe): void => {
        book.recipes = book.recipes.map((one) => (one === recipe ? next : one));
      };
      const active = book.recipes.filter((one) => !one.archivedAt && one !== recipe);
      if (action.type === 'archive') {
        replace({ ...recipe, archivedAt: this.now() });
        return { ok: true, text: `C’est oublié : la recette « ${recipe.name} » est aux archives. Elle se reprend dans les réglages.` };
      }
      if (action.type === 'restore') {
        if (active.length >= MAX_RECIPES) return { ok: false, text: `J’ai déjà ${MAX_RECIPES} recettes, c’est mon maximum : archive-en une d’abord.` };
        const { archivedAt: _archived, ...kept } = recipe;
        replace({ ...kept, name: freeName(recipe.name, active) });
        return { ok: true, text: `La recette « ${freeName(recipe.name, active)} » est de retour.` };
      }
      const name = cleanName(action.name);
      if (!name) return { ok: false, text: 'Je ne peux pas l’appeler comme ça.' };
      if (freeName(name, active) !== name) return { ok: false, text: `J’ai déjà une recette « ${name} ».` };
      replace({ ...recipe, name });
      return { ok: true, text: `C’est fait : la recette « ${recipe.name} » s’appelle maintenant « ${name} ».` };
    });
  }

  /** « Ce que Jarvis sait de moi » → effacer : les archives aussi, et ce qui a déjà été proposé. */
  clear(): Promise<void> {
    return this.change((book) => {
      book.recipes = [];
      book.offered = [];
    });
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private file(): string {
    return join(this.deps.userData(), 'recettes', 'recettes.json');
  }

  private async read(): Promise<BookFile> {
    if (this.cache) return this.cache;
    const read = await readStateFile(this.file(), parse);
    this.cache = read.status === 'ok' || read.status === 'restored' ? read.value : { recipes: [], offered: [] };
    return this.cache;
  }

  /** Une écriture à la fois ; rien n'est dit fait si le disque a refusé. */
  private change<T>(edit: (book: BookFile) => T): Promise<T> {
    const next = this.queue.then(async () => {
      const book = structuredClone(await this.read());
      const before = JSON.stringify(book);
      const result = edit(book);
      const after = JSON.stringify(book, null, 2);
      if (JSON.stringify(book) !== before) {
        await writeStateFile(this.file(), after, { parse });
        this.cache = book;
      }
      return result;
    });
    this.queue = next.catch(() => undefined);
    return next;
  }
}
