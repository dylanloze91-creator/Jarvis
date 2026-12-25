/**
 * Les lumières Elgato, sur le réseau de la maison (outils manquants, lot 4, 25 décembre 2026). Pur :
 * ce que la lampe dit, ce qu'on lui envoie, et comment on le dit. Le réseau est dans
 * `apps/desktop/src/main/maison/`.
 *
 * Une lampe répond sur le port annoncé (9123) : `GET /elgato/lights` rend son état, `PUT` le change.
 * En couleur, elle donne teinte et saturation ; en blanc, une température en mireds (143 à 344).
 */

export interface LightState {
  on: boolean;
  /** 0 à 100. */
  brightness: number;
  /** 0 à 360. Absent : la lampe est en blanc. */
  hue?: number;
  /** 0 à 100. */
  saturation?: number;
  /** Mireds : 143 (très froid) à 344 (très chaud). Absent : la lampe est en couleur. */
  temperature?: number;
}

export type LightColor = { hue: number; saturation: number } | { temperature: number };

/** Ce qu'on veut changer ; ce qui n'est pas dit ne bouge pas. */
export interface LightChange {
  on?: boolean;
  brightness?: number;
  color?: LightColor;
}

const within = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

function numberIn(value: unknown, low: number, high: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? within(value, low, high) : undefined;
}

/** L'état lu sur la lampe, ou `null` si la réponse n'est pas celle d'une lampe Elgato. */
export function readLightState(body: unknown): LightState | null {
  const lights = body && typeof body === 'object' ? (body as { lights?: unknown }).lights : null;
  const light = Array.isArray(lights) ? (lights[0] as Record<string, unknown> | undefined) : undefined;
  if (!light || typeof light !== 'object' || (light.on !== 0 && light.on !== 1 && typeof light.on !== 'boolean')) return null;
  const brightness = numberIn(light.brightness, 0, 100);
  if (brightness === undefined) return null;
  const hue = numberIn(light.hue, 0, 360);
  const saturation = numberIn(light.saturation, 0, 100);
  const temperature = numberIn(light.temperature, 100, 400);
  return {
    on: Boolean(light.on),
    brightness,
    ...(hue !== undefined && saturation !== undefined ? { hue, saturation } : {}),
    ...(temperature !== undefined ? { temperature } : {}),
  };
}

/** Le corps du `PUT` : seulement ce qui change. */
export function lightOrderBody(change: LightChange): { numberOfLights: 1; lights: [Record<string, number>] } {
  const light: Record<string, number> = {};
  if (change.on !== undefined) light.on = change.on ? 1 : 0;
  if (change.brightness !== undefined) light.brightness = Math.round(within(change.brightness, 0, 100));
  if (change.color && 'temperature' in change.color) light.temperature = Math.round(within(change.color.temperature, 143, 344));
  else if (change.color) {
    light.hue = within(change.color.hue, 0, 360);
    light.saturation = within(change.color.saturation, 0, 100);
  }
  return { numberOfLights: 1, lights: [light] };
}

const near = (a: number | undefined, b: number, gap: number): boolean => a !== undefined && Math.abs(a - b) <= gap;

/** L'état relu est-il celui qu'on a demandé ? À un arrondi près : la lampe arrondit elle aussi. */
export function lightHasChanged(state: LightState, change: LightChange): boolean {
  if (change.on !== undefined && state.on !== change.on) return false;
  if (change.brightness !== undefined && !near(state.brightness, change.brightness, 2)) return false;
  if (!change.color) return true;
  if ('temperature' in change.color) return near(state.temperature, change.color.temperature, 6);
  // 359° et 1° sont le même rouge.
  const turn = Math.abs((state.hue ?? 0) - change.color.hue) % 360;
  return state.hue !== undefined && Math.min(turn, 360 - turn) <= 4 && near(state.saturation, change.color.saturation, 4);
}

/* ------------------------------------------------------------------ */
/* Les couleurs, en mots                                               */
/* ------------------------------------------------------------------ */

interface NamedColor {
  /** Après « en » : « en bleu », « en blanc chaud ». */
  name: string;
  /** Ce qu'on entend, dictée comprise (sans accent). */
  said: string;
  color: LightColor;
}

const WHITE = '(?:blanc(?:he|hes|s)?|blan|lumiere blanche)';

