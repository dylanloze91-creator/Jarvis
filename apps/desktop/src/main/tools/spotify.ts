import { z } from 'zod';
import {
  connectSpeakerNamesForAsk,
  consumeSpotifyDeviceAskSuppressed,
  defineTool,
  extractSpotifyPlayDeviceHintFromQuery,
  peekSpotifyPlayDeviceHint,
  clearSpotifyDeviceAsk,
  rememberSpotifyDeviceAsk,
  spotifyDeviceQuestion,
  stripSpotifyPlayDeviceSuffix,
  takeSpotifyPlayDeviceHint,
  toolUnverified,
  type PlaybackState,
  type Settings,
  type SpotifyPlayDeviceHint,
  type ToolContext,
  type ToolResult,
} from '@jarvis/core';
import {
  listConnectSpeakers,
  looksLikeLocalDesktopName,
  pickNamedConnectDevice,
  type ConnectDevice,
} from '../media/spotifyDevices.js';
import type { SpotifyBridge } from '../media/SpotifyBridge.js';

export interface SpotifyToolsDeps {
  spotify: SpotifyBridge;
  getSettings: () => Settings;
  /** Attente avant de relire l'état après « suivant » ou « précédent » (remplacée dans les essais). */
  wait?: (ms: number) => Promise<void>;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Spotify répond 404 « NO_ACTIVE_DEVICE » quand rien ne joue nulle part. */
export function isNoActiveDevice(error: unknown): boolean {
  return /NO_ACTIVE_DEVICE|No active device/i.test(describeError(error));
}

/**
 * Spotify répond 403 « Restriction violated » quand la commande n'a pas de sens pour ce qui joue :
 * pause alors que c'est déjà en pause, reprise alors que ça joue, « précédent » ou « suivant » sur
 * un morceau lancé seul (essais du 20 novembre 2026). Le texte anglais n'est jamais montré.
 */
function isRestrictionViolated(error: unknown): boolean {
  return /Restriction violated/i.test(describeError(error));
}

/** Après « suivant » ou « précédent », Spotify met un instant à changer de morceau. */
const TRACK_CHANGE_WAIT_MS = 800;

const RESTRICTED_MESSAGE = 'Spotify refuse cette commande pour ce qui joue en ce moment.';

/** Morceau lancé seul : Spotify n'a ni morceau suivant ni morceau précédent. */
const SINGLE_TRACK_MESSAGE = {
  suivant:
    "Il n'y a pas de morceau suivant : Spotify joue un morceau seul, et la lecture s'est arrêtée. Pour enchaîner, demande un album ou une playlist.",
  précédent:
    "Il n'y a pas de morceau précédent : Spotify joue un morceau seul. Pour revenir en arrière, demande un album ou une playlist.",
} as const;

/** Spotify met un instant à tenir compte d'une commande : l'état est relu, deux fois au plus. */
const STATE_RECHECK_WAIT_MS = 500;
/** Une enceinte arrondit son volume : 42 % demandés peuvent se lire 41 %. */
const VOLUME_TOLERANCE = 2;

/** « Pas connecté », « pas configuré » : il manque quelque chose, ce n'est pas un raté de Spotify. */
export function spotifyFailure(error: unknown, content: string): ToolResult {
  const message = describeError(error);
  const outcome = /pas connecté|n'est pas configuré|identifiant client|Reconnecte|pas encore autorisé/i.test(message)
    ? ('missing_dependency' as const)
    : /\b(?:429|50[0-4])\b/.test(message)
      ? ('recoverable' as const)
      : ('definitive' as const);
  return { ok: false, outcome, content };
}

const NO_ACTIVE_DEVICE_MESSAGE =
  "Spotify n'a aucune lecture en cours, sur aucun appareil. Demande d'abord un morceau (« mets … »).";

export function describeSpotifyFailure(error: unknown): string {
  const message = describeError(error);
  // Droits d'avant : la phrase dit déjà quoi cliquer (`SpotifyScopeError`).
  if (/pas encore autorisé/i.test(message)) return message;
  if (/identifiant client|n'est pas configuré/i.test(message)) {
    return "Spotify n'est pas configuré. Colle l'identifiant client (Client ID) dans les réglages, section Musique.";
  }
  if (/pas connecté|expiré|Reconnecte/i.test(message)) {
    return "Spotify n'est pas connecté. Clique sur « Se connecter » dans les réglages, section Musique.";
  }
  if (/premium/i.test(message)) {
    return "Spotify Premium est requis pour piloter la lecture (limite de l'API Spotify, pas de Jarvis).";
  }
  // Messages déjà rédigés : pas de lecteur audible, 204 silencieux, volume 0, mauvais appareil.
  if (
    /Je ne trouve pas|aucun lecteur|lecture n'a pas démarré|lecture n'est pas confirmée|volume est à 0|pas sur l'application de bureau|pas sur «|Spotify est fermé|appareil Spotify est indisponible|Premium|jeton Spotify|HTTP 429|Appareils Connect|is_playing=/i.test(
      message,
    )
  ) {
    return message;
  }
  return `Impossible de lancer la musique sur Spotify : ${message}`;
}

