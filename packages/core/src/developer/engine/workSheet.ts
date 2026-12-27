import type { MissionSummary } from './mission.js';

/**
 * La fiche de travail d'un projet : ce qui vient d'être fait, ce qui est décidé, ce qui a raté.
 *
 * Elle n'est jamais écrite par un modèle ni résumée une seconde fois : elle est relue à chaque fois dans
 * les missions enregistrées et les décisions de l'utilisateur. Rien ne s'use, rien ne s'invente. Quand la
 * place manque, les travaux les plus anciens partent en premier, jamais le dernier ni les décisions.
 */

export const WORK_SHEET_MAX = 2_400;
export const MEMORY_NOTES_MAX = 2_000;
/** Notes du projet et fiche ensemble, dans les consignes d'un spécialiste. */
export const MEMORY_BLOCK_MAX = MEMORY_NOTES_MAX + 1 + WORK_SHEET_MAX;

const MAX_DECISIONS = 12;
const MAX_FAILED = 3;
const MAX_DONE = 5;
const MAX_FILES = 6;

const oneLine = (text: string, max: number): string => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
};

const sameRequest = (a: string, b: string): boolean => oneLine(a, 400).toLowerCase() === oneLine(b, 400).toLowerCase();

function filesOf(mission: MissionSummary): string {
  const files = mission.files ?? [];
  if (!files.length) return '';
  const more = files.length - MAX_FILES;
  return `${files.slice(0, MAX_FILES).join(', ')}${more > 0 ? ` et ${more} autre(s)` : ''}`;
}

/** Les missions d'avant la fiche n'ont pas noté leurs fichiers : on ne sait pas si elles sont appliquées. */
const notApplied = (mission: MissionSummary): boolean =>
  mission.verdict === 'success' && mission.applied === undefined && Boolean(mission.files?.length);

/** Où sont les changements : la différence entre « réussi » et « dans ton projet » compte. */
function outcomeOf(mission: MissionSummary): string {
  if (mission.applied === true) return 'réussie, dans le projet';
  if (mission.applied === false) return 'appliquée puis annulée par l’utilisateur : le projet ne la contient plus';
  if (notApplied(mission)) return 'réussie, mais pas encore appliquée au projet';
  if (mission.verdict === 'success') return 'réussie';
  if (mission.verdict === 'failed') return 'pas réussie';
  if (mission.verdict === 'stopped' || mission.status === 'cancelled') return 'arrêtée';
  if (mission.status === 'waiting-answers') return 'en attente des réponses de l’utilisateur';
  if (mission.status === 'running' || mission.status === 'task') return 'interrompue avant la fin';
  if (mission.status === 'failed') return 'pas réussie';
  return 'terminée, à vérifier par l’utilisateur';
}

const succeeded = (mission: MissionSummary): boolean =>
  mission.applied === true || (mission.applied === undefined && mission.verdict === 'success');
const missed = (mission: MissionSummary): boolean =>
  mission.applied === false ||
  mission.verdict === 'failed' ||
  mission.verdict === 'stopped' ||
  mission.status === 'failed' ||
  mission.status === 'cancelled';

export function workSheet(
  history: readonly MissionSummary[],
  decisions: readonly string[] = [],
  max: number = WORK_SHEET_MAX,
): string {
  // Une question ou une analyse n'a rien changé au projet.
  const work = history
    .filter((mission) => mission.kind !== 'question' && mission.kind !== 'improve')
    .sort((a, b) => b.createdAt - a.createdAt);
  const decided = decisions.map((text) => oneLine(text, 160)).filter(Boolean).slice(-MAX_DECISIONS);
  if (!work.length && !decided.length) return '';

  const lines = ['Fiche de travail :'];
  const [last, ...before] = work;
  if (last) {
    lines.push(`Dernier travail : « ${oneLine(last.request, 220)} » (${outcomeOf(last)}).`);
    if (last.plan) lines.push(`Ce qui a été fait : ${oneLine(last.plan, 240)}`);
    const files = filesOf(last);
    if (files) lines.push(`Ses fichiers : ${files}`);
    if (missed(last) && last.summary) lines.push(`Pourquoi : ${oneLine(last.summary, 200)}`);
    lines.push('Une demande courte (« agrandis-la », « change ça », « non, plutôt… ») parle de ce dernier travail : pars de ses fichiers.');
  }
  if (decided.length) lines.push('Décidé par l’utilisateur, à respecter :', ...decided.map((text) => `- ${text}`));

  const failures = before
    .filter(
      (mission) =>
        missed(mission) &&
        !work.some((later) => later.createdAt > mission.createdAt && succeeded(later) && sameRequest(later.request, mission.request)),
    )
    .slice(0, MAX_FAILED)
    .map((mission) => `- « ${oneLine(mission.request, 110)} » : ${mission.applied === false ? 'annulée par l’utilisateur' : oneLine(mission.summary ?? outcomeOf(mission), 160)}`);
  const done = before
    .filter(succeeded)
    .slice(0, MAX_DONE)
    .map((mission) => {
      const files = filesOf(mission);
      return `- « ${oneLine(mission.request, 110)} »${notApplied(mission) ? ' (pas appliquée)' : ''}${files ? ` : ${files}` : ''}`;
    });

  let text = lines.join('\n').slice(0, max);
  const add = (title: string, items: readonly string[]): void => {
    let block = `\n${title}`;
    let added = 0;
    for (const item of items) {
      if (text.length + block.length + item.length + 1 > max) break;
      block += `\n${item}`;
      added += 1;
    }
    if (added) text += block;
  };
  add('N’a pas abouti, ne refais pas pareil :', failures);
  add('Fait avant :', done);
  return text;
}
