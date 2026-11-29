import { useState } from 'react';

/**
 * Sous une réponse de « l'assistant qui sait » : « Ça a marché » et « C'était faux ».
 * « Ça a marché » : la réponse devient la plus sûre du carnet. « C'était faux » : elle n'est plus
 * jamais redonnée, et le raté part au carnet des ratés.
 */
export function SavoirRetour({
  entreeId,
  conversationId,
  retour: initial,
  ia,
}: {
  entreeId: string;
  conversationId: string | null;
  retour?: 'marche' | 'faux';
  ia?: boolean;
}) {
  const [retour, setRetour] = useState<'marche' | 'faux' | null>(initial ?? null);
  const [erreur, setErreur] = useState('');
  const api = window.jarvis.savoir;
  if (!api) return null;

  const noter = (valeur: 'marche' | 'faux'): void => {
    setErreur('');
    api
      .retour(entreeId, valeur, conversationId ?? undefined)
      .then(() => setRetour(valeur))
      .catch(() => setErreur('Je n’ai pas pu le noter.'));
  };

  return (
    <div className="tool-row">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
        {ia ? <span className="rounded border border-amber-400/30 px-1.5 py-0.5 text-amber-200">Écrit par Claude</span> : null}
        {retour === 'marche' ? (
          <span>Noté : ça a marché. Je m’en souviendrai.</span>
        ) : retour === 'faux' ? (
          <span>Noté : c’était faux. Je ne redonnerai plus cette réponse.</span>
        ) : (
          <>
            <button type="button" className="rounded border border-white/10 px-2 py-0.5 hover:bg-white/8 hover:text-slate-100" onClick={() => noter('marche')}>
              Ça a marché
            </button>
            <button type="button" className="rounded border border-white/10 px-2 py-0.5 hover:bg-white/8 hover:text-slate-100" onClick={() => noter('faux')}>
              C’était faux
            </button>
          </>
        )}
        {erreur ? <span className="text-rose-300">{erreur}</span> : null}
      </div>
    </div>
  );
}
