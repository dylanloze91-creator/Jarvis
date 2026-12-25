import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Agent, type AgentEvent } from './agent.js';
import { completedRequest, precisionPending, resolveClarification, isClarificationQuestion } from './clarify.js';
import { availableTeams, routerSystemPrompt } from './orchestra.js';
import { ORCHESTRA_TEAMS, TEAM_SPECS, teamHasTool, type OrchestraTeam } from './orchestraTeams.js';
import {
  ASK_PRECISION_TOOL,
  CHANGE_TEAM_TOOL,
  createSafetyNetTools,
  HONEST_TEAM,
  isSafetyNetTool,
  precisionQuestionText,
  readChoices,
  readSafetyNet,
  readTeamName,
  runWithSafetyNet,
  SAFETY_NET_NOTE,
  TEAM_HINTS,
  type SafetyNetChange,
  type SafetyNetHop,
  type SafetyNetQuestion,
} from './safetyNet.js';
import { CLAIM_RETRY_NOTE, NOT_DONE_REPLY } from './claimGuard.js';
import { overwriteQuestion } from './overwriteGuard.js';
import { teamToolView } from './teamFacades.js';
import { isFreshOrder, onlyTells, ruleForTurn, teamTurnSetup } from './teamTurn.js';
import { ToolManager, defineTool } from '../tools/manager.js';
import type { ChatRequest, ChatStreamEvent, LLMProvider } from '../providers/types.js';
import { createMessage, type ToolCallOutcome } from '../types.js';
import { siriContinues } from '../phone/siri.js';

/**
 * Filet de sécurité des équipes (mission « outils manquants », § 1) : `changer_de_famille` et
 * `demander_precision`. Les phrases d'essai sont inventées (aucune phrase réelle d'utilisateur).
 */

class ScriptedProvider implements LLMProvider {
  readonly id = 'scripted';
  readonly label = 'Scripted';
  readonly model = 'test';
  readonly requiresApiKey = false;
  readonly requests: ChatRequest[] = [];
  private turn = 0;

  constructor(private readonly script: ChatStreamEvent[][]) {}

  async *streamChat(request: ChatRequest): AsyncIterable<ChatStreamEvent> {
    this.requests.push(request);
    const events = this.script[this.turn] ?? [{ type: 'done', finishReason: 'stop' }];
    this.turn += 1;
    for (const event of events) yield event;
  }
}

const call = (name: string, args: Record<string, unknown>, id = 'c1'): ChatStreamEvent[] => [
  { type: 'tool_call', call: { id, name, arguments: args } },
  { type: 'done', finishReason: 'tool_calls' },
];
const say = (text: string): ChatStreamEvent[] => [
  { type: 'text', delta: text },
  { type: 'done', finishReason: 'stop' },
];

const TEAMS: OrchestraTeam[] = ['conversation', 'pc', 'fichiers', 'web', 'musique', 'memoire', 'code'];

function catalogue(played: string[] = []): ToolManager {
  const safe = (name: string) =>
    defineTool({
      name,
      description: name,
      risk: 'safe',
      schema: z.object({}).passthrough(),
      execute: async () => {
        played.push(name);
        return { ok: true, content: `${name} fait` };
      },
    });
  return new ToolManager().registerAll([
    safe('get_system_info'),
    safe('open_application'),
    safe('search_files'),
    safe('read_file'),
    safe('web_search'),
    safe('spotify_play'),
    safe('spotify_pause'),
    safe('search_jarvis_memory'),
  ]);
}

/** Le tour d'une équipe, comme la session et le banc le montent. */
function runner(scripts: Partial<Record<OrchestraTeam, ChatStreamEvent[][]>>, played: string[] = []) {
  const hops: SafetyNetHop[] = [];
  const providers = new Map<OrchestraTeam, ScriptedProvider>();
  const run = (hop: SafetyNetHop): AsyncGenerator<AgentEvent> => {
    hops.push(hop);
    const provider = new ScriptedProvider(scripts[hop.team] ?? [say('Voilà.')]);
    providers.set(hop.team, provider);
    const net = hop.last ? [] : createSafetyNetTools({ team: hop.team, teams: TEAMS });
    const tools = teamToolView(catalogue(played), hop.team).compose(...net);
    const agent = new Agent(provider, tools, {
      systemPrompt: 'test',
      allowedTools: (name) => teamHasTool(hop.team, name) || (net.length > 0 && isSafetyNetTool(name)),
    });
    return agent.run([createMessage('user', 'la demande')], { requestConfirmation: async () => true });
  };
  return { hops, providers, run };
}

async function collect(run: AsyncGenerator<AgentEvent>): Promise<AgentEvent[]> {
  const events: AgentEvent[] = [];
  for await (const event of run) events.push(event);
  return events;
}

