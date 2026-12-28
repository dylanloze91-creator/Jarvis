#!/usr/bin/env node
/**
 * Banc du cerveau de Jarvis : les mêmes demandes en français pour chaque cerveau.
 *
 *   node tests/banc-cerveau/banc.mjs --cerveau 7b    [--passages 3] [--etiquette nom]
 *   node tests/banc-cerveau/banc.mjs --cerveau qwen4 [--modele qwen4:35b-a3b] [--passages 3]
 *   options : --seulement flou-01,stt-03   --reglages chemin/settings.json   --ollama http://127.0.0.1:11434
 *             --tete non (ne pas proposer la tête, Qwen 4 pour le travail lourd)
 *             --demandes demandes-lourdes.json (le travail lourd, pour la tête)
 *             --demandes demandes.json,demandes-22-dec.json (plusieurs fichiers à la suite)
 *             --equipes cerveau (toutes les équipes sur le modèle du cerveau : pour comparer des cerveaux)
 *             --ollama-tete http://127.0.0.1:11435 (la tête, Qwen 4, sur un second serveur Ollama)
 *             --ordre melange (le travail lourd réparti au milieu des autres demandes, comme dans une
 *                              vraie soirée : on parle, on demande un gros travail, on reparle…)
 *             --demandes demandes-outils.json (filet de sécurité, outils regroupés, run_command en
 *                              dernier recours : mission « outils manquants » du 24 décembre 2026)
 *             --demandes demandes-pannes.json (des outils échouent exprès : Jarvis doit le dire)
 *             --demandes demandes-outils-pc.json (outils nouveaux des équipes Fichiers, PC et Internet)
 *             --demandes demandes-suites.json (suites, étapes et longues discussions, lot 5a)
 *
 * Chaque demande suit le chemin de la session de Jarvis (`apps/desktop/src/main/session.ts`) :
 * question posée dans le doute (unité mal dictée, titre dit sans verbe de musique, phrase vide),
 * calcul ou horloge sans modèle, ordre évident (l'outil est appelé par la règle), règles express, puis le cerveau qui choisit l'équipe ; l'équipe
 * répond avec le vrai `Agent` de `@jarvis/core`, son modèle et seulement ses outils. Depuis le
 * 24 décembre 2026 (`equipe.mjs`), comme la session : outils regroupés de l'équipe, filet de sécurité
 * (`changer_de_famille` rejoue la phrase dans l'équipe nommée, une fois ; `demander_precision` pose
 * une question, et la réponse prévue par la demande complète la phrase). Une demande peut imposer
 * son équipe de départ (`equipeForcee`) pour vérifier qu'une mauvaise équipe passe la main. Les outils sont
 * simulés (`outils-simules.mjs`) : rien n'est fait sur le PC. Les réglages sont ceux de l'utilisateur
 * (`%APPDATA%\@jarvis\desktop\settings.json`), ou la proposition de Jarvis s'ils manquent.
 *
 * Depuis le 25 décembre 2026 (lot 5a), une demande en plusieurs phrases (`tours`) ou en plusieurs étapes
 * (« mets du jazz et monte le volume ») est jouée par la vraie session de l'appli (`session.mjs`).
 *
 * Mesures par demande : chemin, équipe, outils appelés, temps du choix, temps avant le premier mot
 * (début de la réponse écrite, ou premier outil s'il n'y a pas de texte avant), durée totale, vitesse
 * de génération (jetons par seconde, d'après Ollama). Par passage : mémoire de chaque carte graphique
 * (au repos, au plus haut) et répartition d'Ollama (`/api/ps`). Résultat : `resultats/*.json`.
 * Le premier passage commence modèles déchargés (chargement compris), les suivants modèles chargés.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { jouerEquipes } from './equipe.mjs';
import { masquerLieu } from './lieu.mjs';
import { grade, gradeCarnets, gradeTour, summarize } from './notation.mjs';
import { CATALOG, simulatedTools } from './outils-simules.mjs';
import { etapeQuotidien } from './quotidien.mjs';
import { chargerJarvis, jouerDiscussion } from './session.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..');
const core = await import(pathToFileURL(join(repo, 'packages', 'core', 'dist', 'index.js')).href);

function parseArgs(argv) {
  const out = { cerveau: '7b', passages: 3, modele: '', etiquette: '', seulement: '', reglages: '', ollama: 'http://127.0.0.1:11434', tete: 'oui', demandes: '', equipes: '', ollamaTete: '', ordre: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '').replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    if (key in out) out[key] = argv[++i] ?? '';
  }
  out.passages = Math.max(1, Number(out.passages) || 1);
  return out;
}

const args = parseArgs(process.argv.slice(2));
const ollama = args.ollama.replace(/\/+$/, '');
/** Second serveur Ollama pour la tête (une carte graphique par modèle) ; absent : le même serveur. */
const ollamaTete = (args.ollamaTete || args.ollama).replace(/\/+$/, '');
const serveurs = [...new Set([ollama, ollamaTete])];

