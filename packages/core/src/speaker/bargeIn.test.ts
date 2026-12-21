import { describe, expect, it } from 'vitest';
import { classifyBargeIn, removeSpokenEcho, similarWord } from './bargeIn.js';

const wake = { word: 'jarvis', variants: [] };
const spoken = [
  'La mémoire vive sert à garder les programmes ouverts.',
  'Elle se vide quand on éteint le PC, contrairement au disque.',
];

describe('couper la parole : écho retiré', () => {
  it('mots proches : une faute de transcription près, jamais pour les mots courts', () => {
    expect(similarWord('programmes', 'programme')).toBe(true);
    expect(similarWord('ordinateur', 'ordinateurs')).toBe(true);
    expect(similarWord('le', 'la')).toBe(false);
    expect(similarWord('disque', 'musique')).toBe(false);
  });

  it('l’écho avant « Jarvis » est retiré, la commande reste telle que Whisper l’a écrite', () => {
    expect(removeSpokenEcho('vide quand on éteint le PC Jarvis, quelle heure est-il ?', spoken, wake)).toBe(
      'Jarvis, quelle heure est-il ?',
    );
    expect(classifyBargeIn('quand on éteint le PC. Jarvis, quelle heure est-il ?', spoken, wake)).toEqual({
      kind: 'send',
      text: 'quelle heure est-il',
    });
  });

  it('écho avec fautes de Whisper et un mot manqué', () => {
    expect(removeSpokenEcho('garde les programme ouvert Jarvis ouvre Chrome', spoken, wake)).toBe('Jarvis ouvre Chrome');
  });

  it('sans mot de réveil reconnu : le début qui suit Jarvis mot à mot est retiré', () => {
    expect(removeSpokenEcho('contrairement au disque, mets de la musique', spoken, wake)).toBe('mets de la musique');
  });

  it('« Jarvis, stop » et « tais-toi » après l’écho : arrêt', () => {
    expect(classifyBargeIn('éteint le PC contrairement Jarvis stop', spoken, wake)).toEqual({ kind: 'stop' });
    expect(classifyBargeIn('au disque. Tais-toi.', spoken, wake)).toEqual({ kind: 'stop' });
    expect(classifyBargeIn('Stop !', spoken, wake)).toEqual({ kind: 'stop' });
  });

  it('rien que l’écho, ou « Jarvis » seul : rien à envoyer (Jarvis s’est tu)', () => {
    expect(classifyBargeIn('quand on éteint le PC', spoken, wake).kind).toBe('ignore');
    expect(classifyBargeIn('le PC. Jarvis.', spoken, wake).kind).toBe('ignore');
  });

  it('une vraie phrase qui ne ressemble pas à Jarvis n’est pas touchée', () => {
    expect(removeSpokenEcho('Jarvis, mets la musique plus fort', spoken, wake)).toBe('Jarvis, mets la musique plus fort');
    expect(removeSpokenEcho('ferme la fenêtre du salon', spoken, wake)).toBe('ferme la fenêtre du salon');
    expect(removeSpokenEcho('le programme de demain', spoken, wake)).toBe('le programme de demain');
    expect(removeSpokenEcho('ouvre Chrome', [], wake)).toBe('ouvre Chrome');
  });
});
