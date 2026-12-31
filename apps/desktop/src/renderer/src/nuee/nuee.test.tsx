import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings, ecrireStlBinaire, lireStl, maillageBoiteCreuse, parseSettings, type Settings } from '@jarvis/core';
import type { Composer } from '@/components/Composer';
import type { ChatItem } from '@/hooks/useChat';
import { avancerMoments, cadence, raisonFigee, type Situation } from './cadence';
import { momentDe, NueeShell, type NueeShellProps } from './NueeShell';
import { outils, TITRES } from './outils';
import { partDesPoints, pointsPiece, pointsSphere } from './points';
import { NUEE } from './reglages';
import { derniere } from './SphereNuee';

// La Nuée (carte 18) : un habillage. Ce que la zone de saisie envoie, et ce que les cartes montrent, ne change pas.
let envoyer: Parameters<typeof Composer>[0]['onSend'];
vi.mock('@/components/Composer', () => ({
  Composer: (props: Parameters<typeof Composer>[0]) => {
    envoyer = props.onSend;
    return <div data-champ />;
  },
}));
vi.stubGlobal('document', { hasFocus: () => true });
vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });

const rien = (): void => undefined;
const voice = { state: 'sleeping', level: 0, speakingText: null, entend: false, appel: null, mic: { phase: 'open', muted: false, opens: 0, inputs: [], timings: {} } } as never;
const send = vi.fn();
const discussion = (plus: object = {}): NueeShellProps['chat'] => ({ items: [], busy: false, waiting: null, confirmation: null, conversationId: null, send, cancel: rien, respond: rien, ...plus }) as never;
const fenetre = (plus: Partial<NueeShellProps> = {}): string =>
  renderToStaticMarkup(
    <NueeShell
      grand
      view="chat"
      setView={rien}
      settings={{ ...defaultSettings, aspect: 'nuee' }}
      status={null}
      booting={false}
      bootError={null}
      chat={discussion()}
      voice={voice}
      update={null}
      onInstallUpdate={rien}
      onSaved={rien}
      onOpenConversation={rien}
      onNew={rien}
      onAnalyzeMachine={rien}
      onOpenDeveloper={rien}
      onOpenQuestionnaire={rien}
      onToggleStayVisible={rien}
      onAssistantReply={rien}
      pendingDevVoice={null}
      onPendingDevVoiceConsumed={rien}
      {...plus}
    />,
  );

describe('le réglage « Aspect »', () => {
  it('absent par défaut ; une valeur inconnue ne touche à rien d’autre', () => {
    expect('aspect' in parseSettings({})).toBe(false);
    expect(parseSettings({ aspect: 'nuee' }).aspect).toBe('nuee');
    const lu: Settings = parseSettings({ aspect: 'autre', hotkey: 'Alt+J' });
    expect([lu.aspect, lu.hotkey]).toEqual([undefined, 'Alt+J']);
  });
});

describe.each([['grande', true], ['petite', false]] as const)('la %s fenêtre', (_nom, grand) => {
  beforeEach(() => send.mockClear());

  it('la photo et la vidéo jointes partent avec la phrase', () => {
    fenetre({ grand });
    const photo = { name: 'ticket.jpg', mime: 'image/jpeg', dataBase64: 'AAAA' };
    envoyer('range ce ticket', [photo]);
    expect(send).toHaveBeenLastCalledWith('range ce ticket', 'text', { attachments: [photo] });
    const film = { nom: 'clip.mp4', images: [] } as never;
    envoyer('que vois-tu ?', [], film);
    expect(send).toHaveBeenLastCalledWith('que vois-tu ?', 'text', { video: film });
  });

  it('une carte à valider montre la commande exacte, avec ses deux boutons ; le champ reste', () => {
    const html = fenetre({ grand, chat: discussion({ confirmation: { requestId: 'r', toolName: 'run_command', details: 'Lancer une commande', command: 'dir C:\\dev /s', forced: true } }) });
    for (const mot of ['dir C:\\dev /s', 'Refuser', 'Autoriser', 'data-champ']) expect(html).toContain(mot);
  });

  it('agrandir ou réduire, et ce que Jarvis fait se voit', () => {
    expect(fenetre({ grand })).toContain(grand ? 'Réduire' : 'Agrandir');
    const status = { providerId: 'ollama', providerLabel: 'Ollama', model: 'petit', usingFallback: false, voiceKeyConfigured: false };
    expect(fenetre({ grand, status, voice: { ...(voice as object), state: 'listening' } as never })).toContain('Il écoute');
    expect(fenetre({ grand, status, chat: discussion({ busy: true }) })).toContain('Il réfléchit');
  });
});

it('grande fenêtre : un outil s’ouvre à côté, la discussion reste ; petite : il prend sa place', () => {
  const grande = fenetre({ view: 'quotidien' });
  expect(grande).toContain('data-nuee-volet="quotidien"');
  expect(grande).toContain('data-champ');
  const petite = fenetre({ view: 'quotidien', grand: false });
  expect(petite).toContain('data-nuee-volet="quotidien"');
  expect(petite).not.toContain('data-champ');
});