/** L'ordre compte : « bleu ciel » avant « bleu », « blanc chaud » avant « blanc ». */
export const LIGHT_COLORS: readonly NamedColor[] = [
  { name: 'blanc chaud', said: `(?:${WHITE} )?(?:tres )?(?:chaud(?:e|es|s)?|jaune chaud)|${WHITE} jaune`, color: { temperature: 333 } },
  { name: 'blanc froid', said: `(?:${WHITE} )?(?:tres )?(?:froid(?:e|es|s)?)|${WHITE} bleute?`, color: { temperature: 154 } },
  { name: 'blanc', said: `${WHITE}(?: (?:neutre|normal|naturel|pur))?|(?:lumiere )?(?:du jour|neutre|normale?)`, color: { temperature: 222 } },
  { name: 'bleu ciel', said: '(?:bleue?s?|bleux) (?:ciel|claire?s?|pale)|azur', color: { hue: 200, saturation: 65 } },
  { name: 'bleu nuit', said: '(?:bleue?s?|bleux) (?:nuit|marine|foncee?s?|roi|electrique)', color: { hue: 235, saturation: 100 } },
  { name: 'bleu', said: 'bleue?s?|bleux|bleut', color: { hue: 225, saturation: 100 } },
  { name: 'rouge', said: 'rouges?(?: (?:vif|sang|foncee?))?|rouje', color: { hue: 0, saturation: 100 } },
  { name: 'orange', said: 'oranges?|orangee?|ambre|horange', color: { hue: 28, saturation: 100 } },
  { name: 'jaune', said: 'jaunes?|dore|or', color: { hue: 50, saturation: 100 } },
  { name: 'vert', said: 'verte?s?|vers|verre|vair', color: { hue: 120, saturation: 100 } },
  { name: 'turquoise', said: 'turquoises?|cyan|bleu vert', color: { hue: 175, saturation: 100 } },
  { name: 'violet', said: 'violet(?:te|tes|s)?|violee?|pourpre', color: { hue: 270, saturation: 100 } },
  { name: 'mauve', said: 'mauves?|lavande|lilas', color: { hue: 275, saturation: 50 } },
  { name: 'fuchsia', said: 'fuch?sia|magenta|rose (?:vif|fonce|fluo)', color: { hue: 310, saturation: 100 } },
  { name: 'rose', said: 'roses?(?: (?:pale|claire?))?|rauze', color: { hue: 335, saturation: 60 } },
];

/** Tout ce qui se dit après « en » pour une lumière, à mettre dans une expression plus grande. */
export const COLOR_SAID = `(?:${LIGHT_COLORS.map((color) => color.said).join('|')})`;

const COLOR_PATTERNS = LIGHT_COLORS.map((color) => ({ ...color, whole: new RegExp(`^(?:${color.said})$`, 'u') }));

const plain = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/gu, ' ')
    .trim();

/** « bleu », « en bleu ciel », « blanche » → la couleur ; `null` : pas une couleur connue. */
export function readLightColor(said: string): NamedColor | null {
  const text = plain(said).replace(/^(?:en|au|du|de la|de l|couleur|la couleur|un|une|le|la) /u, '');
  return COLOR_PATTERNS.find((color) => color.whole.test(text)) ?? null;
}

/** Le nom de la couleur qu'une lampe montre : la plus proche. */
export function lightColorName(state: LightState): string {
  if (state.hue === undefined || state.saturation === undefined) {
    const temperature = state.temperature;
    if (temperature === undefined) return 'blanc';
    return temperature >= 280 ? 'blanc chaud' : temperature <= 180 ? 'blanc froid' : 'blanc';
  }
  if (state.saturation < 12) return 'blanc';
  let best = 'blanc';
  let gap = Infinity;
  for (const { name, color } of LIGHT_COLORS) {
    if (!('hue' in color)) continue;
    const turn = Math.abs(color.hue - state.hue) % 360;
    const far = Math.min(turn, 360 - turn) + Math.abs(color.saturation - state.saturation) / 3;
    if (far < gap) [best, gap] = [name, far];
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Ordres : du mot au changement                                       */
/* ------------------------------------------------------------------ */

export const LIGHT_ACTIONS = ['allumer', 'eteindre', 'monter', 'baisser', 'regler', 'couleur'] as const;
export type LightAction = (typeof LIGHT_ACTIONS)[number];

export interface LightOrder {
  action: LightAction;
  /** `regler`, `allumer`, `couleur` : l'intensité voulue. `monter`, `baisser` : de combien. */
  valeur?: number;
  couleur?: string;
}

/** Un cran. « Baisse » s'arrête à 5 % : éteindre se demande autrement. */
export const LIGHT_STEP = 20;
export const LIGHT_LOWEST = 5;

/**
 * Le changement à envoyer à une lampe dont on connaît l'état. `null` : rien à faire (baisser une lampe
 * éteinte). Monter, régler ou colorer une lampe éteinte l'allume : on demande de la lumière.
 */
export function lightChange(order: LightOrder, state: LightState): LightChange | null {
  const color = order.couleur ? readLightColor(order.couleur)?.color : undefined;
  const level = order.valeur;
  switch (order.action) {
    case 'eteindre':
      return { on: false };
    case 'baisser':
      if (!state.on) return null;
      return { brightness: Math.max(Math.min(LIGHT_LOWEST, state.brightness), state.brightness - (level ?? LIGHT_STEP)) };
    case 'monter':
      return { on: true, brightness: Math.min(100, state.brightness + (level ?? LIGHT_STEP)) };
    default:
      return {
        on: true,
        ...(level !== undefined ? { brightness: Math.max(1, level) } : {}),
        ...(color ? { color } : {}),
      };
  }
}

/** « allumée, en bleu, à 40 % », « éteinte ». `plural` : « allumées ». */
export function lightStateWords(state: LightState, plural = false): string {
  const s = plural ? 's' : '';
  return state.on ? `allumée${s}, en ${lightColorName(state)}, à ${Math.round(state.brightness)} %` : `éteinte${s}`;
}
