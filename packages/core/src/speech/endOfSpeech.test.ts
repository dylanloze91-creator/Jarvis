import { describe, expect, it } from 'vitest';
import {
  EndOfSpeechDetector,
  PREPARE_AFTER_SILENCE_MS,
  RoomNoise,
  SILENCE_AFTER_COMMAND_MS,
  SILENCE_BEFORE_COMMAND_MS,
  extendTrailingSilence,
} from './endOfSpeech.js';
import { computeRms } from './wakeword.js';

const RATE = 16000;
const tone = (seconds: number, amplitude = 0.2) =>
  new Float32Array(Math.round(seconds * RATE)).map((_, index) => amplitude * Math.sin(index / 5));
const silence = (seconds: number) => new Float32Array(Math.round(seconds * RATE));

function msUntilEnd(detector: EndOfSpeechDetector, frameSeconds = 0.256): number {
  let ms = 0;
  for (let i = 0; i < 100; i += 1) {
    ms += frameSeconds * 1000;
    if (detector.pushPcm(silence(frameSeconds), RATE)) return ms;
  }
  return Number.POSITIVE_INFINITY;
}

describe('fin de commande', () => {
  it('commande commencée : coupe après 1,5 s de silence', () => {
    const detector = new EndOfSpeechDetector();
    expect(detector.pushPcm(tone(0.5), RATE)).toBe(false);
    expect(Math.abs(msUntilEnd(detector, 0.016) - (SILENCE_AFTER_COMMAND_MS))).toBeLessThanOrEqual(20);
  });

  it('commande pas encore commencée : attend 1,5 s', () => {
    const detector = new EndOfSpeechDetector();
    expect(Math.abs(msUntilEnd(detector, 0.016) - (SILENCE_BEFORE_COMMAND_MS))).toBeLessThanOrEqual(20);
  });

  it('la commande déjà dite avec le mot de réveil compte, son silence de fin aussi', () => {
    const detector = new EndOfSpeechDetector();
    detector.primeWithCommandAudio(new Float32Array([...tone(0.8), ...silence(0.4)]), RATE);
    expect(detector.commandStarted).toBe(true);
    expect(Math.abs(msUntilEnd(detector, 0.016) - (SILENCE_AFTER_COMMAND_MS - 400))).toBeLessThanOrEqual(20);
  });

  it('la fin du mot de réveil seule ne compte pas comme commande', () => {
    const detector = new EndOfSpeechDetector();
    detector.primeWithCommandAudio(tone(0.12), RATE);
    expect(detector.commandStarted).toBe(false);
  });

  it('la parole au milieu d’une trame de 256 ms est prise en compte finement', () => {
    const detector = new EndOfSpeechDetector();
    detector.pushPcm(tone(0.3), RATE);
    const frame = new Float32Array([...tone(0.1), ...silence(0.156)]);
    expect(detector.pushPcm(frame, RATE)).toBe(false);
    // 156 ms de silence déjà comptés dans la trame
    expect(Math.abs(msUntilEnd(detector, 0.016) - (SILENCE_AFTER_COMMAND_MS - 156))).toBeLessThanOrEqual(20);
  });
});

describe('silence de fin donné à Whisper', () => {
  const noise = (seconds: number) =>
    new Float32Array(Math.round(seconds * RATE)).map((_, index) => 0.002 * Math.sin(index * 1.3));

  it('prolonge 650 ms de silence capté jusqu’à 1 s, avec le même bruit de pièce', () => {
    const pcm = new Float32Array([...tone(1), ...noise(0.65)]);
    const extended = extendTrailingSilence(pcm, RATE);
    expect(extended.length / RATE).toBeCloseTo(2, 1);
    expect(extended.subarray(0, pcm.length)).toEqual(pcm);
    const added = extended.subarray(pcm.length);
    expect(Math.max(...added.map(Math.abs))).toBeGreaterThan(0.001);
    expect(Math.max(...added.map(Math.abs))).toBeLessThan(0.01);
  });

  it('ne touche ni un silence déjà assez long, ni un audio sans silence de fin, ni un audio muet', () => {
    const long = new Float32Array([...tone(1), ...noise(1.2)]);
    expect(extendTrailingSilence(long, RATE)).toBe(long);
    const speech = tone(1);
    expect(extendTrailingSilence(speech, RATE)).toBe(speech);
    const mute = silence(1);
    expect(extendTrailingSilence(mute, RATE)).toBe(mute);
  });
});

