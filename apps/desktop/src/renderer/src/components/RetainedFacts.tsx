import { useEffect, useState } from 'react';
import type { RetainedAction, RetainedItem, RetainedView } from '@jarvis/core';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirmButton';

const day = (at: number): string => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(at);

/** Lot 5b — ce que Jarvis a retenu tout seul : la fiche, la date, la phrase d'origine ; confirmer, corriger, oublier. */
export function RetainedFacts({ count, onChange }: { /** Relue quand « Effacer » change ce nombre. */ count: number; onChange: () => void }) {
  const [view, setView] = useState<RetainedView | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [notice, setNotice] = useState('');

  const load = (): Promise<void> => window.jarvis.memory.get().then(setView);
  useEffect(() => {
    void load();
    return window.jarvis.memory.onRetained(() => void load());
  }, [count]);

  const act = (action: RetainedAction): void => {
    void window.jarvis.memory.act(action).then(async (result) => {
      setNotice(result.text);
      if (result.ok) setEditing(null);
      await load();
      onChange();
    });
  };

  if (!view) return null;
  const current = view.items.filter((item) => item.state !== 'ancien');
  const old = view.items.filter((item) => item.state === 'ancien');

  const row = (item: RetainedItem) => (
    <li key={item.id} className="flex flex-col gap-1 border-t border-white/5 py-2">
      {editing?.id === item.id ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            act({ type: 'correct', id: item.id, text: editing.text });
          }}
        >
          <input
            autoFocus
            value={editing.text}
            maxLength={300}
            onChange={(event) => setEditing({ id: item.id, text: event.target.value })}
            className="min-w-0 flex-1 rounded border border-white/10 bg-transparent px-2 py-1 text-xs text-slate-200"
            aria-label="Texte de la fiche"
          />
          <Button type="submit" size="sm" variant="subtle" disabled={!editing.text.trim()}>
            Garder
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
            Annuler
          </Button>
        </form>
      ) : (
        <p className="text-sm text-slate-100">
          {item.content}
          {item.state === 'a-confirmer' ? <span className="ml-2 text-xs text-amber-300">à confirmer</span> : null}
        </p>
      )}
      <p className="text-xs leading-snug text-slate-400">
        Le {day(item.at)}
        {item.author ? ', écrit par Claude, ajouté depuis un fichier' : item.device ? `, ${item.device}` : ''} : « {item.said} »
        {item.state === 'a-confirmer' ? ' Dit à une enceinte, quelqu’un d’autre a pu parler : Jarvis ne s’en sert pas encore.' : ''}
      </p>
      {editing?.id === item.id ? null : (
        <div className="flex flex-wrap gap-1">
          {item.state === 'retenu' ? null : (
            <Button type="button" size="sm" variant="subtle" onClick={() => act({ type: 'confirm', id: item.id })}>
              {item.state === 'ancien' ? 'Reprendre' : 'C’est juste'}
            </Button>
          )}
          {item.state === 'ancien' ? null : (
            <Button type="button" size="sm" variant="subtle" onClick={() => setEditing({ id: item.id, text: item.content })}>
              Corriger
            </Button>
          )}
          <ConfirmButton label="Oublier" confirmLabel="Oublier pour de bon" onConfirm={() => act({ type: 'forget', id: item.id })} />
        </div>
      )}
    </li>
  );

  return (
    <div className="rounded-lg border border-white/10 px-3 py-2">
      <p className="text-sm text-slate-100">Ce que j’ai retenu</p>
      <p className="text-xs leading-snug text-slate-400">
        {view.on
          ? 'Des faits que tu as dits ou ajoutés depuis un fichier, jamais des consignes. Jarvis ne retient ni tes mails, ni ton presse-papiers, ni un mot de passe.'
          : 'Coupé : Jarvis ne retient que ce que tu lui demandes ou ajoutes. Se rallume dans Cerveau → Chef d’orchestre.'}
      </p>
      {view.full ? <p className="mt-1 text-xs text-amber-300">Le carnet est plein : rien de nouveau n’est ajouté. Oublie quelques fiches.</p> : null}
      {notice ? (
        <p className="mt-1 text-xs text-slate-300" role="status">
          {notice}
        </p>
      ) : null}
      {current.length ? <ul className="mt-2 max-h-80 overflow-auto">{current.map(row)}</ul> : <p className="mt-2 text-xs text-slate-300">Rien pour l’instant.</p>}
      {old.length ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-slate-400">Anciennes réponses, remplacées ({old.length})</summary>
          <ul className="max-h-60 overflow-auto">{old.map(row)}</ul>
        </details>
      ) : null}
    </div>
  );
}
