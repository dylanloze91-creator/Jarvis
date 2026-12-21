import { describe, expect, it } from 'vitest';
import { forcedReadsFor, isInboxCheck } from './forcedReads.js';

describe('lectures avant le modèle (banc du 21 décembre)', () => {
  it('la boîte de réception : seulement une question de lecture, sans précision', () => {
    for (const text of ['t’as regardé mes mails ?', "T'as regardé mes mails ?", 'j’ai des nouveaux mails ?', 'lis mes mails', 'Jarvis, regarde ma boîte mail']) {
      expect(isInboxCheck(text), text).toBe(true);
      expect(forcedReadsFor(text), text).toEqual([{ name: 'google_gmail_search', arguments: { maxResults: 5 } }]);
    }
    for (const text of [
      'envoie un mail à Paul',
      'regarde mon agenda de demain et envoie un mail à Julie avec mes rendez-vous',
      'cherche les mails de Paul',
      'mes mails sur le devis',
      'réponds à mes mails',
      'ouvre Chrome',
    ]) {
      expect(isInboxCheck(text), text).toBe(false);
    }
  });

  it('« qu’est-ce que tu sais sur moi » : personnalisation puis mémoire', () => {
    const reads = forcedReadsFor('qu’est-ce que tu sais sur moi ?');
    expect(reads.map((read) => read.name)).toEqual(['get_jarvis_personalization', 'search_jarvis_memory']);
    expect(forcedReadsFor('Tu sais quoi sur moi ?').map((read) => read.name)).toEqual([
      'get_jarvis_personalization',
      'search_jarvis_memory',
    ]);
  });

  it('une recherche dans la mémoire, jamais une écriture', () => {
    expect(forcedReadsFor('cherche dans ta mémoire le nom du robot')[0]?.name).toBe('search_jarvis_memory');
    expect(forcedReadsFor('souviens-toi que je prends mon café sans sucre')).toEqual([]);
    expect(forcedReadsFor('efface ta mémoire documentaire')).toEqual([]);
    expect(forcedReadsFor('quelle heure est-il ?')).toEqual([]);
    expect(forcedReadsFor('')).toEqual([]);
  });
});
