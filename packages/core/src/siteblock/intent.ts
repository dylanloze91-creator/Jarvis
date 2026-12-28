export interface SiteBlockToolPlan {
  tool: string;
  args: Record<string, unknown>;
}

const SITE_ALIASES: Record<string, string> = {
  instagram: 'instagram.com',
  insta: 'instagram.com',
  tiktok: 'tiktok.com',
  youtube: 'youtube.com',
  yt: 'youtube.com',
  facebook: 'facebook.com',
  fb: 'facebook.com',
  twitter: 'x.com',
  reddit: 'reddit.com',
  netflix: 'netflix.com',
  twitch: 'twitch.tv',
  linkedin: 'linkedin.com',
  whatsapp: 'whatsapp.com',
  snapchat: 'snapchat.com',
  discord: 'discord.com',
};

const DEFAULT_FOCUS_MINUTES = 60;
/** Une vraie adresse : des morceaux séparés par des points, une fin d'au moins deux lettres. */
const DOMAIN_SHAPE = /^[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:\p{L}{2,}|xn--[a-z0-9-]+)$/u;

/**
 * Route une phrase vers un outil `siteblock_*`. `null` si ce n’est pas
 * une demande de blocage — pour ne pas voler « Lance Chrome » ni Spotify.
 */
export function extractSiteBlockIntent(prompt: string): SiteBlockToolPlan | null {
  const text = prompt.trim();
  // « Pourquoi le frein à main se bloque l'hiver ? » : quelque chose qui coince, pas un site.
  if (!text || /^(?:jarvis[,:]?\s*)?pourquoi(?!\p{L}).*(?<!\p{L})se\s+bloque(?:nt)?(?!\p{L})/iu.test(text)) return null;
  const normalized = text.toLowerCase();

  const edit = extractBlockedListEdit(text);
  if (edit) return edit;

  if (isStatusRequest(normalized)) {
    return { tool: 'siteblock_get_status', args: {} };
  }

  if (isStopFocusRequest(normalized)) {
    return { tool: 'siteblock_stop_focus', args: {} };
  }

  const period = extractPeriodRequest(text, normalized);
  if (period) return period;

  if (isRemovePeriodRequest(normalized)) {
    return null;
  }

  const focus = extractFocusRequest(text, normalized);
  if (focus) return focus;

  const unblock = extractUnblockRequest(text, normalized);
  if (unblock) return unblock;

  const block = extractBlockRequest(text, normalized);
  if (block) return block;

  const toggle = extractBlockingToggle(normalized);
  if (toggle) return toggle;

  return null;
}

/**
 * 24 décembre 2026 : « ajoute le site reddit.com à la liste des sites bloqués », « mets reddit.com
 * dans les sites bloqués », « retire youtube des sites bloqués » changent la liste ; elles passaient
 * pour « quels sites sont bloqués ? ». Seulement avec une adresse ou un site connu : le reste est
 * lu comme avant.
 */
const BLOCKED_SITES = String.raw`sites?\s+(?:web\s+|internet\s+)?(?:bloqu[ée]s?|[àa]\s+bloquer)\s*[.!]?\s*$`;
const ADD_TO_BLOCKED = new RegExp(
  String.raw`^(?:jarvis[,:]?\s*)?(?:r?ajoute[rz]?|mets|mettre)\s+(?:le\s+site\s+)?(\S+)\s+(?:aux|(?:[àa]|dans|sur)\s+(?:(?:la|ma)\s+liste\s+des|les|mes))\s+${BLOCKED_SITES}`,
  'iu',
);
const REMOVE_FROM_BLOCKED = new RegExp(
  String.raw`^(?:jarvis[,:]?\s*)?(?:retire[rz]?|enl[èe]ve[rz]?|supprime[rz]?)\s+(?:le\s+site\s+)?(\S+)\s+(?:des|de\s+(?:(?:la|ma)\s+liste\s+des|mes))\s+${BLOCKED_SITES}`,
  'iu',
);

function extractBlockedListEdit(text: string): SiteBlockToolPlan | null {
  const add = text.match(ADD_TO_BLOCKED)?.[1];
  const site = add ?? text.match(REMOVE_FROM_BLOCKED)?.[1];
  if (!site) return null;
  const domain = normalizeDomain(site);
  if (!DOMAIN_SHAPE.test(domain)) return null;
  return { tool: add ? 'siteblock_add_domain' : 'siteblock_remove_domain', args: { domain } };
}

