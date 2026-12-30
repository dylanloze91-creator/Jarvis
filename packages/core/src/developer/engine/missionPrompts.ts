import type { ProjectProfile } from './projectProfile.js';
import type { SpecialistRole } from './roles.js';
import { CODE_MODEL_DEBUGGER_KNOWLEDGE } from '../codeModelKnowledge.js';
import {
  contradictsRequest,
  ROLE_FORMATS,
  type ArchitectOutput,
  type DebuggerOutput,
  type DocumentationOutput,
  type GoalOutput,
  type ReviewerOutput,
} from './specialistSchemas.js';
import { reviewContradictsVerdict } from '../fixProof.js';
import { DIAGNOSIS_PROOF_RULE } from '../taskMethod.js';
import { MEMORY_BLOCK_MAX } from './workSheet.js';

export const GOAL_MARKER = 'ÉTAPE : OBJECTIF';
export const DESIGN_MARKER = 'ÉTAPE : CONCEPTION';
export const REVIEW_MARKER = 'ÉTAPE : REVUE';
export const DIAGNOSE_MARKER = 'ÉTAPE : DIAGNOSTIC';

/** Questions avant de coder : 5 au plus (recommandation D10), aucune si rien ne manque. */
export const MAX_GOAL_QUESTIONS = 5;

/**
 * Contexte du REASONER quand la mission crée un projet (5.0.1) : le projet
 * n'existe pas encore, il ne faut pas lui donner le dépôt de Jarvis.
 */
export const NEW_PROJECT_CONTEXT = {
  promptContext:
    'Nouveau projet, pas encore créé, indépendant de Jarvis : l’ARCHITECTE choisira ensuite son gabarit (jeu dans le navigateur, outil en ligne de commande, application web, bibliothèque, appli Windows). Décris le résultat attendu, sans chemin de fichier, sans parler de Jarvis, d’Electron ni de leurs dossiers.',
} as const satisfies Pick<ProjectProfile, 'promptContext'>;

function head(
  role: SpecialistRole | 'GOAL',
  marker: string,
  project: Pick<ProjectProfile, 'promptContext'>,
): string {
  return `Tu es le spécialiste ${role === 'GOAL' ? 'REASONER' : role} de Jarvis Développeur. ${marker}.
${project.promptContext}
Réponds en français. Le format attendu est :
${ROLE_FORMATS[role]}`;
}

export function goalSystem(
  project: Pick<ProjectProfile, 'promptContext'>,
  maxQuestions = MAX_GOAL_QUESTIONS,
): string {
  return `${head('GOAL', GOAL_MARKER, project)}
Tu reformules la demande en un objectif vérifiable, avec des critères d'acceptation que l'on peut contrôler (fichier, test, commande).
Pose au plus ${maxQuestions} questions, et seulement si une information indispensable manque. Sinon, "questions" est vide.`;
}

export function goalPrompt(request: string): string {
  return `Demande de l'utilisateur :\n${request.trim()}`;
}

export interface MissionBrief {
  request: string;
  goal: GoalOutput | null;
  answers: Array<{ question: string; answer: string }>;
  memory?: string;
}

export function briefBlock(brief: MissionBrief): string {
  const lines = [`Demande : ${brief.request.trim()}`];
  if (brief.goal) {
    lines.push(`Objectif : ${brief.goal.goal}`);
    if (brief.goal.criteria.length) lines.push(`Critères : ${brief.goal.criteria.join(' ; ')}`);
    if (brief.goal.constraints.length)
      lines.push(`Contraintes : ${brief.goal.constraints.join(' ; ')}`);
  }
  for (const { question, answer } of brief.answers)
    if (answer.trim())
      lines.push(`Question : ${question}\nRéponse de l'utilisateur : ${answer.trim()}`);
  if (brief.memory?.trim())
    lines.push(`Mémoire du projet :\n${brief.memory.trim().slice(0, MEMORY_BLOCK_MAX)}`);
  return lines.join('\n');
}

const READ_ONLY =
  'Tu ne modifies rien : lis seulement les fichiers utiles avec les outils de lecture, en peu d’appels.';

