import type { useAccueil } from '@/dashboard/useAccueil';
import type { Outil } from './outils';

/** Le reste des outils, et les demandes toutes prêtes (les cartes et les raccourcis du grand écran d'avant). */
export function Tout({
  outils,
  accueil: { visibleFunctions, visibleQuick, googleReady, runGoogle, ask },
  busy,
  onOutil,
  onFait,
}: {
  outils: Outil[];
  accueil: ReturnType<typeof useAccueil>;
  busy: boolean;
  onOutil: (outil: Outil) => void;
  /** Une demande est partie : la discussion revient devant. */
  onFait: () => void;
}) {
  // « Automatisation, bientôt » est déjà dans les outils.
  const demandes = [...visibleFunctions, ...visibleQuick].filter((one) => !one.soon);
  return (
    <div className="nuee-tout">
      <ul>
        {outils.map((one) => (
          <li key={one.id}>
            <button type="button" disabled={one.bientot} onClick={() => onOutil(one)}>
              <one.icone />
              <span>
                <b>{one.nom}</b>
                <small>{one.detail}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <h3>Demander tout de suite</h3>
      <div className="nuee-demandes">
        {demandes.map((one) => {
          const brancher = one.google === true && !googleReady;
          return (
            <button
              key={one.id}
              type="button"
              disabled={busy}
              title={brancher ? 'À connecter dans Réglages → Google' : (one.prompt ?? undefined)}
              onClick={() => {
                onFait();
                if (one.google) runGoogle(one.prompt);
                else if (one.prompt) ask(one.prompt);
              }}
            >
              <one.icon />
              {one.label}
              {brancher ? <small>à connecter</small> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
