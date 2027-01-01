import { useEffect, useRef, useState } from 'react';
import { memoryRetrievalEnabled, skillLibraryEnabled, type DeveloperSettings } from '@jarvis/core';
import {
  Download,
  FolderSearch,
  HardDrive,
  Loader2,
  PackageOpen,
  ShieldOff,
  Square,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Toggle } from '@/components/ui/field';
import { useDeveloper } from '@/hooks/useDeveloper';
import { CommandTester } from './CommandTester';
import { DeveloperConfirmationCard } from './DeveloperConfirmationCard';
import { CodeModelPicker } from './model/CodeModelPicker';
import { CheckList, SectionTitle, StepTimeline } from './parts';

function LearningCycle() {
  const [line, setLine] = useState<string | null>(null);
  const [rows, setRows] = useState<string[]>([]);
  const refresh = (): void => {
    void window.jarvis.localLearning.snapshot().then((snap) => {
      const m = snap.metrics;
      setLine(
        [
          snap.line,
          m.waiting ? `${m.waiting} fiche(s) en attente` : 'aucune fiche en attente',
          m.missionSuccessRate === null
            ? null
            : `${Math.round(m.missionSuccessRate * 100)} % de missions réussies`,
          `${m.errorsSeen} erreur(s) vues, ${m.repeatResolved} corrigée(s)`,
          `${m.reused} réutilisation(s)`,
          m.webOfficialShare === null
            ? 'pas encore de source web'
            : `${Math.round(m.webOfficialShare * 100)} % de sources officielles`,
        ]
          .filter(Boolean)
          .join(' · '),
      );
      setRows(
        snap.records.slice(0, 6).map((item) => `${item.status} · ${item.type} · ${item.content.slice(0, 90)}`),
      );
    });
  };
  useEffect(() => {
    refresh();
  }, []);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="subtle" onClick={() => void window.jarvis.localLearning.train().then(() => refresh())}>
          Cycle d’apprentissage
        </Button>
        <Button
          size="sm"
          variant="subtle"
          onClick={() => void window.jarvis.localLearning.rollback().then(() => refresh())}
        >
          Restaurer l’adaptateur précédent
        </Button>
      </div>
      {line ? <p className="text-xs leading-snug text-slate-400">{line}</p> : null}
      {rows.map((row) => (
        <p key={row} className="text-xs text-slate-300">
          {row}
        </p>
      ))}
    </div>
  );
}

interface Props {
  developer: DeveloperSettings;
  /** Enregistre tout de suite (comme le choix du micro) : les actions en dépendent. */
  onSave: (next: DeveloperSettings) => void;
  /** `general` : interrupteur seul ; `advanced` : réglages techniques (onglet caché). */
  surface?: 'general' | 'advanced';
  onOpenAdvanced?: () => void;
  /** La confirmation est affichée dans le panneau latéral de l’onglet Développeur. */
  hideInlineConfirmation?: boolean;
}