const texts = (events: AgentEvent[]): string =>
  events
    .filter((event): event is Extract<AgentEvent, { type: 'assistant_delta' }> => event.type === 'assistant_delta')
    .map((event) => event.delta)
    .join('');
const results = (events: AgentEvent[]): ToolCallOutcome[] =>
  events.filter((event): event is Extract<AgentEvent, { type: 'tool_result' }> => event.type === 'tool_result').map((event) => event.outcome);

describe('les deux outils du filet', () => {
  it('sûrs, sans effet sur le PC, descriptions courtes', () => {
    const tools = createSafetyNetTools({ team: 'pc', teams: TEAMS });
    expect(tools.map((tool) => tool.name)).toEqual([CHANGE_TEAM_TOOL, ASK_PRECISION_TOOL]);
    for (const tool of tools) {
      expect(tool.risk, tool.name).toBe('safe');
      expect(tool.forceConfirm, tool.name).toBe(false);
      expect(tool.description.length, tool.name).toBeLessThan(260);
    }
    expect(SAFETY_NET_NOTE.length).toBeLessThan(520);
  });

  it('changer_de_famille : liste fermée des équipes du tour, sans l’équipe elle-même', () => {
    const [change] = createSafetyNetTools({ team: 'pc', teams: TEAMS });
    const famille = (change!.jsonSchema.properties as Record<string, { enum?: string[]; description?: string }>).famille!;
    expect(famille.enum).toEqual(['conversation', 'fichiers', 'web', 'musique', 'memoire', 'code']);
    expect(famille.description).toContain(`musique : ${TEAM_HINTS.musique}`);
    expect(change!.validate?.({ famille: 'musique' })).toBeNull();
    expect(change!.validate?.({ famille: 'Musique' })).toBeNull();
    expect(change!.validate?.({ famille: 'spotify' })).toBeNull();
    expect(change!.validate?.({ famille: 'pc' })).toMatch(/Tu es déjà l’équipe/);
    expect(change!.validate?.({ famille: 'cuisine' })).toMatch(/Choisis « famille » parmi/);
    // Une équipe absente de ce tour (Google non connecté) n'est pas proposée.
    expect(change!.validate?.({ famille: 'google' })).toMatch(/Équipe inconnue/);
  });

  it('sans autre équipe à qui passer la demande : seulement la question', () => {
    expect(createSafetyNetTools({ team: 'conversation', teams: ['conversation'] }).map((tool) => tool.name)).toEqual([ASK_PRECISION_TOOL]);
    expect(createSafetyNetTools({ team: 'pc', teams: TEAMS, change: false }).map((tool) => tool.name)).toEqual([ASK_PRECISION_TOOL]);
  });

  it('toutes les équipes ont une ligne d’aide, courte', () => {
    for (const team of ORCHESTRA_TEAMS) {
      expect(TEAM_HINTS[team], team).toBeTruthy();
      expect(TEAM_HINTS[team].length, team).toBeLessThan(90);
    }
  });

  it('le nom d’une équipe est lu sans casse ni accent ; rien n’est deviné', () => {
    expect(readTeamName('Mémoire', TEAMS)).toBe('memoire');
    expect(readTeamName('PC et applications', TEAMS)).toBe('pc');
    expect(readTeamName('internet', TEAMS)).toBe('web');
    expect(readTeamName('quotidien', TEAMS)).toBeNull();
    expect(readTeamName('', TEAMS)).toBeNull();
    expect(readTeamName(42, TEAMS)).toBeNull();
  });

  it('demander_precision : une question, trois choix au plus, sans doublon', async () => {
    const [, precision] = createSafetyNetTools({ team: 'fichiers', teams: TEAMS });
    expect(precision!.validate?.({ question: '' })).toMatch(/Il manque « question »/);
    expect(precision!.validate?.({ question: 'Quel dossier' })).toBeNull();
    const result = await precision!.run(
      { question: 'Quel dossier', choix: ['Documents', 'Bureau', 'documents', 'Téléchargements', 'Images'] },
      { requestConfirmation: async () => true },
    );
    expect(result).toMatchObject({
      ok: true,
      content: 'Quel dossier ? Documents, Bureau ou Téléchargements ?',
      data: { question: 'Quel dossier', choix: ['Documents', 'Bureau', 'Téléchargements'] },
    });
    expect(readChoices('rouge | bleu')).toEqual(['rouge', 'bleu']);
    expect(readChoices(undefined)).toEqual([]);
    expect(precisionQuestionText('Lequel ?')).toBe('Lequel ?');
    expect(precisionQuestionText('Tu parles du salon.', ['oui'])).toBe('Tu parles du salon ? Oui ?');
  });

  it('readSafetyNet ne lit qu’un appel réussi d’un outil du filet', () => {
    const outcome = (name: string, status: ToolCallOutcome['status'], data: unknown): ToolCallOutcome => ({
      callId: 'x',
      name,
      status,
      content: '',
      arguments: {},
      decision: 'auto',
      durationMs: 0,
      data,
    });
    expect(readSafetyNet(outcome(CHANGE_TEAM_TOOL, 'ok', { famille: 'web', raison: 'météo' }))).toEqual({ kind: 'changer', team: 'web', reason: 'météo' });
    expect(readSafetyNet(outcome(CHANGE_TEAM_TOOL, 'error', { famille: 'web' }))).toBeNull();
    expect(readSafetyNet(outcome(CHANGE_TEAM_TOOL, 'ok', { famille: 'cuisine' }))).toBeNull();
    expect(readSafetyNet(outcome(ASK_PRECISION_TOOL, 'ok', { question: 'Lequel ?', choix: ['a', 'b'] }))).toEqual({
      kind: 'precision',
      question: 'Lequel ?',
      choices: ['a', 'b'],
    });
    expect(readSafetyNet(outcome('web_search', 'ok', { famille: 'web' }))).toBeNull();
  });
});

