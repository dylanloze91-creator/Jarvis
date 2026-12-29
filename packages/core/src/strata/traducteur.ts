/**
 * Qwen 4 par Strata (tâche 05d). Jarvis parle « Ollama » partout ; Strata parle « OpenAI ». Ce transport se met à la
 * place de `fetch` : une demande à Qwen 4 part à Strata et revient comme si Ollama avait répondu, toute autre demande
 * suit son chemin. Rien n'est réécrit : le texte, les outils et la réflexion passent tels quels.
 *
 * C'est le seul endroit qui décide où va Qwen 4. Boucle locale seulement.
 */
import { isQwen4 } from '../providers/modelManual.js';
import { ProviderError } from '../providers/types.js';

/** Où part une demande faite à Qwen 4, décidé par le gardien (un seul, dans le bureau). */
export interface StrataEntry {
  /** Adresse de Strata, ou `null` : c'est Ollama qui sert cette demande. */
  base: string | null;
  /** À appeler une fois la réponse finie ou abandonnée : le gardien sait qui se sert encore du modèle. */
  done: () => void;
}

export interface StrataTransport {
  /** Avant chaque demande à Qwen 4. `null` : le réglage est coupé, tout part à Ollama comme avant. */
  enter: () => Promise<StrataEntry | null>;
  /**
   * Strata n'a pas pu répondre. Vrai : il a rendu la carte (ou il est arrêté) et Ollama peut servir. Faux : rien n'est
   * chargé ailleurs, la demande échoue en le disant. Qwen 4 ne tient jamais deux fois.
   */
  failed: (why: string) => Promise<boolean>;
  /** Vers Strata. Absent : `fetch`. */
  send?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

type OllamaMessage = {
  role: string;
  content?: string;
  thinking?: string;
  images?: string[];
  tool_calls?: Array<{ function: { name: string; arguments: unknown } }>;
};
type OllamaBody = {
  model?: string;
  stream?: boolean;
  format?: unknown;
  think?: unknown;
  keep_alive?: unknown;
  messages?: OllamaMessage[];
  tools?: unknown[];
  options?: Record<string, unknown>;
};

/** Strata n'écoute que sur ce PC : toute autre adresse est refusée. */
export function strataLocalUrl(address: string): string | null {
  try {
    const url = new URL(address.trim());
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return null;
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

/** Ollama ne donne pas d'identifiant aux appels ; OpenAI en exige un sur l'appel et sur son résultat. */
export function toOpenAIMessages(messages: readonly OllamaMessage[]): Array<Record<string, unknown>> {
  let count = 0;
  let waiting: string[] = [];
  return messages.map((message) => {
    const thought = message.role === 'assistant' && message.thinking ? { reasoning_content: message.thinking } : {};
    if (message.role === 'tool') return { role: 'tool', tool_call_id: waiting.shift() ?? `appel_${(count += 1)}`, content: message.content ?? '' };
    if (message.tool_calls?.length) {
      waiting = [];
      const tool_calls = message.tool_calls.map((call) => {
        const id = `appel_${(count += 1)}`;
        waiting.push(id);
        const args = call.function.arguments;
        return { id, type: 'function', function: { name: call.function.name, arguments: typeof args === 'string' ? args : JSON.stringify(args ?? {}) } };
      });
      return { role: 'assistant', content: message.content ?? '', ...thought, tool_calls };
    }
    if (message.images?.length)
      return {
        role: message.role,
        content: [{ type: 'text', text: message.content ?? '' }, ...message.images.map((image) => ({ type: 'image_url', image_url: { url: `data:image/png;base64,${image}` } }))],
      };
    return { role: message.role, content: message.content ?? '', ...thought };
  });
}

/** Les réglages du tirage portent le même nom des deux côtés. Un réglage absent n'est jamais inventé. */
const SAMPLING = ['top_p', 'top_k', 'min_p', 'presence_penalty', 'frequency_penalty', 'repeat_penalty', 'seed'] as const;

export function toOpenAIRequest(body: OllamaBody): Record<string, unknown> {
  const options = body.options ?? {};
  const predict = typeof options.num_predict === 'number' ? options.num_predict : 0;
  // `think` absent : Strata garde le réglage de son lancement.
  const think =
    body.think === undefined || body.think === null
      ? {}
      : body.think === false
        ? { chat_template_kwargs: { enable_thinking: false } }
        : { reasoning_effort: typeof body.think === 'string' ? body.think : 'high', chat_template_kwargs: { enable_thinking: true, preserve_thinking: true } };
  return {
    model: body.model,
    messages: toOpenAIMessages(body.messages ?? []),
    stream: true,
    stream_options: { include_usage: true },
    ...(typeof options.temperature === 'number' ? { temperature: options.temperature } : {}),
    ...Object.fromEntries(SAMPLING.filter((name) => options[name] !== undefined).map((name) => [name, options[name]])),
    ...(predict > 0 ? { max_tokens: predict } : {}),
    ...(body.tools?.length ? { tools: body.tools } : {}),
    ...(body.format === 'json'
      ? { response_format: { type: 'json_object' } }
      : body.format && typeof body.format === 'object'
        ? { response_format: { type: 'json_schema', json_schema: { name: 'reponse', schema: body.format } } }
        : {}),
    ...think,
  };
}

type Delta = { content?: string; reasoning_content?: string; tool_calls?: Array<{ index?: number; function?: { name?: string; arguments?: string } }> };
type Event = {
  error?: { message?: string } | string;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  timings?: { prompt_ms?: number; predicted_ms?: number };
  choices?: Array<{ finish_reason?: string | null; delta?: Delta }>;
};

async function* events(body: ReadableStream<Uint8Array>, seen: { end: boolean }): AsyncGenerator<Event> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      rest += decoder.decode(value, { stream: true });
      const lines = rest.split(/\r?\n/);
      rest = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          seen.end = true;
          return;
        }
        if (!data) continue;
        try {
          yield JSON.parse(data) as Event;
        } catch {
          // Une ligne illisible ne fait pas perdre les autres.
        }
      }
    }
  } finally {
    // Lâcher la lecture arrête aussi Strata : il n'écrit pas dans le vide.
    await reader.cancel().catch(() => undefined);
  }
}

