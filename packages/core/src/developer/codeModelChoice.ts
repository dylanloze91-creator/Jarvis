import type { OllamaModelInfo } from '../providers/ollamaStatus.js';
import type { DeveloperSettings } from '../settings.js';
import { chooseCreationCoder } from './engine/roleModelRouting.js';
import type { RoleModels } from './engine/router.js';

type Chosen = { codeModel: string; roleModels?: RoleModels };

/** Le modèle que l'utilisateur a choisi pour coder ; vide : Jarvis en prend un. */
export function chosenCodeModel(developer: Chosen): string {
  return developer.roleModels?.CODER?.trim() || developer.codeModel.trim();
}

/**
 * Le choix fait dans la fenêtre. Il est écrit aussi pour le rôle Codeur : c'est ce qui le
 * distingue d'un modèle pris tout seul, et ce qui empêche une mission de le remplacer.
 */
export function withCodeModelChoice(developer: DeveloperSettings, model: string): DeveloperSettings {
  const name = model.trim();
  const { CODER: _before, ...others } = developer.roleModels ?? {};
  const roleModels: RoleModels = name ? { ...others, CODER: name } : others;
  const next: DeveloperSettings = { ...developer, codeModel: name, roleModels };
  if (!Object.keys(roleModels).length) delete next.roleModels;
  return next;
}

/** Les modèles d'Ollama qui savent écrire du code (pas ceux qui ne font qu'indexer des textes). */
export function codeModelNames(models: readonly Pick<OllamaModelInfo, 'name'>[]): string[] {
  return models
    .map((model) => model.name)
    .filter((name) => name && !/embed/i.test(name))
    .sort((a, b) => a.localeCompare(b, 'fr'));
}

/** Ce qu'il faut dire sous la liste : le choix ne pourra pas être suivi, et pourquoi. `null` : tout va bien. */
export function codeModelWarning(
  developer: Chosen & { chatModel?: string },
  models: readonly OllamaModelInfo[],
): string | null {
  const chosen = chosenCodeModel(developer);
  if (!chosen || !models.length) return null;
  const infoOf = (name: string): OllamaModelInfo | undefined => models.find((model) => model.name === name);
  if (!infoOf(chosen)) return `« ${chosen} » n’est plus dans Ollama. Choisis-en un autre.`;
  const choice = chooseCreationCoder({
    selected: chosen,
    chatModel: developer.chatModel,
    installed: new Set(models.map((model) => model.name)),
    parameterSize: (name) => infoOf(name)?.parameterSize,
    family: (name) => infoOf(name)?.family,
    userChosen: Boolean(developer.roleModels?.CODER?.trim()),
  });
  return choice.model === chosen ? null : choice.reason;
}
