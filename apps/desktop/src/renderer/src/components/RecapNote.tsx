import { useEffect, useState } from 'react';
import { RECAP_SECTIONS, recapIsEmpty, type ConversationRecap } from '@jarvis/core';
import { ConfirmButton } from '@/components/ui/confirmButton';

/** Ce que Jarvis retient du début de cette discussion, à lire ou à effacer. `turn` change à chaque réponse. */
export function RecapNote({ conversationId, turn }: { conversationId: string | null; turn: unknown }) {
  const [recap, setRecap] = useState<ConversationRecap | null>(null);

  useEffect(() => {
    let current = true;
    const read = (): void => {
      if (!conversationId) return setRecap(null);
      void window.jarvis.history
        .recap(conversationId)
        .then((next) => current && setRecap(next))
        .catch(() => undefined);
    };
    read();
    // Il s'écrit quelques secondes après la réponse.
    const later = window.setTimeout(read, 20_000);
    return () => {
      current = false;
      window.clearTimeout(later);
    };
  }, [conversationId, turn]);

  if (!recap || !conversationId) return null;
  return <RecapLines recap={recap} onClear={() => void window.jarvis.history.clearRecap(conversationId).then(() => setRecap(null))} />;
}

export function RecapLines({ recap, onClear }: { recap: ConversationRecap; onClear: () => void }) {
  if (recapIsEmpty(recap)) return null;
  return (
    <details className="no-drag mx-3 mb-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/70">
      <summary className="cursor-pointer text-white/55">Le début de la discussion, en résumé</summary>
      {RECAP_SECTIONS.filter(({ key }) => recap[key].length).map(({ key, label }) => (
        <div key={key} className="mt-2">
          <p className="text-white/45">{label}</p>
          <ul className="list-disc pl-4">
            {recap[key].map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ))}
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-white/45">Jarvis s’en sert pour se souvenir. Tes messages sont tous gardés.</p>
        <ConfirmButton label="Effacer le résumé" onConfirm={onClear} />
      </div>
    </details>
  );
}
