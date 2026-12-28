import { useState } from 'react';
import type { ImportLine } from '@jarvis/core';
import { Button } from '@/components/ui/button';

const NOTE: Record<ImportLine['status'], string> = {
  nouveau: '',
  connu: 'Déjà su',
  proche: 'Ressemble à ce que je sais',
  contraire: 'Contraire à ce que je sais',
  refuse: 'Refusée',
};

/** « Oui, c'est moi » relit les mêmes lignes : ses choix restent, sauf sur une ligne qui vient de changer d'état. */
export function keepChoices(before: readonly ImportLine[], after: readonly ImportLine[], ticked: ReadonlySet<string>): Set<string> {
  const was = new Map(before.map((line) => [line.id, line.status]));
  return new Set(after.filter((line) => ticked.has(line.id) && (line.ticked || was.get(line.id) === line.status)).map((line) => line.id));
}

/** Les lignes du fichier, par thème : l'utilisateur coche, rien n'est retenu avant. */
export function ImportLines({ lines, ticked, onToggle }: { lines: readonly ImportLine[]; ticked: ReadonlySet<string>; onToggle: (id: string) => void }) {
  const themes = [...new Set(lines.map((line) => line.theme))];
  return (
    <div className="mt-2 flex max-h-96 flex-col gap-3 overflow-auto">
      {themes.map((theme) => (
        <fieldset key={theme}>
          <legend className="text-xs font-medium text-cyan-200">{theme}</legend>
          {lines.some((line) => line.theme === theme && line.kind === 'style') ? (
            <p className="text-xs text-slate-400">Ton et forme seulement, suivis à chaque réponse. Une ligne ne change jamais ce que Jarvis a le droit de faire.</p>
          ) : null}
          <ul>
            {lines
              .filter((line) => line.theme === theme)
              .map((line) => {
                const fixed = line.status === 'refuse' || line.status === 'connu';
                return (
                  <li key={line.id} className="border-t border-white/5 py-1">
                    <label className="flex items-start gap-2 text-sm text-slate-100">
                      <input type="checkbox" className="mt-1" checked={ticked.has(line.id)} disabled={fixed} onChange={() => onToggle(line.id)} />
                      <span className={fixed ? 'text-slate-400' : ''}>{line.text}</span>
                    </label>
                    {NOTE[line.status] ? (
                      <p className="ml-6 text-xs text-amber-300">
                        {NOTE[line.status]}
                        {line.reason ? ` : ${line.reason}` : line.old && line.old !== line.text ? ` : « ${line.old} »` : ''}
                        {line.status === 'contraire' ? '. Coche pour prendre la nouvelle à la place ; sinon l’ancienne reste.' : ''}
                      </p>
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}

/** Réglages → Moi → Ce que Jarvis sait de moi : « Ajouter depuis un fichier » (carte 09i). */
export function SouvenirImport({ onChange }: { onChange: () => void }) {
  const [opened, setOpened] = useState<{ file: string; lines: ImportLine[]; self?: string; maybe?: string } | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const run = (work: () => Promise<void>): void => {
    setBusy(true);
    setNotice('');
    void work()
      .catch((error: unknown) => setNotice(`Je n’ai pas pu le faire : ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => setBusy(false));
  };
  const toggle = (id: string): void =>
    setTicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const show = async (read: ReturnType<typeof window.jarvis.know.importOpen>, before?: readonly ImportLine[]): Promise<void> => {
    const result = await read;
    setOpened(result.ok ? result : null);
    if (result.ok) setTicked(before ? keepChoices(before, result.lines, ticked) : new Set(result.lines.filter((line) => line.ticked).map((line) => line.id)));
    else setNotice(result.error ?? '');
  };

  return (
    <div className="rounded-lg border border-white/10 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm text-slate-100">Ajouter depuis un fichier</p>
          <p className="text-xs leading-snug text-slate-400">Un fichier .md ou .txt, une ligne par souvenir. Tu choisis les lignes ; rien n’est retenu avant.</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="subtle"
          disabled={busy}
          onClick={() =>
            run(() => show(window.jarvis.know.importOpen()))
          }
        >
          Choisir
        </Button>
      </div>
      {opened ? (
        <>
          <p className="mt-2 text-xs text-slate-300">
            {opened.file} : {opened.lines.length} lignes, {ticked.size} cochées.{opened.self ? ` « ${opened.self} », dans ce fichier, c’est toi.` : ''}
          </p>
          {opened.maybe ? (
            <div className="mt-1 flex items-center justify-between gap-2 rounded border border-amber-300/40 px-2 py-1">
              <p className="text-xs text-amber-200">« {opened.maybe} », c’est toi ? Sans réponse, Jarvis croira que c’est quelqu’un d’autre.</p>
              <Button type="button" size="sm" variant="subtle" disabled={busy} onClick={() => run(() => show(window.jarvis.know.importMe(), opened.lines))}>
                Oui, c’est moi
              </Button>
            </div>
          ) : null}
          <ImportLines lines={opened.lines} ticked={ticked} onToggle={toggle} />
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setOpened(null)}>
              Annuler
            </Button>
            <Button
              type="button"
              size="sm"
              variant="subtle"
              disabled={busy || ticked.size === 0}
              onClick={() =>
                run(async () => {
                  const result = await window.jarvis.know.importApply([...ticked]);
                  setNotice(result.text);
                  if (result.ok) setOpened(null);
                  onChange();
                })
              }
            >
              Retenir ces lignes
            </Button>
          </div>
        </>
      ) : null}
      {notice ? (
        <p className="mt-1 text-xs text-slate-300" role="status">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