export function designSystem(
  role: 'ARCHITECT' | 'DEBUGGER' | 'DOCUMENTATION',
  project: ProjectProfile,
): string {
  const task =
    role === 'ARCHITECT'
      ? 'Tu conçois la modification : modules et vrais fichiers concernés, technologies (locales d’abord), risques.'
      : role === 'DEBUGGER'
        ? 'Tu diagnostiques le bug : causes possibles avec le fichier concerné et la correction proposée, la plus probable en premier.'
        : 'Tu prépares la documentation : ce qu’il faut expliquer, et les seuls fichiers Markdown (.md) à créer ou modifier.';
  return `${head(role, DESIGN_MARKER, project)}
${task}
${READ_ONLY}`;
}

export function designPrompt(brief: MissionBrief): string {
  return briefBlock(brief);
}

/** Texte donné au plan de modification, à partir de la conception. */
export function designContext(
  role: 'ARCHITECT' | 'DEBUGGER' | 'DOCUMENTATION',
  output: ArchitectOutput | DebuggerOutput | DocumentationOutput,
  brief: MissionBrief,
): string {
  const lines = [
    'Contexte de la mission (préparé par les spécialistes, à respecter) :',
    briefBlock(brief),
  ];
  if (role === 'ARCHITECT') {
    const a = output as ArchitectOutput;
    lines.push(`Conception : ${a.architecture}`);
    for (const m of a.modules)
      lines.push(
        `- ${m.name}${m.responsibility ? ` : ${m.responsibility}` : ''}${m.files.length ? ` (${m.files.join(', ')})` : ''}`,
      );
    if (a.risks.length) lines.push(`Risques : ${a.risks.map((r) => r.risk).join(' ; ')}`);
  } else if (role === 'DEBUGGER') {
    const d = output as DebuggerOutput;
    lines.push('Diagnostic (une piste à vérifier dans le code, pas un ordre) :');
    for (const h of d.hypotheses)
      lines.push(`- ${h.cause}${h.file ? ` (${h.file})` : ''} → ${h.fix}`);
  } else {
    const doc = output as DocumentationOutput;
    lines.push(`Documentation : ${doc.summary}`);
    if (doc.filesChanged.length) lines.push(`Fichiers : ${doc.filesChanged.join(', ')}`);
    lines.push('Mission de documentation : ne crée ou ne modifie que des fichiers Markdown (.md).');
  }
  return lines.join('\n');
}

export function reviewSystem(project: ProjectProfile): string {
  return `${head('REVIEWER', REVIEW_MARKER, project)}
Tu relis un diff déjà testé, dans un appel séparé de la boucle qui a modifié les fichiers (tu ne partages pas sa conversation outils). Si tu es le même modèle que le codeur, ne te présente pas comme un relecteur humain indépendant.
Est « bloquant » : une confirmation retirée ou affaiblie, un secret en clair, une suppression de fichiers ou un lancement de processus non demandé, un envoi réseau non local, un critère de la mission non tenu. Le reste est « avertissement » ou « info ».
Une contrainte que tu invoques se cite mot pour mot entre « », telle qu'elle est écrite dans la demande, l'objectif ou les règles du projet. Pas écrite : ce n'est pas une contrainte, et cela ne bloque pas.
Dans chaque remarque, « contredit_la_demande » : « oui » seulement si le code fait autre chose que ce que la demande dit (résultat faux, règle de la demande non suivie), quelle que soit sa gravité ; sinon « non ».`;
}

