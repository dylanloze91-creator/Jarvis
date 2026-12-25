/** Un numéro, une adresse ou un chemin que personne n'a donné (lot 5b bis). Numéros réservés à la fiction. */
import { describe, expect, it } from 'vitest';
import { asksForExactData, asksForExample, exactDataIn, SeenData, unseenIn, UnseenDataFilter } from './unseenData.js';

const kinds = (text: string, bareSites = false): string[] => exactDataIn(text, { bareSites }).map(({ kind, value }) => `${kind} ${value}`);

describe('ce qui ne se devine pas', () => {
  it.each([
    ['Son portable est le 06 39 98 12 34.', ['telephone 06 39 98 12 34']],
    ['Appelle le 0199001122 ou le +33 6 39 98 12 34', ['telephone 0199001122', 'telephone +33 6 39 98 12 34']],
    ['Le standard : 0 800 12 34 56', ['telephone 0 800 12 34 56']],
    ['Écris à lea.martin@exemple.org.', ['mail lea.martin@exemple.org']],
    ['L’IBAN est FR76 3000 6000 0112 3456 7890 189, chez la banque', ['iban FR76 3000 6000 0112 3456 7890 189']],
    ['Va sur https://boutique-velo.example/offres?page=2 !', ['web https://boutique-velo.example/offres?page=2']],
    ['C’est rangé dans `D:\\Travaux\\plan du garage.pdf`.', ['chemin D:\\Travaux\\plan du garage.pdf']],
  ])('« %s »', (text, expected) => {
    expect(kinds(text)).toEqual(expected);
  });

  it('une adresse sans « http » : seulement quand une adresse est demandée', () => {
    expect(kinds('Le site est mairie-exemple.fr')).toEqual([]);
    expect(kinds('Le site est mairie-exemple.fr', true)).toEqual(['web mairie-exemple.fr']);
  });

  it.each([
    'Il est 14:05, on est le 25/12/2026.',
    'La pièce fait 120 x 80 x 45 mm, soit 432 000 mm³.',
    'En cas d’urgence, fais le 112, le 15, le 17 ou le 18.',
    'Le numéro gratuit est le 3646.',
    'La version 5.0.84 pèse 1 234 567 octets.',
    'Le budget passe de 1 200 000 à 1 450 000 euros.',
    'Compte @exemple sur le réseau',
    'Un lecteur C: ou D: suffit.',
  ])('rien d’exact ici : « %s »', (text) => {
    expect(kinds(text)).toEqual([]);
  });
});

describe('déjà vu', () => {
  const seen = new SeenData([
    'Contacts Google :\nNoé Exemple : téléphone 06.39.98.12.34 (mobile) — mail Noe@exemple.org',
    'Écrit et vérifié : « cotes.txt » dans Documents.',
    '{"path":"C:\\\\Travaux\\\\Garage\\\\devis.pdf"}',
    'Source : https://www.velo.example/guide/',
  ]);
  it.each([
    'Son numéro : +33 6 39 98 12 34',
    'noe@exemple.org',
    'https://velo.example/guide',
    'C:\\Travaux\\Garage\\devis.pdf',
    'C:/Users/utilisateur/Documents/cotes.txt',
    'https://www.google.com',
    'http://192.168.1.20:7125',
    'C:\\Windows\\System32\\drivers',
  ])('%s', (text) => {
    expect(unseenIn(text, seen, true)).toBeNull();
  });
  it.each([
    ['06 39 98 12 35', 'telephone'],
    ['noe.exemple@exemple.org', 'mail'],
    ['https://velo.example/promo', 'web'],
    ['C:\\Travaux\\Garage\\facture.pdf', 'chemin'],
  ])('%s', (text, kind) => {
    expect(unseenIn(`Voilà : ${text}`, seen, true)?.kind).toBe(kind);
  });
});

