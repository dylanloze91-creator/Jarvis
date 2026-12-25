import { z } from 'zod';
import {
  defineTool,
  normalizeSiteBlockDomain,
  siteAddressQuestion,
  SITEBLOCK_TIME_PATTERN,
  toolFailure,
  toolUnverified,
  type ToolResult,
} from '@jarvis/core';
import type { SiteBlockBridge, SiteBlockStatus } from '../siteblock/SiteBlockBridge.js';

export interface SiteBlockToolsDeps {
  siteBlock: SiteBlockBridge;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** SiteBlock fermé ou pas réglé : il manque un programme, ce n'est pas la demande qui est mauvaise. */
function siteBlockFailure(error: unknown): ToolResult {
  const message = describeError(error);
  const missing = /Impossible de joindre SiteBlock|n’est pas configuré/u.test(message);
  return {
    ok: false,
    outcome: missing ? 'missing_dependency' : 'definitive',
    content: `SiteBlock : ${message}`,
  };
}

/** SiteBlock rend ses adresses sans « www. » ni « https:// » : les deux côtés sont mis à plat. */
function listsDomain(status: SiteBlockStatus, domain: string): boolean {
  const wanted = normalizeSiteBlockDomain(domain);
  return status.domains.some((item) => normalizeSiteBlockDomain(item) === wanted);
}

/**
 * « Bloque ce site. » : le petit modèle a inventé un nom (« ne pouvez me donner le nom du site à
 * bloquer »), et SiteBlock l'a ajouté. Contrôlé avant la carte : rien n'est fait, la question est posée.
 */
function askSite(domains: readonly string[], action: string): ToolResult | null {
  for (const domain of domains) {
    const question = siteAddressQuestion(domain, action);
    if (question) {
      return {
        ...toolFailure(
          'definitive',
          `Échec : « ${domain.slice(0, 80)} » n'est pas une adresse de site. Rien n'a été changé : demande à l'utilisateur quel site il veut ${action}.`,
          'nom de site sans la forme d’une adresse',
        ),
        ask: { question },
      };
    }
  }
  return null;
}

/** « reddit » → « reddit.com » : SiteBlock reçoit l'adresse ; une adresse déjà écrite part telle quelle. */
function siteAddress(domain: string): string {
  return domain.includes('.') ? domain : normalizeSiteBlockDomain(domain);
}

/** « jusqu'à 18 h 30 », quand SiteBlock donne une date qui se lit. */
function untilWords(until: string | null | undefined): string {
  const date = until ? new Date(until) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return ` jusqu'à ${date.getHours()} h ${String(date.getMinutes()).padStart(2, '0')}`;
}

/**
 * Huit outils SiteBlock. La lecture (`get_status`) est `safe`. Toute
 * modification de règle est `confirm` + `forceConfirm` : même si la
 * catégorie Applications est à « jamais », Jarvis demande avant d’activer
 * ou de couper un blocage.
 *
 * § 8 (24 décembre 2026) : SiteBlock rend son état après chaque changement. Cet état est comparé à
 * la demande ; avant, « Site ajouté au blocage » était dit sans le regarder.
 */
export function createSiteBlockTools(deps: SiteBlockToolsDeps) {
  /** L'état rendu par la commande, sinon relu une fois ; `null` : on ne sait pas. */
  const stateAfter = async (answer: SiteBlockStatus): Promise<SiteBlockStatus | null> => {
    if (Array.isArray(answer?.domains) && Array.isArray(answer.periods) && answer.focus) return answer;
    const read = await deps.siteBlock.status().catch(() => null);
    return read && Array.isArray(read.domains) && Array.isArray(read.periods) && read.focus ? read : null;
  };

  /** Le résultat d'un changement : confirmé, pas vérifié, ou échec avec sa raison. */
  const settle = async (
    answer: SiteBlockStatus,
    check: (status: SiteBlockStatus) => boolean,
    words: { done: string; asked: string; failed: string },
  ): Promise<ToolResult> => {
    const status = await stateAfter(answer);
    if (!status) return toolUnverified(words.asked);
    if (!check(status)) return toolFailure('definitive', `Échec : ${words.failed}`, 'état SiteBlock contraire', status);
    return { ok: true, outcome: 'success', content: words.done, data: status };
  };

  const siteblockGetStatus = defineTool({
    name: 'siteblock_get_status',
    description:
      "Donne l'état actuel de SiteBlock : blocage actif, domaines bloqués, périodes, focus et verrouillage.",
    risk: 'safe',
    schema: z.object({}),
    execute: async () => {
      try {
        const status = await deps.siteBlock.status();
        return {
          ok: true,
          content: [
            `Blocage: ${status.blockingActiveNow ? 'actif' : 'inactif'}.`,
            `Sites: ${status.domains.length ? status.domains.join(', ') : 'aucun'}.`,
            `Focus: ${status.focus.active ? `actif jusqu'à ${status.focus.until}` : 'inactif'}.`,
          ].join(' '),
          data: status,
        };
      } catch (error) {
        return siteBlockFailure(error);
      }
    },
  });

  const siteblockSetBlocking = defineTool({
    name: 'siteblock_set_blocking',
    description:
      'Active ou désactive le blocage SiteBlock. Utiliser lorsque l’utilisateur demande de bloquer ou débloquer les sites.',
    risk: 'confirm',
    category: 'apps',
    forceConfirm: true,
    isDestructive: ({ enabled }) => !enabled,
    schema: z.object({ enabled: z.boolean() }),
    summarize: ({ enabled }) =>
      `${enabled ? 'Activer' : 'Désactiver'} le blocage SiteBlock.`,
    describeCommand: ({ enabled }) => `SiteBlock blocking=${enabled ? 'on' : 'off'}`,
    execute: async ({ enabled }) => {
      try {
        const status = await stateAfter(await deps.siteBlock.setBlocking(enabled));
        if (!status) {
          return toolUnverified(`J'ai demandé à SiteBlock ${enabled ? "d'activer" : 'de couper'} le blocage`);
        }
        if (enabled && !status.blockingEnabled) {
          return toolFailure('definitive', 'Échec : SiteBlock dit que le blocage est toujours coupé.', 'blockingEnabled=false', status);
        }
        if (!enabled && status.blockingActiveNow) {
          const why = status.lockout?.active
            ? ` : il est verrouillé${untilWords(status.lockout.until)}`
            : status.focus.active
              ? ` : une session de concentration est en cours${untilWords(status.focus.until)}`
              : '';
          return toolFailure('definitive', `Échec : le blocage est toujours actif${why}.`, 'blockingActiveNow=true', status);
        }
        return {
          ok: true,
          outcome: 'success',
          content: !enabled
            ? 'Blocage SiteBlock désactivé.'
            : status.blockingActiveNow
              ? 'Blocage SiteBlock actif.'
              : 'Blocage SiteBlock activé, mais SiteBlock dit qu’il ne bloque rien en ce moment.',
          data: status,
        };
      } catch (error) {
        return siteBlockFailure(error);
      }
    },
  });

  const siteblockAddDomain = defineTool({
    name: 'siteblock_add_domain',
    description:
      'Ajoute un domaine à la liste des sites bloqués. Accepte un domaine ou une URL.',
    risk: 'confirm',
    category: 'apps',
    forceConfirm: true,
    schema: z.object({ domain: z.string().min(1).max(255) }),
    summarize: ({ domain }) => `Bloquer le site ${domain}.`,
    describeCommand: ({ domain }) => `SiteBlock add ${domain}`,
    precheck: async ({ domain }) => askSite([domain], 'bloquer'),
    execute: async (input) => {
      const stopped = askSite([input.domain], 'bloquer');
      if (stopped) return stopped;
      const domain = siteAddress(input.domain);
      try {
        return await settle(await deps.siteBlock.addDomain(domain), (status) => listsDomain(status, domain), {
          done: `Site ajouté au blocage : ${domain}.`,
          asked: `J'ai demandé à SiteBlock de bloquer ${domain}`,
          failed: `SiteBlock a répondu, mais ${domain} n'est pas dans sa liste de sites bloqués.`,
        });
      } catch (error) {
        return siteBlockFailure(error);
      }
    },
  });

  const siteblockRemoveDomain = defineTool({
    name: 'siteblock_remove_domain',
    description: 'Retire un domaine de la liste des sites bloqués.',
    risk: 'confirm',
    category: 'apps',
    forceConfirm: true,
    isDestructive: true,
    schema: z.object({ domain: z.string().min(1).max(255) }),
    summarize: ({ domain }) => `Autoriser à nouveau ${domain}.`,
    describeCommand: ({ domain }) => `SiteBlock remove ${domain}`,
    precheck: async ({ domain }) => askSite([domain], 'débloquer'),
    execute: async (input) => {
      const stopped = askSite([input.domain], 'débloquer');
      if (stopped) return stopped;
      const domain = siteAddress(input.domain);
      try {
        return await settle(await deps.siteBlock.removeDomain(domain), (status) => !listsDomain(status, domain), {
          done: `Site retiré du blocage : ${domain}.`,
          asked: `J'ai demandé à SiteBlock de ne plus bloquer ${domain}`,
          failed: `SiteBlock a répondu, mais ${domain} est toujours dans sa liste de sites bloqués.`,
        });
      } catch (error) {
        return siteBlockFailure(error);
      }
    },
  });

  const siteblockStartFocus = defineTool({
    name: 'siteblock_start_focus',
    description:
      'Démarre une session de concentration qui bloque les sites pendant une durée donnée. Des domaines peuvent être ajoutés à la volée. Correspond à « active mon mode travail ».',
    risk: 'confirm',
    category: 'apps',
    forceConfirm: true,
    schema: z.object({
      minutes: z.number().int().min(1).max(1440),
      domains: z.array(z.string().min(1).max(255)).max(50).optional(),
    }),
    summarize: ({ minutes, domains }) =>
      `Activer le mode concentration pendant ${minutes} minutes${
        domains?.length ? ` avec ${domains.length} site(s) supplémentaire(s)` : ''
      }.`,
    describeCommand: ({ minutes, domains }) =>
      `SiteBlock focus ${minutes} min${domains?.length ? ` + ${domains.join(', ')}` : ''}`,
    precheck: async ({ domains }) => askSite(domains ?? [], 'bloquer'),
    execute: async (input) => {
      const { minutes } = input;
      const stopped = askSite(input.domains ?? [], 'bloquer');
      if (stopped) return stopped;
      const domains = input.domains?.map(siteAddress);
      try {
        return await settle(await deps.siteBlock.startFocus(minutes, domains), (status) => status.focus.active, {
          done: `Mode concentration activé pendant ${minutes} minutes.`,
          asked: `J'ai demandé à SiteBlock une session de concentration de ${minutes} minutes`,
          failed: "SiteBlock a répondu, mais aucune session de concentration n'est en cours.",
        });
      } catch (error) {
        return siteBlockFailure(error);
      }
    },
  });

  const siteblockStopFocus = defineTool({
    name: 'siteblock_stop_focus',
    description: 'Arrête la session de concentration SiteBlock en cours.',
    risk: 'confirm',
    category: 'apps',
    forceConfirm: true,
    isDestructive: true,
    schema: z.object({}),
    summarize: () => 'Arrêter le mode concentration SiteBlock.',
    describeCommand: () => 'SiteBlock focus stop',
    execute: async () => {
      try {
        return await settle(await deps.siteBlock.stopFocus(), (status) => !status.focus.active, {
          done: 'Mode concentration arrêté.',
          asked: "J'ai demandé à SiteBlock d'arrêter la session de concentration",
          failed: 'la session de concentration est toujours en cours.',
        });
      } catch (error) {
        return siteBlockFailure(error);
      }
    },
  });

  const siteblockAddPeriod = defineTool({
    name: 'siteblock_add_period',
    description: 'Crée une période de blocage quotidienne récurrente au format HH:mm.',
    risk: 'confirm',
    category: 'apps',
    forceConfirm: true,
    schema: z.object({
      name: z.string().min(1).max(80).optional(),
      start: z.string().regex(SITEBLOCK_TIME_PATTERN),
      end: z.string().regex(SITEBLOCK_TIME_PATTERN),
    }),
    summarize: ({ name, start, end }) =>
      `Programmer le blocage « ${name ?? 'Jarvis'} » de ${start} à ${end}.`,
    describeCommand: ({ name, start, end }) =>
      `SiteBlock period ${name ?? 'Jarvis'} ${start}–${end}`,
    execute: async ({ name, start, end }) => {
      try {
        return await settle(
          await deps.siteBlock.addPeriod(name ?? 'Jarvis', start, end),
          (status) => status.periods.some((period) => period.start === start && period.end === end),
          {
            done: `Période SiteBlock créée : ${start} → ${end}.`,
            asked: `J'ai demandé à SiteBlock une période de ${start} à ${end}`,
            failed: `SiteBlock a répondu, mais je ne vois pas la période de ${start} à ${end}.`,
          },
        );
      } catch (error) {
        return siteBlockFailure(error);
      }
    },
  });

  const siteblockRemovePeriod = defineTool({
    name: 'siteblock_remove_period',
    description: 'Supprime une période SiteBlock à partir de son identifiant.',
    risk: 'confirm',
    category: 'apps',
    forceConfirm: true,
    isDestructive: true,
    schema: z.object({ id: z.string().min(1) }),
    summarize: ({ id }) => `Supprimer la période SiteBlock ${id}.`,
    describeCommand: ({ id }) => `SiteBlock period delete ${id}`,
    execute: async ({ id }) => {
      try {
        return await settle(
          await deps.siteBlock.removePeriod(id),
          (status) => !status.periods.some((period) => period.id === id),
          {
            done: `Période SiteBlock ${id} supprimée.`,
            asked: `J'ai demandé à SiteBlock de supprimer la période ${id}`,
            failed: `SiteBlock a répondu, mais la période ${id} est toujours là.`,
          },
        );
      } catch (error) {
        return siteBlockFailure(error);
      }
    },
  });

  return [
    siteblockGetStatus,
    siteblockSetBlocking,
    siteblockAddDomain,
    siteblockRemoveDomain,
    siteblockStartFocus,
    siteblockStopFocus,
    siteblockAddPeriod,
    siteblockRemovePeriod,
  ];
}
