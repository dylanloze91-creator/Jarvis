import { useEffect, useRef, useState, type ReactNode } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AppWindow, ArrowUp, Camera, Check, Code2, FolderOpen, Globe, Maximize2, Menu, Minimize2, RotateCw, Settings2, Square, Wrench, X } from 'lucide-react';
import { asksToCancelMission, codeModelWarning, REPO_PLACE, summarizeOllamaModelForDeveloper, type Settings } from '@jarvis/core';
import { VoiceBar } from '@/components/VoiceBar';
import { DeveloperConfirmationDock } from '@/components/developer/DeveloperConfirmationDock';
import { DeveloperInlineMissionPrompts } from '@/components/developer/DeveloperInlineMissionPrompts';
import { DeveloperTabSettingsSheet } from '@/components/developer/DeveloperTabSettingsSheet';
import { MissionGateCard } from '@/components/developer/mission/MissionGateCard';
import { MissionOfferCard } from '@/components/developer/mission/MissionOfferCard';
import { SupervisorAgentList } from '@/components/developer/mission/SupervisorAgentList';
import { CodeModelPicker } from '@/components/developer/model/CodeModelPicker';
import { DiffView } from '@/components/developer/task/DiffView';
import { TaskReport } from '@/components/developer/task/TaskReport';
import { TestResults } from '@/components/developer/task/TestResults';
import { followKey } from '@/components/developer/project/ProjectChatPanel';
import { useDeveloppeur } from '@/components/developer/useDeveloppeur';
import { cn } from '@/lib/utils';
import type { UseVoiceResult } from '@/voice/useVoice';
import type { DeveloperState, ProjectView } from '../../../../shared/developerIpc';
import { canRevertApply } from '../../../../shared/developerIpc';
import type { RuntimeStatus } from '../../../../shared/ipc';
import { aGarder, ETAPES, etapeMission, etatProjet, missionEnCours, verifie } from './etat';
import { CarteSuppression, Projets, type Act } from './Projets';

const DEPARTS = [
  { icone: AppWindow, nom: 'Une application Windows', debut: 'Crée une application Windows qui ' },
  { icone: Globe, nom: 'Un site', debut: 'Crée un site web qui ' },
  { icone: Wrench, nom: 'Un petit outil', debut: 'Crée un petit outil qui ' },
] as const;

/**
 * Le côté développement dans l'aspect Nuée (carte 18c) : les projets à gauche, la discussion au milieu, l'application qui
 * tourne à droite quand elle peut s'afficher. Le code est replié. Mêmes canaux que l'aspect d'avant.
 */
