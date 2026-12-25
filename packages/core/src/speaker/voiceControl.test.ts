import { describe, expect, it } from 'vitest';
import { encodeWav } from '../speech/wav.js';
import { wavPcmBytes } from './speaker.js';
import {
  chooseSpeaker,
  isReminderSpeakerOrder,
  isSpeakerVolumeOrder,
  looksLikeSpeakerVoice,
  mentionsSpeakers,
  readAnnouncement,
  scaleSpeakerPcm,
  scaleSpeakerWav,
  speakerGain,
  speakerVolume,
} from './voiceControl.js';

/** Outils manquants, lot 3b : la voix des enceintes, par règles (phrases inventées). */
describe('le volume, sur le son envoyé', () => {
  const samples = Float32Array.from({ length: 400 }, (_, at) => (at % 2 ? 1 : -1));

  it('100 % : les mêmes octets ; en dessous, plus faible ; jamais au-dessus de la pleine échelle', () => {
    const wav = encodeWav(samples, 16_000);
    expect(scaleSpeakerWav(wav, 100)).toBe(wav);
    expect(scaleSpeakerWav(wav, undefined)).toBe(wav);
    const peak = (sound: Uint8Array): number => {
      const pcm = wavPcmBytes(sound);
      const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
      return Math.max(...Array.from({ length: pcm.byteLength / 2 }, (_, at) => Math.abs(view.getInt16(at * 2, true))));
    };
    const [full, half, low, none] = [100, 50, 10, 0].map((volume) => peak(scaleSpeakerWav(wav, volume)));
    expect(full).toBeGreaterThan(32_700);
    expect(half! / full!).toBeCloseTo(speakerGain(50), 2);
    expect(low).toBeLessThan(half!);
    expect(none).toBe(0);
    // L'original n'est pas touché, l'entête reste le même.
    expect(peak(wav)).toBe(full);
    expect(scaleSpeakerWav(wav, 30).subarray(0, 44)).toEqual(wav.subarray(0, 44));
    expect(speakerGain(400)).toBe(1);
  });

  it('un nombre d’octets impair ne déborde pas', () => {
    expect(scaleSpeakerPcm(new Uint8Array([0, 64, 7]), 50)).toHaveLength(3);
  });

  it('un volume illisible vaut 100', () => {
    expect([undefined, null, 'x', Number.NaN, 250, -4, 33.4].map(speakerVolume)).toEqual([100, 100, 100, 100, 100, 0, 33]);
  });
});

describe('« baisse l’enceinte de la chambre »', () => {
  it.each([
    'Baisse l’enceinte de la chambre',
    'baise lenceinte de la chambre',
    'Monte le volume de l’enceinte du salon',
    'mets l’enceinte de la cuisine à 30',
    'Mets le son de l’enceinte à cinquante',
    'coupe le son des enceintes',
    'Tu peux baisser un peu le son de l’enceinte ?',
    'Le volume de l’enceinte du salon est à combien ?',
    'mets l’ensinte de la chambre moins fort',
  ])('oui : « %s »', (text) => {
    expect(isSpeakerVolumeOrder(text)).toBe(true);
    expect(looksLikeSpeakerVoice(text)).toBe(true);
  });

  it.each([
    'Baisse le volume de la musique sur l’enceinte',
    'mets du jazz sur l’enceinte du salon',
    'Monte le son de la Devialet',
    'Monte le volume',
    'Coupe le son du PC',
    'Comment régler le volume de l’enceinte ?',
    'Quelle enceinte acheter pour le salon ?',
    'Affiche Terminé sur l’enceinte de la chambre',
    'Mets l’enceinte du salon dans ma liste de courses',
  ])('non : « %s »', (text) => {
    expect(isSpeakerVolumeOrder(text)).toBe(false);
  });

  it('dit à une enceinte : la sienne', () => {
    for (const text of ['Parle moins fort', 'baisse ta voix', 'un peu plus fort', 'Tu parles trop fort']) {
      expect(isSpeakerVolumeOrder(text, true), text).toBe(true);
      expect(isSpeakerVolumeOrder(text), text).toBe(false);
    }
    expect(isSpeakerVolumeOrder('Mets la musique plus fort', true)).toBe(false);
  });
});

