import { useEffect, useState } from 'react';
import type { RecipeAction, RecipeItem, RecipeView } from '@jarvis/core';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirmButton';

/** Lot 5b — les recettes : voir leurs étapes, renommer, ranger aux archives, reprendre. */
export function RecipeList({ count, onChange }: { /** Relue quand « Effacer » change ce nombre. */ count: number; onChange: () => void }) {
  const [view, setView] = useState<RecipeView | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [notice, setNotice] = useState('');

  const load = (): Promise<void> => window.jarvis.recipes.get().then(setView);
  useEffect(() => void load(), [count]);

  const act = (action: RecipeAction): void => {
    void window.jarvis.recipes.act(action).then(async (result) => {
      setNotice(result.text);
      if (result.ok) setEditing(null);
      await load();
      onChange();
    });
  };

  if (!view) return null;
  const kept = view.items.filter((item) => !item.archived);
  const archived = view.items.filter((item) => item.archived);

  const row = (item: RecipeItem) => (
    <li key={item.id} className="flex flex-col gap-1 border-t border-white/5 py-2">
      {editing?.id === item.id ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            act({ type: 'rename', id: item.id, name: editing.name });
          }}
        >
          <input
            autoFocus
            value={editing.name}
            maxLength={60}
            onChange={(event) => setEditing({ id: item.id, name: event.target.value })}
            className="min-w-0 flex-1 rounded border border-white/10 bg-transparent px-2 py-1 text-xs text-slate-200"
            aria-label="Nom de la recette"
          />
          <Button type="submit" size="sm" variant="subtle" disabled={!editing.name.trim()}>
            Garder
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
            Annuler
          </Button>
        </form>
      ) : (
        <p className="text-sm text-slate-100">{item.name}</p>
      )}
      <details>
        <summary className="cursor-pointer text-xs leading-snug text-slate-400">
          {item.steps.length} étapes{item.uses ? `, refaite ${item.uses} fois` : ''}
        </summary>
        <ol className="mt-1 list-decimal pl-5 text-xs leading-snug text-slate-300">
          {item.steps.map((step, index) => (
            <li key={index}>
              {step.text}
              {step.done ? <span className="text-slate-400"> (la dernière fois : {step.done})</span> : null}
            </li>
          ))}
        </ol>
        {item.pitfalls.map((pitfall) => (
          <p key={pitfall} className="mt-1 text-xs text-slate-400">
            {pitfall}
          </p>
        ))}
        <p className="mt-1 text-xs text-slate-400">Ta demande : « {item.request} »</p>
      </details>
      {editing?.id === item.id ? null : (
        <div className="flex flex-wrap gap-1">
          {item.archived ? (
            <Button type="button" size="sm" variant="subtle" onClick={() => act({ type: 'restore', id: item.id })}>
              Reprendre
            </Button>
          ) : (
            <>
              <Button type="button" size="sm" variant="subtle" onClick={() => setEditing({ id: item.id, name: item.name })}>
                Renommer
              </Button>
              <ConfirmButton label="Oublier" confirmLabel="Ranger aux archives" onConfirm={() => act({ type: 'archive', id: item.id })} />
            </>
          )}
        </div>
      )}
    </li>
  );

  return (
    <div className="rounded-lg border border-white/10 px-3 py-2">
      <p className="text-sm text-slate-100">Mes recettes</p>
      <p className="text-xs leading-snug text-slate-400">
        {view.on
          ? 'Des demandes en plusieurs étapes que tu as gardées. « Fais la recette… pour Dupont » les refait, avec tes confirmations.'
          : 'Coupé : Jarvis ne propose plus de recette et n’en refait pas. Se rallume dans Cerveau → Chef d’orchestre.'}
      </p>
      {view.full ? <p className="mt-1 text-xs text-amber-300">Le carnet est plein : range quelques recettes aux archives pour en garder de nouvelles.</p> : null}
      {notice ? (
        <p className="mt-1 text-xs text-slate-300" role="status">
          {notice}
        </p>
      ) : null}
      {kept.length ? <ul className="mt-2 max-h-80 overflow-auto">{kept.map(row)}</ul> : <p className="mt-2 text-xs text-slate-300">Aucune recette pour l’instant.</p>}
      {archived.length ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-slate-400">Archives ({archived.length})</summary>
          <ul className="max-h-60 overflow-auto">{archived.map(row)}</ul>
        </details>
      ) : null}
    </div>
  );
}
