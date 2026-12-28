import { RefreshCw } from 'lucide-react';
import {
  chosenCodeModel,
  codeModelNames,
  codeModelWarning,
  withCodeModelChoice,
  type DeveloperSettings,
} from '@jarvis/core';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import type { CodeModelState } from '../../../../../shared/developerIpc';

/**
 * « Modèle qui code » : la seule ligne où se choisit le modèle des missions (tâche 03e).
 * Tous les messages qui en parlent renvoient ici (`CODE_MODEL_PLACE`).
 */
export function CodeModelPicker({
  developer,
  model,
  onSave,
  onRefresh,
}: {
  developer: DeveloperSettings;
  model: Pick<CodeModelState, 'ollamaModels' | 'ollamaModelsAt' | 'ollamaListMessage'>;
  onSave: (next: DeveloperSettings) => void;
  onRefresh: () => void;
}) {
  const chosen = chosenCodeModel(developer);
  const names = codeModelNames(model.ollamaModels);
  const missing = chosen && !names.includes(chosen);
  const warning = codeModelWarning(developer, model.ollamaModels);
  return (
    <div className="no-drag flex flex-col gap-1" data-code-model-picker data-settings-highlight="codeModel">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-slate-200">
          <span className="shrink-0">Modèle qui code</span>
          <Select
            className="h-8 min-w-0 flex-1 text-xs"
            value={chosen}
            onChange={(event) => onSave(withCodeModelChoice(developer, event.target.value))}
          >
            <option value="">Pas choisi : Jarvis en prend un</option>
            {missing ? (
              <option value={chosen}>{model.ollamaModels.length ? `${chosen} (absent d’Ollama)` : chosen}</option>
            ) : null}
            {names.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        </label>
        <Button type="button" size="sm" variant="ghost" aria-label="Relire la liste des modèles" onClick={onRefresh}>
          <RefreshCw className="size-3" />
        </Button>
      </div>
      {warning ? (
        <p role="alert" className="text-[11px] leading-snug text-amber-200">
          {warning}
        </p>
      ) : !names.length ? (
        <p className="text-[11px] leading-snug text-amber-200">
          {model.ollamaModelsAt
            ? (model.ollamaListMessage ?? 'Aucun modèle dans Ollama. Démarre-le, puis relis la liste.')
            : 'Lecture de la liste des modèles…'}
        </p>
      ) : (
        <p className="text-[11px] leading-snug text-slate-500">
          {chosen
            ? `C’est « ${chosen} » qui écrira le code de la prochaine mission.`
            : 'Choisis celui qui écrit le code des missions. Le modèle du chat ne change pas.'}
        </p>
      )}
    </div>
  );
}
