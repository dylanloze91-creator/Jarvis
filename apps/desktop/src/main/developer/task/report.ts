import { FIX_UNPROVEN_VERDICT, reviewContradictsVerdict, REVIEW_SKIPPED_VERDICT, SCAN_LABELS, UNSURE_VERDICT } from '@jarvis/core';
import type { CodeTaskState } from '../../../shared/developerIpc.js';

const VERDICT: Record<NonNullable<CodeTaskState['report']>['verdict'], string> = {
  success: 'Réussie : aucun nouvel échec par rapport à la référence.',
  failed: 'Échec : des tests échouent encore après les corrections.',
  stopped: 'Arrêtée avant la fin.',
};

function seconds(ms: number): string {
  return `${Math.round(ms / 1000)} s`;
}

/**
 * Rapport de fin de tâche : ce qui a changé, les preuves, et ce qui reste à
 * décider. Chaque bloc est séparé par une ligne vide ; un tableau ou une
 * liste reste d'un seul tenant (sinon le Markdown ne les reconnaît pas).
 */
export function buildTaskReport(
  state: CodeTaskState,
  verdict: NonNullable<CodeTaskState['report']>['verdict'],
  reason?: string,
): string {
  const blocks: string[] = [];
  const add = (...lines: string[]) => {
    if (lines.length) blocks.push(lines.join('\n'));
  };
  add(`## Tâche : ${state.request}`);
  // 5.0.78 : tests verts mais revue non faite (erreur, délai, réponse illisible) : pas « Réussie ».
  const reviewSkipped = verdict === 'success' && state.review?.skipped;
  // Carte 03w : le relecteur dit que le code contredit la demande : pas « Réussie », à relire.
  const contradicts = verdict === 'success' ? state.review?.contradicts : undefined;
  add(
    reviewSkipped
      ? `**Verdict :** ${REVIEW_SKIPPED_VERDICT}. Aucun nouvel échec par rapport à la référence, mais le relecteur n’a pas pu relire le diff (${state.review?.skipReason ?? 'revue non faite'}).${state.proof && !state.proof.proven ? ` De plus, la correction n’est pas prouvée : ${state.proof.note}.` : ''} Relis-le toi-même avant d’appliquer.${reason ? ` ${reason}` : ''}`
      : contradicts
        ? `**Verdict :** ${reviewContradictsVerdict(contradicts)}. Aucun nouvel échec par rapport à la référence, mais les essais ne voient pas tout.${state.proof && !state.proof.proven ? ` De plus, la correction n’est pas prouvée : ${state.proof.note}.` : ''} Relis ce point avant d’appliquer.${reason ? ` ${reason}` : ''}`
      : verdict === 'success' && state.proof && !state.proof.proven
        ? `**Verdict :** ${FIX_UNPROVEN_VERDICT}. Aucun nouvel échec par rapport à la référence, mais ${state.proof.note}. Essaie la correction toi-même avant d’appliquer.${reason ? ` ${reason}` : ''}`
      : verdict === 'success' && state.runs.at(-1)?.unsure
        ? `**Verdict :** ${UNSURE_VERDICT}. Aucun autre échec par rapport à la référence : voir « Essais déjà rouges avant » plus bas.${reason ? ` ${reason}` : ''}`
      : `**Verdict :** ${VERDICT[verdict]}${reason ? ` ${reason}` : ''}`,
  );
  add(
    `Branche \`${state.branch}\` · copie isolée \`${state.worktreePath || '—'}\` · modèle \`${state.model}\`${state.finishedAt ? ` · ${seconds(state.finishedAt - state.startedAt)}` : ''}`,
  );
  if (state.planFallback) add(`**Plan :** ${state.planFallback}.`);
  if (state.nothingWritten) add('### Ce que le modèle a fait', ...state.nothingWritten.done.split('\n').map((line) => `- ${line}`));
  add('### Fichiers modifiés');
  if (state.diff.length === 0) add('Aucun.');
  add(
    ...state.diff.map((file) => {
      const planned = state.plan?.files.find(
        (f) => f.path.toLowerCase() === file.path.toLowerCase(),
      );
      const tags = [planned?.core ? 'cœur' : null, planned ? null : 'hors plan'].filter(Boolean);
      return `- \`${file.path}\` (+${file.additions} −${file.deletions})${tags.length ? ` — ${tags.join(', ')}` : ''}`;
    }),
  );
  add('### Tests');
  if (state.baseline) {
    add(
      `| Série | ${state.baseline.map((r) => r.suite).join(' | ')} | Nouveaux échecs |`,
      `| --- | ${state.baseline.map(() => '---').join(' | ')} | --- |`,
      `| Référence (avant) | ${state.baseline.map((r) => r.summary).join(' | ')} | — |`,
      ...state.runs.map(
        (run) =>
          `| ${run.label} | ${run.results.map((r) => r.summary).join(' | ')} | ${run.ok ? 'aucun' : run.newFailures.length} |`,
      ),
    );
    const last = state.runs[state.runs.length - 1];
    if (last && !last.ok) {
      add('Échecs restants :');
      add(...last.newFailures.slice(0, 10).map((failure) => `- ${failure.replace(/\|/g, '/')}`));
    }
    if (last?.ok && state.noTest) add('Aucun essai ne montre ce changement : essaie-le avant d’appliquer.');
    if (last?.aside?.length) {
      add('Essais rouges sans rapport avec la mission, mis à part :');
      add(...last.aside.slice(0, 10).map((line) => `- ${line.replace(/\|/g, '/')}`));
    }
    if (last?.unsure?.length) {
      add('Essais déjà rouges avant, à regarder :');
      add(...last.unsure.map((line) => `- ${line.replace(/\|/g, '/')}`));
    }
    if (last?.fixed.length) add(`Échecs d’avant corrigés au passage : ${last.fixed.length}.`);
  } else add('Pas lancés.');
  if (state.proof) add(`Preuve de la correction : ${state.proof.note.replace(/\.$/, '')}.`);
  if (state.cases?.length) {
    add('### Les cas de la demande');
    add(
      ...state.cases.map((item) => {
        const said = item.weak
          ? `**essai vide** (${item.weak})`
          : item.tested
            ? item.usesCode
              ? 'a un essai, qui rougit quand le code est cassé exprès'
              : 'a un essai (pas contrôlé : Jarvis n’a pas pu vérifier qu’il se sert du code)'
            : item.tested === null
              ? 'à vérifier à l’œil, pas d’essai'
              : '**sans essai**';
        return `- ${said} : ${item.asked}`;
      }),
    );
    add(NOT_FLAWLESS);
  }
  add(`Corrections : ${state.attempts} sur ${state.maxAttempts} au plus.`);
  if (state.review?.skipped) {
    add('### Revue non faite');
    add(
      `Le relecteur (\`${state.review.model}\`) n’a pas pu relire le diff : ${state.review.skipReason ?? 'revue non faite'}. **À vérifier toi-même** : relis les fichiers modifiés avant d’appliquer.`,
    );
  } else if (state.review) {
    add('### Revue (REVIEWER, appel séparé)');
    // Le résumé commence déjà par qui a relu.
    add(state.review.summary);
    if (state.review.blocking.length)
      add(...state.review.blocking.slice(0, 10).map((b) => `- bloquant : ${b.replace(/\|/g, '/')}`));
  }
  if (state.checkpoints.length) {
    add('### Points de reprise');
    add(...state.checkpoints.map((c) => `- \`${c.sha.slice(0, 7)}\` ${c.label}`));
  }
  add('### Confirmations');
  add(
    `${state.planApproved.length} action(s) couvertes par ta validation du plan, ${state.asked} confirmation(s) demandée(s).`,
  );
  if (state.findings.length) {
    add('Revue du diff avant les tests (autorisée par toi) :');
    add(
      ...state.findings
        .slice(0, 10)
        .map((f) => `- ${SCAN_LABELS[f.category]} : \`${f.file}:${f.line}\``),
    );
  }
  const paused = state.pauses.filter((p) => p.endedAt !== null);
  if (paused.length)
    add(
      `Pauses pour la discussion : ${paused.length} (${seconds(paused.reduce((t, p) => t + (p.endedAt! - p.startedAt), 0))}).`,
    );
  add(NEXT_TITLE);
  add(
    'Ta copie de travail n’a pas été touchée. Tu peux appliquer la tâche à ta copie (« Appliquer », après ta confirmation, si les tests n’ont aucun nouvel échec), garder la branche, revenir à un point de reprise ou jeter la tâche.',
  );
  return blocks.join('\n\n');
}

/** Ce que « Réussie » ne dit pas (choix du 30 décembre). */
const NOT_FLAWLESS = 'Ce qui n’a pas été contrôlé : que chaque essai attend le bon résultat, et qu’aucun cas ne manque. « Réussie » veut dire que les essais passent, pas que le code est sans faute.';

const NEXT_TITLE = '### Et maintenant';
const APPLY_TITLE = '### Application';

/** Le rapport une fois appliqué ou annulé : ce qui est vrai maintenant remplace la fin d'avant (tâche 03j). */
export function reportAfter(markdown: string, what: string): string {
  const ends = [NEXT_TITLE, APPLY_TITLE].map((title) => markdown.lastIndexOf(`\n\n${title}`)).filter((at) => at >= 0);
  return `${ends.length ? markdown.slice(0, Math.min(...ends)) : markdown}\n\n${APPLY_TITLE}\n\n${what}\n`;
}