function readArguments(text: string): unknown {
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    // Des arguments illisibles restent illisibles : c'est une faute du modèle, Jarvis doit la voir.
    return text;
  }
}

const NS = 1_000_000;

/** La réponse de Strata, rendue ligne à ligne comme Ollama la rend. */
async function* ollamaLines(model: string, source: ReadableStream<Uint8Array>, now: () => number): AsyncGenerator<Record<string, unknown>> {
  const start = now();
  let first: number | null = null;
  const calls = new Map<number, { name: string; arguments: string }>();
  let usage: Event['usage'];
  let timings: Event['timings'];
  let reason: string | null = null;
  const seen = { end: false };
  for await (const event of events(source, seen)) {
    if (event.error) {
      const raw = typeof event.error === 'string' ? event.error : (event.error.message ?? '');
      yield { error: tooLongReply(raw) ?? `Strata s’est arrêté en route : ${raw.slice(0, 200) || 'erreur sans message'}` };
      return;
    }
    if (event.usage) usage = event.usage;
    if (event.timings) timings = event.timings;
    const choice = event.choices?.[0];
    if (!choice) continue;
    if (choice.finish_reason) reason = choice.finish_reason;
    const delta = choice.delta ?? {};
    if (first === null && (delta.content || delta.reasoning_content || delta.tool_calls?.length)) first = now();
    // Comme Ollama : la réflexion va dans `thinking`, jamais dans la réponse.
    if (delta.reasoning_content) yield { model, message: { role: 'assistant', content: '', thinking: delta.reasoning_content }, done: false };
    if (delta.content) yield { model, message: { role: 'assistant', content: delta.content }, done: false };
    for (const call of delta.tool_calls ?? []) {
      const index = call.index ?? calls.size;
      const kept = calls.get(index) ?? { name: '', arguments: '' };
      kept.name += call.function?.name ?? '';
      kept.arguments += call.function?.arguments ?? '';
      calls.set(index, kept);
    }
  }
  // Ni fin annoncée ni raison d'arrêt : la réponse est coupée, elle ne passe pas pour entière.
  if (!seen.end && reason === null) {
    yield { error: 'Strata a coupé sa réponse avant la fin.' };
    return;
  }
  const end = now();
  if (calls.size)
    yield {
      model,
      message: { role: 'assistant', content: '', tool_calls: [...calls].map(([index, call]) => ({ function: { index, name: call.name, arguments: readArguments(call.arguments) } })) },
      done: false,
    };
  yield {
    model,
    message: { role: 'assistant', content: '' },
    done: true,
    done_reason: reason === 'length' ? 'length' : 'stop',
    total_duration: Math.round((end - start) * NS),
    load_duration: 0,
    prompt_eval_count: usage?.prompt_tokens ?? 0,
    prompt_eval_duration: Math.round((timings?.prompt_ms ?? (first ?? end) - start) * NS),
    eval_count: usage?.completion_tokens ?? 0,
    eval_duration: Math.round((timings?.predicted_ms ?? end - (first ?? end)) * NS),
  };
}

