import { useEffect, useState } from 'react';
import type { Rate } from '@jarvis/core';
import type { VueRates } from '../../../shared/ipc';
import { ConfirmButton } from '@/components/ui/confirmButton';

const day = (at: number): string => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(at);

/** Carte 11b — le journal des ratés : réunis par ce qui se ressemble, relus et effacés un par un. */
export function MissList({ count, onChange }: { /** Relu quand « Effacer » change ce nombre. */ count: number; onChange: () => void }) {
  const [view, setView] = useState<VueRates | null>(null);
  useEffect(() => {
    void window.jarvis.rates.vue().then(setView);
  }, [count]);
  if (!view) return null;

  const erase = (id?: string): void =>
    void window.jarvis.rates.effacer(id).then((next) => {
      setView(next);
      onChange();
    });
  const row = (one: Rate) => (
    <li key={one.id} className="flex items-start justify-between gap-2 border-t border-white/5 py-2">
      <div className="min-w-0 text-xs leading-snug text-slate-400">
        <p className="text-slate-200">« {one.demande} »</p>
        <p className="line-clamp-2">Jarvis : {one.reponse}</p>
        {one.dit ? <p>Toi : « {one.dit} »</p> : <p>Tu as appuyé sur « C’était faux ».</p>}
        {one.voulu && !one.dit?.includes(one.voulu) ? <p>Tu voulais : « {one.voulu} »</p> : null}
        <p>Le {day(one.le)}</p>
      </div>
      <ConfirmButton label="Effacer" confirmLabel="Effacer pour de bon" onConfirm={() => erase(one.id)} />
    </li>
  );

  const vide = !view.taches.length && !view.seuls.length;
  return (
    <div className="rounded-lg border border-white/10 px-3 py-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm text-slate-100">Mes ratés</p>
          <p className="text-xs leading-snug text-slate-400">
            Quand tu dis « c’est faux » ou « t’as rien compris », je le note ici, sur ce PC. L’équipe ne reçoit que le titre de ce qui revient, jamais tes phrases.
          </p>
        </div>
        {vide ? null : <ConfirmButton label="Tout effacer" confirmLabel="Effacer pour de bon" onConfirm={() => erase()} />}
      </div>
      {vide ? <p className="mt-2 text-xs text-slate-300">Rien pour l’instant.</p> : null}
      {view.taches.map((task) => (
        <details key={task.id} className="mt-2 rounded border border-white/5 px-2 py-1">
          <summary className="cursor-pointer text-sm text-slate-100">
            {task.titre} <span className={task.fois > 1 ? 'text-xs text-amber-300' : 'text-xs text-slate-400'}>{task.fois > 1 ? `${task.fois} fois` : 'une fois'}</span>
          </summary>
          <ul className="max-h-72 overflow-auto">{task.rates.map(row)}</ul>
        </details>
      ))}
      {view.seuls.length ? (
        <details className="mt-2 rounded border border-white/5 px-2 py-1" open={!view.taches.length}>
          <summary className="cursor-pointer text-sm text-slate-100">
            Pas encore rangés <span className="text-xs text-slate-400">{view.seuls.length}</span>
          </summary>
          <ul className="max-h-72 overflow-auto">{view.seuls.map(row)}</ul>
        </details>
      ) : null}
    </div>
  );
}