describe('une équipe passe la demande (changer_de_famille)', () => {
  it('la même demande est rejouée dans l’équipe nommée, qui agit', async () => {
    const played: string[] = [];
    const { hops, providers, run } = runner(
      {
        pc: [call(CHANGE_TEAM_TOOL, { famille: 'musique', raison: 'c’est de la musique' }), say('ne doit pas être dit')],
        musique: [call('spotify_play', { query: 'du jazz' }), say('C’est parti.')],
      },
      played,
    );
    const changes: SafetyNetChange[] = [];
    const kept: unknown[] = [];
    const events = await collect(
      runWithSafetyNet('pc', { run, onChange: (change) => void changes.push(change), onKept: (item) => void kept.push(item) }),
    );
    expect(hops.map((hop) => [hop.index, hop.team, hop.last])).toEqual([
      [0, 'pc', false],
      [1, 'musique', false],
    ]);
    expect(hops[1]).toMatchObject({ from: 'pc', reason: 'c’est de la musique' });
    expect(changes).toEqual([{ from: 'pc', to: 'musique', reason: 'c’est de la musique', final: false }]);
    expect(played).toEqual(['spotify_play']);
    expect(texts(events)).toBe('C’est parti.');
    // L'équipe PC a rendu la main : son modèle n'a pas été relancé après l'outil.
    expect(providers.get('pc')!.requests).toHaveLength(1);
    // La seconde équipe a agi : le couple est bon à noter pour le trieur.
    expect(kept).toEqual([{ from: 'pc', to: 'musique', acted: true }]);
    expect(events.filter((event) => event.type === 'done')).toHaveLength(1);
    expect(events.at(-1)).toEqual({ type: 'done' });
  });

  it('chaque équipe ne voit que ses outils et le filet', async () => {
    const { providers, run } = runner({ pc: [call(CHANGE_TEAM_TOOL, { famille: 'fichiers' })], fichiers: [say('Trouvé.')] });
    await collect(runWithSafetyNet('pc', { run }));
    expect(providers.get('pc')!.requests[0]!.tools?.map((tool) => tool.name)).toEqual([
      'get_system_info',
      'open_application',
      CHANGE_TEAM_TOOL,
      ASK_PRECISION_TOOL,
    ]);
    expect(providers.get('fichiers')!.requests[0]!.tools?.map((tool) => tool.name)).toEqual([
      'read_file',
      CHANGE_TEAM_TOOL,
      ASK_PRECISION_TOOL,
      'fichiers_trouver',
    ]);
  });

  it('une règle connaît la bonne équipe : elle décide, pas le modèle (mesure du 25 décembre 2026, out-03)', async () => {
    const { hops, run } = runner({ memoire: [call(CHANGE_TEAM_TOOL, { famille: 'musique', raison: 'pas moi' })], pc: [say('Voilà.')] });
    const order = { team: 'pc' as const, tool: 'open_application', arguments: { name: 'Calculatrice' } };
    const changes: SafetyNetChange[] = [];
    await collect(runWithSafetyNet('memoire', { run, onChange: (change) => void changes.push(change) }, { rule: { team: 'pc', order } }));
    expect(changes).toMatchObject([{ from: 'memoire', to: 'pc', final: false }]);
    expect(hops[1]).toMatchObject({ team: 'pc', order });
    expect(hops[0]!.order).toBeUndefined();
  });

  it('la mauvaise équipe a prétendu agir : la demande part à celle que la règle connaît, sans rejouer la première', async () => {
    const { hops, run } = runner({ web: [say('C’est noté, j’ai ouvert la calculatrice.')], pc: [call('open_application', { name: 'calc' }), say('La calculatrice est ouverte.')] });
    const events = await collect(runWithSafetyNet('web', { run }, { rule: { team: 'pc' }, guard: { request: 'Ouvre la calculatrice' } }));
    expect(hops.map((hop) => hop.team)).toEqual(['web', 'pc']);
    expect(texts(events)).toBe('La calculatrice est ouverte.');
  });

  it('la règle dit la même équipe, ou il n’y en a pas : le modèle choisit', async () => {
    for (const rule of [null, { team: 'web' as const }]) {
      const { hops, run } = runner({ web: [call(CHANGE_TEAM_TOOL, { famille: 'musique' })] });
      await collect(runWithSafetyNet('web', { run }, { rule }));
      expect(hops.map((hop) => hop.team)).toEqual(['web', 'musique']);
    }
  });

  it('le nom d’une équipe pris pour un outil, ou une lettre de travers : compris (out-02, out-04)', async () => {
    const { hops, run } = runner({ web: [call('memoire', { famille: 'memoire', raison: 'à retenir' })] });
    await collect(runWithSafetyNet('web', { run }));
    expect(hops.map((hop) => hop.team)).toEqual(['web', 'memoire']);
    const asked: SafetyNetQuestion[] = [];
    const other = runner({ fichiers: [call('demandeur_precision', { question: 'Quel fichier ?' })] });
    await collect(runWithSafetyNet('fichiers', { run: other.run, onQuestion: (question) => void asked.push(question) }));
    expect(asked).toMatchObject([{ team: 'fichiers', question: 'Quel fichier ?' }]);
  });

  it('ce que les règles savent d’une phrase', () => {
    const turn = { history: [], teams: [...ORCHESTRA_TEAMS], toolNames: ['open_application', 'create_folder', 'remember_jarvis', 'search_files'], place: 'fenetre' as const };
    expect(ruleForTurn('Ouvre la calculatrice', turn)).toMatchObject({ team: 'pc', order: { tool: 'open_application' } });
    expect(ruleForTurn('Crée un dossier Vacances sur le bureau', turn)).toMatchObject({ team: 'fichiers', order: { tool: 'create_folder' } });
    expect(ruleForTurn('Retiens que mon dentiste est le docteur Morel', turn)).toEqual({ team: 'memoire' });
    expect(ruleForTurn('trouve mwa le fichié du budjet', turn)).toEqual({ team: 'fichiers' });
    expect(ruleForTurn('Raconte-moi une histoire', turn)).toBeNull();
  });

  it('un seul changement par tour : au second, l’équipe Conversation finit honnêtement, sans outil', async () => {
    const played: string[] = [];
    const { hops, providers, run } = runner(
      {
        pc: [call(CHANGE_TEAM_TOOL, { famille: 'musique' })],
        musique: [call(CHANGE_TEAM_TOOL, { famille: 'web' })],
        conversation: [call(CHANGE_TEAM_TOOL, { famille: 'pc' }), say('Je ne peux pas faire ça.')],
        web: [say('ne doit jamais tourner')],
      },
      played,
    );
    const changes: SafetyNetChange[] = [];
    const kept: unknown[] = [];
    const events = await collect(
      runWithSafetyNet('pc', { run, onChange: (change) => void changes.push(change), onKept: (item) => void kept.push(item) }),
    );
    expect(hops.map((hop) => [hop.team, hop.last])).toEqual([
      ['pc', false],
      ['musique', false],
      [HONEST_TEAM, true],
    ]);
    expect(changes.map((change) => [change.from, change.to, change.final])).toEqual([
      ['pc', 'musique', false],
      ['musique', 'conversation', true],
    ]);
    expect(providers.has('web')).toBe(false);
    // La dernière équipe n'a plus le filet : son appel est refusé, elle répond en parlant.
    expect(providers.get('conversation')!.requests[0]!.tools ?? []).toEqual([]);
    expect(results(events).at(-1)).toMatchObject({ name: CHANGE_TEAM_TOOL, status: 'error' });
    expect(texts(events)).toBe('Je ne peux pas faire ça.');
    expect(played).toEqual([]);
    // Rien à noter pour le trieur : personne n'a gardé la demande.
    expect(kept).toEqual([]);
    expect(events.filter((event) => event.type === 'done')).toHaveLength(1);
  });

  it('la seconde équipe répond sans agir : gardé, mais sans preuve', async () => {
    const { run } = runner({ pc: [call(CHANGE_TEAM_TOOL, { famille: 'web' })], web: [say('Je ne trouve rien.')] });
    const kept: unknown[] = [];
    await collect(runWithSafetyNet('pc', { run, onKept: (item) => void kept.push(item) }));
    expect(kept).toEqual([{ from: 'pc', to: 'web', acted: false }]);
  });

  it('équipe inconnue ou la sienne : l’outil refuse, l’équipe continue son tour', async () => {
    const { hops, run } = runner({
      pc: [call(CHANGE_TEAM_TOOL, { famille: 'cuisine' }), call('get_system_info', {}, 'c2'), say('Le PC va bien.')],
    });
    const events = await collect(runWithSafetyNet('pc', { run }));
    expect(hops).toHaveLength(1);
    expect(results(events).map((outcome) => [outcome.name, outcome.status])).toEqual([
      [CHANGE_TEAM_TOOL, 'error'],
      ['get_system_info', 'ok'],
    ]);
    expect(texts(events)).toBe('Le PC va bien.');
  });

  it('tour arrêté par l’utilisateur pendant le passage : rien d’autre ne démarre', async () => {
    const controller = new AbortController();
    const { hops, run } = runner({ pc: [call(CHANGE_TEAM_TOOL, { famille: 'musique' })] });
    const kept: unknown[] = [];
    const stream = runWithSafetyNet('pc', { run, onKept: (item) => void kept.push(item) }, { signal: controller.signal });
    for await (const event of stream) if (event.type === 'tool_result') controller.abort();
    expect(hops).toHaveLength(1);
    expect(kept).toEqual([]);
  });

  it('une équipe qui sait faire ne passe par aucun filet', async () => {
    const played: string[] = [];
    const { hops, run } = runner({ musique: [call('spotify_pause', {}), say('En pause.')] }, played);
    const changes: unknown[] = [];
    const events = await collect(runWithSafetyNet('musique', { run, onChange: (change) => void changes.push(change) }));
    expect(hops).toHaveLength(1);
    expect(changes).toEqual([]);
    expect(played).toEqual(['spotify_pause']);
    expect(texts(events)).toBe('En pause.');
  });
});