describe('voix ou bruit', () => {
  /** Des syllabes de 180 ms séparées de 60 ms. */
  const speech = (seconds: number, level = 0.15) =>
    silence(seconds).map((_, index) => (index % (0.24 * RATE) < 0.18 * RATE ? level * Math.sin(index / 5) : 0));
  const fan = (seconds: number, level = 0.04) => silence(seconds).map((_, index) => level * Math.sin(index * 1.7));
  /** Une touche claque 20 ms, cinq fois par seconde. */
  const keyboard = (seconds: number) => silence(seconds).map((_, index) => (index % (0.2 * RATE) < 0.02 * RATE ? 0.2 * Math.sin(index / 3) : 0));
  const mix = (a: Float32Array, b: Float32Array) => a.map((value, index) => value + (b[index] ?? 0));
  /** Secondes avant la fin de parole ; l'infini si elle n'arrive pas. */
  const endsAfter = (detector: EndOfSpeechDetector, sound: Float32Array): number => {
    for (let start = 0; start < sound.length; start += 256) {
      if (detector.pushPcm(sound.subarray(start, start + 256), RATE)) return (start + 256) / RATE;
    }
    return Number.POSITIVE_INFINITY;
  };
  const known = (sound: Float32Array): RoomNoise => {
    const room = new RoomNoise();
    for (let start = 0; start < sound.length; start += 1024) room.push(computeRms(sound.subarray(start, start + 1024)), 64);
    return room;
  };

  it('une pause de 1,2 s au milieu de la phrase ne la coupe pas', () => {
    const detector = new EndOfSpeechDetector();
    expect(endsAfter(detector, new Float32Array([...speech(2), ...silence(1.2), ...speech(1)]))).toBe(Number.POSITIVE_INFINITY);
    expect(endsAfter(detector, silence(3))).toBeCloseTo(1.5, 0);
  });

  it('un ventilateur, connu depuis la veille ou non, ne prolonge pas l’écoute', () => {
    const detector = new EndOfSpeechDetector(known(fan(3)));
    expect(endsAfter(detector, mix(fan(3), speech(3)))).toBe(Number.POSITIVE_INFINITY);
    expect(endsAfter(detector, fan(5))).toBeLessThan(1.7);
    const fresh = new EndOfSpeechDetector();
    fresh.pushPcm(mix(fan(3), speech(3)), RATE);
    expect(endsAfter(fresh, fan(8))).toBeLessThan(4);
  });

  it('une musique en fond, bien plus faible que la voix, non plus', () => {
    const music = (seconds: number) => silence(seconds).map((_, index) => 0.03 * (1 + 0.6 * Math.sin(index / 1500)) * Math.sin(index / 9));
    const detector = new EndOfSpeechDetector(known(music(3)));
    expect(endsAfter(detector, mix(music(4), speech(4, 0.2)))).toBe(Number.POSITIVE_INFINITY);
    expect(endsAfter(detector, music(6))).toBeLessThan(2);
  });

  it('des touches de clavier ne sont pas une voix', () => {
    const detector = new EndOfSpeechDetector();
    detector.pushPcm(speech(1), RATE);
    expect(endsAfter(detector, keyboard(5))).toBeLessThan(1.7);
    const alone = new EndOfSpeechDetector();
    alone.pushPcm(keyboard(5), RATE);
    expect(alone.commandStarted).toBe(false);
  });

  it('une voix basse dans une pièce calme est entendue comme avant, même en baissant', () => {
    const detector = new EndOfSpeechDetector(known(fan(3, 0.003)));
    expect(endsAfter(detector, new Float32Array([...speech(2, 0.03), ...speech(2, 0.02)]))).toBe(Number.POSITIVE_INFINITY);
    expect(detector.commandStarted).toBe(true);
  });

  it('un choc plus fort que la voix ne la fait pas prendre pour du bruit', () => {
    const detector = new EndOfSpeechDetector();
    detector.pushPcm(tone(0.12, 0.9), RATE);
    expect(endsAfter(detector, speech(6, 0.08))).toBe(Number.POSITIVE_INFINITY);
  });

  it('prête à transcrire d’avance après 650 ms de silence, plus dès que la voix reprend', () => {
    const detector = new EndOfSpeechDetector();
    detector.pushPcm(silence(0.8), RATE);
    expect(detector.readyToPrepare).toBe(false);
    detector.pushPcm(speech(1), RATE);
    detector.pushPcm(silence(PREPARE_AFTER_SILENCE_MS / 1000 + 0.02), RATE);
    expect(detector.readyToPrepare).toBe(true);
    detector.pushPcm(speech(0.3), RATE);
    expect(detector.readyToPrepare).toBe(false);
  });
});
