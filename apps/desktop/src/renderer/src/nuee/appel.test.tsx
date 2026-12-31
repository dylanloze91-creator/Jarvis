import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ChatItem } from '@/hooks/useChat';
import { enveloppe, VoixSortante } from '@/voice/voixSortante';
import { Appel, ceQuIlFait, duree, equipeAuTravail } from './Appel';
import { momentDe } from './NueeShell';

const lui: ChatItem = { kind: 'user', id: 'u', text: 'plus large' };
const route = (label: string): ChatItem => ({ kind: 'route', id: label, label, model: '', how: 'cerveau' });
const rien = (): void => undefined;
const voix = (plus: object = {}) =>
  ({ state: 'listening', level: 0, liveTranscript: '', micError: null, voiceError: null, speakingText: null, inVoiceConversation: true, entend: false, appel: { depuis: 0, coupe: false }, raccrocher: rien, couperMicro: rien, ...plus }) as never;
const ecran = (plus: { moment?: 'attend' | 'ecoute' | 'reflechit' | 'parle'; voice?: object; chat?: object; parole?: boolean; equipe?: string } = {}): string =>
  renderToStaticMarkup(
    <Appel moment={plus.moment ?? 'attend'} voice={voix(plus.voice)} chat={{ items: [], busy: false, waiting: null, confirmation: null, respond: rien, ...plus.chat } as never} parole={plus.parole ?? true} equipe={plus.equipe ?? null} accordAilleurs={false} onVoirAccord={rien} onDiscussion={rien} onRaccrocher={rien} />,
  );

describe('ce que l’appel montre (18b)', () => {
  it('seulement la vraie équipe, et seulement pendant qu’elle travaille', () => {
    expect(equipeAuTravail([route('Musique'), lui], true)).toBeNull();
    expect(equipeAuTravail([lui, route('Atelier 3D')], true)).toBe('Atelier 3D');
    // Une équipe a passé la main à une autre.
    expect(equipeAuTravail([lui, route('Web'), route('Atelier 3D')], true)).toBe('Atelier 3D');
    expect(equipeAuTravail([lui, route('Atelier 3D')], false)).toBeNull();
  });

  it('dit ce qu’il fait avec les mots de l’outil', () => {
    const outil = (plus: object): ChatItem => ({ kind: 'tool', id: 't', name: 'x', status: 'running', content: '', ...plus }) as ChatItem;
    expect(ceQuIlFait([lui, outil({ summary: 'Je dessine la pièce.' })], 'Je réfléchis…')).toBe('Je dessine la pièce.');
    expect(ceQuIlFait([lui, outil({ status: 'ok', summary: 'Fini.' })], 'Je réfléchis…')).toBe('Je réfléchis…');
    expect(ceQuIlFait([lui], null)).toBe('Un instant.');
  });

  it('attend, écoute, réfléchit, parle : du micro ouvert à la fin de sa voix', () => {
    const moment = (plus: object, busy = false) => momentDe({ state: 'listening', speakingText: null, entend: false, appel: { depuis: 0, coupe: false }, ...plus }, busy);
    expect(moment({})).toBe('attend');
    expect(moment({ appel: null })).toBe('ecoute');
    expect(moment({ entend: true })).toBe('ecoute');
    expect(moment({}, true)).toBe('reflechit');
    expect(moment({ speakingText: 'Bonjour' }, true)).toBe('parle');
  });

  it('trois boutons, toujours ; une carte à valider passe devant la phrase, avec sa commande exacte', () => {
    for (const mot of ['Micro', 'Discussion', 'Raccrocher', 'Parle quand tu veux.']) expect(ecran()).toContain(mot);
    const carte = ecran({ chat: { confirmation: { requestId: 'r', toolName: 'run_command', details: 'Lancer ?', command: 'dir C:\\' } } });
    for (const mot of ['data-confirmation', 'dir C:\\', 'Raccrocher']) expect(carte).toContain(mot);
    expect(carte).not.toContain('Parle quand tu veux');
  });

  it('dit la vérité sur le micro, la voix coupée et la veille', () => {
    expect(ecran({ voice: { appel: { depuis: 0, coupe: true } } })).toMatch(/Micro coupé.*Il ne t’entend plus/);
    expect(ecran({ voice: { inVoiceConversation: false } })).toContain('Dis « Jarvis » pour reprendre');
    expect(ecran({ parole: false, chat: { items: [lui, { kind: 'assistant', id: 'a', text: 'Dix centimètres.', streaming: false }] } })).toMatch(/Dix centimètres.*il répond par écrit/);
    expect(ecran({ voice: { micError: 'Micro refusé (NotAllowedError).' } })).toContain('NotAllowedError');
    expect(duree(134_000)).toBe('2:14');
  });
});

describe('la voix de Jarvis, suivie sans y toucher (18b)', () => {
  it('l’enveloppe suit le son : silence, fort, silence', () => {
    const son = Float32Array.from({ length: 1600 * 3 }, (_, i) => (i >= 1600 && i < 3200 ? 0.5 * Math.sin(i / 3) : 0));
    const courbe = enveloppe(son, 16_000);
    expect(courbe[0]).toBe(0);
    expect(courbe[3]).toBeGreaterThan(0.9);
    expect(courbe.at(-1)).toBe(0);
    expect(enveloppe(new Float32Array(1600), 16_000).every((x) => x === 0)).toBe(true);
  });

  it('un son illisible laisse la sphère calme, et la voix de Windows fait une vague par mot', () => {
    let t = 1000;
    const voixDuPc = new VoixSortante(() => t);
    const audio = { currentTime: 0, paused: true };
    voixDuPc.suivre(audio, new Uint8Array(3));
    expect(voixDuPc.niveau()).toBe(0);
    voixDuPc.motDit();
    expect(voixDuPc.niveau()).toBeCloseTo(0.75);
    t += 600;
    expect(voixDuPc.niveau()).toBeLessThan(0.02);
  });

  it('suit l’heure de lecture du son', async () => {
    const son = Float32Array.from({ length: 3200 }, (_, i) => (i >= 1600 ? 0.5 * Math.sin(i / 3) : 0));
    vi.stubGlobal('OfflineAudioContext', class { decodeAudioData = async () => ({ sampleRate: 16_000, getChannelData: () => son }); });
    const une = new VoixSortante();
    const audio = { currentTime: 0, paused: false };
    une.suivre(audio, new Uint8Array(3));
    await new Promise((resolve) => setImmediate(resolve));
    expect(une.niveau()).toBe(0);
    audio.currentTime = 0.15;
    expect(une.niveau()).toBeGreaterThan(0.9);
    vi.unstubAllGlobals();
  });
});
