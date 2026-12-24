import { describe, expect, it } from 'vitest';
import type { ToolContext } from '@jarvis/core';
import { runCommandTool } from './shell.js';

/** § 8 (24 décembre 2026) : un raté de `run_command` commence par « Échec », pas par un code nu. */
const context: ToolContext = { requestConfirmation: async () => true };
const node = (script: string) => ({ command: process.execPath, args: ['-e', script] });

describe('run_command : le code de sortie est dit tel quel', () => {
  it('réussite : la sortie d’avant, au caractère près', async () => {
    const result = await runCommandTool.run(node("process.stdout.write('ok')"), context);
    expect(result).toMatchObject({
      ok: true,
      outcome: 'success',
      content: 'Code de retour : 0\n--- sortie standard ---\nok',
    });
  }, 30_000);

  it('erreur : « Échec » en tête, puis le code et la sortie d’erreur', async () => {
    const result = await runCommandTool.run(
      node("process.stderr.write('disque plein'); process.exitCode = 3"),
      context,
    );
    expect(result).toMatchObject({ ok: false, outcome: 'definitive' });
    expect(result.content.split('\n')[0]).toBe("Échec : la commande s'est terminée avec une erreur (code 3).");
    expect(result.content).toContain('disque plein');
  }, 30_000);

  it('commande inconnue : dite en clair', async () => {
    const result = await runCommandTool.run({ command: 'zorglub-commande-absente' }, context);
    expect(result.ok).toBe(false);
    expect(result.content.split('\n')[0]).toBe(
      "Échec : la commande « zorglub-commande-absente » n'existe pas sur ce PC. Rien n'a été fait.",
    );
  }, 30_000);
});