export function Developpement({
  grand,
  settings,
  status,
  voice,
  onAssistantReply,
  onSaved,
  pendingVoice,
  onPendingVoiceConsumed,
}: {
  grand: boolean;
  settings: Settings | null;
  status: RuntimeStatus | null;
  voice: UseVoiceResult;
  onAssistantReply: (text: string) => void;
  onSaved: (payload: { settings: Settings; status: RuntimeStatus }) => void;
  pendingVoice: string | null;
  onPendingVoiceConsumed: () => void;
}) {
  const [texte, setTexte] = useState('');
  const champ = useRef<HTMLTextAreaElement>(null);
  const dev = useDeveloppeur({ settings, status, onAssistantReply, onSaved, pendingVoice, onPendingVoiceConsumed, accueil: true, onVoixSansProjet: setTexte });
  const { state, act, project, codeModel, projectChat } = dev;
  const [cote, setCote] = useState<'code' | 'modeles' | null>(null);
  const [pageLarge, setPageLarge] = useState(false);
  /** Petite fenêtre : les projets couvrent la discussion, jamais une carte à valider. */
  const [tiroir, setTiroir] = useState(false);
  const bas = useRef<HTMLDivElement>(null);
  /** Le raté d'une création, déjà lu : « Nouveau » repart de l'accueil. */
  const [vue, setVue] = useState<string | null>(null);
  const mission = state?.mission ?? null;
  const travail = missionEnCours(mission);

  // Une demande venue de la discussion attend dans le champ : rien ne part tout seul sans projet.
  useEffect(() => {
    if (!pendingVoice?.trim() || dev.activeId || !state) return;
    setTexte(pendingVoice.trim());
    onPendingVoiceConsumed();
  }, [pendingVoice, dev.activeId, state !== null]);
  // Un travail en cours s'ouvre de lui-même : ses questions ne se cherchent pas.
  const ouvert = useRef('');
  useEffect(() => {
    if (!mission || !travail || ouvert.current === mission.id || !dev.projects.some((one) => one.id === mission.projectId)) return;
    ouvert.current = mission.id;
    dev.setSelectedId(mission.projectId);
  }, [mission?.id, travail, dev.projects]);

  // Fermé depuis la carte « Supprimer » ou ailleurs : il quitte l'écran. Rouvert, il y reste.
  const avant = useRef<{ id?: string; ferme: boolean }>({ ferme: false });
  useEffect(() => {
    const ferme = Boolean(project?.fermeLe);
    if (project && avant.current.id === project.id && !avant.current.ferme && ferme) dev.setSelectedId(null);
    avant.current = { id: project?.id, ferme };
  }, [project?.id, project?.fermeLe]);

  /** Ce qui attend un mot de lui n'arrive jamais sous un panneau. */
  const accord = Boolean(state?.confirmation || state?.suppression || state?.codeTask?.status === 'awaiting-approval' || mission?.status === 'waiting-answers');
  useEffect(() => {
    if (!accord) return;
    setTiroir(false);
    setPageLarge(false);
    if (!grand) setCote(null);
  }, [accord]);

  // Sa page se montre dès qu'il ouvre le projet, et de nouveau quand le travail est prêt, gardé ou annulé.
  const tache = state?.codeTask ?? null;
  const pretAGarder = Boolean(project && state && aGarder(state, project.id));
  const montrable = grand && (project?.essai === 'page' || pretAGarder) ? project!.id : null;
  const changement = `${pretAGarder}|${tache?.applied?.merge ?? ''}|${tache?.applied?.revertedAt ?? ''}`;
  useEffect(() => {
    if (state) act((api) => api.showProjectPage(montrable));
  }, [montrable, changement, state !== null]);
  useEffect(() => () => void window.jarvis.developer.showProjectPage(null).catch(() => undefined), []);
  const page = project && state?.page?.projetId === project.id ? state.page : null;

  const suivre = state && project ? `${followKey(state, project.id)}|${pretAGarder}|${mission?.status}` : '';
  useEffect(() => void bas.current?.scrollIntoView({ block: 'end' }), [suivre]);

  if (!state) return <div className="dash-loading">Chargement…</div>;

  const pret = project ? project.ok || project.kind === 'jarvis' : true;
  const annule = asksToCancelMission(texte);
  const partir = texte.trim().length >= (project ? 2 : 8) && pret && (!state.busy || annule);
  // Refusé (pas de modèle, demande trop grande…) : ce qu'il a écrit revient dans le champ.
  const envoyer = (capture = false): void => {
    if (!partir) return;
    const dit = texte.trim();
    const derniere = mission?.id;
    setTexte('');
    act(async (api) => {
      let suite: DeveloperState;
      if (project) {
        if (capture) await api.setProjectChatPreview(project.id, true);
        suite = await api.sendProjectChat(project.id, dit, capture);
        if (capture) suite = await api.setProjectChatPreview(project.id, false);
        if (suite.notice && !annule && !suite.projectChat?.messages.some((un) => un.role === 'user' && un.content === dit)) setTexte((neuf) => neuf || dit);
      } else if (annule) suite = await api.cancelMission();
      else {
        setVue(null);
        suite = await api.startMission('new-project', dit, false);
        if (!suite.mission || suite.mission.id === derniere) setTexte((neuf) => neuf || dit);
      }
      return suite;
    });
  };
  const essayer = (projet: ProjectView): void => {
    // La page se montre à côté de la discussion : il faut la grande fenêtre.
    if (!grand && projet.essai !== 'programme') void window.jarvis.window.setChrome('dashboard');
    setCote(null);
    act((api) => api.tryProject(projet.id));
  };
  const commencer = (debut: string): void => {
    setTexte(debut);
    champ.current?.focus();
  };
  const arreter = (): void => act((api) => (travail ? api.cancelMission() : api.cancel()));
  const etat = project ? etatProjet(state, project, Date.now()) : null;
  const alerteModele = settings && state.model.ollamaModelsAt ? codeModelWarning(settings.developer, state.model.ollamaModels) || (codeModel ? null : 'Aucun modèle choisi pour écrire le code : une mission ne partira pas.') : null;
  const change = tache?.diff ?? [];
  const plan = tache?.status === 'awaiting-approval';
  const refusee = state.missionGate && !state.missionGate.ok && (project || state.missionGate.kind === 'new-project') ? state.missionGate : null;
  // Une création arrêtée avant d'avoir son dossier, ou trop grande : elle se dit ici, jusqu'à « Nouveau ».
  const ratee = !project && !travail && mission && ['failed', 'cancelled'].includes(mission.status) && !dev.projects.some((one) => one.id === mission.projectId) ? mission : null;
  const aDire = refusee?.request ?? ratee?.id ?? null;
  const accueil = !project && !travail && !state.confirmation && !plan && (!aDire || aDire === vue);
  const messages = projectChat?.messages ?? [];

  const colonneProjets = (
    <Projets
      state={state}
      act={act}
      actif={project?.id ?? null}
      onChoisir={(id) => {
        dev.setSelectedId(id);
        setCote(null);
        setTiroir(false);
      }}
      onEssayer={essayer}
      onNouveau={() => {
        setVue(aDire);
        dev.setSelectedId(null);
        setCote(null);
        setTiroir(false);
        champ.current?.focus();
      }}
      reglages={cote === 'modeles'}
      onReglages={() => {
        setCote(cote === 'modeles' ? null : 'modeles');
        setTiroir(false);
      }}
    />
  );

  const saisie = (
    <>
      {alerteModele && !accord ? (
        <p className="nuee-dev-avis" role="alert" data-dev-notice>
          {alerteModele} <button type="button" onClick={() => setCote('modeles')}>Choisir</button>
        </p>
      ) : null}
      {(dev.error ?? state.notice) && !(accueil && !grand && alerteModele) ? (
        <p className="nuee-dev-avis" role="status" data-dev-notice>
          {dev.error ?? state.notice}
          {state.notice?.includes(REPO_PLACE) ? <button type="button" onClick={() => dev.setSettingsOpen(true)}>Choisir la copie de travail</button> : null}
        </p>
      ) : null}
      <div className="nuee-dev-champ">
        <textarea
          ref={champ}
          rows={1}
          value={texte}
          maxLength={4_000}
          aria-label="Ce que tu veux"
          placeholder={project ? (state.busy ? 'Il travaille. « Annule la mission » l’arrête' : 'Demande un changement, ou pose une question') : grand ? 'Décris ton idée, ou choisis un projet à gauche' : 'Décris ton idée'}
          onChange={(event) => setTexte(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            envoyer();
          }}
        />
        <button type="button" aria-label="Envoyer" title="Envoyer (Entrée)" disabled={!partir} onClick={() => envoyer()}>
          <ArrowUp />
        </button>
        {project?.template === 'web-game' && !state.busy ? (
          <button type="button" className="nuee-capture" aria-label="Envoyer avec une capture" title="Envoyer avec une capture de l’application" disabled={!partir} onClick={() => envoyer(true)}>
            <Camera />
          </button>
        ) : null}
      </div>
      <VoiceBar voice={voice} voiceEnabled={settings?.voice.enabled ?? false} />
    </>
  );

  const etapes = mission && travail && mission.status !== 'waiting-answers' && (!project || mission.projectId === project.id) ? etapeMission(mission) : null;
  const activite = projectChat?.activity ?? [];
  const direct = projectChat?.run && projectChat.run.phase !== 'idle' ? projectChat.run : null;
  const rapport = project && tache?.report && tache.id === mission?.taskId && (tache.projectId ?? 'jarvis') === project.id ? tache : null;

  return (
    <div className={cn('nuee-dev-vue', accueil && 'nuee-dev-accueil', !accueil && grand && (cote || page) && 'nuee-dev-trois')} data-developer-cursor data-dev-accueil={accueil || undefined}>
      {grand ? colonneProjets : null}
      {grand ? null : (
        <div className="nuee-dev-barre no-drag">
          <button type="button" aria-label="Mes projets" title="Mes projets" aria-expanded={tiroir} data-dev-tiroir onClick={() => setTiroir(!tiroir)}>
            <Menu />
          </button>
          <b>{project?.name ?? 'Développement'}</b>
          <small>{etat?.dit}</small>
          {state.busy && !etapes ? <button type="button" className="nuee-stop" onClick={arreter}><Square /> Stop</button> : null}
        </div>
      )}

      <section className="nuee-dev-fil no-drag" aria-label="Discussion du projet">
        {accueil ? (
          <div className="nuee-dev-depart">
            <h2>Qu’est-ce qu’on construit ?</h2>
            {saisie}
            <div className="nuee-dev-departs">
              {DEPARTS.map((one) => (
                <button key={one.nom} type="button" onClick={() => commencer(one.debut)}><one.icone /> {one.nom}</button>
              ))}
              <button type="button" disabled={state.busy} data-dev-import-project onClick={() => act((api) => api.openProjectFromPc())}><FolderOpen /> Ouvrir un dossier du PC</button>
            </div>
          </div>
        ) : (
          <>
            <div className="nuee-dev-messages">
              {project && messages.length === 0 && !travail && !rapport && !plan ? (
                <p className="nuee-dev-vide">{pret ? `Dis ce que tu veux changer dans « ${project.name} ». Jarvis te montre avant de garder.` : etat!.dit}</p>
              ) : null}
              {messages.map((message) =>
                message.role === 'user' ? (
                  <div key={message.id} className="user-bubble">{message.content}</div>
                ) : (
                  <div key={message.id} className="markdown"><Markdown remarkPlugins={[remarkGfm]}>{message.content}</Markdown></div>
                ),
              )}
              {!project && mission && !refusee ? <div className="user-bubble">{mission.request}</div> : null}
              {direct ? (
                <div className="nuee-dev-carte" data-simple-run={direct.phase}>
                  <h3>{direct.result ?? direct.intent}</h3>
                  {direct.diff?.length ? <Repli titre={`Voir le code · ${fichiers(direct.diff.length)}`}><DiffView files={direct.diff} /></Repli> : null}
                  {direct.canRevert ? <button type="button" disabled={state.busy} onClick={() => act((api) => api.revertTask())}>Revenir en arrière</button> : null}
                </div>
              ) : null}
              {refusee ? (
                <MissionGateCard gate={refusee} busy={state.busy} onLaunch={(request) => act((api) => api.startMission(refusee.kind, request, false, refusee.kind === 'new-project' ? undefined : project?.id))} onEdit={commencer} />
              ) : null}
              {etapes ? (
                <div className="nuee-dev-carte" data-dev-mission-status>
                  <div className="nuee-dev-carte-tete">
                    <h3>{etapes.dit}</h3>
                    <button type="button" className="nuee-stop" data-dev-mission-cancel onClick={arreter}><Square /> Stop</button>
                  </div>
                  <ol className="nuee-etapes">
                    {ETAPES.map((nom, i) => <li key={nom} data-ou={i < etapes.rang ? 'fait' : i === etapes.rang ? 'ici' : undefined} aria-current={i === etapes.rang ? 'step' : undefined}>{nom}</li>)}
                  </ol>
                  {activite.length ? <p aria-live="polite">{activite.at(-1)}</p> : null}
                  {activite.length > 1 || mission?.agents?.length || tache?.runs.length ? (
                    <Repli titre="Tout le suivi">
                      {tache ? <p>Code écrit par {tache.model}.</p> : null}
                      <ol>{activite.map((ligne, i) => <li key={i}>{ligne}</li>)}</ol>
                      <SupervisorAgentList agents={mission?.agents ?? []} />
                      {tache?.runs.length ? <TestResults task={tache} /> : null}
                    </Repli>
                  ) : null}
                </div>
              ) : null}
              {mission && !travail && !rapport && mission.summary && (!project || mission.projectId === project.id) ? <p className="nuee-dev-fin">{mission.summary}</p> : null}
              {state.missionOffer && state.missionOffer.projectId === project?.id && !state.busy ? <MissionOfferCard offer={state.missionOffer} codeModel={codeModel} act={act} /> : null}
              <DeveloperInlineMissionPrompts state={state} act={act} />
              {rapport ? <Bilan state={state} projet={project!} act={act} page={grand && page && !cote ? (page.travail ? 'neuve' : 'ancienne') : null} onChanger={() => champ.current?.focus()} /> : null}
              <div ref={bas} />
            </div>
            {state.confirmation ? <DeveloperConfirmationDock confirmation={state.confirmation} onRespond={(id, ok) => act((api) => api.respondConfirmation(id, ok))} /> : null}
            {change.length && !(grand && page) && cote !== 'code' ? <button type="button" className="nuee-voir-code" onClick={() => setCote('code')}><Code2 /> Voir le code · {fichiers(change.length)}</button> : null}
            {saisie}
          </>
        )}
      </section>

      {cote ? (
        <aside className="nuee-dev-panneau no-drag" aria-label={cote === 'code' ? 'Le code qui change' : 'Modèles et réglages'}>
          <div className="nuee-volet-tete">
            <h2>{cote === 'code' ? 'Le code qui change' : 'Modèles et réglages'}</h2>
            <button type="button" aria-label="Fermer ce panneau" title="Fermer" onClick={() => setCote(null)}><X /></button>
          </div>
          <div className="nuee-dev-panneau-corps">
            {cote === 'code' ? <DiffView files={change} /> : settings ? <Modeles settings={settings} dev={dev} state={state} act={act} /> : null}
          </div>
        </aside>
      ) : page && grand ? (
        <aside className={cn('nuee-dev-page no-drag', pageLarge && 'nuee-dev-page-large')} aria-label="Ton application" data-dev-page>
          <div className="nuee-dev-page-tete">
            <h2>{page.travail ? 'Avec le changement' : 'Ton application'}</h2>
            <button type="button" title="La relancer" aria-label="La relancer" onClick={() => act((api) => api.showProjectPage(project!.id))}><RotateCw /></button>
            <button type="button" aria-pressed={pageLarge} onClick={() => setPageLarge(!pageLarge)}>{pageLarge ? <Minimize2 /> : <Maximize2 />} {pageLarge ? 'À côté' : 'En grand'}</button>
          </div>
          {/* Une autre origine que Jarvis, sans aucun de ses canaux : la page ne peut ni l'appeler, ni changer sa fenêtre. */}
          <iframe key={page.url} src={page.url} title={`Aperçu de ${project!.name}`} sandbox="allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-modals" />
          {change.length ? <button type="button" className="nuee-voir-code" onClick={() => setCote('code')}><Code2 /> Voir le code · {fichiers(change.length)}</button> : null}
        </aside>
      ) : null}

      {tiroir && !grand ? <div className="nuee-dev-tiroir">{colonneProjets}</div> : null}
      {state.suppression ? <CarteSuppression state={state} act={act} /> : null}
      {dev.settingsOpen && settings && status ? <DeveloperTabSettingsSheet settings={settings} status={status} onSaved={onSaved} onClose={() => dev.setSettingsOpen(false)} /> : null}
    </div>
  );
}

