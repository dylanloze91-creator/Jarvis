import { useEffect, useState } from 'react';
import type { Settings } from '@jarvis/core';

/** Réglages → Services. Absent : l'imprimante ne change rien. */
export function PrinterSettingsSection({
  value,
  onChange,
  yeux,
  onYeuxChange,
}: {
  value: Settings['printer'];
  onChange: (next: Settings['printer']) => void;
  yeux?: Settings['yeux'];
  onYeuxChange?: (next: Settings['yeux']) => void;
}) {
  const printer = value ?? {};
  const [result, setResult] = useState('');
  const [test, setTest] = useState(false);
  useEffect(() => {
    void window.jarvis.edition?.state().then((state) => setTest(state.id === 'test'));
  }, []);
  const patch = (part: Partial<NonNullable<Settings['printer']>>): void => {
    onChange({ ...printer, ...part });
  };
  return (
    <div className="flex flex-col gap-2 text-xs text-slate-200">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={printer.enabled === true}
          onChange={(event) => patch({ enabled: event.target.checked })}
        />
        Imprimante 3D
      </label>
      <p className="text-slate-400">
        Adresse Moonraker sur le réseau local seulement. Le lancement demande une confirmation et rappelle de vérifier le plateau. Une enceinte ne lance pas d'impression.
      </p>
      <label className="flex flex-col gap-1">
        Adresse
        <input
          className="rounded border border-white/10 bg-transparent px-1"
          value={printer.baseUrl ?? ''}
          placeholder="http://imprimante.local:7125"
          onChange={(event) => patch({ baseUrl: event.target.value })}
        />
      </label>
      <label className="flex flex-col gap-1">
        Clé API, facultative
        <input
          className="rounded border border-white/10 bg-transparent px-1"
          type="password"
          value={printer.apiKey ?? ''}
          onChange={(event) => patch({ apiKey: event.target.value })}
        />
      </label>
      <button
        type="button"
        className="quick-btn w-fit"
        onClick={() => {
          void window.jarvis.printer.test().then((report) => setResult(report.text));
        }}
      >
        Tester
      </button>
      {result ? <p className="text-slate-300">{result}</p> : null}
      {test && onYeuxChange ? (
        <>
          <label className="mt-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={yeux?.enabled === true}
              onChange={(event) => onYeuxChange({ ...(yeux ?? {}), enabled: event.target.checked })}
            />
            Les yeux de Jarvis : la caméra de l'imprimante (Jarvis Test)
          </label>
          <p className="text-slate-400">
            « Montre-moi l'impression » : une photo de la caméra et l'état, en lecture seule (Jarvis ne commande rien). La
            photo reste en mémoire 30 minutes, rien n'est enregistré sur le disque. L'adresse est celle de l'imprimante
            ci-dessus, même si l'imprimante est décochée.
          </p>
          <label className="flex flex-col gap-1">
            Caméra (nom dans Mainsail), facultatif
            <input
              className="rounded border border-white/10 bg-transparent px-1"
              value={yeux?.camera ?? ''}
              placeholder="la première activée"
              onChange={(event) => {
                const camera = event.target.value.trim();
                const { camera: _ancienne, ...reste } = yeux ?? {};
                onYeuxChange(camera ? { ...reste, camera } : reste);
              }}
            />
          </label>
          <label className="mt-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={yeux?.claude?.enabled === true}
              onChange={(event) => onYeuxChange({ ...(yeux ?? {}), claude: { ...(yeux?.claude ?? {}), enabled: event.target.checked } })}
            />
            Claude pour les photos difficiles (payant, avec ta clé)
          </label>
          <p className="text-slate-400">
            Sans te demander : pour une question de sécurité (soudure, câblage, fil dénudé, mise sous tension), ou quand
            le petit modèle local dit qu'il ne voit pas, la photo part chez Anthropic et Claude répond (environ un centime
            la photo). C'est écrit sous la réponse à chaque fois, avec le coût. Jamais depuis une enceinte. Le plafond
            atteint, tout reste local. La clé est celle de Réglages → Développeur → « Claude en renfort ».
          </p>
          {yeux?.claude?.enabled ? (
            <label className="flex flex-col gap-1">
              Plafond par mois (€), 2 si tu ne mets rien
              <input
                className="w-24 rounded border border-white/10 bg-transparent px-1"
                inputMode="decimal"
                value={yeux.claude.capPerMonthEur === undefined ? '' : String(yeux.claude.capPerMonthEur)}
                placeholder="2"
                onChange={(event) => {
                  const texte = event.target.value.trim().replace(',', '.');
                  const n = Number(texte);
                  const { capPerMonthEur: _ancien, ...reste } = yeux.claude ?? {};
                  onYeuxChange({ ...yeux, claude: texte && Number.isFinite(n) && n >= 0 && n <= 100 ? { ...reste, capPerMonthEur: n } : reste });
                }}
              />
            </label>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
