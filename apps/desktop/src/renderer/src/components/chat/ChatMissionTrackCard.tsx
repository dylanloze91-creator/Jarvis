import { useState } from 'react';
import { ROLE_LABELS, type ChatMissionTrackPayload } from '@jarvis/core';
import { cn } from '@/lib/utils';

type Step = ChatMissionTrackPayload['steps'][number];
const ACTOR_FR: Record<Step['actor'], string> = { ...ROLE_LABELS, USER: 'Toi', JARVIS: 'Jarvis' };
const STATUS_FR: Record<Step['status'], string> = {
  pending: 'à venir',
  running: 'en cours',
  waiting: 'attend ta réponse',
  done: 'fait',
  failed: 'raté',
  skipped: 'pas utile',
};

export function ChatMissionTrackCard({
  data,
  onAnswer,
  onCancel,
}: {
  data: ChatMissionTrackPayload;
  /** Une réponse par question, vides = continuer. Rend la phrase à montrer, s'il y en a une. */
  onAnswer?: (answers: string[]) => Promise<string | null>;
  onCancel?: () => Promise<string | null>;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const run = (action: () => Promise<string | null>): void => {
    setBusy(true);
    void action()
      .then(setNotice)
      .finally(() => setBusy(false));
  };

  return (
    <section className="rounded-xl border border-white/10 bg-black/25 px-3 py-2" data-chat-mission="track">
      <button
        type="button"
        className="flex w-full items-center justify-between text-left text-[12px] font-medium text-slate-200"
        onClick={() => setCollapsed((v) => !v)}
      >
        <span>Suivi de mission</span>
        <span className="text-slate-500">{collapsed ? '▸' : '▾'}</span>
      </button>
      {!collapsed ? (
        <ul className="mt-2 space-y-1 text-[11px] text-slate-300">
          {data.steps.map((step) => (
            <li key={step.id} className={cn(step.status === 'running' && 'text-cyan-200')}>
              {ACTOR_FR[step.actor]} — {step.label}
              {step.detail ? ` : ${step.detail}` : ''} ({STATUS_FR[step.status]})
            </li>
          ))}
        </ul>
      ) : null}
      {data.status === 'cancelled' ? <p className="mt-2 text-[12px] text-slate-300">Mission annulée.</p> : null}
      {data.waitingQuestions.length > 0 && onAnswer ? (
        <form
          className="mt-2 flex flex-col gap-2 border-t border-white/10 pt-2"
          data-chat-mission-questions
          onSubmit={(event) => {
            event.preventDefault();
            run(() => onAnswer(data.waitingQuestions.map((_, index) => answers[index]?.trim() ?? '')));
          }}
        >
          <p className="text-[12px] font-medium text-amber-100">Jarvis a besoin de précisions</p>
          {data.waitingQuestions.map((question, index) => (
            <label key={question} className="flex flex-col gap-1 text-[12px] text-amber-50">
              {question}
              <input
                className="min-w-0 rounded border border-white/10 bg-black/40 px-2 py-1 text-[12px]"
                value={answers[index] ?? ''}
                maxLength={1000}
                disabled={busy}
                onChange={(event) => setAnswers({ ...answers, [index]: event.target.value })}
                placeholder="Ta réponse…"
              />
            </label>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="rounded bg-cyan-700/80 px-2 py-1 text-[12px]">
              Envoyer les réponses
            </button>
            <button type="button" disabled={busy} className="rounded px-2 py-1 text-[12px] text-slate-300" onClick={() => run(() => onAnswer([]))}>
              Continuer sans répondre
            </button>
          </div>
        </form>
      ) : null}
      {notice ? <p className="mt-2 text-[12px] text-amber-200">{notice}</p> : null}
      {onCancel && (data.status === 'running' || data.status === 'task' || data.status === 'waiting-answers') ? (
        <button
          type="button"
          disabled={stopping}
          data-chat-mission-cancel
          className="mt-2 rounded border border-white/15 px-2 py-1 text-[12px] text-slate-200"
          onClick={() => {
            setStopping(true);
            void onCancel()
              .then(setNotice)
              .finally(() => setStopping(false));
          }}
        >
          {stopping ? 'J’arrête…' : 'Annuler la mission'}
        </button>
      ) : null}
    </section>
  );
}