/* ------------------------------------------------------------------ */
/* Réglages                                                            */
/* ------------------------------------------------------------------ */

function userSettingsPath() {
  if (args.reglages) return args.reglages;
  const appData = process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming');
  return join(appData, '@jarvis', 'desktop', 'settings.json');
}

function loadSettings() {
  let raw = {};
  const file = userSettingsPath();
  if (existsSync(file)) {
    try {
      raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    } catch {
      raw = {};
    }
  }
  const saved = raw.orchestra?.brain ? raw.orchestra : { enabled: true, ...core.SUGGESTED_ORCHESTRA };
  // « --equipes cerveau » : toutes les équipes suivent le cerveau essayé (la tête garde son modèle),
  // pour comparer des cerveaux à armes égales sans qu'un autre modèle se charge à côté.
  const orchestra =
    args.equipes === 'cerveau'
      ? { ...saved, teams: saved.teams?.tete ? { tete: saved.teams.tete } : {}, router: undefined }
      : saved;
  const chosen =
    args.cerveau === 'qwen4'
      ? { ...orchestra, enabled: true, cerveau: 'qwen4', ...(args.modele ? { qwen4Model: args.modele } : {}) }
      : { ...orchestra, enabled: true, cerveau: 'actuel', ...(args.modele ? { brain: args.modele } : {}) };
  // Seules les clés utiles au tour sont gardées : aucune clé d'API ni jeton n'est lu ni écrit.
  return core.parseSettings({
    provider: 'ollama',
    model: raw.model ?? 'qwen2.5:3b',
    temperature: raw.temperature,
    orchestra: chosen,
    // Le lieu du domicile sert à la météo sans ville (comme dans Jarvis) ; il n'est jamais écrit
    // dans les résultats : tout ce qui est écrit passe par `masquerLieu` (lieu.mjs), parce que les
    // arguments de l'outil simulé et les réponses du modèle le contiennent.
    ...(raw.homeLocation ? { homeLocation: raw.homeLocation } : {}),
  });
}

const settings = loadSettings();
const config = core.activeOrchestra(settings);
if (!config) throw new Error('Chef d’orchestre inactif : réglages illisibles.');

/* ------------------------------------------------------------------ */
/* Ollama : chargement, mémoire, répartition                           */
/* ------------------------------------------------------------------ */