it('aucune fonction des fenêtres d’avant n’est perdue', () => {
  const tout = outils({ developpeur: true, images: true, holo: true });
  const ids = tout.map((one) => one.id);
  // Petite fenêtre d'avant, puis colonne de gauche de la grande.
  for (const id of ['nouvelle', 'developer', 'quotidien', 'bandeau', 'imager', 'history', 'audit', 'settings', 'setup-guide', 'holo', 'automatisation', 'machine']) expect(ids).toContain(id);
  expect(new Set(ids).size).toBe(ids.length);
  // Chaque vue a son titre, et un module coupé n'a pas de bouton.
  for (const id of ids) if (id !== 'nouvelle' && id !== 'holo' && id !== 'automatisation') expect(TITRES[id]).toBeTruthy();
  expect(outils({ developpeur: false, images: false, holo: false }).map((one) => one.id)).not.toEqual(expect.arrayContaining(['imager']));
});

describe('la sphère ne coûte que quand on la regarde', () => {
  const vue: Situation = { devant: true, cachee: false, jeu: false, couverte: false, sansAnimation: false, arretee: false, moment: 'attend' };
  it('trente images par seconde au plus', () => {
    expect(cadence(vue)).toBe(30);
    expect(NUEE.imagesParSeconde).toBeLessThanOrEqual(30);
  });
  it.each([['cachée', { cachee: true }], ['un jeu ouvert', { jeu: true }], ['sous un panneau', { couverte: true }], ['moins d’animations', { sansAnimation: true }], ['arrêtée', { arretee: true }]])('figée : %s, même quand Jarvis parle', (_nom, change) => {
    expect(cadence({ ...vue, ...change, moment: 'parle' })).toBe(0);
    expect(raisonFigee({ ...vue, ...change })).toMatch(/^Figée/);
  });
  it('derrière une autre fenêtre : seulement si Jarvis fait quelque chose', () => {
    expect(cadence({ ...vue, devant: false })).toBe(0);
    expect(cadence({ ...vue, devant: false, moment: 'reflechit' })).toBe(30);
  });
  it('ce que Jarvis fait vraiment', () => {
    const calme = { speakingText: null, entend: false, appel: null };
    expect(momentDe({ ...calme, state: 'sleeping' }, false)).toBe('attend');
    expect(momentDe({ ...calme, state: 'sleeping' }, true)).toBe('reflechit');
    expect(momentDe({ ...calme, state: 'listening' }, false)).toBe('ecoute');
    // Micro resté ouvert pendant qu'il cherche : il réfléchit ; qu'on lui parle alors, il écoute.
    expect(momentDe({ ...calme, state: 'listening' }, true)).toBe('reflechit');
    expect(momentDe({ ...calme, state: 'listening', entend: true }, true)).toBe('ecoute');
    expect(momentDe({ ...calme, state: 'speaking' }, true)).toBe('parle');
  });
  it('d’un moment à l’autre en douceur, sans rien perdre', () => {
    let poids = { attend: 1, ecoute: 0, reflechit: 0, parle: 0 };
    for (let i = 0; i < 90; i += 1) {
      poids = avancerMoments(poids, 'parle', 1 / 30);
      expect(Object.values(poids).reduce((a, b) => a + b)).toBeCloseTo(1);
    }
    expect(poids.parle).toBeGreaterThan(0.99);
  });
});

describe('les points', () => {
  it('la même sphère à chaque ouverture, entière même quand on n’en dessine qu’une partie', () => {
    const a = pointsSphere(8_000);
    expect(pointsSphere(8_000)).toEqual(a);
    const n = Math.floor((a.length / 5) * 0.1);
    const hauts = Array.from({ length: n }, (_, i) => a[i * 5 + 1]!);
    expect(Math.min(...hauts)).toBeLessThan(-0.8);
    expect(Math.max(...hauts)).toBeGreaterThan(0.8);
    expect(partDesPoints(80)).toBeLessThan(0.1);
    expect(partDesPoints(900)).toBe(1);
  });
  it('la vraie pièce de l’atelier, dans la sphère, sans une diagonale inventée sur ses faces plates', () => {
    const points = pointsPiece(lireStl(ecrireStlBinaire(maillageBoiteCreuse(80, 50, 45, 2, 2))), 4_000);
    expect(points.length / 5).toBeGreaterThan(3_800);
    for (let i = 0; i < points.length; i += 5) expect(Math.hypot(points[i]!, points[i + 1]!, points[i + 2]!)).toBeLessThan(0.63);
    // Sur une boîte, chaque arête suit un des trois axes : deux coordonnées sont celles d'un bord.
    const claires = Array.from({ length: points.length / 5 }, (_, i) => points.slice(i * 5, i * 5 + 5)).filter((p) => p[3]! > 0.3);
    const souvent = [0, 1, 2].map((axe) => {
      const compte = new Map<number, number>();
      for (const p of claires) compte.set(Math.round(p[axe]! * 500), (compte.get(Math.round(p[axe]! * 500)) ?? 0) + 1);
      return new Set([...compte].filter(([, fois]) => fois > 40).map(([ou]) => ou));
    });
    expect(claires.filter((p) => [0, 1, 2].filter((axe) => souvent[axe]!.has(Math.round(p[axe]! * 500))).length < 2)).toEqual([]);
  });
  it('seulement la dernière pièce de la discussion ; sans pièce, rien', () => {
    expect(derniere([])).toBeNull();
    const piece = (dossier: string, choisie: number): ChatItem => ({ kind: 'atelier', id: dossier, etat: { etape: 'piece', dossier, versionChoisie: choisie, versions: [{ numero: 1, stl: 'v1.stl' }, { numero: 2, stl: 'v2.stl' }] } }) as never;
    expect(derniere([piece('a', 1), piece('b', 1)])).toEqual({ dossier: 'b', stl: 'v1.stl' });
  });
});