export function DeveloperSettingsSection({
  developer,
  onSave,
  surface = 'general',
  onOpenAdvanced,
  hideInlineConfirmation = false,
}: Props) {
  const { state, error, act } = useDeveloper(developer.enabled);
  const [path, setPath] = useState(developer.repoPath);
  const [worktreeRoot, setWorktreeRoot] = useState(developer.worktreeRoot);
  useEffect(() => {
    if (state && !path) setPath(state.repoPath || state.suggestedPath);
  }, [state, path]);
  const savedPath = useRef('');
  useEffect(() => {
    // Une fois par dossier : un réglage que Jarvis refuse de garder ne relance pas l'enregistrement sans fin.
    if (!state?.repo?.ok || !state.repoPath || state.repoPath === developer.repoPath || savedPath.current === state.repoPath) return;
    savedPath.current = state.repoPath;
    onSave({ ...developer, repoPath: state.repoPath });
  }, [state?.repo?.ok, state?.repoPath, developer, onSave]);

  // La liste des modèles n'est lue qu'à la demande : sans elle, il n'y a rien à choisir.
  const listed = Boolean(state?.model.ollamaModelsAt);
  const ready = surface === 'advanced' && developer.enabled && state !== null;
  useEffect(() => {
    if (ready && !listed) act((api) => api.refreshOllamaModels());
  }, [ready, listed, act]);

  const busy = state?.busy ?? false;
  const folderMissing =
    state?.repo?.checks.some((check) => check.id === 'folder' && check.status === 'fail') ?? false;
  return (
    <div className="flex flex-col gap-4" data-developer-settings>
      {surface === 'general' ? (
        <>
          <p className="text-xs leading-snug text-slate-400">
            Construire des applications, jeux et outils sur ton PC via le mode « Jarvis développeur »
            (projets + chat). Coupé, le classique, la voix et le reste ne changent pas.
          </p>
          <Toggle
            label="Activer Jarvis développeur"
            hint="Désactivé par défaut. Après « Jarvis », tout reste dans la même discussion : classique ou projet selon ta phrase."
            checked={developer.enabled}
            onChange={(enabled) => onSave({ ...developer, enabled })}
          />
          {developer.enabled ? (
            <Toggle
              label="Lancer les missions depuis la discussion"
              hint="Nécessite aussi le chef d’orchestre (Réglages → Modèle IA). Coupé : le chat reste comme avant."
              checked={developer.chatMissions === true}
              onChange={(chatMissions) => onSave({ ...developer, chatMissions })}
            />
          ) : null}
          {developer.enabled ? (
            <Toggle
              label="Boucle libre (à l’essai)"
              hint="Pour « modifier » et « corriger » : le modèle lit, écrit, lance et corrige tout seul dans une copie, sans plan à valider. Jarvis vérifie avant de dire que c’est fini. Ta copie ne change qu’avec « Appliquer »."
              checked={developer.boucleLibre === true}
              onChange={(boucleLibre) => onSave({ ...developer, boucleLibre })}
            />
          ) : null}
          {developer.enabled && onOpenAdvanced ? (
            <Button type="button" size="sm" variant="subtle" onClick={onOpenAdvanced}>
              Copie de travail, modèle, environnement…
            </Button>
          ) : null}
        </>
      ) : (
        <p className="text-xs leading-snug text-slate-500">
          Réglages techniques : modèle qui code, copie de travail, environnement, copies isolées.
          L’usage quotidien reste la discussion (liste des projets à gauche, fil au centre).
        </p>
      )}

      {surface === 'advanced' && developer.enabled && state ? (
        <CodeModelPicker developer={developer} model={state.model} onSave={onSave} onRefresh={() => act((api) => api.refreshOllamaModels())} />
      ) : null}

      {surface === 'advanced' && developer.enabled && state ? (
        <details open className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2.5">
          <summary className="cursor-pointer text-xs font-medium text-slate-300">
            Réglages avancés (copie, tests…)
          </summary>
          <div className="mt-3 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <SectionTitle>Copie de travail</SectionTitle>
            <Field label="Dossier" hint={`Conseillé : ${state.suggestedPath}, hors de OneDrive.`}>
              <Input
                value={path}
                onChange={(event) => setPath(event.target.value)}
                spellCheck={false}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => act((api) => api.detect())}>
                <FolderSearch className="size-3.5" /> Détecter
              </Button>
              <Button
                size="sm"
                disabled={busy || !path.trim()}
                onClick={() => act((api) => api.validate(path))}
              >
                Vérifier ce dossier
              </Button>
            </div>
            {state.repo ? <CheckList checks={state.repo.checks} /> : null}
          </div>

          <div className="flex flex-col gap-2">
            <SectionTitle>Environnement</SectionTitle>
            <div>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => act((api) => api.checkEnvironment())}
              >
                <HardDrive className="size-3.5" /> Vérifier Git, Node et le disque
              </Button>
            </div>
            {state.environment ? <CheckList checks={state.environment.checks} /> : null}
          </div>

          <div className="flex flex-col gap-2">
            <SectionTitle>Préparer</SectionTitle>
            <p className="text-xs leading-snug text-slate-500">
              Chaque action affiche une carte avec la commande exacte et attend ton accord. Git et
              Node, c’est toi qui les installes.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={
                  busy || (state.repo?.ok ?? false) || (!folderMissing && state.repo !== null)
                }
                onClick={() => act((api) => api.clone(path))}
              >
                <Download className="size-3.5" /> Cloner le code dans {path || state.suggestedPath}
              </Button>
              <Button
                size="sm"
                disabled={busy || !state.repo?.ok}
                onClick={() => act((api) => api.install())}
              >
                <PackageOpen className="size-3.5" /> Installer les dépendances (npm ci)
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2" data-developer-worktrees>
            <SectionTitle>Copies isolées des tâches</SectionTitle>
            <Field
              label="Dossier"
              hint="Une copie par tâche (environ 1,1 Go avec ses dépendances), sur une branche jarvis-dev/*. Ta copie de travail ne change qu’avec « Appliquer », après ta confirmation."
            >
              <Input
                value={worktreeRoot}
                placeholder={state.worktreeRoot}
                onChange={(event) => setWorktreeRoot(event.target.value)}
                onBlur={() => {
                  if (worktreeRoot.trim() !== developer.worktreeRoot)
                    onSave({ ...developer, worktreeRoot: worktreeRoot.trim() });
                }}
                spellCheck={false}
              />
            </Field>
          </div>

          {state.confirmation && !hideInlineConfirmation ? (
            <DeveloperConfirmationCard
              confirmation={state.confirmation}
              onRespond={(id, ok) => act((api) => api.respondConfirmation(id, ok))}
            />
          ) : null}
          {state.task && state.task.kind !== 'analyze' ? (
            <div className="flex flex-col gap-2 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5">
              <div className="flex items-center gap-2 text-[13px] text-slate-200">
                {busy ? <Loader2 className="size-3.5 animate-spin text-cyan-300" /> : null}
                {state.task.title}
                {busy ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto"
                    onClick={() => act((api) => api.cancel())}
                  >
                    <Square className="size-3" /> Annuler
                  </Button>
                ) : null}
              </div>
              <StepTimeline steps={state.task.steps} />
              {state.task.log.length ? (
                <pre className="max-h-32 overflow-auto rounded bg-black/40 p-2 font-mono text-[10px] text-slate-400">
                  {state.task.log.slice(-8).join('\n')}
                </pre>
              ) : null}
              {state.task.message ? (
                <p className="text-xs text-slate-300">{state.task.message}</p>
              ) : null}
            </div>
          ) : null}
          {state.notice ? <p className="text-xs leading-snug text-accent">{state.notice}</p> : null}
          {error ? (
            <p role="alert" className="text-xs text-rose-200">
              {error}
            </p>
          ) : null}

          <Toggle
            label="Mémoriser les solutions validées"
            hint="Après une modification réussie (tests verts), enregistre une fiche locale. Coupé : aucune nouvelle fiche. Une correction du chat est reprise tout de suite, sans attendre un entraînement."
            checked={developer.knowledgeLearning !== false}
            onChange={(on) => onSave({ ...developer, knowledgeLearning: on })}
          />
          <Toggle
            label="Récupération de la mémoire"
            hint="Indépendante de la bibliothèque. Un indice n’est proposé que si sa ligne est dans le fichier courant. Sinon rien n’est injecté. Les fiches restent enregistrées."
            checked={memoryRetrievalEnabled(developer)}
            onChange={(on) => onSave({ ...developer, memoryRetrieval: on })}
          />
          <Toggle
            label="Bibliothèque de compétences"
            hint="Indépendante de la mémoire. Une compétence n’est lancée que si elle convient aux tests de ce fichier. Un échec la retire et ne la valide pas."
            checked={skillLibraryEnabled(developer)}
            onChange={(on) => onSave({ ...developer, skillLibrary: on })}
          />
          <Toggle
            label="Recherche web périodique"
            hint="Coupée par défaut. Trois sujets au plus, sans télécharger de code. Les pages restent des candidats, pas des ordres."
            checked={developer.periodicWebResearch === true}
            onChange={(on) => onSave({ ...developer, periodicWebResearch: on })}
          />
          <Field label="Sujets à surveiller" hint="Séparés par des virgules. Trois sont interrogés.">
            <Input
              value={(developer.watchTopics ?? []).join(', ')}
              onChange={(event) =>
                onSave({
                  ...developer,
                  watchTopics: event.target.value
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean)
                    .slice(0, 8),
                })
              }
              spellCheck={false}
            />
          </Field>
          <LearningCycle />

          <CommandTester />
          </div>
        </details>
      ) : null}

      {surface === 'advanced' && developer.enabled && !state ? (
        <p className="text-xs text-slate-500">Chargement des réglages développeur…</p>
      ) : null}

      {surface === 'advanced' ? (
      <div className="flex items-start gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2.5">
        <ShieldOff className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
        <p className="text-xs leading-snug text-slate-500">
          Jamais : publier sur GitHub (git push, npm publish, package:win:publish), supprimer en
          masse, toucher au système ou aux secrets, télécharger un modèle sans ton clic. Les outils
          de lecture ne voient ni .git/, ni node_modules, ni les fichiers de clés.
        </p>
      </div>
      ) : null}
    </div>
  );
}