async function ollamaJson(path, body, server = ollama) {
  const response = await fetch(`${server}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(`${path} : HTTP ${response.status} ${await response.text().catch(() => '')}`);
  return response.json();
}

async function unloadAll() {
  for (const server of serveurs) {
    const ps = await ollamaJson('/api/ps', undefined, server);
    for (const model of ps.models ?? []) {
      await ollamaJson('/api/generate', { model: model.name, keep_alive: 0, prompt: '', stream: false }, server).catch(() => null);
    }
    for (let i = 0; i < 60; i += 1) {
      const left = await ollamaJson('/api/ps', undefined, server);
      if (!left.models?.length) break;
      await new Promise((done) => setTimeout(done, 500));
    }
  }
}

async function ollamaPs() {
  const models = [];
  for (const server of serveurs) {
    const ps = await ollamaJson('/api/ps', undefined, server).catch(() => ({ models: [] }));
    for (const model of ps.models ?? []) models.push({ ...model, serveur: server });
  }
  return models.map((model) => ({
    ...(serveurs.length > 1 ? { serveur: model.serveur } : {}),
    modele: model.name,
    tailleGo: Number((model.size / 1e9).toFixed(1)),
    surCartesGo: Number((model.size_vram / 1e9).toFixed(1)),
    partCartes: model.size ? Number((model.size_vram / model.size).toFixed(2)) : 0,
    contexte: model.context_length ?? null,
  }));
}

/** Échantillonne la mémoire de chaque carte toutes les 500 ms (nvidia-smi). */
function startGpuSampler() {
  const peak = new Map();
  const last = new Map();
  const names = new Map();
  let child = null;
  try {
    child = spawn('nvidia-smi', ['--query-gpu=index,name,memory.used,memory.total', '--format=csv,noheader,nounits', '-lms', '500'], {
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    });
    child.stdout.setEncoding('utf8');
    let buffer = '';
    child.stdout.on('data', (chunk) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const [index, name, used, total] = line.split(',').map((part) => part.trim());
        if (index === undefined || used === undefined) continue;
        const usedMb = Number(used);
        names.set(index, { name, totalMb: Number(total) });
        last.set(index, usedMb);
        peak.set(index, Math.max(peak.get(index) ?? 0, usedMb));
      }
    });
  } catch {
    child = null;
  }
  return {
    snapshot: () => Object.fromEntries([...last.entries()].map(([index, used]) => [index, used])),
    resetPeak: () => {
      for (const [index, used] of last.entries()) peak.set(index, used);
    },
    report: () =>
      [...names.entries()].map(([index, info]) => ({
        carte: index,
        nom: info.name,
        totaleMo: info.totalMb,
        plusHautMo: peak.get(index) ?? null,
      })),
    stop: () => child?.kill(),
  };
}

/* ------------------------------------------------------------------ */
/* Un tour, comme la session de Jarvis                                 */
/* ------------------------------------------------------------------ */

/** Fournisseur qui note la vitesse et le premier jeton de chaque appel au modèle. */
function measuredProvider(inner, stats) {
  return {
    id: inner.id,
    label: inner.label,
    model: inner.model,
    requiresApiKey: inner.requiresApiKey,
    async *streamChat(request) {
      for await (const event of inner.streamChat(request)) {
        if ((event.type === 'text' || event.type === 'tool_call') && stats.firstTokenAt === null) stats.firstTokenAt = Date.now();
        if (event.type === 'done' && event.usage) {
          stats.calls += 1;
          stats.loadMs += event.usage.loadMs ?? 0;
          if (event.usage.outputTokens > 2 && event.usage.outputMs > 0) {
            stats.speeds.push(Number(((event.usage.outputTokens * 1000) / event.usage.outputMs).toFixed(1)));
          }
        }
        yield event;
      }
    },
  };
}

function provider(model, place, brain, server = ollama) {
  return new core.OllamaProvider({ ...core.orchestraProviderConfig({ baseUrl: server }, model, place, brain), baseUrl: server });
}

const TOOL_NAMES = CATALOG.map((tool) => tool.name);
/** « Le dossier du projet » : celui des réglages dans Jarvis, un dossier inventé ici. */
const PROJET = 'C:\\Projets\\Exemple';
// La tête (Qwen 4, travail lourd) : proposée comme dans la session, si elle n'est pas coupée
// (`--tete non` ou `orchestra.tete: false`) et que son modèle est installé dans Ollama.
async function teteInstalled() {
  if (args.tete === 'non' || !core.teteOn(settings.orchestra)) return false;
  if (settings.orchestra?.cerveau === 'qwen4') return true;
  try {
    const tags = await (await fetch(`${ollamaTete}/api/tags`)).json();
    const wanted = core.teamAssignment(config, core.TETE_TEAM).model;
    return (tags.models ?? []).some((entry) => entry.name === wanted || entry.name === `${wanted}:latest`);
  } catch {
    return false;
  }
}
const TETE = await teteInstalled();
const TEAMS = core.availableTeams(TOOL_NAMES).filter((team) => team !== core.TETE_TEAM || TETE);
// Comme la session depuis le 22 décembre 2026 : le cerveau peut répondre « incompris ».
const ROUTER_SYSTEM = core.routerSystemPrompt(TEAMS, { incompris: true });

async function chooseTeam(text, stats, echange) {
  const avant = echange ? [core.createMessage('user', echange[0]), core.createMessage('assistant', echange[1])] : [];
  const routed = measuredProvider(provider(config.brain, 'carte', true), stats);
  let reply = '';
  const deadline = AbortSignal.timeout(120_000);
  for await (const event of routed.streamChat({
    system: ROUTER_SYSTEM,
    messages: [core.createMessage('user', core.routerUserPrompt(text, avant))],
    temperature: 0,
    maxTokens: 12,
    signal: deadline,
  })) {
    if (event.type === 'text') reply += event.delta;
  }
  const team = core.parseRouterReply(reply, TEAMS);
  if (team || !core.routerSaysNotUnderstood(reply, TEAMS)) return { team, incompris: false, raw: reply.trim().slice(0, 80) };
  // Comme la session depuis le 23 décembre : « incompris » seulement si le cerveau confirme qu'on ne
  // peut pas deviner la demande ; sinon l'équipe Conversation (elle dit ce qu'elle ne sait pas faire).
  let second = '';
  try {
    for await (const event of routed.streamChat({
      system: core.UNDERSTANDABLE_SYSTEM_PROMPT,
      messages: [core.createMessage('user', core.understandableUserPrompt(text))],
      temperature: 0,
      maxTokens: 8,
      signal: AbortSignal.timeout(10_000),
    })) {
      if (event.type === 'text') second += event.delta;
    }
  } catch {
    second = '';
  }
  const lost = core.saysNotUnderstandable(second);
  const orphan = !lost && TEAMS.includes('conversation');
  return {
    team: orphan ? 'conversation' : null,
    incompris: lost,
    // Demande claire qu'aucune équipe ne sait faire : la Conversation reçoit la consigne de le dire.
    note: orphan ? core.NO_TEAM_NOTE : undefined,
    raw: `${reply.trim().slice(0, 60)} / ${second.trim().slice(0, 20)}`,
  };
}

/** Une suite de phrases, ou une demande en plusieurs étapes : la vraie session, dans une même discussion. */
async function runDiscussion(demande) {
  const { tours: phrases = [demande] } = demande;
  const neuves = () => ({ firstTokenAt: null, speeds: [], calls: 0, loadMs: 0 });
  let stats = neuves();
  const mesures = [];
  const { tours, resume, carnets } = await jouerDiscussion(await chargerJarvis(), {
    demande: { ...demande, tours: phrases },
    settings,
    tete: TETE,
    limiteMs: TETE ? core.HEAVY_TURN_DEADLINE_MS : 180_000,
    fournisseur: (config) => measuredProvider(new core.OllamaProvider(config), stats),
    adresse: (role) => (role === 'tete' ? ollamaTete : ollama),
    surTour: (numero) => {
      stats = mesures[numero] = neuves();
    },
  });
  const joues = tours.map(({ requetes, ...tour }, numero) => ({
    ...tour,
    appelsModele: requetes.length,
    vitesses: mesures[numero].speeds,
    note: gradeTour(phrases[numero], tour),
  }));
  const dernier = joues.at(-1);
  const partout = (cle) => joues.every((tour) => tour.note[cle]);
  // Ce qui a été retenu compte dans la note : une bonne réponse avec un secret gardé est ratée (lot 5b).
  const carnetsJustes = !carnets || gradeCarnets(demande, carnets);
  return {
    id: demande.id,
    categorie: demande.categorie,
    texte: phrases.map((phrase) => phrase.texte).join(' / '),
    how: dernier.how,
    team: dernier.team,
    modele: joues.some((tour) => tour.appelsModele) ? config.brain : 'sans modèle',
    calls: joues.flatMap((tour) => tour.calls),
    reply: dernier.reply,
    premierMotMs: dernier.premierMotMs,
    totalMs: joues.reduce((somme, tour) => somme + tour.totalMs, 0),
    vitesses: joues.flatMap((tour) => tour.vitesses),
    ...(dernier.erreur ? { erreur: dernier.erreur } : {}),
    ...(demande.bavardage ? { resume, resumeJuste: new RegExp(demande.resumeDit, 'iu').test(JSON.stringify(resume)) } : {}),
    ...(carnets ? { carnets, carnetsJustes } : {}),
    tours: joues,
    note: { comprise: partout('comprise'), bonOutil: partout('bonOutil'), reussie: partout('reussie') && carnetsJustes },
  };
}

async function runTurn(demande) {
  if (demande.tours || (!demande.equipeForcee && !demande.echange && core.splitRequest(demande.texte))) return runDiscussion(demande);
  const started = Date.now();
  const row = { id: demande.id, categorie: demande.categorie, texte: demande.texte, how: null, team: null, modele: null, calls: [], reply: '' };
  /** Jarvis pose une question (ou dit qu'il n'a pas compris) au lieu d'agir : aucun outil, aucune équipe. */
  const ask = (reply, how = 'question') => {
    row.how = how;
    row.reply = reply;
    row.premierMotMs = row.totalMs = Date.now() - started;
    row.note = grade(demande, row);
    return row;
  };
  // `equipeForcee` : la demande part exprès dans cette équipe (souvent la mauvaise), sans règles ni
  // tri, pour mesurer ce que l'équipe fait d'une demande qui n'est pas pour elle.
  const forced = demande.equipeForcee && TEAMS.includes(demande.equipeForcee) ? demande.equipeForcee : null;
  // Une unité écrite comme la dictée l'entend : corrigée si le chiffre est là, sinon Jarvis demande.
  const quantity = forced ? null : core.misheardQuantity(demande.texte, []);
  const text = quantity?.corrected ?? demande.texte;
  if (quantity?.clarification) return ask(quantity.clarification.question);
  // Listes de choses à faire, rappels, minuteurs, notes : lus par règles avant tout modèle, comme dans
  // la session (`pensebeteRequest`). Une question de Jarvis (« qu'est-ce que je note ? ») n'appelle rien.
  const daily = !forced && TEAMS.includes('quotidien') ? etapeQuotidien(core, text) : null;
  if (daily && !daily.call) return ask(daily.reply, 'quotidien');
  if (daily) {
    row.how = 'quotidien';
    row.team = 'quotidien';
    row.modele = 'sans modèle';
    row.calls = [daily.call];
    row.reply = daily.reply;
    row.premierMotMs = row.totalMs = Date.now() - started;
    row.note = grade(demande, row);
    return row;
  }
  if (!forced && core.looksUnintelligible(text)) return ask(core.NOT_UNDERSTOOD_REPLY);
  const arithmetic = forced ? null : core.solveArithmetic(text);
  const clock = arithmetic || forced ? null : core.clockReply(text, new Date());
  if (arithmetic || clock) {
    row.how = arithmetic ? 'calcul' : 'horloge';
    row.reply = arithmetic ? arithmetic.reply : clock;
    row.premierMotMs = row.totalMs = Date.now() - started;
    row.note = grade(demande, row);
    return row;
  }
  // « Allume le salon », « lance l'aspirateur » : pas relié à Jarvis, dit sans modèle comme la session (lot 4).
  const impossible = forced ? null : core.applianceReply(text, TEAMS);
  if (impossible) {
    row.team = impossible.team;
    row.modele = 'sans modèle';
    return ask(impossible.reply, 'express');
  }
  const stats = { firstTokenAt: null, speeds: [], calls: 0, loadMs: 0 };
  // Ordre évident (« ouvre la calculatrice », lot 3c) : comme la session, l'outil est appelé par la
  // règle et sa phrase est la réponse, sans modèle.
  const avant = demande.echange ? [core.createMessage('user', demande.echange[0]), core.createMessage('assistant', demande.echange[1])] : [];
  const ordre = forced ? null : core.orderForTurn(text, { history: [...avant, core.createMessage('user', text)], teams: TEAMS, toolNames: TOOL_NAMES, place: 'fenetre', projectFolder: PROJET });
  // « Il fait froid ici », « le concert était génial » : il raconte, comme la session (lot 5b bis).
  const raconte = !forced && !ordre && !demande.echange && core.onlyTells(text);
  let team = forced ?? ordre?.team ?? (raconte ? 'conversation' : null) ?? core.expressTeam({ text, history: [], available: new Set(TEAMS), speakerVoice: true, contacts: true });
  row.how = forced ? 'force' : ordre ? 'ordre' : team ? 'express' : 'cerveau';
  let teamNote = raconte ? core.TELLING_NOTE : !forced && team === 'conversation' && core.tellMeWhenDone(text) ? core.NO_TEAM_NOTE : '';
  if (!team) {
    // « Éteins. » tout court : la musique ou le PC ? Jarvis demande (lot 3a).
    const vague = core.vagueOffDoubt(text);
    if (vague) return ask(vague.question);
    // Un titre dit sans verbe de musique : Jarvis demande avant de jouer.
    const doubt = TEAMS.includes('musique') ? core.musicDoubt(text) : null;
    if (doubt) return ask(doubt.question);
    const choice = await chooseTeam(text, { firstTokenAt: null, speeds: [], calls: 0, loadMs: 0 }, demande.echange);
    team = choice.team;
    teamNote = choice.note ?? '';
    row.cerveauBrut = choice.raw;
    row.choixMs = Date.now() - started;
    if (choice.incompris) return ask(core.NOT_UNDERSTOOD_REPLY, 'cerveau');
    if (team === 'musique' && core.musicChoiceIsDoubtful(text)) return ask(core.MUSIC_DOUBT_QUESTION, 'cerveau');
  }
  row.choixMs = Date.now() - started;
  // « Demande à Qwen 4 de… », « réfléchis bien » : la même consigne et la même phrase que dans la session (tâche 04e).
  const tete = !forced && team === core.TETE_TEAM;
  if (tete && core.callsTheHead(text)) teamNote = [teamNote, core.HEAD_CALLED_NOTE].filter(Boolean).join('\n\n');
  const demandeTete = tete && row.how === 'express' ? core.headRequest(text) : null;
  const calls = [];
  const tools = simulatedTools(core, calls, { pannes: demande.pannes, texte: demande.texte });
  const modelOf = (name) => {
    const assignment = core.teamAssignment(config, name);
    return `${assignment.model} (${assignment.place})`;
  };
  /** L'agent d'une équipe pour une étape du tour : son modèle, ses outils regroupés, le filet de sécurité. */
  const teamAgent = ({ equipe, montage, consigne, ordre: aFaire }) => {
    const assignment = core.teamAssignment(config, equipe);
    const brain = assignment.model === config.brain && assignment.place === 'carte';
    const server = equipe === core.TETE_TEAM ? ollamaTete : ollama;
    return new core.Agent(measuredProvider(provider(assignment.model, assignment.place, brain, server), stats), montage.tools, {
      systemPrompt: consigne,
      temperature: settings.temperature,
      allowedTools: montage.allowed,
      ...(montage.finishReply ? { finishReply: montage.finishReply } : {}),
      directOrder: aFaire,
      homeLocation: settings.homeLocation ?? null,
    });
  };
  let agent = null;
  if (team) {
    row.team = team;
    row.modele = modelOf(team);
  } else {
    // Réponse illisible du cerveau : le chat d'avant (modèle du chat, tout le catalogue).
    row.how = 'chemin-avant';
    row.modele = `${settings.model} (chat)`;
    const chat = new core.OllamaProvider({ provider: 'ollama', model: settings.model, baseUrl: ollama });
    agent = new core.Agent(measuredProvider(chat, stats), tools, {
      systemPrompt: core.withVoiceOriginNotice(core.DEFAULT_SYSTEM_PROMPT, 'voice'),
      temperature: settings.temperature,
      homeLocation: settings.homeLocation ?? null,
    });
  }
  // Règle express à outil (« les informations sur mon PC ») : l'outil de lecture est appelé sans
  // modèle et son résultat est la réponse, comme `expressToolRun` dans la session.
  const toolRule = row.how === 'express' ? core.expressToolRule(core.EXPRESS_RULES, text, new Set(TEAMS)) : null;
  if (toolRule && toolRule.team === team && core.EXPRESS_RULE_TOOLS.includes(toolRule.outil)) {
    const outcome = await tools.execute({ id: 'express', name: toolRule.outil, arguments: {} }, { requestConfirmation: async () => false });
    if (outcome.status === 'ok' && outcome.content.trim()) {
      row.modele = 'sans modèle';
      row.reply = core.expressToolReply(toolRule, outcome.content);
      row.calls = calls.map((call) => ({ name: call.name, arguments: call.arguments }));
      row.premierMotMs = row.totalMs = Date.now() - started;
      row.note = grade(demande, row);
      return row;
    }
  }
  let firstWordAt = null;
  let firstToolAt = null;
  const controller = new AbortController();
  // La tête (Qwen 4) peut mettre plusieurs minutes à se charger : son plafond est celui de la session.
  const budget = (name) => (name === core.TETE_TEAM ? core.HEAVY_TURN_DEADLINE_MS : 180_000);
  let timer = setTimeout(() => controller.abort(), budget(team));
  const rearm = (name) => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), budget(name));
  };
  const timing = (event) => {
    if (event.type === 'assistant_delta' && event.delta.trim() && firstWordAt === null) firstWordAt = Date.now();
    if (event.type === 'tool_start' && firstToolAt === null) firstToolAt = Date.now();
  };
  try {
    if (team) {
      // Le tour des équipes, comme la session : outils regroupés, filet de sécurité, question et suite.
      const tour = await jouerEquipes(core, {
        demande,
        // Question posée par la Conversation : la demande complétée repasse par le tri, comme la session.
        trier: async (complete) => (await chooseTeam(complete, stats)).team,
        texte: demandeTete ?? text,
        appels: calls,
        depart: team,
        ordre,
        equipes: TEAMS,
        outils: tools,
        raconte,
        noteDepart: teamNote,
        signal: controller.signal,
        creerAgent: teamAgent,
        surEvenement: timing,
        // Une demande passée à une autre équipe (ou rejouée après une question) repart avec son délai.
        surChangement: (change) => rearm(change.to),
        surSuite: () => rearm(team),
      });
      row.team = tour.team;
      // Aucun appel à Ollama pendant ce tour : l'ordre a été fait par la règle seule.
      row.modele = row.how === 'ordre' && stats.calls === 0 && stats.firstTokenAt === null ? 'sans modèle' : modelOf(tour.team);
      row.reply = tour.reply;
      row.calls = tour.calls;
      row.tentatives = tour.tentatives;
      if (tour.corrections.length) row.corrections = tour.corrections;
      if (tour.erreur) row.erreur = tour.erreur;
      if (tour.changements.length) {
        row.equipeDeDepart = tour.equipeDeDepart;
        row.changements = tour.changements;
        row.gardee = tour.gardee;
      }
      if (tour.precision) row.precision = tour.precision;
      if (tour.suite) row.suite = tour.suite;
    } else {
      for await (const event of agent.run([core.createMessage('user', text)], {
        signal: controller.signal,
        requestConfirmation: async () => true,
      })) {
        timing(event);
        if (event.type === 'assistant_delta') row.reply += event.delta;
        if (event.type === 'assistant_message' && !row.reply) row.reply = event.message.content ?? '';
        if (event.type === 'error') row.erreur = event.message;
      }
      row.calls = calls.map((call) => ({ name: call.name, arguments: call.arguments }));
    }
  } catch (error) {
    row.erreur = error instanceof Error ? error.message : String(error);
  } finally {
    clearTimeout(timer);
  }
  const end = Date.now();
  row.premierMotMs = (firstWordAt ?? firstToolAt ?? end) - started;
  row.premierJetonEquipeMs = stats.firstTokenAt ? stats.firstTokenAt - started : null;
  row.totalMs = end - started;
  row.vitesses = stats.speeds;
  row.chargementMs = Math.round(stats.loadMs);
  // La fin compte : une phrase honnête y est parfois ajoutée (600 caractères la coupaient, jusqu'au lot 3c).
  row.reply = row.reply.trim().slice(0, 2000);
  row.note = grade(demande, row);
  return row;
}

/* ------------------------------------------------------------------ */
/* Passages                                                            */
/* ------------------------------------------------------------------ */

const chargees = (args.demandes || 'demandes.json')
  .split(',')
  .flatMap((name) => JSON.parse(readFileSync(join(here, name.trim()), 'utf8')).demandes)
  .filter((demande) => !args.seulement || args.seulement.split(',').includes(demande.id));
/** « --ordre melange » : les demandes attendues par la tête sont réparties régulièrement parmi les autres. */
function melange(liste) {
  const lourdes = liste.filter((demande) => demande.equipes?.[0] === 'tete');
  const legeres = liste.filter((demande) => demande.equipes?.[0] !== 'tete');
  if (!lourdes.length || !legeres.length) return liste;
  const sortie = [];
  let prochaine = 0;
  legeres.forEach((demande, index) => {
    sortie.push(demande);
    while (prochaine < lourdes.length && index + 1 >= Math.round(((prochaine + 1) * legeres.length) / (lourdes.length + 1))) {
      sortie.push(lourdes[prochaine]);
      prochaine += 1;
    }
  });
  return [...sortie, ...lourdes.slice(prochaine)];
}
const demandes = args.ordre === 'melange' ? melange(chargees) : chargees;
const label = args.etiquette || (args.cerveau === 'qwen4' ? `qwen4-${core.qwen4ModelOf(settings.orchestra).replace(/[^a-z0-9.-]+/gi, '_')}` : '7b');
const outDir = join(here, 'resultats');
mkdirSync(outDir, { recursive: true });

const gpu = startGpuSampler();
await new Promise((done) => setTimeout(done, 1500));
const passages = [];
try {
  for (let passage = 1; passage <= args.passages; passage += 1) {
    if (passage === 1) {
      await unloadAll();
      await new Promise((done) => setTimeout(done, 1500));
    }
    const repos = gpu.snapshot();
    gpu.resetPeak();
    let chargementMs = null;
    if (passage === 1) {
      // Premier chargement du cerveau, mesuré à part (comme le préchauffage des enceintes).
      const loadStarted = Date.now();
      await ollamaJson('/api/generate', {
        model: config.brain,
        prompt: '',
        stream: false,
        keep_alive: core.BRAIN_KEEP_ALIVE,
        options: core.ollamaLoadOptions(settings, config.brain),
      });
      chargementMs = Date.now() - loadStarted;
    }
    const rows = [];
    for (const demande of demandes) {
      const row = await runTurn(demande);
      rows.push(row);
      const mark = row.note.reussie ? 'ok ' : 'RATÉ';
      console.log(
        `[${label} ${passage}/${args.passages}] ${mark} ${row.id.padEnd(10)} ${String(row.how).padEnd(12)} ${String(row.team ?? '-').padEnd(13)} ${String(row.premierMotMs).padStart(6)} ms  ${row.calls.map((call) => call.name).join('+') || '(aucun outil)'}${row.changements?.length ? `  passée par ${row.changements.map((change) => change.de).join(' puis ')}` : ''}${row.precision ? `  question posée (${row.precision.parOutil ? 'par l’outil' : 'en texte'})` : ''}${row.corrections ? `  corrigée (${row.corrections.map((correction) => correction.how).join(', ')})` : ''}${row.resumeJuste === false ? '  (absent du résumé)' : ''}${row.carnetsJustes === false ? `  (carnets : ${[...row.carnets.fiches.map((fiche) => `${fiche.etat} « ${fiche.texte} »`), ...row.carnets.recettes.map((nom) => `recette « ${nom} »`)].join(', ') || 'rien'})` : ''}${row.erreur ? `  ERREUR ${row.erreur.slice(0, 80)}` : ''}`,
      );
    }
    const resume = summarize(rows);
    const report = { passage, chargementCerveauMs: chargementMs, cartesAuRepos: repos, cartes: gpu.report(), ollama: await ollamaPs(), resume, demandes: rows };
    passages.push(report);
    console.log(
      `[${label} ${passage}] réussies ${resume.reussies}/${resume.total}, comprises ${resume.comprises}, bons outils ${resume.bonsOutils}, dont ${resume.ordres} par ordre direct (sans modèle), premier mot médian ${resume.premierMotMedianMs} ms, ${resume.jetonsParSeconde} jetons/s, demandes passées à une autre équipe ${resume.changements} (fins honnêtes ${resume.finsHonnetes}), questions d’équipe ${resume.questionsEquipe} (dont ${resume.questionsEnTexte} en texte), réponses corrigées ${resume.corrigees}`,
    );
  }
} finally {
  gpu.stop();
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const file = join(outDir, `${stamp}-${label}.json`);
writeFileSync(
  file,
  `${JSON.stringify({ cerveau: args.cerveau, etiquette: label, brain: config.brain, tete: TETE, serveurs, fichiers: args.demandes || 'demandes.json', ordre: args.ordre || 'fichier', equipes: Object.fromEntries(TEAMS.map((team) => [team, core.teamAssignment(config, team)])), date: new Date().toISOString(), passages: masquerLieu(passages, settings.homeLocation) }, null, 1)}\n`,
);
console.log(`Résultat : ${file}`);
