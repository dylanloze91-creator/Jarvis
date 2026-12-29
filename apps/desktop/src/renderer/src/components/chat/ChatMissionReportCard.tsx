import { useState } from 'react';
import type { ChatMissionReportPayload } from '@jarvis/core';
import { Button } from '@/components/ui/button';

export function ChatMissionReportCard({
  data,
  busy,
  onApply,
  onRevert,
  onOpenFolder,
  onKeep,
  onDiscard,
}: {
  data: ChatMissionReportPayload;
  busy: boolean;
  onApply: () => Promise<string | null>;
  onRevert: () => Promise<string | null>;
  onOpenFolder: () => void;
  onKeep: () => Promise<string | null>;
  onDiscard: () => Promise<string | null>;
}) {
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const off = busy || working;
  // Une mission arrêtée avant d'écrire n'a rien à appliquer, garder ni jeter.
  const wrote = data.worktreePath !== null || data.applied || data.taskClosed !== null;
  const run = (action: () => Promise<string | null>): void => {
    setWorking(true);
    void action()
      .then(setNotice, (error: unknown) => setNotice(error instanceof Error ? error.message : String(error)))
      .finally(() => setWorking(false));
  };
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-emerald-400/20 bg-emerald-950/20 px-3 py-3" data-chat-mission="report">
      <p className="text-[13px] font-medium text-emerald-100">Rapport de mission</p>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-[11px] text-slate-200">{data.markdown}</pre>
      {wrote ? <div className="flex flex-wrap gap-2">
        {data.applied ? (
          data.canRevert ? (
            <Button size="sm" disabled={off} onClick={() => run(onRevert)}>
              Annuler l’application
            </Button>
          ) : null
        ) : (
          <Button size="sm" disabled={off || data.reverted || data.taskClosed === 'discarded'} onClick={() => run(onApply)}>
            Appliquer à mon projet
          </Button>
        )}
        <Button size="sm" variant="subtle" disabled={busy || !data.worktreePath} onClick={onOpenFolder}>
          Ouvrir le dossier
        </Button>
        <Button size="sm" variant="ghost" disabled={off || data.taskClosed !== null} onClick={() => run(onKeep)}>
          Garder
        </Button>
        <Button size="sm" variant="ghost" disabled={off || data.taskClosed !== null} onClick={() => run(onDiscard)}>
          Jeter
        </Button>
      </div> : null}
      {notice ? <p className="text-[12px] text-amber-200" data-mission-report-notice>{notice}</p> : null}
    </section>
  );
}
