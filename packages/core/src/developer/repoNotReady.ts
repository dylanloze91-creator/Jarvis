import { REPO_PLACE } from '../modeles/codeModels.js';
import type { DevCheck } from './repoCheck.js';

/**
 * Pourquoi rien ne part sur le code de Jarvis : la copie n'est pas choisie, ou elle l'est et la vérification
 * dit ce qui ne va pas (tâche 03f).
 */
export function repoNotReady(path: string, checks: readonly DevCheck[] | null): string {
  const wrong = path && checks ? checks.filter((check) => check.status === 'fail') : [];
  if (!wrong.length) return `Choisis et vérifie d’abord la copie de travail (${REPO_PLACE}).`;
  return `Ta copie de travail est choisie (${path}), mais elle ne convient pas : ${wrong.map((check) => check.detail).join(' ')} Une fois corrigé, refais ta demande, ou choisis une autre copie (${REPO_PLACE}).`;
}