describe('inventer est permis', () => {
  it.each(['donne-moi un exemple d’adresse mail', 'invente un numéro de téléphone pour mon roman', 'à quoi ressemble un IBAN ?', 'il me faut une fausse adresse de test'])('demandé : « %s »', (text) => {
    expect(asksForExample(text)).toBe(true);
  });
  it.each(['c’est quoi l’adresse mail du garage', 'donne-moi le numéro de Noé', 'où est rangé mon CV'])('jamais pour « %s »', (text) => {
    expect(asksForExample(text)).toBe(false);
  });
  const none = new SeenData([]);
  it.each([
    'Une adresse a cette forme, par exemple prenom.nom@exemple.org.',
    'Tape C:\\Users\\<ton nom>\\Documents dans la barre.',
    'Ouvre https://github.com/utilisateur/depot pour le voir.',
    'Je le range dans D:\\Archives\\2026 ?',
  ])('un modèle, une proposition : « %s »', (text) => {
    expect(unseenIn(text, none, false)).toBeNull();
  });
});

describe('la demande porte sur une de ces données', () => {
  it.each([
    ['le numéro de mon plombier', []],
    ['comment je peux joindre Noé ?', []],
    ['c’est où que j’ai rangé le contrat, quel dossier ?', []],
    ['et celle de Lina ?', ['l’adresse mail de Noé']],
  ])('« %s »', (text, before) => {
    expect(asksForExactData(text, before)).toBe(true);
  });
  it.each([
    ['et celle de Lina ?', ['la voiture de Noé est réparée ?']],
    ['mets du jazz', ['le numéro de Noé']],
    ['raconte-moi une histoire', []],
  ])('« %s » : non', (text, before) => {
    expect(asksForExactData(text, before)).toBe(false);
  });
});

describe('au fil de l’eau', () => {
  const filter = (text: string, cut: 'lettres' | 'mots' | 'bloc', options: { asked?: boolean; seen?: string[] } = {}): { out: string; found: string | null; steps: number } => {
    const reader = new UnseenDataFilter({ asked: options.asked ?? false, seen: () => new SeenData(options.seen ?? []) });
    const pieces = cut === 'lettres' ? [...text] : cut === 'mots' ? (text.match(/\s*\S+/gu) ?? []) : [text];
    let out = '';
    let steps = 0;
    for (const piece of pieces) {
      out += reader.push(piece);
      if (!out) steps += 1;
    }
    out += reader.push('', true);
    return { out, found: reader.found?.value ?? null, steps };
  };
  const EVERY = ['lettres', 'mots', 'bloc'] as const;

  it.each(EVERY)('%s : rien de l’adresse ne part, ce qui précède si', (cut) => {
    const { out, found } = filter('Je l’ai trouvé. Son adresse mail est lina@exemple.org. Autre chose ?', cut);
    expect(found).toBe('lina@exemple.org');
    expect('Je l’ai trouvé. Son adresse'.startsWith(out) && out.startsWith('Je l’ai trouvé.')).toBe(true);
  });
  it('lettre par lettre, un numéro et un chemin ne partent pas à moitié', () => {
    expect(filter('Tu peux faire le 06 39 98 12 34 ce soir.', 'lettres')).toMatchObject({ out: 'Tu peux faire le ', found: '06 39 98 12 34' });
    expect(filter('Regarde dans E:\\Films\\noel.mkv.', 'lettres')).toMatchObject({ out: 'Regarde dans ', found: 'E:\\Films\\noel.mkv' });
  });
  it.each(EVERY)('%s : une adresse vue passe, le texte entier aussi', (cut) => {
    const text = 'Son adresse est lina@exemple.org. Le fichier est dans C:\\Travaux\\plan.pdf, voilà.';
    expect(filter(text, cut, { seen: ['lina@exemple.org C:\\Travaux\\plan.pdf'] })).toMatchObject({ out: text, found: null });
  });
  it('une réponse ordinaire n’attend pas', () => {
    expect(filter('La Lune tourne autour de la Terre en vingt-sept jours.', 'mots').steps).toBe(0);
  });
  it('un bloc de code n’est pas une information', () => {
    const code = 'Voici :\n```js\nfetch("https://api.meteo.example/v1");\n```\nVoilà.';
    for (const cut of EVERY) expect(filter(code, cut)).toMatchObject({ out: code, found: null });
  });
});