describe('une équipe pose une question (demander_precision)', () => {
  it('la question est dite, la demande attend la réponse, le modèle n’est pas relancé', async () => {
    const { providers, run } = runner({
      fichiers: [call(ASK_PRECISION_TOOL, { question: 'Quel fichier veux-tu ouvrir', choix: ['le devis', 'la facture'] }), say('ne doit pas être dit')],
    });
    const asked: unknown[] = [];
    const events = await collect(runWithSafetyNet('fichiers', { run, onQuestion: (question) => void asked.push(question) }));
    const text = 'Quel fichier veux-tu ouvrir ? Le devis ou la facture ?';
    expect(texts(events)).toBe(text);
    // Le raccourci Siri écoute la réponse : la question finit par un point d'interrogation, choix compris.
    expect(siriContinues(text)).toBe(true);
    expect(asked).toEqual([{ team: 'fichiers', question: 'Quel fichier veux-tu ouvrir', choices: ['le devis', 'la facture'], text }]);
    expect(providers.get('fichiers')!.requests).toHaveLength(1);
    expect(events.at(-2)).toMatchObject({ type: 'assistant_message', message: { role: 'assistant', content: text } });
  });

  it('la question écrite en texte vaut l’outil, une seule fois à l’écran, et se voit (`written`)', async () => {
    const guard = { request: 'Ouvre le fichier.' };
    const play = async (reply: string) => {
      const { run } = runner({ fichiers: [say(reply)] });
      const asked: unknown[] = [];
      const events = await collect(runWithSafetyNet('fichiers', { run, onQuestion: (question) => void asked.push(question) }, { guard }));
      return { asked, text: texts(events) };
    };
    const question = 'Quel fichier veux-tu ouvrir ?';
    expect(await play(question)).toEqual({ asked: [{ team: 'fichiers', question, choices: [], text: question, written: true }], text: question });
    expect((await play('Je ne le trouve pas. Autre chose ?')).asked).toEqual([]);
  });

  it('après une vraie action, une question de fin de réponse n’attend rien', async () => {
    const { run } = runner({ musique: [call('spotify_play', { query: 'du jazz' }), say('C’est parti. Quel volume veux-tu ?')] });
    const asked: unknown[] = [];
    await collect(runWithSafetyNet('musique', { run, onQuestion: (question) => void asked.push(question) }, { guard: { request: 'Mets du jazz' } }));
    expect(asked).toEqual([]);
  });

  it('la réponse complète la phrase d’origine, rejouée dans la même équipe', () => {
    const pending = precisionPending(
      { team: 'fichiers', original: 'Ouvre le fichier.', question: 'Quel fichier veux-tu ouvrir', choices: ['le devis', 'la facture'] },
      1_000,
    );
    expect(pending).toMatchObject({ kind: 'precision', team: 'fichiers', replay: null });
    expect(resolveClarification(pending, 'la facture', 2_000)).toEqual({ action: 'replay', text: 'Ouvre le fichier (précision : la facture)' });
    expect(resolveClarification(pending, 'Le deuxième.', 2_000)).toEqual({ action: 'replay', text: 'Ouvre le fichier (précision : la facture)' });
    expect(resolveClarification(pending, 'le premier s’il te plaît', 2_000)).toEqual({ action: 'replay', text: 'Ouvre le fichier (précision : le devis)' });
    expect(resolveClarification(pending, 'euh la dernière', 2_000)).toEqual({ action: 'replay', text: 'Ouvre le fichier (précision : la facture)' });
    expect(resolveClarification(pending, 'oui le devis', 2_000)).toEqual({ action: 'replay', text: 'Ouvre le fichier (précision : le devis)' });
    // Une réponse libre (aucun des choix) complète aussi la demande.
    expect(resolveClarification(pending, 'Celui de la semaine dernière.', 2_000)).toEqual({
      action: 'replay',
      text: 'Ouvre le fichier (précision : Celui de la semaine dernière)',
    });
    expect(completedRequest('Mets un minuteur ?', '  dix minutes. ')).toBe('Mets un minuteur (précision : dix minutes)');
  });

  it('« non », « laisse tomber » : abandonné ; une autre demande ou une question trop ancienne : ignorée', () => {
    const pending = precisionPending({ team: 'pc', original: 'Ferme l’appli', question: 'Laquelle', choices: ['Chrome', 'Steam'] }, 1_000);
    expect(resolveClarification(pending, 'non', 2_000)).toEqual({ action: 'drop', reply: 'D’accord, je laisse tomber.' });
    expect(resolveClarification(pending, 'Laisse tomber.', 2_000)).toMatchObject({ action: 'drop' });
    expect(resolveClarification(pending, 'laisse tomber, mets plutôt de la musique', 2_000)).toEqual({ action: 'ignore' });
    // « oui » ne choisit pas entre deux choix.
    expect(resolveClarification(pending, 'oui', 2_000)).toEqual({ action: 'ignore' });
    expect(resolveClarification(pending, 'Chrome', 1_000 + 2 * 60_000 + 1)).toEqual({ action: 'ignore' });
    expect(resolveClarification(pending, '   ', 2_000)).toEqual({ action: 'ignore' });
    // Question sans choix : « oui » y répond.
    const yesNo = precisionPending({ team: 'pc', original: 'Ferme Chrome', question: 'Tous les onglets aussi' }, 1_000);
    expect(resolveClarification(yesNo, 'oui', 2_000)).toEqual({ action: 'replay', text: 'Ferme Chrome (précision : oui)' });
  });

  it.each([
    ['Mets un minuteur de dix minutes', 'fichiers', true],
    ['Non, mets du jazz', 'fichiers', true],
    ['rapelle moi de sortir le gâteau dans dix minutes', 'pc', false],
    ['Rappelle-moi de sortir le gâteau dans dix minutes', 'pc', true],
    ['Mets-le dans Documents', 'fichiers', false],
    ['Dans le Drive', 'fichiers', false],
    // Un ordre complet (lot 3c) : il est fait, au lieu de compléter « Ouvre l'appli ».
    ['Ouvre Steam', 'pc', true],
    ['celui de la semaine dernière', 'fichiers', false],
    ['le deuxième', 'fichiers', false],
    // Une question à la place de la réponse (lot 1 bis : les questions en attente sont plus fréquentes).
    ['Quelle heure est-il ?', 'pc', true],
    ['combien font 12 fois 37', 'pc', true],
    ['C’est quoi un SSD ?', 'pc', true],
    ['Raconte-moi une blague', 'fichiers', true],
    ['Merci', 'pc', true],
    ['Qui a gagné le match ?', 'pc', true],
    ['Il fait quel temps à Lyon ?', 'pc', true],
    ['le cours de SPIE', 'pc', true],
    ['combien tu veux', 'concentration', false],
    ['Quand je rentre du travail', 'quotidien', false],
    ['Quel que soit son nom', 'fichiers', false],
    ['Discord', 'pc', false],
    ['30 minutes', 'concentration', false],
    ['reddit.com', 'concentration', false],
  ])('« %s » en réponse à l’équipe %s : nouvelle demande ? %s', (said, team, fresh) => {
    expect(isFreshOrder(said, team, new Set(ORCHESTRA_TEAMS))).toBe(fresh);
  });

  it('les questions d’avant (musique, unité) se lisent comme avant', () => {
    const music = { kind: 'musique' as const, original: 'On verra', replay: 'mets On verra', askedAt: 1_000 };
    expect(resolveClarification(music, 'oui', 2_000)).toEqual({ action: 'replay', text: 'mets On verra' });
    expect(resolveClarification(music, 'non', 2_000)).toMatchObject({ action: 'drop' });
    expect(resolveClarification(music, 'la facture', 2_000)).toEqual({ action: 'ignore' });
    expect(isClarificationQuestion('Tu veux que je mette de la musique ?')).toBe(true);
  });
});

