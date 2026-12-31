/**
 * Le chef d'atelier (carte 11d) : voir quand l'équipe est bloquée, et le dire une fois.
 *
 * - Il regarde aux heures du topo (sa phrase part dedans), et une fois entre deux. Rien ne surveille le PC.
 * - Une notification à part seulement si toute l'équipe est arrêtée.
 * - Il ne change ni une carte, ni un ordre, ni un rôle. Relancer un agent est écrit, mais éteint (`initiative.relancer`).
 * - Coupé avec le topo (`initiative.topo`) : aucune lecture, aucun envoi.
 */
import { spawn } from 'node:child_process';
import { access, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { aDire, aRelancer, TOPO_HOURS, trouverBlocages, type Blocage, type EnvoiEquipe, type Relancable, type Settings, type TeamState, type VueAtelier } from '@jarvis/core';
import { psQuote } from '../tools/platform/exec.js';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';

const MINUTE = 60_000;
const TICK_MS = MINUTE;
/** Le milieu entre deux topos est passé depuis plus longtemps (PC en veille) : on attend le topo. */
const RETARD_MS = 20 * MINUTE;
/** Entre deux topos plus éloignés, c'est la nuit. */
const NUIT_MS = 4 * 60 * MINUTE;

const stateSchema = z.object({
  version: z.literal(1),
  /** Les blocages déjà dits, tant qu'ils durent. */
  dits: z.array(z.string().max(80)).max(200),
  relances: z.array(z.string().max(80)).max(20),
  /** Le dernier passage entre deux topos. */
  creneau: z.string().max(20),
});
type State = z.infer<typeof stateSchema>;
const EMPTY: State = { version: 1, dits: [], relances: [], creneau: '' };
const parse = jsonParser((data) => stateSchema.parse(data));

export interface AtelierDeps {
  file(): string;
  settings(): Settings;
  read(): Promise<TeamState>;
  /** Les derniers envois sur toutes les branches, et « ARRÊT » dans les règles. Lève si GitHub ne répond pas. */
  envois(): Promise<EnvoiEquipe[]>;
  arret(commit: string): Promise<boolean>;
  /** En pause, et ce à quoi il a déjà répondu : les mots laissés sur ce PC (11a). */
  mots(): Promise<Pick<VueAtelier, 'pause' | 'repondues'>>;
  carteLibre(): Promise<boolean | null>;
  /** Par `InitiativeService`. `false` : pas parti. */
  send(title: string, text: string): Promise<boolean>;
  relancer(poste: Relancable): Promise<boolean>;
  now?(): number;
  tickMs?: number;
  log?(line: string): void;
}

export interface LigneAtelier {
  /** Vide : rien de neuf à dire. */
  texte: string;
  /** Le message est parti : ne plus le redire. */
  dit(): Promise<void>;
}

export class ChefAtelier {
  private timer: NodeJS.Timeout | null = null;
  private enCours: Promise<void> | null = null;

  constructor(private readonly deps: AtelierDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  start(): void {
    this.stop();
    this.timer = setInterval(() => void this.tick(), this.deps.tickMs ?? TICK_MS);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Entre deux topos : toute l'équipe est-elle arrêtée ? Le reste attend le topo. */
  tick(): Promise<void> {
    return (this.enCours ??= this.entreDeux()
      .catch((error: unknown) => this.deps.log?.(`[atelier] pas regardé : ${error instanceof Error ? error.message : 'erreur'}`))
      .finally(() => (this.enCours = null)));
  }

  private async entreDeux(): Promise<void> {
    const wanted = this.deps.settings().initiative;
    if (wanted?.topo !== true) return;
    const creneau = milieu(this.now(), wanted.topoHours ?? TOPO_HOURS);
    if (!creneau || (await this.load()).creneau === creneau) return;
    // Noté avant : une panne ne relit pas GitHub chaque minute.
    await this.save({ creneau });
    const { neufs } = await this.regarder(await this.deps.read());
    const arret = neufs.find((one) => one.sorte === 'equipe');
    if (arret && (await this.deps.send('L’équipe est arrêtée', arret.dit).catch(() => false))) await this.noter([arret]);
  }

  /** La phrase du topo. Ne lève jamais : un topo part même si le chef d'atelier n'a rien pu lire. */
  async pourLeTopo(state: TeamState): Promise<LigneAtelier> {
    try {
      const { neufs } = await this.regarder(state);
      return { texte: neufs.map((one) => one.dit).join(' '), dit: () => this.noter(neufs) };
    } catch (error) {
      this.deps.log?.(`[atelier] pas regardé : ${error instanceof Error ? error.message : 'erreur'}`);
      return { texte: '', dit: async () => undefined };
    }
  }

  private async regarder(state: TeamState): Promise<{ neufs: Blocage[] }> {
    // Sans la liste des envois, un long travail ressemblerait à un arrêt : rien n'est dit de personne.
    const [envois, arret, mots, carteLibre] = await Promise.all([
      this.deps.envois().catch(() => null),
      this.deps.arret(state.commit).catch(() => false),
      this.deps.mots().catch(() => ({})),
      this.deps.carteLibre().catch(() => null),
    ]);
    // Une pause ne débloque rien : ce qui est déjà dit ne sera pas redit après.
    if ((mots as { pause?: boolean }).pause) return { neufs: [] };
    const blocages = trouverBlocages(state, { now: this.now(), envois, arret, carteLibre, ...mots });
    const encore = new Set(blocages.map((one) => one.cle));
    const { dits, relances } = await this.load();
    // Débloqué : si ça recommence, ce sera un autre blocage. Rien n'est oublié d'une lecture incomplète.
    if (envois) await this.save({ dits: dits.filter((cle) => encore.has(cle)), relances: relances.filter((poste) => aRelancer(blocages, state).some((one) => one === poste)) });
    await this.relance(blocages, state);
    return { neufs: aDire(blocages, new Set(dits)) };
  }

  /** Éteint tant que Dylan ne l'a pas allumé. Le lanceur ne touche jamais à un agent en route. */
  private async relance(blocages: readonly Blocage[], state: TeamState): Promise<void> {
    if (this.deps.settings().initiative?.relancer !== true) return;
    for (const poste of aRelancer(blocages, state)) {
      const { relances } = await this.load();
      if (relances.includes(poste)) continue;
      await this.save({ relances: [...relances, poste] });
      const parti = await this.deps.relancer(poste).catch(() => false);
      this.deps.log?.(`[atelier] ${poste} : ${parti ? 'lanceur démarré' : 'lanceur introuvable'}.`);
    }
  }

  private async noter(blocages: readonly Blocage[]): Promise<void> {
    if (blocages.length) await this.save({ dits: [...new Set([...(await this.load()).dits, ...blocages.map((one) => one.cle)])].slice(-200) });
  }

  private async load(): Promise<State> {
    const lu = await readStateFile(this.deps.file(), parse);
    return 'value' in lu ? lu.value : EMPTY;
  }

  private async save(change: Partial<State>): Promise<void> {
    const next = { ...(await this.load()), ...change };
    await mkdir(dirname(this.deps.file()), { recursive: true });
    await writeStateFile(this.deps.file(), JSON.stringify(next), { parse });
  }
}

/** Le milieu entre deux topos du même jour, s'il vient de passer. */
export function milieu(now: number, hours: readonly number[]): string | null {
  const jour = new Date(now);
  const heures = [...new Set(hours)].sort((a, b) => a - b).map((heure) => new Date(jour.getFullYear(), jour.getMonth(), jour.getDate(), heure).getTime());
  for (const [index, avant] of heures.entries()) {
    const apres = heures[index + 1];
    if (apres === undefined || apres - avant > NUIT_MS) continue;
    const at = (avant + apres) / 2;
    if (now >= at && now < at + RETARD_MS) return new Date(at).toISOString().slice(0, 16);
  }
  return null;
}

/** Le lanceur de la carte 01, là où `planifier.ps1` le copie. Arguments fixes. */
export async function lancerAgent(poste: Relancable): Promise<boolean> {
  const local = process.env.LOCALAPPDATA;
  if (process.platform !== 'win32' || !local) return false;
  const lanceur = join(local, 'JarvisEquipe', 'lancer.ps1');
  if (!(await access(lanceur).then(() => true, () => false))) return false;
  // Comme le lanceur le fait pour « tous » : une fenêtre à lui, sinon l'agent n'a pas où écrire.
  const commande = `$ErrorActionPreference='Stop'; Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File',${psQuote(`"${lanceur}"`)},'-Role','${poste}'`;
  return new Promise((resolve) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', commande], { stdio: 'ignore', shell: false, windowsHide: true });
    child.once('error', () => resolve(false));
    child.once('close', (code) => resolve(code === 0));
  });
}

const SMI = ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'];
const REPOS_POURCENT = 10;

/** Les cartes graphiques ne font rien, vu deux fois à trois secondes d'écart. `null` : on ne sait pas. */
export async function cartesAuRepos(lire: () => Promise<string | null> = lireSmi, pause = 3_000): Promise<boolean | null> {
  const reposDe = (sortie: string | null): boolean | null => {
    const parts = (sortie ?? '').trim().split(/\s+/).map(Number);
    return sortie?.trim() && parts.every(Number.isFinite) ? parts.every((one) => one < REPOS_POURCENT) : null;
  };
  const premier = reposDe(await lire());
  if (premier !== true) return premier;
  await new Promise((resolve) => setTimeout(resolve, pause));
  return reposDe(await lire());
}

function lireSmi(): Promise<string | null> {
  return new Promise((resolve) => {
    let sortie = '';
    const child = spawn('nvidia-smi', SMI, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const timer = setTimeout(() => child.kill(), 10_000);
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (sortie += chunk));
    child.once('error', () => (clearTimeout(timer), resolve(null)));
    child.once('close', (code) => (clearTimeout(timer), resolve(code === 0 ? sortie : null)));
  });
}