const fichiers = (n: number): string => (n > 1 ? `${n} fichiers` : '1 fichier');

function Repli({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <details className="nuee-repli">
      <summary>{titre}</summary>
      <div>{children}</div>
    </details>
  );
}

/** La fin d'une mission : ce qui a été vérifié, puis sa question. Tout le reste est replié. */
function Bilan({ state, projet, act, page, onChanger }: { state: DeveloperState; projet: ProjectView; act: Act; page: 'neuve' | 'ancienne' | null; onChanger: () => void }) {
  const tache = state.codeTask!;
  const garder = aGarder(state, projet.id);
  const preuves = verifie(state);
  const applique = tache.applied && tache.applied.revertedAt === null ? tache.applied : null;
  return (
    <>
      <div className="nuee-dev-bilan" data-dev-bilan={garder ? 'pret' : applique ? 'garde' : 'fini'}>
        <p>{state.mission?.summary ?? (garder ? 'C’est prêt.' : 'Le travail est fini.')}</p>
        {preuves.length ? <ul>{preuves.map((une) => <li key={une}><Check /> {une}</li>)}</ul> : null}
        <Repli titre="Le rapport complet">
          <TaskReport task={tache} busy={state.busy} onKeep={() => act((api) => api.keepTask())} onRollback={(sha) => act((api) => api.rollbackTask(sha))} onDiscard={() => act((api) => api.discardTask())} onApply={() => act((api) => api.applyTask())} onRevert={() => act((api) => api.revertTask())} />
        </Repli>
        {canRevertApply(tache.applied) ? <button type="button" disabled={state.busy} onClick={() => act((api) => api.revertTask())}>Revenir en arrière</button> : null}
      </div>
      {garder && !state.confirmation ? (
        <div className="nuee-dev-garder" data-dev-garder>
          <h3>Je le garde dans ton projet ?</h3>
          <p>{page === 'neuve' ? 'Essaie-le à droite d’abord si tu veux. ' : page === 'ancienne' ? 'À droite, c’est encore la version d’avant. ' : ''}Tu pourras revenir en arrière.</p>
          <div>
            <button type="button" className="nuee-oui" disabled={state.busy} onClick={() => act((api) => api.applyTask())}>Oui, garde</button>
            <button type="button" onClick={onChanger}>Change quelque chose</button>
            <button type="button" disabled={state.busy} onClick={() => act((api) => api.discardTask())}>Annule tout</button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Modeles({ settings, dev, state, act }: { settings: Settings; dev: ReturnType<typeof useDeveloppeur>; state: DeveloperState; act: Act }) {
  const { ollamaModels, ollamaListMessage } = state.model;
  const chat = settings.developer.chatModel ?? '';
  return (
    <>
      <CodeModelPicker developer={settings.developer} model={state.model} onSave={dev.saveDeveloper} onRefresh={() => act((api) => api.refreshOllamaModels())} />
      <h3>Modèle qui discute</h3>
      <p>Celui qui te répond ici. Il n’écrit pas le code d’une mission.</p>
      {ollamaModels.length ? (
        <ul className="nuee-dev-modeles">
          {[...ollamaModels].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((un) => (
            <li key={un.name}>
              <button type="button" aria-pressed={chat === un.name} disabled={state.busy} data-dev-chat-model={un.name} onClick={() => void dev.chooseChatModel(un.name)}>
                <b>{un.name}</b>
                <small>{summarizeOllamaModelForDeveloper(un.name, un)}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>{ollamaListMessage ?? 'Ollama ne répond pas, ou aucun modèle n’est installé.'}</p>
      )}
      <button type="button" className="nuee-voir-code" data-dev-open-settings onClick={() => dev.setSettingsOpen(true)}><Settings2 /> Tous les réglages</button>
    </>
  );
}
