import { chimeSamples, type ReminderKind } from '@jarvis/core';

/**
 * La sonnerie d'un rappel, d'un minuteur ou d'un réveil dans la fenêtre du PC : quelques notes
 * calculées (`chimeSamples`, cœur), jouées par Web Audio. Aucun fichier de son. Le micro n'est pas
 * touché : c'est un autre contexte audio que celui de l'écoute.
 */
let context: AudioContext | null = null;
let playing: AudioBufferSourceNode | null = null;

/** Coupe la sonnerie en cours, s'il y en a une. */
export function stopReminderChime(): void {
  const source = playing;
  playing = null;
  try {
    source?.stop();
  } catch {
    // Déjà finie.
  }
}

/** Joue la sonnerie de ce type. La promesse se termine à la fin du son (ou tout de suite si le son est impossible). */
export function playReminderChime(kind: ReminderKind): Promise<void> {
  stopReminderChime();
  return new Promise((resolve) => {
    try {
      context ??= new AudioContext();
      void context.resume();
      const samples = chimeSamples(kind, context.sampleRate);
      const buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.getChannelData(0).set(samples);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => {
        if (playing === source) playing = null;
        resolve();
      };
      playing = source;
      source.start();
    } catch {
      resolve();
    }
  });
}