/**
 * Les huit outils Spotify. Niveau de risque : `safe` pour tous, y compris les
 * actions qui changent l'état de lecture (pause, suivant, volume…) — décision
 * prise lors de l'intégration de cette fonctionnalité, documentée en détail
 * dans le README (section « Pourquoi les outils Spotify sont `safe` ») :
 * aucune n'est destructrice ni irréversible, toutes s'annulent en un mot
 * (« reprends », « remets la musique »), et exiger une confirmation pour
 * mettre en pause rendrait la fonctionnalité inutilisable à la voix. Seule
 * exception envisagée puis écartée : `spotify_play` interrompt ce qui joue
 * déjà — mais l'interruption elle-même est tout aussi réversible (un second
 * « reprends » relance l'ancien morceau), donc `safe` aussi, par cohérence
 * avec le reste du contrôle de lecture.
 */
type ConnectListing = {
  listConnectDevices?: () => Promise<
    Array<{ id: string; name: string; type: string; is_active: boolean }>
  >;
};

async function listVisibleDevices(provider: ConnectListing): Promise<ConnectDevice[]> {
  if (typeof provider.listConnectDevices !== 'function') return [];
  const found = await provider.listConnectDevices();
  return found
    .filter((device) => device.id && device.name.trim())
    .map((device) => ({
      id: device.id,
      name: device.name,
      type: device.type,
      is_active: device.is_active,
      is_restricted: false,
    }));
}

/**
 * Un nom (« ville », « Devialet ») n'est gardé que s'il correspond à un
 * appareil Connect visible (même souplesse que `pickNamedConnectDevice`).
 * Sinon on ignore l'indice et on cherche la requête entière.
 */
function resolvePlayDeviceHint(
  query: string,
  devices: ConnectDevice[],
): {
  searchQuery: string;
  deviceHint: SpotifyPlayDeviceHint | null;
} {
  const stashed = takeSpotifyPlayDeviceHint();
  const fromQuery = extractSpotifyPlayDeviceHintFromQuery(query);
  const candidate = stashed ?? fromQuery;
  if (candidate?.kind === 'named' && !pickNamedConnectDevice(devices, candidate.name)) {
    return { searchQuery: query.trim(), deviceHint: null };
  }
  const searchQuery = candidate ? stripSpotifyPlayDeviceSuffix(query) : query;
  return { searchQuery: searchQuery.trim() || query.trim(), deviceHint: candidate };
}

/**
 * Réglage « Me demander où jouer » : sans appareil nommé, et si rien ne joue,
 * Jarvis pose la question au lieu de lancer. La recherche reste 60 s dans la session.
 */