function isStatusRequest(normalized: string): boolean {
  return (
    /quels?\s+sites?\s+(?:sont|est)\s+bloqu/i.test(normalized) ||
    /sites?\s+bloqu[ée]s?/i.test(normalized) ||
    /[ée]tat\s+(?:du\s+)?blocage/i.test(normalized) ||
    /blocage\s+(?:est\s+)?(?:actif|activ[ée]|en\s+cours)/i.test(normalized)
  );
}

function isStopFocusRequest(normalized: string): boolean {
  return (
    /(?:arr[êe]te|stoppe|coupe|d[ée]sactive)\s+(?:le\s+|mon\s+|la\s+|ma\s+)?(?:mode\s+|(?:session|s[ée][ae]nce)\s+de\s+)?(?:travail|concentration|focus)/i.test(
      normalized,
    ) || /(?:arr[êe]te|stoppe)\s+(?:le\s+)?focus/i.test(normalized)
  );
}

function isRemovePeriodRequest(normalized: string): boolean {
  return /(?:supprime|retire|enl[ève]ve)\s+(?:la\s+)?p[ée]riode/i.test(normalized);
}

function extractFocusRequest(text: string, normalized: string): SiteBlockToolPlan | null {
  const isFocus =
    /(?:active|d[ée]marre|lance)\s+(?:le\s+|mon\s+|ma\s+)?mode\s+(?:travail|concentration|focus)/i.test(
      normalized,
    ) ||
    /mode\s+(?:travail|concentration|focus)\s+pendant/i.test(normalized) ||
    // « séence » : la faute de dictée la plus courante (24 décembre 2026, banc des pannes).
    /(?:session|s[ée][ae]nce)s?\s+de\s+(?:concentration|focus)/i.test(normalized);

  const duration = extractDurationMinutes(normalized);
  const domain = extractDomain(text, [
    'bloque',
    'bloquer',
    'blocage de',
    'blocage du',
  ]);

  if (isFocus) {
    return {
      tool: 'siteblock_start_focus',
      args: {
        minutes: duration ?? DEFAULT_FOCUS_MINUTES,
        ...(domain ? { domains: [domain] } : {}),
      },
    };
  }

  // Sans « bloque » ni « blocage », une heure et deux apostrophes (« À 8 h 34, … l'atelier … d'autre ») ne sont pas un ordre.
  if (domain && duration !== null && /bloqu|blocage/.test(normalized)) {
    return {
      tool: 'siteblock_start_focus',
      args: { minutes: duration, domains: [domain] },
    };
  }

  return null;
}

function extractBlockRequest(text: string, normalized: string): SiteBlockToolPlan | null {
  if (!/\bbloque(?:r|s)?\b|\bbloquons\b/.test(normalized)) return null;
  if (/(?:d[ée]bloque|d[ée]bloquer)/.test(normalized)) return null;
  const domain = extractDomain(text, ['bloque', 'bloquer', 'bloques', 'bloquons']);
  if (!domain) return null;
  return { tool: 'siteblock_add_domain', args: { domain } };
}

function extractUnblockRequest(text: string, normalized: string): SiteBlockToolPlan | null {
  if (
    !/(?:d[ée]bloque(?:r|s)?|autorise(?:r)?\s+[àa]\s+nouveau|autorise(?:r)?\s+de\s+nouveau)/.test(
      normalized,
    )
  ) {
    return null;
  }
  const domain = extractDomain(text, [
    'débloque',
    'debloque',
    'débloquer',
    'debloquer',
    'autorise',
    'autoriser',
  ]);
  if (!domain) return null;
  return { tool: 'siteblock_remove_domain', args: { domain } };
}

function extractBlockingToggle(normalized: string): SiteBlockToolPlan | null {
  if (
    /(?:d[ée]sactive|coupe|arr[êe]te)\s+(?:le\s+)?blocage/.test(normalized) ||
    /d[ée]sactive\s+(?:tous\s+)?les\s+blocages/.test(normalized)
  ) {
    return { tool: 'siteblock_set_blocking', args: { enabled: false } };
  }
  if (/(?:active|allume|remet)\s+(?:le\s+)?blocage/.test(normalized)) {
    return { tool: 'siteblock_set_blocking', args: { enabled: true } };
  }
  return null;
}

function extractPeriodRequest(text: string, normalized: string): SiteBlockToolPlan | null {
  if (
    !/(?:programme|planifie|cr[ée]e)\s+(?:le\s+|un\s+)?blocage/.test(normalized) &&
    !/p[ée]riode\s+de\s+blocage/.test(normalized)
  ) {
    return null;
  }

  const times = extractClockRange(text);
  if (!times) return null;
  return {
    tool: 'siteblock_add_period',
    args: { start: times.start, end: times.end, name: 'Jarvis' },
  };
}