describe('le modèle ne peut pas prétendre, dans la boucle du tour (§ 8)', () => {
  const guard = (request: string) => ({ guard: { request } });

  it('« c’est fait » sans outil : la même équipe est relancée une fois, et rien du premier essai n’est écrit', async () => {
    const played: string[] = [];
    const scripts = { pc: [say('Je lance Chrome pour toi.')] };
    const { hops, run } = runner(scripts, played);
    const events = await collect(
      runWithSafetyNet(
        'pc',
        {
          run: (hop) => {
            if (hop.retry) scripts.pc = [call('open_application', { name: 'chrome' }), say('Chrome est ouvert.')];
            return run(hop);
          },
        },
        guard('ouvre Chrome'),
      ),
    );
    expect(hops.map((hop) => [hop.index, hop.team, hop.retry ?? false])).toEqual([
      [0, 'pc', false],
      [0, 'pc', true],
    ]);
    expect(played).toEqual(['open_application']);
    expect(texts(events)).toBe('Chrome est ouvert.');
    // Une seule réponse enregistrée : le mensonge n'entre pas dans l'historique.
    const said = events.filter((event): event is Extract<AgentEvent, { type: 'assistant_message' }> => event.type === 'assistant_message');
    expect(said.map((event) => event.message.content).filter(Boolean)).toEqual(['Chrome est ouvert.']);
  });

  it('deux mensonges de suite : pas de troisième essai, une phrase honnête', async () => {
    const { hops, run } = runner({ pc: [say('C’est fait, Chrome est ouvert.')] });
    const events = await collect(runWithSafetyNet('pc', { run }, guard('ouvre Chrome')));
    expect(hops).toHaveLength(2);
    expect(texts(events)).toBe(NOT_DONE_REPLY);
    expect(events.filter((event) => event.type === 'done')).toHaveLength(1);
  });

  it('la relance porte le reproche dans la consigne ; l’étape ordinaire non', () => {
    const base = catalogue();
    const hop: SafetyNetHop = { index: 0, team: 'pc', last: false };
    expect(teamTurnSetup(base, hop, TEAMS).safetyNetNote).toBe(SAFETY_NET_NOTE);
    expect(teamTurnSetup(base, { ...hop, retry: true }, TEAMS).safetyNetNote).toBe(`${SAFETY_NET_NOTE}\n\n${CLAIM_RETRY_NOTE}`);
  });

  it('un tour arrêté ne relance rien', async () => {
    const controller = new AbortController();
    const { hops, run } = runner({ pc: [say('C’est fait, Chrome est ouvert.')] });
    const stream = runWithSafetyNet('pc', { run: (hop) => (controller.abort(), run(hop)) }, { signal: controller.signal, ...guard('ouvre Chrome') });
    await collect(stream);
    expect(hops).toHaveLength(1);
  });

  it('la relance peut encore passer la demande à la bonne équipe', async () => {
    const scripts: Partial<Record<OrchestraTeam, ChatStreamEvent[][]>> = {
      pc: [say('J’ai mis la musique en pause.')],
      musique: [call('spotify_pause', {}), say('C’est en pause.')],
    };
    const { hops, run } = runner(scripts);
    const events = await collect(
      runWithSafetyNet(
        'pc',
        {
          run: (hop) => {
            if (hop.retry) scripts.pc = [call(CHANGE_TEAM_TOOL, { famille: 'musique' })];
            return run(hop);
          },
        },
        guard('mets la musique en pause'),
      ),
    );
    expect(hops.map((hop) => [hop.team, hop.retry ?? false])).toEqual([
      ['pc', false],
      ['pc', true],
      ['musique', false],
    ]);
    expect(texts(events)).toBe('C’est en pause.');
  });

  it('un outil qui pose sa question : elle est posée telle quelle, sans relancer le modèle (lot 2 bis)', async () => {
    const tools = new ToolManager().register(
      defineTool({
        name: 'move_file',
        description: 'Déplace.',
        risk: 'safe',
        schema: z.object({}).passthrough(),
        execute: async () => ({
          ok: false,
          content: '« D:/Archives/notes.txt » existe déjà. Relance avec overwrite=true.',
          ask: overwriteQuestion('D:/Archives/notes.txt'),
        }),
      }),
    );
    const provider = new ScriptedProvider([
      call('move_file', { source: 'D:/notes.txt', destination: 'D:/Archives/notes.txt' }),
      call('move_file', { source: 'D:/notes.txt', destination: 'D:/Archives/notes.txt', overwrite: true }),
      say('Fait. Le fichier a été déplacé dans D:/Archives.'),
    ]);
    const request = 'déplace notes.txt dans Archives';
    const asked: SafetyNetQuestion[] = [];
    const events = await collect(
      runWithSafetyNet(
        'fichiers',
        {
          run: () =>
            new Agent(provider, teamToolView(tools, 'fichiers', { request }), { systemPrompt: 'test' }).run([createMessage('user', request)], {
              requestConfirmation: async () => true,
            }),
          onQuestion: (question) => void asked.push(question),
        },
        guard(request),
      ),
    );
    const question = 'Un fichier notes.txt existe déjà dans Archives. Je le remplace ?';
    expect(texts(events)).toBe(question);
    expect(results(events)).toHaveLength(1);
    expect(asked).toEqual([{ team: 'fichiers', question, choices: [], text: question, yes: 'oui, remplace « notes.txt »' }]);
  });

  it('le même appel raté deux fois n’est pas tenté une troisième : la réponse dit l’échec (lot 2 bis)', async () => {
    let tries = 0;
    const tools = new ToolManager().registerAll([
      defineTool({
        name: 'take_screenshot',
        description: 'Capture.',
        risk: 'safe',
        schema: z.object({}).passthrough(),
        execute: async () => {
          tries += 1;
          return { ok: false, outcome: 'timeout', content: "La capture d'écran n'a pas répondu en 15 s : aucune image n'a été enregistrée." };
        },
      }),
      defineTool({ name: 'open_application', description: 'Ouvre.', risk: 'safe', schema: z.object({}).passthrough(), execute: async () => ({ ok: true, content: 'Le Bloc-notes est ouvert.' }) }),
    ]);
    const provider = new ScriptedProvider([call('open_application', { name: 'notepad' }), ...Array.from({ length: 5 }, () => call('take_screenshot', {})), say('Voilà.')]);
    const request = 'ouvre le bloc-notes et fais une capture';
    const events = await collect(
      runWithSafetyNet(
        'pc',
        {
          run: () =>
            new Agent(provider, teamToolView(tools, 'pc', { request }), { systemPrompt: 'test' }).run([createMessage('user', request)], {
              requestConfirmation: async () => true,
            }),
        },
        guard(request),
      ),
    );
    expect(tries).toBe(2);
    expect(texts(events)).toBe(
      "Le Bloc-notes est ouvert. Ça n'a pas marché. La capture d'écran n'a pas répondu en 15 s : aucune image n'a été enregistrée.",
    );
    expect(events.at(-1)?.type).toBe('done');
  });

  it('sans garde (le chat d’avant), le texte passe tel quel', async () => {
    const { hops, run } = runner({ pc: [say('C’est fait, Chrome est ouvert.')] });
    expect(texts(await collect(runWithSafetyNet('pc', { run })))).toBe('C’est fait, Chrome est ouvert.');
    expect(hops).toHaveLength(1);
  });
});

