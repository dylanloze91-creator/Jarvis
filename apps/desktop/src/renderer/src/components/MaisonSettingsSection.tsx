import { useCallback, useEffect, useState } from 'react';
import { Lightbulb, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirmButton';
import type { HouseLight } from '../../../shared/ipc';

/**
 * Réglages → Ce que Jarvis sait faire → Maison (outils manquants, lot 4). La liste est cherchée sur le
 * réseau à l'ouverture de cette section, jamais avant. Appliqué tout de suite, sans « Enregistrer » :
 * les noms vivent dans `userData/maison.json`.
 */
export function MaisonSettingsSection() {
  const [lights, setLights] = useState<HouseLight[] | null>(null);
  const [searching, setSearching] = useState(true);
  const [problem, setProblem] = useState('');

  const run = useCallback((action: () => Promise<HouseLight[]>) => {
    setSearching(true);
    setProblem('');
    void action()
      .then(setLights)
      .catch(() => setProblem('La recherche sur le réseau a échoué. Réessaie.'))
      .finally(() => setSearching(false));
  }, []);
  const search = useCallback(() => run(() => window.jarvis.maison.lights()), [run]);
  useEffect(search, [search]);

  const blink = (light: HouseLight): void => {
    setProblem('');
    void window.jarvis.maison
      .blink(light.id)
      .then((ok) => {
        if (!ok) setProblem(`« ${light.name ?? light.id} » n’a pas répondu.`);
      })
      .catch(() => undefined);
  };

  return (
    <div className="flex flex-col gap-3 text-xs text-slate-200">
      <p className="leading-snug text-slate-400">
        Les lumières Elgato du bureau, sur le même Wi-Fi que ce PC. Dis « allume la lumière », « baisse un peu la
        lumière », « mets les leds en bleu » : Jarvis les règle toutes ensemble. Les autres appareils de la maison ne
        sont pas reliés à Jarvis.
      </p>
      {lights?.map((light) => (
        <LightRow
          key={light.id}
          light={light}
          busy={searching}
          onBlink={() => blink(light)}
          onRename={(name) => run(() => window.jarvis.maison.rename(light.id, name))}
          onForget={() => run(() => window.jarvis.maison.forget(light.id))}
        />
      ))}
      {lights?.length === 0 && !searching ? (
        <p className="text-slate-400">Aucune lumière trouvée. Vérifie qu’elle est branchée, et sur le même Wi-Fi que ce PC.</p>
      ) : null}
      {problem ? <p className="text-amber-200">{problem}</p> : null}
      <div>
        <Button size="sm" variant="subtle" disabled={searching} onClick={search} data-settings-highlight="maison-search">
          {searching ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
          {searching ? 'Recherche…' : 'Chercher de nouveau'}
        </Button>
      </div>
    </div>
  );
}

export function LightRow({
  light,
  busy,
  onBlink,
  onRename,
  onForget,
}: {
  light: HouseLight;
  busy: boolean;
  onBlink: () => void;
  onRename: (name: string) => void;
  onForget: () => void;
}) {
  const [name, setName] = useState(light.name ?? '');
  const changed = name.trim() !== (light.name ?? '');
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-white/8 px-3 py-2">
      <p className="flex items-center gap-2">
        <Lightbulb className="size-3.5 shrink-0 text-slate-400" />
        <span className="min-w-0 truncate font-medium">{light.name ?? light.id}</span>
        <span className="text-slate-400">{light.state ?? 'ne répond pas'}</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="w-44 rounded border border-white/10 bg-transparent px-2 py-1"
          aria-label={`Nom de ${light.id}`}
          placeholder={light.id}
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && changed) onRename(name);
          }}
        />
        <Button size="sm" variant="subtle" disabled={busy || !changed} onClick={() => onRename(name)}>
          Garder ce nom
        </Button>
        <Button size="sm" variant="ghost" disabled={busy || light.state === null} onClick={onBlink}>
          Faire clignoter
        </Button>
        <ConfirmButton label="Oublier" confirmLabel="Oublier cette lumière" disabled={busy} onConfirm={onForget} />
      </div>
    </div>
  );
}
