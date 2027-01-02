/**
 * Parler à un logiciel branché (carte 15g). Le protocole est celui de la bibliothèque officielle
 * `@modelcontextprotocol/sdk` (MIT). Jarvis n'annonce aucune capacité : le logiciel ne peut lui
 * demander ni modèle, ni dossier, ni question à l'utilisateur.
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { CallToolResultSchema, ListToolsResultSchema, ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';
import { ENVIRONNEMENT_HORS_LIGNE, type FormulairePrise, type MorceauResultat, type OutilAnnonce } from '@jarvis/core';

export const DEMARRAGE_MS = 30_000;
export const APPEL_MS = 120_000;
const OUTILS_MAX = 200;
const TAILLE_MAX = 8_000_000;

export interface ReponseOutil {
  contenu: MorceauResultat[];
  structure?: unknown;
  erreur: boolean;
}

export interface Branchement {
  /** Version que le logiciel annonce. */
  version: string;
  outils(): Promise<OutilAnnonce[]>;
  appeler(nom: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<ReponseOutil>;
  /** Le logiciel dit que ses outils ont changé, ou il s'est arrêté. */
  surChangement(suite: () => void): void;
  surArret(suite: () => void): void;
  fermer(): Promise<void>;
}

export interface OptionsConnexion {
  /** Dossier vide, propre à la prise : un chemin relatif n'écrit pas chez l'utilisateur. */
  dossier: string;
  /** Variables d'environnement, déjà déchiffrées. */
  variables: Record<string, string>;
  delaiMs?: number;
  appelMs?: number;
}

export type Brancher = (fiche: FormulairePrise, options: OptionsConnexion) => Promise<Branchement>;

/** Un programme lancé par `npx` ou `uvx` en lance un autre : sous Windows, toute la famille s'arrête. */
function arreterFamille(pid: number | null): Promise<void> {
  if (process.platform !== 'win32' || !pid) return Promise.resolve();
  return new Promise((resolve) => {
    execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 5_000 }, () => resolve());
  });
}

/** Le programme est-il sur ce PC, par son chemin ou par le PATH ? Sans le lancer. */
export function programmePresent(programme: string, env: NodeJS.ProcessEnv = process.env, windows = process.platform === 'win32', existe: (chemin: string) => boolean = existsSync): boolean {
  const fins = windows ? ['', ...(env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';')] : [''];
  const trouve = (base: string): boolean => fins.some((fin) => existe(base + fin));
  if (/[\\/]/u.test(programme)) return trouve(programme);
  const chemins = Object.entries(env).find(([nom]) => nom.toUpperCase() === 'PATH')?.[1] ?? '';
  return chemins.split(windows ? ';' : ':').filter(Boolean).some((dossier) => trouve(`${dossier.replaceAll('"', '').replace(/[\\/]+$/u, '')}${windows ? '\\' : '/'}${programme}`));
}

export const brancher: Brancher = async (fiche, options) => {
  const programme = fiche.programme
    ? new StdioClientTransport({
        command: fiche.programme,
        args: [...fiche.arguments],
        cwd: options.dossier,
        // L'environnement de Jarvis ne passe pas (la bibliothèque n'en garde que le PATH et les dossiers de Windows).
        env: { ...options.variables, ...ENVIRONNEMENT_HORS_LIGNE },
        stderr: 'pipe',
        maxBufferSize: TAILLE_MAX,
      })
    : null;
  // Ce que le programme écrit à côté du protocole : gardé court, pour dire pourquoi il ne démarre pas.
  let dit = '';
  programme?.stderr?.on('data', (morceau: Buffer) => {
    dit = `${dit}${morceau.toString('utf8')}`.slice(-600);
  });
  const transport = programme ?? new StreamableHTTPClientTransport(new URL(fiche.adresse), {
    // Une prise de ce PC ne renvoie pas vers une autre adresse.
    fetch: (adresse, init) => fetch(adresse, { ...init, redirect: 'error' }),
  });
  const client = new Client(
    { name: 'jarvis', version: '1' },
    // Les schémas du logiciel ne sont jamais compilés : ils viennent d'un inconnu.
    { capabilities: {}, jsonSchemaValidator: { getValidator: () => (valeur: unknown) => ({ valid: true, data: valeur as never, errorMessage: undefined }) } },
  );
  let arrete = false;
  let pid: number | null = null;
  const surChangement: (() => void)[] = [];
  const surArret: (() => void)[] = [];
  client.onclose = () => {
    arrete = true;
    for (const suite of surArret) suite();
  };
  client.onerror = () => undefined;
  client.setNotificationHandler(ToolListChangedNotificationSchema, () => {
    for (const suite of surChangement) suite();
  });
  const fermer = async (): Promise<void> => {
    await arreterFamille(pid);
    await client.close().catch(() => undefined);
  };
  try {
    // `Transport` déclare `sessionId?: string` ; avec `exactOptionalPropertyTypes` éteint, le type passe tel quel.
    await client.connect(transport as Parameters<Client['connect']>[0], { timeout: options.delaiMs ?? DEMARRAGE_MS });
    pid = programme?.pid ?? null;
  } catch (error) {
    pid = programme?.pid ?? null;
    await fermer();
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`${detail}${dit.trim() ? ` | ${dit.trim()}` : ''}`, { cause: error });
  }
  return {
    version: String(client.getServerVersion()?.version ?? '').slice(0, 60),
    async outils() {
      const outils: OutilAnnonce[] = [];
      let suite: string | undefined;
      for (let page = 0; page < 20 && outils.length < OUTILS_MAX; page += 1) {
        const lu = await client.request({ method: 'tools/list', ...(suite ? { params: { cursor: suite } } : {}) }, ListToolsResultSchema, { timeout: options.delaiMs ?? DEMARRAGE_MS });
        for (const outil of lu.tools) outils.push({ nom: outil.name, description: outil.description ?? '', schema: outil.inputSchema as Record<string, unknown> });
        suite = lu.nextCursor;
        if (!suite) break;
      }
      return outils.slice(0, OUTILS_MAX);
    },
    async appeler(nom, args, signal) {
      const lu = await client.request({ method: 'tools/call', params: { name: nom, arguments: args } }, CallToolResultSchema, { timeout: options.appelMs ?? APPEL_MS, ...(signal ? { signal } : {}) });
      return { contenu: (lu.content ?? []) as MorceauResultat[], structure: lu.structuredContent, erreur: lu.isError === true };
    },
    surChangement: (suite) => void surChangement.push(suite),
    surArret: (suite) => {
      if (arrete) suite();
      else surArret.push(suite);
    },
    fermer,
  };
};