/** Place laissée au travail des essais d'avant : le nouveau diff garde la sienne. */
const EARLIER_DIFF_MAX = 12_000;
const LOCKFILE = /(?:^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/;

/**
 * Les fichiers des essais d'avant, un par un : d'abord ceux que le nouveau diff touche aussi, jamais les
 * verrous de dépendances. Ce qui ne tient pas est nommé, pour que « pas montré » ne veuille pas dire « absent ».
 */
function earlierFiles(earlier: string, diff: string): { shown: string; hidden: string[] } {
  const files = earlier
    .split(/^(?=diff --git )/m)
    .filter((part) => part.trim())
    .map((part) => ({ part: part.trimEnd(), path: /^diff --git a\/.+ b\/(.+)$/m.exec(part)?.[1] ?? 'fichier' }))
    .filter((file) => !LOCKFILE.test(file.path));
  const touched = (path: string): number => (diff.includes(` b/${path}\n`) ? 0 : 1);
  let room = EARLIER_DIFF_MAX;
  const shown: string[] = [];
  const hidden: string[] = [];
  for (const file of files.sort((a, b) => touched(a.path) - touched(b.path))) {
    const fits = file.part.length <= room;
    if (!fits && shown.length) {
      hidden.push(file.path);
      continue;
    }
    // Le premier fichier est toujours montré, coupé s'il le faut.
    if (!fits) hidden.push(`${file.path} (la fin)`);
    shown.push(file.part.slice(0, room));
    room -= Math.min(room, file.part.length);
  }
  return { shown: shown.join('\n'), hidden };
}

/** `earlier` : ce qui a été écrit aux essais d'avant et se trouve déjà dans le projet (essai suivant d'une mission). */
export function reviewPrompt(diff: string, brief: MissionBrief, earlier?: string): string {
  const { shown, hidden } = earlier?.trim() ? earlierFiles(earlier, diff) : { shown: '', hidden: [] };
  const context = shown
    ? `

Écrit aux essais d'avant, déjà dans le projet au départ du nouveau diff :
${shown}
${hidden.length ? `\nÉcrits aussi, mais pas montrés ici faute de place : ${hidden.join(', ')}. Tu ne peux ni les approuver ni les dire absents.\n` : ''}
Le nouveau diff ne montre que ce qui a changé depuis. Juge la mission sur les deux ensemble : ce qui est écrit ci-dessus et que le nouveau diff ne touche pas n'est ni « manquant » ni « pas visible ». Ce que le nouveau diff retire ou remplace n'est plus dans le projet : juge-le normalement. Un vrai défaut, dans l'un ou l'autre, se signale comme d'habitude.`
    : '';
  return `${briefBlock(brief)}${context}\n\nDiff à relire :\n${diff.slice(0, 24_000)}`;
}

export function blockingIssues(review: ReviewerOutput): string[] {
  return review.issues
    .filter((issue) => issue.severity === 'bloquant')
    .map(
      (issue) =>
        `${issue.file ? `${issue.file}${issue.line ? `:${issue.line}` : ''} — ` : ''}${issue.message}`,
    );
}

export type StructuredReviewBucket = 'bloquant' | 'important' | 'mineur' | 'suggestion';

export interface StructuredReviewFinding {
  bucket: StructuredReviewBucket;
  message: string;
  file?: string;
  line?: number;
}

export interface StructuredTaskReview {
  summary: string;
  verdict: ReviewerOutput['verdict'];
  model: string;
  at: number;
  blocking: string[];
  findings: StructuredReviewFinding[];
  /** Toujours vrai : la revue est un appel modèle distinct de la boucle CODER. */
  separateCall: true;
  /** Même modèle Ollama que le CODER de la tâche (pas une relecture indépendante). */
  sameModelAsCoder: boolean;
  /** Transparence affichée à l'utilisateur sur l'indépendance de la revue. */
  independenceNote: string;
  /** 5.0.78 : la revue n'a pas pu se faire (erreur, délai, réponse illisible) ; `skipReason` dit pourquoi. */
  skipped?: boolean;
  skipReason?: string;
  /** Carte 03w : la première remarque qui dit que le code contredit la demande. La mission est alors « à relire ». */
  contradicts?: string;
}

function issueBucket(severity: 'info' | 'avertissement' | 'bloquant'): StructuredReviewBucket {
  if (severity === 'bloquant') return 'bloquant';
  if (severity === 'avertissement') return 'important';
  return 'mineur';
}

export interface StructureReviewerOptions {
  /** Modèle CODER de la tâche en cours (pour signaler une revue non indépendante). */
  coderModel?: string;
}

/** Regroupe la sortie REVIEWER pour l’UI et le blocage d’« Appliquer ». */
/**
 * Mesuré le 30 décembre (carte 03w) : le relecteur n'a trouvé aucune des fautes connues. Son silence ne prouve rien, et
 * ne s'affiche donc jamais comme un contrôle. Un point bloquant, lui, bloque toujours.
 */
export const REVIEW_IS_NO_CHECK = 'Ce n’est pas un contrôle : le relecteur laisse passer la plupart des fautes de calcul. Essaie le résultat toi-même.';

export function structureReviewerOutput(
  output: ReviewerOutput,
  model: string,
  at: number,
  options?: StructureReviewerOptions,
): StructuredTaskReview {
  const coderModel = options?.coderModel?.trim();
  const sameModelAsCoder = Boolean(coderModel && coderModel === model);
  const independenceNote = sameModelAsCoder
    ? `Revue par un 2e appel au même modèle que le codeur (${model}) : ce n’est pas une relecture indépendante.`
    : coderModel
      ? `Revue par un appel distinct (${model}), modèle de code : ${coderModel}.`
      : `Revue par un appel distinct du modèle ${model}.`;
  const findings: StructuredReviewFinding[] = output.issues.map((issue) => ({
    bucket: issueBucket(issue.severity),
    message: issue.message,
    ...(issue.file ? { file: issue.file } : {}),
    ...(issue.line !== undefined ? { line: issue.line } : {}),
  }));
  for (const rec of output.recommendations) {
    const text = rec.trim();
    if (!text) continue;
    findings.push({ bucket: 'suggestion', message: text });
  }
  const blocking = blockingIssues(output);
  const others = findings.length - blocking.length;
  // Un relecteur qui n'est pas d'accord se lit toujours, avec ou sans remarque (carte 03w). Son « ok » ne s'affiche pas.
  const said = output.verdict === 'ok' ? '' : `Le relecteur dit « ${output.verdict} »${findings.length ? '' : ', sans donner de point précis'}. `;
  const detail =
    said +
    (blocking.length
      ? `${blocking.length} point(s) à corriger avant d’appliquer${others > 0 ? `, ${others} autre(s) remarque(s)` : ''}.`
      : `${others > 0 ? `${others} remarque(s), aucune ne bloque. ` : said ? '' : 'Le relecteur n’a rien signalé. '}${REVIEW_IS_NO_CHECK}`);
  const against = output.issues.find(contradictsRequest);
  const contradicts = against
    ? `${against.file ? `${against.file}${against.line ? `:${against.line}` : ''} : ` : ''}${against.message}`
    : undefined;
  const summary = `${contradicts ? `${reviewContradictsVerdict(contradicts)}. ` : ''}${independenceNote} ${detail}`;
  return {
    summary,
    verdict: output.verdict,
    model,
    at,
    blocking,
    findings,
    separateCall: true,
    sameModelAsCoder,
    independenceNote,
    ...(contradicts ? { contradicts } : {}),
  };
}

export function diagnoseSystem(project: ProjectProfile): string {
  return `${head('DEBUGGER', DIAGNOSE_MARKER, project)}
Des tests échouent après une modification. Explique les causes probables et la correction, sans rien modifier. ${READ_ONLY}
Savoir métier (Débogueur) :
${CODE_MODEL_DEBUGGER_KNOWLEDGE}
${DIAGNOSIS_PROOF_RULE}`;
}

/** `brief` : la demande d'origine passe avant l'avis d'une revue (tâche 03l). */
export function diagnosePrompt(failures: string[], excerpts: string[], brief?: MissionBrief, tried = ''): string {
  const origin = brief
    ? `${briefBlock(brief)}\n\nLa demande ci-dessus passe avant tout : une correction qui retire ce qu'elle demande est fausse, même si la revue la propose.\n\n`
    : '';
  return `${origin}${tried ? `${tried}\n\n` : ''}Échecs :\n${failures
    .slice(0, 20)
    .map((f) => `- ${f}`)
    .join('\n')}\n\nExtraits des sorties :\n${excerpts.join('\n---\n').slice(0, 6_000)}`;
}

export function diagnosisText(output: DebuggerOutput): string {
  return output.hypotheses
    .map(
      (h, i) =>
        `${i === output.chosen ? '→ ' : '- '}${h.cause}${h.file ? ` (${h.file})` : ''} : ${h.fix}`,
    )
    .join('\n');
}