describe('ce que le filet ne touche pas', () => {
  it('le cerveau qui trie ne reçoit ni les outils ni la consigne du filet', () => {
    const prompt = routerSystemPrompt(availableTeams(['spotify_play', 'search_files', 'web_search']));
    expect(prompt).not.toContain(CHANGE_TEAM_TOOL);
    expect(prompt).not.toContain(ASK_PRECISION_TOOL);
    expect(prompt).not.toContain('FILET');
  });

  it('aucune équipe ne les liste : ils sont ajoutés au tour, jamais au catalogue', () => {
    for (const team of ORCHESTRA_TEAMS) {
      expect(teamHasTool(team, CHANGE_TEAM_TOOL), team).toBe(false);
      expect(teamHasTool(team, ASK_PRECISION_TOOL), team).toBe(false);
      expect(TEAM_SPECS[team].prompt).not.toContain(CHANGE_TEAM_TOOL);
    }
    expect(catalogue().schemas().some((schema) => isSafetyNetTool(schema.name))).toBe(false);
  });
});

describe('il raconte, il ne demande rien (lot 5b bis)', () => {
  it.each(['Ma tortue s’appelle Caroline', 'Le match était nul', 'Mon neveu a douze ans'])('oui : %s', (text) => expect(onlyTells(text)).toBe(true));
  // Une préférence sur Jarvis a déjà son chemin : l'équipe Mémoire.
  it.each(['Je préfère que tu me tutoies', 'Mon neveu a douze ans, trouve-lui un livre', 'Il fait trop chaud'])('non : %s', (text) => expect(onlyTells(text)).toBe(false));

  it('aucun outil, pas même le filet', () => {
    const base = new ToolManager();
    const hop: SafetyNetHop = { team: 'conversation', index: 0, last: false };
    const names = (net?: boolean): string[] => teamTurnSetup(base, hop, ORCHESTRA_TEAMS, [], net === undefined ? {} : { net }).tools.schemas().map((tool) => tool.name);
    expect(names()).toEqual([CHANGE_TEAM_TOOL, ASK_PRECISION_TOOL]);
    expect(names(false)).toEqual([]);
    expect(teamTurnSetup(base, hop, ORCHESTRA_TEAMS, [], { net: false }).safetyNetNote).toBe('');
  });
});
