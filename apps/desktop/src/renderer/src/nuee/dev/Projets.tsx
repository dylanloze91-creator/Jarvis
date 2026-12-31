import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FolderOpen, Play, Plus, Settings2, Trash2, X } from 'lucide-react';
import type { DeveloperApi, DeveloperState, ProjectView } from '../../../../shared/developerIpc';
import { etatProjet, missionEnCours } from './etat';

export type Act = (action: (api: DeveloperApi) => Promise<DeveloperState | void>) => void;

/** Les projets, leur état, et ce qu'on fait de chacun. « Logiciels branchés » viendra avec la prise universelle (15g). */
export function Projets({
  state,
  act,
  actif,
  onChoisir,
  onNouveau,
  onReglages,
  onEssayer,
  reglages,
}: {
  state: DeveloperState;
  act: Act;
  actif: string | null;
  onChoisir: (id: string | null) => void;
  onNouveau: () => void;
  onReglages: () => void;
  onEssayer: (projet: ProjectView) => void;
  reglages: boolean;
}) {
  const [fermesOuverts, setFermesOuverts] = useState(false);
  /** Le projet que l'on ferme alors que Jarvis y travaille : on le dit d'abord. */
  const [aFermer, setAFermer] = useState<string | null>(null);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const travail = missionEnCours(state.mission);
  useEffect(() => {
    if (!travail) return;
    setMaintenant(Date.now());
    const minuteur = window.setInterval(() => setMaintenant(Date.now()), 20_000);
    return () => window.clearInterval(minuteur);
  }, [travail]);
  const projets = state.projects ?? [];
  const ouverts = projets.filter((one) => !one.fermeLe);
  const fermes = projets.filter((one) => one.fermeLe);
  const fermer = (projet: ProjectView): void => {
    setAFermer(null);
    if (actif === projet.id) onChoisir(null);
    act((api) => api.closeProject(projet.id, true));
  };

  return (
    <aside className="nuee-projets no-drag" aria-label="Projets">
      <div className="nuee-projets-tete">
        <h2>Mes projets</h2>
        <button type="button" data-dev-new-project onClick={onNouveau}>
          <Plus /> Nouveau
        </button>
      </div>
      {state.projects === null ? <p>Je lis la liste…</p> : null}
      <ul>
        {ouverts.map((projet) => {
          const { ton, dit } = etatProjet(state, projet, maintenant);
          const choisi = projet.id === actif;
          return (
            <li key={projet.id} data-actif={choisi || undefined} data-dev-projet={projet.id}>
              <button type="button" className="nuee-projet" aria-expanded={choisi} title={projet.path} onClick={() => onChoisir(choisi ? null : projet.id)}>
                <i data-ton={ton} />
                <b>{projet.name}</b>
                <small>{dit}</small>
              </button>
              {choisi && aFermer === projet.id ? (
                <div className="nuee-projet-avis" role="alert">
                  <p>Jarvis y travaille encore. Il finit son travail, le projet est seulement rangé.</p>
                  <button type="button" onClick={() => fermer(projet)}>Fermer quand même</button>
                  <button type="button" onClick={() => setAFermer(null)}>Laisser ouvert</button>
                </div>
              ) : choisi ? (
                <div className="nuee-projet-gestes">
                  <button type="button" disabled={!projet.essai || state.busy} title={projet.essai ? ESSAI[projet.essai] : 'Rien à lancer dans ce projet : ouvre son dossier'} onClick={() => onEssayer(projet)}>
                    <Play /> Essayer
                  </button>
                  <button type="button" onClick={() => act((api) => api.openProjectFolder(projet.id))}>
                    <FolderOpen /> Dossier
                  </button>
                  {projet.kind === 'jarvis' ? null : (
                    <>
                      <button type="button" onClick={() => (state.mission?.projectId === projet.id && travail ? setAFermer(projet.id) : fermer(projet))}>
                        <X /> Fermer
                      </button>
                      <button type="button" className="nuee-supprimer" data-dev-supprimer={projet.id} onClick={() => act((api) => api.askProjectRemoval(projet.id))}>
                        <Trash2 /> Supprimer
                      </button>
                    </>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {fermes.length ? (
        <div className="nuee-fermes">
          <button type="button" aria-expanded={fermesOuverts} onClick={() => setFermesOuverts(!fermesOuverts)}>
            <ChevronDown /> Projets fermés <span>{fermes.length}</span>
          </button>
          {fermesOuverts
            ? fermes.map((projet) => (
                <button
                  key={projet.id}
                  type="button"
                  title="Le rouvrir"
                  onClick={() => {
                    act((api) => api.closeProject(projet.id, false));
                    onChoisir(projet.id);
                  }}
                >
                  {projet.name}
                </button>
              ))
            : null}
        </div>
      ) : null}
      <button type="button" className="nuee-projets-reglages" aria-pressed={reglages} data-dev-modeles onClick={onReglages}>
        <Settings2 /> Modèles et réglages
      </button>
    </aside>
  );
}

const ESSAI = {
  page: 'Ouvrir l’application à côté',
  programme: 'Lancer le programme, après ton accord',
  construire: 'La construire d’abord, après ton accord',
} as const;

/**
 * « Supprimer » : toujours cette carte, avec le nom, le chemin exact et le nombre de fichiers. Rien ne part sans le bouton
 * « Supprimer du PC », et tout est relu côté PC entre la carte et le clic.
 */
export function CarteSuppression({ state, act }: { state: DeveloperState; act: Act }) {
  const fiche = state.suppression!;
  const carte = useRef<HTMLDivElement>(null);
  const repondre = (choix: 'supprimer' | 'fermer' | 'annuler'): void => act((api) => api.answerProjectRemoval(fiche.id, choix));
  useEffect(() => {
    // « Annuler » a la main : la touche Entrée ne supprime jamais.
    carte.current?.querySelector<HTMLButtonElement>('[data-annuler]')?.focus();
    const touche = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || fiche.enCours) return;
      event.stopImmediatePropagation();
      repondre('annuler');
    };
    window.addEventListener('keydown', touche, true);
    return () => window.removeEventListener('keydown', touche, true);
  }, [fiche.id, fiche.enCours]);
  const le = fiche.modifieLe ? new Date(fiche.modifieLe).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  const titre = fiche.refus ? `« ${fiche.nom} » ne se supprime pas` : fiche.absent ? `« ${fiche.nom} » n’est plus sur ton PC` : `Supprimer « ${fiche.nom} » ?`;
  return (
    <div className="nuee-voile no-drag">
      <div ref={carte} className="nuee-suppression" role="alertdialog" aria-labelledby="suppression-titre" data-dev-suppression={fiche.refus ? 'refus' : fiche.absent ? 'absent' : 'demande'}>
        <h2 id="suppression-titre">{titre}</h2>
        <div className="nuee-suppression-corps">
          {fiche.change ? <p><b>Le dossier a changé depuis tout à l’heure : relis avant de choisir.</b></p> : null}
          {fiche.lecture ? (
            <p>Je compte ses fichiers…</p>
          ) : fiche.refus ? (
            <p>{fiche.refus} {fiche.partis === -1 ? 'Je ne sais pas si une partie est déjà dans la corbeille : regarde-la.' : fiche.partis ? `${fiche.partis} de ses fichiers sont déjà dans la corbeille : reprends-les là-bas.` : 'Rien n’a bougé.'}</p>
          ) : fiche.absent ? (
            <p>Son dossier n’existe plus à cet endroit. Je peux le retirer de la liste.</p>
          ) : (
            <p>
              Le projet quitte Jarvis <b>et ton PC</b> : {fiche.fichiers.toLocaleString('fr-FR')} fichier{fiche.fichiers > 1 ? 's' : ''}
              {le ? `, dernière modification le ${le}` : ''}.
            </p>
          )}
          <pre>{fiche.chemin}</pre>
          {fiche.aSavoir.length ? <ul>{fiche.aSavoir.map((ligne) => <li key={ligne}>{ligne}</li>)}</ul> : null}
          {fiche.lecture || fiche.refus || fiche.absent ? null : <p>Il part dans la corbeille de Windows. Tu peux l’y reprendre tant qu’elle n’est pas vidée.</p>}
        </div>
        <div className="nuee-suppression-choix">
          {fiche.lecture || fiche.refus ? null : (
            <button type="button" className="nuee-oui" disabled={fiche.enCours || state.busy} data-dev-supprimer-oui onClick={() => repondre('supprimer')}>
              {fiche.enCours ? 'Suppression…' : fiche.absent ? 'Retirer de la liste' : 'Supprimer du PC'}
            </button>
          )}
          <button type="button" disabled={fiche.enCours} onClick={() => repondre('fermer')}>Seulement fermer</button>
          <button type="button" disabled={fiche.enCours} data-annuler onClick={() => repondre('annuler')}>Annuler</button>
        </div>
      </div>
    </div>
  );
}