function extractDurationMinutes(normalized: string): number | null {
  const hours = normalized.match(/(\d+)\s*(?:h|heures?)\b/);
  if (hours?.[1]) {
    const value = Number(hours[1]);
    if (Number.isFinite(value) && value > 0) return clampMinutes(value * 60);
  }

  const minutes = normalized.match(/(\d+)\s*(?:min(?:ute)?s?)\b/);
  if (minutes?.[1]) {
    const value = Number(minutes[1]);
    if (Number.isFinite(value) && value > 0) return clampMinutes(value);
  }

  if (/\bune\s+heure\b/.test(normalized)) return 60;
  if (/\bune\s+demi[- ]?heure\b/.test(normalized)) return 30;

  return null;
}

function clampMinutes(value: number): number {
  return Math.min(1440, Math.max(1, Math.round(value)));
}

function extractClockRange(text: string): { start: string; end: string } | null {
  const match = text.match(
    /(?:de\s+)?(\d{1,2})\s*(?:h(?:eures?)?|:)\s*(\d{2})?\s*(?:à|a|-|–|—)\s*(\d{1,2})\s*(?:h(?:eures?)?|:)\s*(\d{2})?/i,
  );
  if (!match) return null;
  const start = formatClock(match[1], match[2]);
  const end = formatClock(match[3], match[4]);
  if (!start || !end) return null;
  return { start, end };
}

function formatClock(hoursRaw: string | undefined, minutesRaw: string | undefined): string | null {
  if (!hoursRaw) return null;
  const hours = Number(hoursRaw);
  const minutes = minutesRaw ? Number(minutesRaw) : 0;
  if (!Number.isFinite(hours) || hours < 0 || hours > 23) return null;
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function extractDomain(text: string, keywords: string[]): string | null {
  const quoted = text.match(/[«"']([^»"']{1,200})[»"']/);
  if (quoted?.[1]) return normalizeDomain(quoted[1]);

  const fromUrl = text.match(/https?:\/\/[^\s)\]>,]+/i);
  if (fromUrl?.[0]) return normalizeDomain(fromUrl[0]);

  const escaped = keywords.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const after = text.match(
    new RegExp(`(?:${escaped})\\s+(?:à\\s+nouveau\\s+|de\\s+nouveau\\s+)?([\\p{L}\\p{N}._-]{1,80})`, 'iu'),
  );
  if (after?.[1]) return normalizeDomain(after[1]);

  return null;
}

export function normalizeSiteBlockDomain(raw: string): string {
  return normalizeDomain(raw);
}

/**
 * 24 décembre 2026 (lot 2 bis) : « Bloque ce site. » a fait bloquer un site inventé, « ne pouvez me
 * donner le nom du site à bloquer ». Un nom sans la forme d'une adresse (ni site connu : « reddit »)
 * n'est jamais bloqué : rend la question à poser, ou `null` si l'adresse est bonne.
 */
export function siteAddressQuestion(raw: string, action = 'bloquer'): string | null {
  const said = raw.trim().replace(/[.,;:!?]+$/u, '');
  if (!/\s/u.test(said) && DOMAIN_SHAPE.test(normalizeDomain(said))) return null;
  // Un seul mot qui ressemble à un nom de site : c'est la fin (.fr, .com) qui manque.
  if (/^[\p{L}\p{N}-]{4,40}$/u.test(said) && !/^(?:site|cette?|celui|celle|page|adresse|domaine|inconnu|aucun)[\p{L}-]*$/iu.test(said)) {
    return `Quelle est l’adresse exacte du site ${said}, avec la fin (${said.toLowerCase()}.fr, ${said.toLowerCase()}.com) ?`;
  }
  return `Quel site veux-tu ${action}, par exemple reddit.com ?`;
}

function normalizeDomain(raw: string): string {
  const trimmed = raw.trim().replace(/[.,;:!?]+$/u, '');
  if (!trimmed) return trimmed;

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const hostname = new URL(withProtocol).hostname.toLowerCase().replace(/^www\./, '');
    if (hostname.includes('.')) return hostname;
    return SITE_ALIASES[hostname] ?? hostname;
  } catch {
    const token = trimmed.toLowerCase().replace(/^www\./, '');
    return SITE_ALIASES[token] ?? token;
  }
}
