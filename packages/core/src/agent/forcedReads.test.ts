import { describe, expect, it } from 'vitest';
import { forcedReadsFor, isInboxCheck } from './forcedReads.js';

describe('un fichier à envoyer sur le téléphone est cherché avant le modèle (lot 5a)', () => {
  it.each([
    ['Mets la photo du garage sur mon iPhone', 'garage'],
    ['balance le pédéhef du devi sur mon tel', 'devi'],
    ['envoie-moi le contrat Dupont sur mon téléphone stp', 'contrat Dupont'],
  ])('« %s » → %s', (text, name) => {
    expect(forcedReadsFor(text)).toEqual([{ name: 'search_files', arguments: { query: name, maxDepth: 3, maxResults: 10 }, needs: 'telephone_envoyer' }]);
  });
  it.each(['envoie devis.pdf sur mon téléphone', 'envoie-le sur mon téléphone', 'envoie le dernier fichier téléchargé sur mon téléphone', 'envoie la photo sur mon iPhone', 'mets de la musique sur mon téléphone', 'envoie ce que tu viens de faire sur mon téléphone'])(
    '« %s » : aucun nom à chercher',
    (text) => {
      expect(forcedReadsFor(text)).toEqual([]);
    },
  );
});

describe('« … et lis-le » : le fichier trouvé est lu, pas ouvert à l’écran (lot 5a)', () => {
  it('avec le chemin que l’étape d’avant a trouvé, dans une équipe', () => {
    for (const text of ['lis « C:\\Exemple\\budget 2026.csv »', 'lis « C:\\Exemple\\budget 2026.csv » stp']) {
      expect(forcedReadsFor(text), text).toEqual([{ name: 'read_file', arguments: { path: 'C:\\Exemple\\budget 2026.csv' }, needs: 'fichier_ouvrir' }]);
    }
  });
  it.each(['lis « C:\\Exemple\\bail.pdf »', 'lis « budget »', 'lis « C:\\Exemple\\a.txt » et résume-le', 'ouvre « C:\\Exemple\\a.txt »'])('« %s » : au modèle', (text) => {
    expect(forcedReadsFor(text)).toEqual([]);
  });
});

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
