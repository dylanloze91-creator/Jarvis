import { existsSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { z } from 'zod';
import { COMMANDES_PERMISES, DOTNET_ENV, defineTool, lireLancement, sortieCourte, toolSuccess, type CommandeLibre, type RegisteredTool } from '@jarvis/core';
import { devPlatform } from '../platform/index.js';
import { displayCommand, type Runner, type RunSpec } from '../runner.js';
import { suiteEnv, type NodeTools } from '../task/suites.js';
import { HORS_CAGE } from '../task/cage.js';
import type { Sandbox } from '../task/sandbox.js';
import { fail, guarded } from './common.js';
import { resolveInRepo } from './jail.js';

/** Un serveur ou une boucle sans fin est arrêté là : la mission continue. */
export const LANCER_MS = 3 * 60_000;

export interface LancerDeps {
  run: Runner;
  sandbox: () => Sandbox | null;
  node: () => Promise<NodeTools | null>;
}

function scriptsDe(sandbox: Sandbox): Record<string, string> {
  try {
    return (JSON.parse(readFileSync(join(sandbox.path, 'package.json'), 'utf8')) as { scripts?: Record<string, string> }).scripts ?? {};
  } catch {
    return {};
  }
}

/** Le vrai programme d'un outil du projet : son fichier, lancé par node. Ni console, ni `npx`, ni téléchargement. */
function fichierDeLOutil(sandbox: Sandbox, commande: Extract<CommandeLibre, { sorte: 'outil' }>): string | null {
  const dossier = join(sandbox.path, 'node_modules', commande.paquet);
  try {
    const { bin } = JSON.parse(readFileSync(join(dossier, 'package.json'), 'utf8')) as { bin?: string | Record<string, string> };
    const chemin = typeof bin === 'string' ? bin : bin?.[commande.nom];
    return chemin && existsSync(join(dossier, chemin)) ? join(dossier, chemin) : null;
  } catch {
    return null;
  }
}

/** Carte 12 — ce que la boucle libre a de plus : lancer une commande de la liste fermée, et poser une question. */
export function createLancerTools(deps: LancerDeps): RegisteredTool[] {
  return [
    defineTool({
      name: 'dev_lancer',
      description: `Lance une commande dans la copie isolée et rend ce qui sort. Une seule commande, chemins relatifs. Permis : ${COMMANDES_PERMISES}. Trois minutes au plus.`,
      risk: 'confirm',
      schema: z.object({ commande: z.string().min(1).max(2_000) }),
      summarize: ({ commande }) => `Lancer « ${commande.slice(0, 120)} » dans la copie isolée.`,
      describeCommand: ({ commande }) => `${commande}\n(dans ${deps.sandbox()?.path ?? '?'})`,
      // Une commande hors de la liste est refusée avec sa raison, sans déranger personne.
      precheck: async ({ commande }) => {
        const sandbox = deps.sandbox();
        if (!sandbox) return fail('recoverable', 'Pas de copie isolée.');
        const lue = lireLancement(commande, scriptsDe(sandbox));
        return 'refus' in lue ? fail('definitive', lue.refus) : null;
      },
      execute: ({ commande }, context) =>
        guarded(() => deps.sandbox()?.path ?? null, async () => {
          const sandbox = deps.sandbox()!;
          const lue = lireLancement(commande, scriptsDe(sandbox));
          if ('refus' in lue) return fail('definitive', lue.refus);
          let programme: Pick<RunSpec, 'program' | 'args'> & { montre: string };
          if (lue.sorte === 'dotnet') {
            programme = { program: devPlatform().dotnetProgram, args: lue.args, montre: displayCommand('dotnet', lue.args) };
          } else {
            const node = await deps.node();
            if (!node) return fail('missing_dependency', 'Node.js et npm sont introuvables.');
            if (lue.sorte === 'node') {
              // Par la même porte que la lecture : ni lien qui sort de la copie, ni dossier interdit.
              const fichier = lue.fichier ? await resolveInRepo(sandbox.path, lue.fichier) : null;
              if (fichier && !existsSync(fichier.absolute)) return fail('recoverable', `${lue.fichier} n’existe pas dans la copie.`);
              const args = [...(lue.essai ? ['--test'] : []), ...(fichier ? [`./${fichier.relative.split(sep).join('/')}`] : []), ...lue.args];
              programme = { program: node.nodePath, args, montre: displayCommand('node', args) };
            } else if (lue.sorte === 'script') {
              const args = ['run', lue.script, ...(lue.args.length ? ['--', ...lue.args] : [])];
              programme = { program: node.nodePath, args: [node.npmCli, ...args], montre: displayCommand('npm', args) };
            } else {
              const fichier = fichierDeLOutil(sandbox, lue);
              if (!fichier) return fail('missing_dependency', `« ${lue.nom} » n’est pas installé dans ce projet.`);
              const args = [relative(sandbox.path, fichier).split(sep).join('/'), ...lue.args];
              programme = { program: node.nodePath, args, montre: displayCommand('node', args) };
            }
          }
          const fait = await deps.run({
            program: programme.program,
            args: programme.args,
            display: programme.montre,
            cwd: sandbox.path,
            env: { ...suiteEnv(process.env), ...(lue.sorte === 'dotnet' ? DOTNET_ENV : {}), npm_config_offline: 'true' },
            timeoutMs: LANCER_MS,
            maxBytes: 400_000,
            context: await sandbox.context(),
            signal: context.signal,
            onLine: (line) => context.onProgress?.(line),
          });
          if (fait.cancelled) return { ok: false, outcome: 'cancelled', content: 'Commande annulée.' };
          if (fait.error) return fail('missing_dependency', `La commande n’a pas démarré : ${fait.error}`);
          const sortie = sortieCourte([fait.stdout, fait.stderr].filter((texte) => texte.trim()).join('\n--- erreurs ---\n')) || '(rien n’est sorti)';
          const fin = fait.timedOut ? `arrêtée au bout de ${LANCER_MS / 60_000} minutes, elle ne finissait pas` : `code de sortie ${fait.code}${fait.code === 0 ? '' : ' : elle a échoué'}`;
          // Une commande qui échoue a répondu : le modèle doit lire sa sortie, ce n'est pas un raté de l'outil.
          const bloque = /ERR_ACCESS_DENIED/u.test(`${fait.stdout}${fait.stderr}`) ? `\n${HORS_CAGE}` : '';
          return toolSuccess(`${commande}\n${fin}\n${sortie}${bloque}`);
        }),
    }),
    defineTool({
      name: 'dev_question',
      description: 'Arrête le travail et pose UNE question à l’utilisateur, seulement si un choix qu’il est seul à pouvoir faire manque. Ce qui est déjà écrit est gardé.',
      risk: 'safe',
      schema: z.object({ question: z.string().min(5).max(400) }),
      execute: async ({ question }) => toolSuccess(question.trim(), { question: question.trim() }),
    }),
  ];
}