describe('« annonce sur toutes les enceintes que… »', () => {
  it.each([
    ['Annonce sur toutes les enceintes que le repas est prêt', { message: 'Le repas est prêt', exact: true }],
    ['annonce sur toute les ensintes que je par dans cinq minutes', { message: 'Je par dans cinq minutes', exact: true }],
    ['Annonce que le film commence', { message: 'Le film commence', exact: true }],
    ['Jarvis, fais une annonce : à table !', { message: 'À table !', exact: true }],
    ['Dis sur l’enceinte de la chambre que c’est l’heure de se lever', { message: 'C’est l’heure de se lever', room: 'chambre', exact: true }],
    ['annonce sur l’enceinte du salon que le gâteau est cuit', { message: 'Le gâteau est cuit', room: 'salon', exact: true }],
    ['Annonce sur l’enceinte que je sors', { message: 'Je sors', one: true, exact: true }],
    ['Préviens tout le monde que le taxi est là', { message: 'Le taxi est là', exact: true }],
    ['Annonce que le repas est prêt sur toutes les enceintes', { message: 'Le repas est prêt', exact: true }],
    ['Dis « à table » sur les enceintes', { message: 'À table', exact: false }],
    ['Annonce sur l’enceinte que je sors (précision : Chambre)', { message: 'Je sors', one: true, exact: true }],
  ])('« %s »', (text, expected) => {
    expect(readAnnouncement(text)).toEqual(expected);
  });

  it.each([
    'Annonce-moi les titres du jour',
    'Dis-moi quelle heure il est',
    'Dis que tu m’aimes',
    'Préviens-moi quand c’est fini',
    'Cherche une annonce de vélo',
    'Écris une annonce pour vendre mon vélo',
    'Dis bonjour',
    'Est-ce que tu as annoncé le repas ?',
    'Mets du jazz partout',
  ])('non : « %s »', (text) => {
    expect(readAnnouncement(text)).toBeNull();
    expect(looksLikeSpeakerVoice(text)).toBe(false);
  });
});

describe('quelle enceinte sonne pour les rappels', () => {
  it.each([
    'Fais sonner les rappels seulement sur l’enceinte de la chambre',
    'Les rappels, uniquement sur l’enceinte du salon',
    'Choisis l’enceinte de la chambre pour parler',
    'fé soné les rapels que sur lenceinte de la chambre, les rappels',
    'Quelle enceinte sonne pour les rappels ?',
    'Fais sonner les réveils sur toutes les enceintes',
  ])('oui : « %s »', (text) => {
    expect(isReminderSpeakerOrder(text)).toBe(true);
  });

  it.each(['Rappelle-moi de baisser l’enceinte', 'Lis mes rappels', 'Choisis une musique pour l’enceinte', 'Ajoute une enceinte à ma liste'])('non : « %s »', (text) => {
    expect(isReminderSpeakerOrder(text)).toBe(false);
  });
});

describe('l’enceinte visée', () => {
  const SPEAKERS = [{ name: 'Chambre' }, { name: 'Salon' }];
  const choose = (request: string, given?: string, from?: string) => chooseSpeaker(SPEAKERS, { request, ...(given ? { given } : {}), ...(from ? { from } : {}) });

  it('le nom de la phrase d’abord, même si le modèle en donne un autre', () => {
    expect(choose('Baisse l’enceinte de la chambre', 'Salon')).toEqual({ kind: 'one', speakers: [{ name: 'Chambre' }] });
    expect(choose('Baisse toutes les enceintes', 'Salon')).toMatchObject({ kind: 'all' });
    expect(choose('Baisse la voix', 'salon')).toMatchObject({ kind: 'one', speakers: [{ name: 'Salon' }] });
  });

  it('une pièce sans enceinte n’en devient jamais une autre', () => {
    expect(choose('Baisse l’enceinte de la cuisine')).toEqual({ kind: 'unknown', name: 'cuisine' });
    expect(chooseSpeaker([{ name: 'Chambre' }], { request: 'Baisse l’enceinte de la cuisine' })).toEqual({ kind: 'unknown', name: 'cuisine' });
  });

  it('sans nom : celle qui parle, la seule reliée, sinon une question', () => {
    expect(choose('Parle moins fort', undefined, 'Salon')).toMatchObject({ kind: 'one', speakers: [{ name: 'Salon' }] });
    expect(chooseSpeaker([{ name: 'Chambre' }], { request: 'Baisse l’enceinte' })).toMatchObject({ kind: 'one' });
    expect(choose('Baisse l’enceinte')).toEqual({ kind: 'which' });
  });

  it('les outils ne sont montrés que si la phrase en parle', () => {
    for (const text of ['Baisse lenceinte', 'annonce le repas', 'parle moins fort']) expect(mentionsSpeakers(text), text).toBe(true);
    for (const text of ['Ouvre Chrome', 'Monte le son du PC', 'Éteins le PC', 'Copie ça']) expect(mentionsSpeakers(text), text).toBe(false);
  });
});
