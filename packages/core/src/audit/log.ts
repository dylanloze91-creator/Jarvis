import { redactSecrets, redactValue } from '../security/redact.js';
import { randomId } from '../types.js';
import type { ToolCallOutcome } from '../types.js';
import type { AuditEntry, AuditLogStore, AuditScope } from './types.js';

const SUMMARY_MAX_LENGTH = 400;
const SCOPE_MAX_LENGTH = 120;
const SCOPE_KEYS = ['projectId', 'missionId', 'role'] as const;

/**
 * Construit l'entrée d'audit à partir du résultat d'exécution d'un outil. Le
 * Tool Manager produit déjà toute l'information nécessaire (arguments,
 * décision, durée) : cette fonction se limite à l'horodatage et à la
 * troncature du résultat pour l'affichage.
 */
export function buildAuditEntry(outcome: ToolCallOutcome, scope?: AuditScope): AuditEntry {
  const entry: AuditEntry = {
    id: randomId(),
    timestamp: Date.now(),
    toolName: outcome.name,
    category: outcome.category,
    arguments: redactValue(outcome.arguments) as Record<string, unknown>,
    decision: outcome.decision,
    status: outcome.status,
    // Contenu privé (le presse-papiers) : le journal dit que l'outil a servi, jamais ce qu'il a lu.
    resultSummary: outcome.private ? '(contenu non noté)' : truncate(redactSecrets(outcome.content), SUMMARY_MAX_LENGTH),
    durationMs: outcome.durationMs,
    outcome: outcome.outcome,
    technicalDetail: outcome.technicalDetail
      ? truncate(redactSecrets(outcome.technicalDetail), SUMMARY_MAX_LENGTH)
      : undefined,
  };
  // Aucune clé vide : une entrée sans rattachement reste lisible telle quelle par les versions précédentes.
  for (const key of SCOPE_KEYS) {
    const value = scope?.[key]?.trim();
    if (value) entry[key] = truncate(redactSecrets(value), SCOPE_MAX_LENGTH);
  }
  return entry;
}

function truncate(text: string, max: number): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine;
}

/** Implémentation en mémoire : sert aux tests et de valeur par défaut hors Electron. */
export class InMemoryAuditLogStore implements AuditLogStore {
  private entries: AuditEntry[] = [];

  constructor(private readonly capacity = 500) {}

  async append(entry: AuditEntry): Promise<void> {
    this.entries.push(entry);
    if (this.entries.length > this.capacity) {
      this.entries.splice(0, this.entries.length - this.capacity);
    }
  }

  async list(limit?: number): Promise<AuditEntry[]> {
    const sorted = [...this.entries].sort((a, b) => b.timestamp - a.timestamp);
    return limit ? sorted.slice(0, limit) : sorted;
  }

  async clear(): Promise<void> {
    this.entries = [];
  }
}