function stream(lines: AsyncGenerator<Record<string, unknown>>, done: () => void): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await lines.next();
        if (next.done) {
          done();
          controller.close();
        } else controller.enqueue(encoder.encode(`${JSON.stringify(next.value)}\n`));
      } catch (error) {
        done();
        controller.error(error);
      }
    },
    async cancel() {
      done();
      await lines.return(undefined);
    },
  });
}

/** Une seule réponse, pour qui a demandé `stream: false`. */
async function whole(lines: AsyncGenerator<Record<string, unknown>>): Promise<Record<string, unknown>> {
  let content = '';
  let thinking = '';
  let last: Record<string, unknown> = {};
  const tool_calls: unknown[] = [];
  for await (const line of lines) {
    if (line.error) return line;
    const message = line.message as { content?: string; thinking?: string; tool_calls?: unknown[] } | undefined;
    content += message?.content ?? '';
    thinking += message?.thinking ?? '';
    tool_calls.push(...(message?.tool_calls ?? []));
    last = line;
  }
  return { ...last, message: { role: 'assistant', content, ...(thinking ? { thinking } : {}), ...(tool_calls.length ? { tool_calls } : {}) } };
}

const json = (value: unknown, status = 200): Response => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });

/** Ce que Strata répond à un texte qui ne tient pas : il ne coupe jamais, il refuse. */
export function tooLongReply(raw: string): string | null {
  const aboutContext = /context/i.test(raw) && /exceed|too long|too large|no room/i.test(raw);
  if (!aboutContext && !/prompt is too long/i.test(raw)) return null;
  const prompt = /prompt \((\d+) tokens\)/i.exec(raw)?.[1];
  const context = /context\s*\((\d+)\)|of the (\d+)-token/i.exec(raw);
  const size = context?.[1] ?? context?.[2];
  return `Ce texte est trop long pour Qwen 4${prompt ? ` (${prompt} jetons` : ''}${prompt && size ? `, il en lit ${size} au plus)` : prompt ? ')' : ''} : je n’ai rien coupé et rien envoyé. Raccourcis-le, ou donne-le-moi en plusieurs fois.`;
}

const STARTING_TRIES = 90;

/** La réponse d'Ollama, telle quelle ; `done` part quand elle est finie ou abandonnée. */
function tracked(response: Response, done: () => void): Response {
  if (!response.body) {
    done();
    return response;
  }
  const reader = response.body.getReader();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await reader.read();
        if (next.done) {
          done();
          controller.close();
        } else controller.enqueue(next.value);
      } catch (error) {
        done();
        controller.error(error);
      }
    },
    async cancel(reason) {
      done();
      await reader.cancel(reason).catch(() => undefined);
    },
  });
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}

function once(done: () => void): () => void {
  let called = false;
  return () => {
    if (called) return;
    called = true;
    done();
  };
}