async function maybeAskWhereToPlay(
  deps: SpotifyToolsDeps,
  getSpotify: () => ReturnType<SpotifyToolsDeps['spotify']['getProvider']>,
  resolved: { searchQuery: string; deviceHint: SpotifyPlayDeviceHint | null },
  devices: ConnectDevice[],
  context: ToolContext,
): Promise<{ ok: true; content: string } | null> {
  if (deps.getSettings().spotifyAskDevice !== true) return null;
  if (resolved.deviceHint) return null;
  if (consumeSpotifyDeviceAskSuppressed()) return null;

  try {
    const state = await getSpotify().getPlaybackState();
    const playingOn = state?.isPlaying ? state.deviceName?.trim() : '';
    if (playingOn) {
      resolved.deviceHint = { kind: 'named', name: playingOn };
      return null;
    }
  } catch {
    // État illisible : on demande quand une enceinte est connue, sinon lecture habituelle.
  }

  const settingsName = deps.getSettings().spotifyDeviceName;
  const speakerNames = connectSpeakerNamesForAsk(
    listConnectSpeakers(devices).map((device) => device.name),
    settingsName,
    looksLikeLocalDesktopName(settingsName ?? ''),
  );
  if (speakerNames.length === 0) return null;

  const deviceNames = [
    ...speakerNames,
    ...devices.map((device) => device.name),
    ...(settingsName?.trim() && !looksLikeLocalDesktopName(settingsName) ? [settingsName.trim()] : []),
  ];
  rememberSpotifyDeviceAsk({
    sessionId: context.spotifyVoiceSessionId ?? 'default',
    query: resolved.searchQuery,
    askedAt: context.spotifyNowMs ?? Date.now(),
    retried: false,
    speakerNames,
    deviceNames,
  });
  return { ok: true, content: spotifyDeviceQuestion(speakerNames) };
}

function spotifyTransferAvailable(getSettings: () => Settings): boolean {
  const name = (getSettings().spotifyDeviceName ?? '').trim();
  if (!name) return false;
  return !looksLikeLocalDesktopName(name);
}

function transferHintFromTarget(target: string): SpotifyPlayDeviceHint {
  const trimmed = target.trim();
  const normalized = trimmed.toLowerCase();
  if (normalized === 'speaker' || normalized === 'enceinte') return { kind: 'speaker' };
  if (normalized === 'pc' || normalized === 'ordinateur') return { kind: 'pc' };
  return { kind: 'named', name: trimmed };
}

