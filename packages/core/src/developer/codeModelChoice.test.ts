import { describe, expect, it } from 'vitest';
import type { OllamaModelInfo } from '../providers/ollamaStatus.js';
import { parseSettings } from '../settings.js';
import { chosenCodeModel, codeModelNames, codeModelWarning, withCodeModelChoice } from './codeModelChoice.js';
import { buildMissionModelPlan, chooseCreationCoder, routeRoleToInstalledModel } from './engine/roleModelRouting.js';

const QWEN4 = 'qwen4:35b-a3b';
const OLD = 'qwen3.6:35b-a3b-coding';
const info = (name: string, parameterSize = '35B', family = 'qwen4exp'): OllamaModelInfo => ({ name, sizeBytes: 1, parameterSize, family, quantizationLevel: 'Q4', supportsTools: true });
const models = [info(QWEN4), info(OLD), info('qwen3.5:4b', '4B', 'qwen3'), info('nomic-embed-text', '137M', 'bert')];
const installed = new Set(models.map((model) => model.name));
const fresh = () => parseSettings({}).developer;

describe('choisir le modèle qui code (tâche 03e)', () => {
  it('le choix tient après un redémarrage, et ne touche à rien d’autre', () => {
    const before = { ...fresh(), chatModel: 'qwen3.5:4b', roleModels: { REVIEWER: 'relecteur:b' } };
    const chosen = withCodeModelChoice(before, QWEN4);
    const again = parseSettings(JSON.parse(JSON.stringify({ developer: chosen }))).developer;
    expect(chosenCodeModel(again)).toBe(QWEN4);
    expect(again.codeModel).toBe(QWEN4);
    expect(again.chatModel).toBe('qwen3.5:4b');
    expect(again.roleModels).toEqual({ REVIEWER: 'relecteur:b', CODER: QWEN4 });
  });

  it('« Pas choisi » enlève le choix sans laisser de trace', () => {
    const none = withCodeModelChoice(withCodeModelChoice(fresh(), QWEN4), '');
    expect(chosenCodeModel(none)).toBe('');
    expect(none).toEqual(fresh());
  });

  it('un ancien choix par rôle s’affiche : c’est lui qui code', () => {
    expect(chosenCodeModel({ codeModel: OLD, roleModels: { CODER: QWEN4 } })).toBe(QWEN4);
  });

  it('la liste ne propose pas un modèle qui n’écrit pas', () => {
    expect(codeModelNames(models)).toEqual(['qwen3.5:4b', OLD, QWEN4]);
  });

  it('choisi pour coder et pour discuter : il code quand même', () => {
    const choice = { selected: QWEN4, chatModel: QWEN4, installed, parameterSize: () => '35B', family: () => 'qwen4exp' };
    expect(chooseCreationCoder({ ...choice, userChosen: true }).model).toBe(QWEN4);
    expect(chooseCreationCoder(choice).model).toBe(OLD);
  });

  it('l’historique des missions ne prend la place du modèle choisi à aucune étape', () => {
    const developer = withCodeModelChoice(fresh(), QWEN4);
    const runs = (['CODER', 'ARCHITECT', 'REASONER', 'REVIEWER', 'DEBUGGER'] as const).flatMap((role) =>
      [1, 2, 3].map((at) => ({ at, model: OLD, category: `role:${role}:mission:modify` as const, success: true })),
    );
    // Sans la fenêtre, l'historique décide : l'essai ne vaut que si c'est bien le cas.
    expect(routeRoleToInstalledModel('ARCHITECT', { codeModel: QWEN4 }, installed, { missionKind: 'modify', runs })?.model).toBe(OLD);
    const plan = buildMissionModelPlan('modify', developer, installed, runs);
    expect(plan instanceof Map && [...plan.values()].map((route) => route.model)).toEqual(expect.arrayContaining([QWEN4]));
    expect(plan instanceof Map && new Set([...plan.values()].map((route) => route.model)).size).toBe(1);
  });

  it('dit tout de suite quand le choix ne pourra pas être suivi', () => {
    expect(codeModelWarning(withCodeModelChoice(fresh(), QWEN4), models)).toBeNull();
    expect(codeModelWarning(withCodeModelChoice(fresh(), 'parti:7b'), models)).toContain('n’est plus dans Ollama');
    expect(codeModelWarning(withCodeModelChoice(fresh(), 'gros:70b'), [...models, info('gros:70b', '70B', 'llama')])).toContain('trop gros');
    expect(codeModelWarning(withCodeModelChoice(fresh(), QWEN4), [])).toBeNull();
  });
});