/** `fetch` de Jarvis, avec Qwen 4 servi par Strata quand le gardien le dit. */
export function strataFetch(inner: typeof fetch, transport: StrataTransport): typeof fetch {
  const sleep = transport.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  return async (input, init) => {
    const target = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const path = /\/api\/(chat|generate)$/.exec(target.split('?')[0] ?? '')?.[1];
    if (!path || init?.method !== 'POST' || typeof init.body !== 'string') return inner(input, init);
    let body: OllamaBody;
    try {
      body = JSON.parse(init.body) as OllamaBody;
    } catch {
      return inner(input, init);
    }
    const model = body.model ?? '';
    if (!isQwen4(model)) return inner(input, init);
    // Rendre la carte d'Ollama reste une demande à Ollama : c'est là que le modèle est, s'il y est.
    if (path === 'generate' && (body.keep_alive === 0 || body.keep_alive === '0')) return inner(input, init);
    const send = transport.send ?? fetch;
    const signal = init.signal ?? undefined;

    /** Ollama sert : la réponse passe telle quelle, le gardien sait quand elle finit. */
    const byOllama = async (done: () => void): Promise<Response> => {
      try {
        return tracked(await inner(input, init), done);
      } catch (error) {
        done();
        throw error;
      }
    };
    /** Strata n'a pas répondu : Ollama ne sert que si Strata a rendu la carte. */
    const relay = async (why: string, done: () => void): Promise<Response> => {
      done();
      if (!(await transport.failed(why).catch(() => false)))
        throw new ProviderError(`${why}, et il ne rend pas la carte graphique : je ne charge pas Qwen 4 une seconde fois. Réessaie dans un instant.`, 503);
      const again = await transport.enter();
      if (!again) return inner(input, init);
      if (again.base) {
        // Il est revenu entre-temps : la demande n'est pas rejouée deux fois de suite sur lui.
        again.done();
        throw new ProviderError(`${why}. Réessaie dans un instant.`, 503);
      }
      return byOllama(once(again.done));
    };

    const entry = await transport.enter();
    if (!entry) return inner(input, init);
    const done = once(entry.done);
    if (!entry.base) return byOllama(done);
    const base = strataLocalUrl(entry.base);
    if (!base) {
      done();
      throw new ProviderError(`Adresse de Strata refusée (ce PC seulement) : ${entry.base}`);
    }

    // Charger d'avance : chez Strata, pas chez Ollama.
    if (path === 'generate') {
      try {
        const loaded = await send(`${base}/load`, { method: 'POST', ...(signal ? { signal } : {}) });
        await loaded.text().catch(() => '');
        // 503 : il charge déjà. Dans les deux cas rien à charger ailleurs.
        if (loaded.ok || loaded.status === 503) {
          done();
          return json({ model, response: '', done: true });
        }
      } catch (error) {
        if (signal?.aborted) {
          done();
          throw error;
        }
      }
      return relay('Strata ne répond pas', done);
    }

    let response: Response | null = null;
    for (let attempt = 0; ; attempt += 1) {
      try {
        response = await send(`${base}/v1/chat/completions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(toOpenAIRequest(body)),
          ...(signal ? { signal } : {}),
        });
      } catch (error) {
        if (signal?.aborted) {
          done();
          throw error;
        }
        return relay('Strata ne répond pas', done);
      }
      // Il charge le modèle : on attend, on ne charge pas Qwen 4 une seconde fois ailleurs.
      if (response.status !== 503 || attempt >= STARTING_TRIES) break;
      await response.body?.cancel().catch(() => undefined);
      await sleep(2_000);
      if (signal?.aborted) {
        done();
        throw new DOMException('Annulé.', 'AbortError');
      }
    }
    if (!response.ok || !response.body) {
      const raw = await response.text().catch(() => '');
      const tooLong = tooLongReply(raw);
      // Une demande qu'il refuse serait refusée ou coupée ailleurs aussi : elle se dit, elle ne part pas à Ollama.
      if (tooLong || (response.status >= 400 && response.status < 500)) {
        done();
        throw new ProviderError(tooLong ?? `Strata a refusé la demande (${response.status}) : ${raw.slice(0, 200)}`, response.status);
      }
      return relay(response.status === 503 ? 'Strata met trop longtemps à charger Qwen 4' : `Strata a répondu par une erreur (${response.status})`, done);
    }
    const lines = ollamaLines(model, response.body, () => performance.now());
    if (body.stream === false) {
      try {
        const all = await whole(lines);
        return json(all, all.error ? 502 : 200);
      } finally {
        done();
      }
    }
    return new Response(stream(lines, done), { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
  };
}