export function createSpotifyTools(deps: SpotifyToolsDeps) {
  const getSpotify = () => deps.spotify.getProvider();

  const spotifyPlayTool = defineTool({
    name: 'spotify_play',
    description:
      "Recherche un morceau sur Spotify (requête libre, fautes d’orthographe acceptées) et le lance sur l'application de bureau Windows — pas le téléphone ni le lecteur web. Vérifie que ça joue vraiment (is_playing, appareil, volume). Nécessite Spotify Premium. Ne jamais inventer un échec ni annoncer une lecture s'il n'y a pas de son.",
    risk: 'safe',
    schema: z.object({
      query: z.string().min(1).max(200).describe('Morceau, artiste ou combinaison à rechercher.'),
    }),
    summarize: ({ query }) => `Lancer sur Spotify : « ${query} ».`,
    execute: async ({ query }, context) => {
      try {
        const pending = peekSpotifyPlayDeviceHint() ?? extractSpotifyPlayDeviceHintFromQuery(query);
        const askDevice = deps.getSettings().spotifyAskDevice === true;
        const needDevices = pending?.kind === 'named' || (askDevice && !pending);
        let devices: ConnectDevice[] = [];
        if (needDevices) {
          try {
            devices = await listVisibleDevices(getSpotify());
          } catch {
            devices = [];
          }
        }
        const resolved = resolvePlayDeviceHint(query, devices);
        const asked = await maybeAskWhereToPlay(deps, getSpotify, resolved, devices, context);
        if (asked) return asked;
        clearSpotifyDeviceAsk(context.spotifyVoiceSessionId ?? 'default');
        const { searchQuery, deviceHint } = resolved;
        const track = await getSpotify().searchTrack(searchQuery);

        if (!track) {
          return {
            ok: false,
            content: `Aucun morceau trouvé sur Spotify pour « ${searchQuery} ». Spotify n'a rien renvoyé pour cette recherche.`,
          };
        }

        await getSpotify().play(track.uri, {
          contextUri: track.contextUri,
          artistUri: track.artistUri,
          deviceHint,
        });

        const playback = await getSpotify().getPlaybackState();
        const where = playback?.deviceName;
        const artists = track.artists.join(', ');
        // 23 novembre 2026 : la phrase « Lecture vérifiée : is_playing=true et URI confirmée. »
        // était lue telle quelle par l'enceinte. La réponse ne garde que ce qui se dit.
        const content = where
          ? `Lecture sur « ${where} » : ${track.title} — ${artists}.`
          : `Lecture lancée sur Spotify : ${track.title} — ${artists}.`;

        return {
          ok: true,
          content,
          data: track,
        };
      } catch (error) {
        return spotifyFailure(error, describeSpotifyFailure(error));
      }
    },
  });

  const wait = deps.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  /** `true` : ça joue ; `false` : rien ne joue ; `null` : état illisible. */
  const playingState = async (): Promise<boolean | null> => {
    try {
      const state = await getSpotify().getPlaybackState();
      return state ? state.isPlaying : false;
    } catch {
      return null;
    }
  };

  /**
   * § 8 (24 décembre 2026) : relit l'état jusqu'à ce qu'il montre ce qui a été demandé. Une lecture
   * suffit presque toujours ; une seconde, une demi-seconde plus tard, si Spotify n'a pas suivi.
   * `null` : rien ne joue ; `'illisible'` : on ne sait pas, et on ne prétend pas savoir.
   */
  const stateWhen = async (
    done: (state: PlaybackState | null) => boolean,
  ): Promise<PlaybackState | null | 'illisible'> => {
    let last: PlaybackState | null | 'illisible' = 'illisible';
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (attempt > 0) await wait(STATE_RECHECK_WAIT_MS);
      try {
        last = await getSpotify().getPlaybackState();
        if (done(last)) return last;
      } catch {
        last = 'illisible';
      }
    }
    return last;
  };

  /**
   * Après « suivant » ou « précédent » : l'état est relu. Avant le 20 novembre 2026, l'outil
   * disait « Morceau suivant. » même quand Spotify s'était arrêté (morceau lancé seul).
   */
  const afterTrackChange = async (sens: 'suivant' | 'précédent') => {
    await wait(TRACK_CHANGE_WAIT_MS);
    let state: Awaited<ReturnType<ReturnType<typeof getSpotify>['getPlaybackState']>>;
    try {
      state = await getSpotify().getPlaybackState();
    } catch {
      return { ok: true, content: `Morceau ${sens} demandé à Spotify (je n'ai pas pu vérifier ce qui joue).` };
    }
    if (state?.isPlaying && state.track) {
      return {
        ok: true,
        content: `Morceau ${sens} : ${state.track.title} — ${state.track.artists.join(', ')}.`,
      };
    }
    return { ok: false, outcome: 'recoverable' as const, content: SINGLE_TRACK_MESSAGE[sens] };
  };

  const spotifyPauseTool = defineTool({
    name: 'spotify_pause',
    description: 'Met la lecture Spotify en pause. Nécessite un abonnement Spotify Premium.',
    risk: 'safe',
    schema: z.object({}),
    summarize: () => 'Mettre Spotify en pause.',
    execute: async () => {
      try {
        await getSpotify().pause();
        const after = await stateWhen((state) => !state?.isPlaying);
        if (after === 'illisible') return toolUnverified("J'ai demandé la pause à Spotify");
        if (after?.isPlaying) {
          return {
            ok: false,
            outcome: 'recoverable',
            content: "Échec : Spotify joue encore, la pause n'a pas été prise en compte.",
          };
        }
        return { ok: true, content: 'Spotify est en pause.' };
      } catch (error) {
        // Rien ne joue : la pause est déjà là. Ce n'est pas un raté (journal d'audit, 12 et 17 novembre 2026).
        if (isNoActiveDevice(error)) {
          return { ok: true, content: "Rien n'était en lecture sur Spotify : il n'y a rien à mettre en pause." };
        }
        if (isRestrictionViolated(error) && (await playingState()) === false) {
          return { ok: true, content: 'Spotify était déjà en pause.' };
        }
        if (isRestrictionViolated(error)) return { ok: false, content: RESTRICTED_MESSAGE };
        return spotifyFailure(error, `Spotify : ${describeError(error)}`);
      }
    },
  });

  const spotifyResumeTool = defineTool({
    name: 'spotify_resume',
    description: 'Reprend la lecture Spotify. Nécessite un abonnement Spotify Premium.',
    risk: 'safe',
    schema: z.object({}),
    summarize: () => 'Reprendre Spotify.',
    execute: async () => {
      try {
        await getSpotify().play();
        return { ok: true, content: 'Lecture Spotify reprise.' };
      } catch (error) {
        if (isNoActiveDevice(error)) return { ok: false, outcome: 'recoverable', content: NO_ACTIVE_DEVICE_MESSAGE };
        if (isRestrictionViolated(error) && (await playingState()) === true) {
          return { ok: true, content: 'Spotify joue déjà.' };
        }
        if (isRestrictionViolated(error)) return { ok: false, content: RESTRICTED_MESSAGE };
        return spotifyFailure(error, `Spotify : ${describeError(error)}`);
      }
    },
  });

  const spotifyNextTool = defineTool({
    name: 'spotify_next',
    description: 'Passe au morceau suivant sur Spotify. Nécessite un abonnement Spotify Premium.',
    risk: 'safe',
    schema: z.object({}),
    summarize: () => 'Passer au morceau Spotify suivant.',
    execute: async () => {
      try {
        await getSpotify().next();
        return await afterTrackChange('suivant');
      } catch (error) {
        if (isNoActiveDevice(error)) return { ok: false, outcome: 'recoverable', content: NO_ACTIVE_DEVICE_MESSAGE };
        if (isRestrictionViolated(error)) return { ok: false, outcome: 'recoverable', content: SINGLE_TRACK_MESSAGE.suivant };
        return spotifyFailure(error, `Spotify : ${describeError(error)}`);
      }
    },
  });

  const spotifyPreviousTool = defineTool({
    name: 'spotify_previous',
    description:
      'Revient au morceau précédent sur Spotify. Nécessite un abonnement Spotify Premium.',
    risk: 'safe',
    schema: z.object({}),
    summarize: () => 'Revenir au morceau Spotify précédent.',
    execute: async () => {
      try {
        await getSpotify().previous();
        return await afterTrackChange('précédent');
      } catch (error) {
        if (isNoActiveDevice(error)) return { ok: false, outcome: 'recoverable', content: NO_ACTIVE_DEVICE_MESSAGE };
        if (isRestrictionViolated(error)) return { ok: false, outcome: 'recoverable', content: SINGLE_TRACK_MESSAGE.précédent };
        return spotifyFailure(error, `Spotify : ${describeError(error)}`);
      }
    },
  });

  const spotifyVolumeTool = defineTool({
    name: 'spotify_set_volume',
    description:
      'Règle le volume Spotify de 0 à 100 pour cent. Nécessite un abonnement Spotify Premium.',
    risk: 'safe',
    schema: z.object({
      percent: z.number().int().min(0).max(100),
    }),
    summarize: ({ percent }) => `Régler le volume Spotify à ${percent} %.`,
    execute: async ({ percent }) => {
      try {
        await getSpotify().setVolume(percent);
        const near = (value: number | undefined) =>
          value !== undefined && Math.abs(value - percent) <= VOLUME_TOLERANCE;
        const after = await stateWhen((state) => state?.volumePercent === undefined || near(state.volumePercent));
        const applied = after === 'illisible' ? undefined : after?.volumePercent;
        if (applied === undefined) return toolUnverified(`J'ai demandé le volume ${percent} % à Spotify`);
        if (near(applied)) return { ok: true, content: `Volume Spotify réglé à ${percent} %.` };
        if (applied < percent) {
          return {
            ok: true,
            content: `Volume Spotify réglé à ${applied} % (plafond de sécurité pour l'enceinte).`,
          };
        }
        return {
          ok: false,
          outcome: 'recoverable',
          content: `Échec : le volume de Spotify est resté à ${applied} %, pas ${percent} %.`,
        };
      } catch (error) {
        return spotifyFailure(error, `Spotify : ${describeError(error)}`);
      }
    },
  });

  const spotifyShuffleTool = defineTool({
    name: 'spotify_set_shuffle',
    description:
      'Active ou désactive le mode aléatoire Spotify. Nécessite un abonnement Spotify Premium.',
    risk: 'safe',
    schema: z.object({
      enabled: z.boolean(),
    }),
    summarize: ({ enabled }) => `${enabled ? 'Activer' : 'Désactiver'} le shuffle Spotify.`,
    execute: async ({ enabled }) => {
      try {
        await getSpotify().setShuffle(enabled);
        const after = await stateWhen((state) => state?.shuffle === undefined || state.shuffle === enabled);
        const applied = after === 'illisible' ? undefined : after?.shuffle;
        if (applied === undefined) {
          return toolUnverified(
            `J'ai demandé à Spotify ${enabled ? "d'activer" : 'de couper'} la lecture aléatoire`,
          );
        }
        if (applied !== enabled) {
          return {
            ok: false,
            outcome: 'recoverable',
            content: `Échec : la lecture aléatoire de Spotify est restée ${applied ? 'activée' : 'coupée'}.`,
          };
        }
        return {
          ok: true,
          content: `Lecture aléatoire Spotify ${enabled ? 'activée' : 'désactivée'}.`,
        };
      } catch (error) {
        return spotifyFailure(error, `Spotify : ${describeError(error)}`);
      }
    },
  });

  const spotifyTransferTool = defineTool({
    name: 'spotify_transfer',
    description:
      "Transfère la lecture Spotify en cours vers un autre appareil Connect (enceinte des réglages, le PC, ou un nom d'appareil). Vérifie que la musique joue vraiment sur la cible avant de confirmer.",
    risk: 'safe',
    schema: z.object({
      target: z
        .string()
        .min(1)
        .max(80)
        .describe('speaker, pc, ou le nom d’une enceinte Connect (ex. Devialet).'),
    }),
    summarize: ({ target }) => `Transférer Spotify vers ${target}.`,
    isAvailable: () => spotifyTransferAvailable(deps.getSettings),
    unavailableMessage:
      "Transfert Spotify indisponible : règle d'abord une enceinte Connect (autre que le PC) dans Musique.",
    execute: async ({ target }) => {
      try {
        const hint = transferHintFromTarget(target);
        if (hint.kind === 'named') {
          const devices = await listVisibleDevices(getSpotify());
          if (!pickNamedConnectDevice(devices, hint.name)) {
            return {
              ok: false,
              content: `Je ne vois pas d'appareil appelé ${hint.name}`,
            };
          }
        }
        const { deviceName } = await getSpotify().transferPlayback(hint);
        return {
          ok: true,
          content: `La musique joue maintenant sur « ${deviceName} ».`,
        };
      } catch (error) {
        return spotifyFailure(error, describeSpotifyFailure(error));
      }
    },
  });

  const spotifyCurrentTrackTool = defineTool({
    name: 'spotify_current_track',
    description: 'Indique le morceau actuellement joué sur Spotify.',
    risk: 'safe',
    schema: z.object({}),
    summarize: () => 'Consulter le morceau Spotify en cours.',
    execute: async () => {
      try {
        const state = await getSpotify().getPlaybackState();

        if (!state?.track) {
          return {
            ok: true,
            content:
              'État vérifié auprès de Spotify. Aucun morceau Spotify n’est actuellement en lecture. Rien n’est deviné.',
          };
        }

        const status = state.isPlaying ? 'Lecture' : 'Pause';
        const device = state.deviceName ? ` sur ${state.deviceName}` : '';

        return {
          ok: true,
          outcome: 'success',
          content: `État vérifié auprès de Spotify. ${status} : ${state.track.title} — ${state.track.artists.join(', ')}${device}.`,
          data: state,
        };
      } catch (error) {
        return spotifyFailure(error, `Spotify : ${describeError(error)}`);
      }
    },
  });

  const tools = [
    spotifyPlayTool,
    spotifyPauseTool,
    spotifyResumeTool,
    spotifyNextTool,
    spotifyPreviousTool,
    spotifyVolumeTool,
    spotifyShuffleTool,
    spotifyCurrentTrackTool,
  ];
  if (spotifyTransferAvailable(deps.getSettings)) {
    tools.splice(tools.length - 1, 0, spotifyTransferTool);
  }
  return tools;
}
