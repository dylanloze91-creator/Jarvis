import {
  ORCHESTRA_TEAMS,
  QWEN4_DEFAULT_MODEL,
  qwen4ModelOf,
  SUGGESTED_ORCHESTRA,
  TEAM_SPECS,
  type ModelPlace,
  type OrchestraTeam,
  type Settings,
} from '@jarvis/core';
import { Wand2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Select, Toggle } from '@/components/ui/field';

type Orchestra = NonNullable<Settings['orchestra']>;

interface OrchestraSettingsProps {
  baseUrl: string;
  /** Modèle du chat, cerveau par défaut si la proposition n'est pas installée. */
  chatModel: string;
  value: Settings['orchestra'];
  onChange: (value: Orchestra) => void;
  /** Vrai quand l'onglet Modèle IA est ouvert : la liste des modèles est relue. */
  active?: boolean;
}

/**
 * 5.0.60 — chef d'orchestre. Le cerveau choisit l'équipe de chaque demande ; chaque équipe
 * a son modèle et ses seuls outils. Seuls les modèles installés sont proposés.
 */
export function OrchestraSettingsSection({ baseUrl, chatModel, value, onChange, active = true }: OrchestraSettingsProps) {
  const [installed, setInstalled] = useState<string[]>([]);
  const [score, setScore] = useState<{ line: string; advice: string } | null>(null);
  const [cartes, setCartes] = useState<{ wanted: boolean; state: string; detail: string } | null>(null);

  useEffect(() => {
    if (!active) return;
    void window.jarvis.settings
      .ollamaStatus(baseUrl)
      .then((status) => setInstalled(status.models.map((model) => model.name)))
      .catch(() => setInstalled([]));
  }, [baseUrl, active]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void window.jarvis.orchestra
      .routerScore()
      .then((next) => {
        if (!cancelled) setScore(next);
      })
      .catch(() => {
        if (!cancelled) setScore(null);
      });
    return () => {
      cancelled = true;
    };
  }, [active]);

  // « Une carte graphique par modèle » : l'état des deux serveurs de Jarvis (réglages enregistrés, pas le brouillon).
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const read = (): void => {
      void window.jarvis.orchestra
        .gpuSplitStatus()
        .then((next) => {
          if (!cancelled) setCartes(next);
        })
        .catch(() => {
          if (!cancelled) setCartes(null);
        });
    };
    read();
    // Les serveurs mettent quelques secondes à démarrer après « Enregistrer ».
    const timer = setInterval(read, 4_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active]);

  const suggestion = (): Orchestra => {
    const has = (model: string) => installed.length === 0 || installed.includes(model);
    const brain = has(SUGGESTED_ORCHESTRA.brain) ? SUGGESTED_ORCHESTRA.brain : chatModel;
    const teams: Orchestra['teams'] = {};
    for (const team of ORCHESTRA_TEAMS) {
      const assignment = SUGGESTED_ORCHESTRA.teams[team];
      if (assignment && has(assignment.model)) teams[team] = { ...assignment };
    }
    return { enabled: value?.enabled ?? true, brain, teams };
  };

  const current: Orchestra = value ?? { enabled: false, brain: '', teams: {} };
  const enable = (enabled: boolean): void => {
    onChange(value?.brain ? { ...current, enabled } : { ...suggestion(), enabled });
  };
  const setTeam = (team: OrchestraTeam, model: string, place: ModelPlace): void => {
    const teams = { ...(current.teams ?? {}) };
    if (model) teams[team] = { model, place };
    else delete teams[team];
    onChange({ ...current, teams });
  };
  const missing = (model: string) => installed.length > 0 && model !== '' && !installed.includes(model);
  const options = [...new Set([...installed, current.brain, ...Object.values(current.teams ?? {}).map((t) => t.model)])]
    .filter(Boolean)
    .sort();

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-white/8 bg-white/[0.02] p-3">
      <Toggle
        label="Chef d’orchestre"
        hint="Le cerveau lit chaque demande et la confie à une équipe : chaque équipe a son modèle et seulement ses outils. Les calculs sont faits par Jarvis lui-même, sans modèle. Coupé : Jarvis répond comme avant."
        checked={current.enabled}
        onChange={enable}
      />
      {current.enabled ? (
        <>
          <Field
            label="Quel cerveau ?"
            hint={`« 7B actuel » : les réglages ci-dessous, comme avant. « Qwen 4 » : un seul grand modèle (${QWEN4_DEFAULT_MODEL}, environ 37 Go, réparti sur les cartes graphiques et la mémoire) trie et répond pour toutes les équipes ; les réglages ci-dessous sont gardés pour le retour au 7B.`}
          >
            <Select
              data-settings-highlight="orchestra-cerveau"
              value={current.cerveau ?? 'actuel'}
              onChange={(event) => {
                const choice = event.target.value;
                if (choice === 'qwen4') {
                  onChange({ ...current, cerveau: 'qwen4' });
                  return;
                }
                const { cerveau: _removed, ...rest } = current;
                onChange(rest as Orchestra);
              }}
            >
              <option value="actuel">7B actuel ({current.brain || SUGGESTED_ORCHESTRA.brain})</option>
              <option value="qwen4">
                Qwen 4 ({qwen4ModelOf(current)}){missing(qwen4ModelOf(current)) ? ' (non installé)' : ''}
              </option>
            </Select>
          </Field>
          {current.cerveau !== 'qwen4' ? (
            <div data-settings-highlight="orchestra-tete">
              <Toggle
                label="Qwen 4 pour le travail lourd"
                hint={`Le 7B garde la parole ; pour un travail lourd où la vitesse ne compte pas (pièce 3D à concevoir, projet vidéo VX, comparer avant un achat, tâche pour la nuit), il passe la main à Qwen 4 (${qwen4ModelOf(current)}) et le dit. La première réponse peut prendre une à deux minutes.${missing(qwen4ModelOf(current)) ? ' Qwen 4 n’est pas installé : rien ne change tant qu’il manque.' : ''}`}
                checked={current.tete !== false}
                onChange={(on) => {
                  if (on) {
                    const { tete: _removed, ...rest } = current;
                    onChange(rest as Orchestra);
                    return;
                  }
                  onChange({ ...current, tete: false });
                }}
              />
            </div>
          ) : null}
          <div data-settings-highlight="orchestra-outils3d">
            <Toggle
              label="Outils 3D"
              hint="Qwen 4 dessine lui-même les pièces que l’atelier ne sait pas faire (queue d’aronde, patte de fixation, inserts…), avec FreeCAD, les jeux d’emboîtement du rover et le tranchage. L’atelier garde ses pièces et l’envoi à l’imprimante. Éteint : seulement l’atelier, comme avant."
              checked={current.outils3d !== false}
              onChange={(on) => {
                if (on) {
                  const { outils3d: _removed, ...rest } = current;
                  onChange(rest as Orchestra);
                  return;
                }
                onChange({ ...current, outils3d: false });
              }}
            />
          </div>
          <div data-settings-highlight="orchestra-exemples">
            <Toggle
              label="Mode « exemples »"
              hint="À chaque demande, Jarvis montre à l’équipe qui répond quelques phrases proches, dites à ta façon, avec ce qu’il fallait faire. Éteint : les consignes d’avant."
              checked={current.exemples !== false}
              onChange={(on) => {
                if (on) {
                  const { exemples: _removed, ...rest } = current;
                  onChange(rest as Orchestra);
                  return;
                }
                onChange({ ...current, exemples: false });
              }}
            />
          </div>
          <div data-settings-highlight="orchestra-comprendre">
            <Toggle
              label="Comprendre avant d’agir"
              hint="Un ordre simple part tout de suite. Pour une phrase moins nette, Jarvis la lit en entier avant de choisir quoi faire, et demande s’il hésite. Un peu plus lent sur ces phrases-là. Éteint : comme avant."
              checked={current.comprendre === true}
              onChange={(on) => {
                if (!on) {
                  const { comprendre: _removed, ...rest } = current;
                  onChange(rest as Orchestra);
                  return;
                }
                onChange({ ...current, comprendre: true });
              }}
            />
          </div>
          <div data-settings-highlight="orchestra-discussion">
            <Toggle
              label="Même discussion partout"
              hint="Le PC, le téléphone, Siri et les enceintes suivent la même discussion : tu commences sur l’un, tu continues sur l’autre. « Nouvelle discussion » en ouvre une neuve pour tous ; après six heures sans rien dire, la phrase suivante en ouvre une aussi. Éteint : une discussion par appareil, comme avant."
              checked={current.discussionCommune !== false}
              onChange={(on) => {
                if (on) {
                  const { discussionCommune: _removed, ...rest } = current;
                  onChange(rest as Orchestra);
                  return;
                }
                onChange({ ...current, discussionCommune: false });
              }}
            />
          </div>
          <div data-settings-highlight="orchestra-retenir">
            <Toggle
              label="Retenir tout seul"
              hint="Après une discussion, quand il n’a rien d’autre à faire, Jarvis note ce que tu as dit de durable sur toi ou tes projets (« ma sœur est allergique aux arachides »). Jamais un mail, un texte collé, ton presse-papiers ni un mot de passe. Tout se voit, se corrige et s’efface dans Moi → Ce que Jarvis sait de moi. Éteint : il ne retient que ce que tu lui demandes."
              checked={current.retenir !== false}
              onChange={(on) => {
                const { retenir: _removed, ...rest } = current;
                onChange(on ? (rest as Orchestra) : { ...current, retenir: false });
              }}
            />
          </div>
          <div data-settings-highlight="orchestra-recettes">
            <Toggle
              label="Proposer des recettes"
              hint="Après une demande en plusieurs étapes réussie, Jarvis demande une fois « Je garde la recette ? ». Rien n’est gardé sans ton oui. « Fais la recette… pour Dupont » refait ensuite les mêmes étapes, avec toutes tes confirmations. Tout se voit dans Moi → Ce que Jarvis sait de moi. Éteint : ni proposées, ni refaites."
              checked={current.recettes !== false}
              onChange={(on) => {
                const { recettes: _removed, ...rest } = current;
                onChange(on ? (rest as Orchestra) : { ...current, recettes: false });
              }}
            />
          </div>
          <div data-settings-highlight="orchestra-cartes">
            <Toggle
              label="Une carte graphique par modèle"
              hint={`Pour un PC à deux cartes graphiques. Le cerveau qui parle et Qwen 4 ont chacun leur carte : ils ne se gênent plus. Le cerveau qui parle prend la petite carte s’il y tient en entier, sinon la grande ; Qwen 4 prend l’autre. Jarvis lance pour ça deux serveurs de modèles à lui, après « Enregistrer » ; ton Ollama habituel n’est pas touché. Éteint : un seul serveur, comme avant.${
                current.cartes === 'separees' && cartes?.wanted ? ` État : ${cartes.detail}` : ''
              }`}
              checked={current.cartes === 'separees'}
              onChange={(on) => {
                if (on) {
                  onChange({ ...current, cartes: 'separees' });
                  return;
                }
                const { cartes: _removed, ...rest } = current;
                onChange(rest as Orchestra);
              }}
            />
          </div>
          <Field
            label="Cerveau (choisit l’équipe, garde la carte graphique)"
            hint="Un 7B est conseillé : assez fin pour bien trier, assez léger pour rester chargé. Si un trieur est choisi ci-dessous, c’est lui qui trie ; le cerveau garde la conversation."
          >
            <Select value={current.brain} onChange={(event) => onChange({ ...current, brain: event.target.value })}>
              {options.map((model) => (
                <option key={model} value={model}>
                  {model}
                  {missing(model) ? ' (non installé)' : ''}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Trieur (optionnel)"
            hint="Petit modèle entraîné par vous (`jarvis-trieur`) : plus rapide pour choisir l’équipe. Laissez vide pour que le cerveau trie."
          >
            <Select
              value={current.router?.model ?? ''}
              onChange={(event) => {
                const model = event.target.value;
                if (!model) {
                  const { router: _removed, ...rest } = current;
                  onChange(rest as Orchestra);
                  return;
                }
                onChange({
                  ...current,
                  router: { model, place: current.router?.place ?? 'carte' },
                });
              }}
            >
              <option value="">Le cerveau trie</option>
              {options.map((model) => (
                <option key={`router-${model}`} value={model}>
                  {model}
                  {missing(model) ? ' (non installé)' : ''}
                </option>
              ))}
            </Select>
            {score ? (
              <p className="mt-2 text-xs leading-snug text-slate-300">
                {score.line} {score.advice}
              </p>
            ) : null}
            {current.router ? (
              <Select
                className="mt-2"
                value={current.router.place}
                onChange={(event) =>
                  onChange({
                    ...current,
                    router: { ...current.router!, place: event.target.value as ModelPlace },
                  })
                }
              >
                <option value="carte">Carte graphique</option>
                <option value="processeur">Processeur</option>
              </Select>
            ) : null}
          </Field>

          <Field
            label="Dossier des données du trieur"
            hint="Ex. C:\dev\jarvis-data\trieur — y sera écrit valide.jsonl quand vous validez une équipe sous la pastille."
          >
            <input
              className="w-full rounded-md border border-white/10 bg-black/20 px-2 py-1.5 text-sm text-slate-100"
              value={current.trieurDataDir ?? ''}
              placeholder="Laisser vide pour ne pas enregistrer"
              onChange={(event) => {
                const trieurDataDir = event.target.value;
                if (!trieurDataDir.trim()) {
                  const { trieurDataDir: _dir, teamValidation: _tv, ...rest } = current;
                  onChange(rest as Orchestra);
                  return;
                }
                onChange({ ...current, trieurDataDir });
              }}
            />
          </Field>
          <Toggle
            label="Proposer la validation des équipes"
            hint="Sous chaque pastille d’équipe (fenêtre et téléphone) : ✓ pour confirmer, Changer pour corriger. Rien n’est demandé si vous ne touchez pas."
            checked={Boolean(current.teamValidation && current.trieurDataDir?.trim())}
            disabled={!current.trieurDataDir?.trim()}
            onChange={(teamValidation) => onChange({ ...current, teamValidation })}
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium tracking-wide text-slate-400 uppercase">Équipes</span>
              <Button size="sm" variant="ghost" onClick={() => onChange(suggestion())}>
                <Wand2 className="size-3.5" />
                Proposition pour ce PC
              </Button>
            </div>
            {ORCHESTRA_TEAMS.filter((team) => team !== 'tete').map((team) => {
              const assignment = current.teams?.[team];
              return (
                <div key={team} className="grid grid-cols-[1fr_1.4fr_0.9fr] items-center gap-2">
                  <span className="text-sm text-slate-200" title={TEAM_SPECS[team].description}>
                    {TEAM_SPECS[team].label}
                  </span>
                  <Select
                    value={assignment?.model ?? ''}
                    onChange={(event) => setTeam(team, event.target.value, assignment?.place ?? 'processeur')}
                  >
                    <option value="">Le cerveau</option>
                    {options.map((model) => (
                      <option key={model} value={model}>
                        {model}
                        {missing(model) ? ' (non installé)' : ''}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={assignment ? assignment.place : 'carte'}
                    disabled={!assignment}
                    onChange={(event) => assignment && setTeam(team, assignment.model, event.target.value as ModelPlace)}
                  >
                    <option value="carte">Carte graphique</option>
                    <option value="processeur">Processeur</option>
                  </Select>
                </div>
              );
            })}
            <p className="text-xs leading-snug text-slate-500">
              « Processeur » laisse la carte au cerveau : pas de rechargement entre deux demandes, mais une
              réponse plus lente pour les gros modèles. N’oublie pas d’enregistrer.
            </p>
          </div>
        </>
      ) : null}
    </div>
  );
}
