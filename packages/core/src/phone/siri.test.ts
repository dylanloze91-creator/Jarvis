import { describe, expect, it } from 'vitest';
import { parseSettings } from '../settings.js';
import {
  SIRI_CONFIRMATION_REFUSAL,
  SIRI_EMPTY_REPLY,
  SIRI_FAILED,
  SIRI_MAX_SPEECH_CHARS,
  SIRI_MISSION_PROPOSAL,
  SIRI_NOTHING_HEARD,
  SIRI_PATH,
  SIRI_TOO_LONG,
  phoneShortcutRequestSchema,
  siriAnswer,
  siriContinues,
  siriEndpoint,
  siriRequestText,
  siriSpeech,
} from './siri.js';

describe('raccourci de l’iPhone — la phrase dictée', () => {
  it('lit la clé « texte » (ou « text »), sans espaces en trop', () => {
    expect(siriRequestText({ texte: '  Quelle heure\n est-il ?  ' })).toEqual({ ok: true, text: 'Quelle heure est-il ?' });
    expect(siriRequestText({ text: 'Bonjour' })).toEqual({ ok: true, text: 'Bonjour' });
    // « texte » passe avant « text » : c'est le nom écrit dans le guide.
    expect(siriRequestText({ texte: 'un', text: 'deux' })).toEqual({ ok: true, text: 'un' });
  });

  it('rien d’utilisable : une phrase à dire, jamais une erreur brute', () => {
    for (const body of [{}, null, 'bonjour', [], { texte: '' }, { texte: '   ' }, { texte: 12 }, { phrase: 'bonjour' }]) {
      expect(siriRequestText(body)).toEqual({ ok: false, status: 400, dire: SIRI_NOTHING_HEARD });
    }
    expect(siriRequestText({ texte: 'a'.repeat(4000) }).ok).toBe(true);
    expect(siriRequestText({ texte: 'a'.repeat(4001) })).toEqual({ ok: false, status: 413, dire: SIRI_TOO_LONG });
  });

  it('la page ne peut demander que trois choses pour sa clé', () => {
    for (const action of ['create', 'remove', 'seen']) expect(phoneShortcutRequestSchema.safeParse({ action }).success).toBe(true);
    for (const body of [{}, { action: 'show' }, { action: 'create ' }, null]) expect(phoneShortcutRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('raccourci de l’iPhone — ce que Siri dit', () => {
  const outcome = (over: Partial<Parameters<typeof siriAnswer>[0]> = {}) => ({ reply: '', refused: false, missionProposal: false, error: null, ...over });

  it('la réponse, nettoyée pour l’oreille', () => {
    expect(siriAnswer(outcome({ reply: '**Il est 9 h 12.**' }))).toEqual({ dire: 'Il est 9 h 12.', continuer: 'non' });
    expect(siriSpeech('Voici :\n```js\nlet a = 1;\n```\nC’est tout.')).toBe('Voici :\nC’est tout.');
    expect(siriSpeech('Regarde [la page](https://exemple.fr/page).')).toBe('Regarde la page.');
    const long = siriSpeech(`${'Une phrase assez longue pour remplir. '.repeat(60)}`);
    expect(long.length).toBeLessThanOrEqual(SIRI_MAX_SPEECH_CHARS);
    expect(long.endsWith('.')).toBe(true);
  });

  it('une ou deux phrases, puis où lire le reste ; une réponse faite pour l’oral se dit en entier', () => {
    const reply = 'La première est la meilleure. Elle coûte 189 €. Elle est plus silencieuse. Sa garantie dure dix ans.';
    expect(siriAnswer(outcome({ reply }))).toEqual({ dire: 'La première est la meilleure. Elle coûte 189 €. Le détail est dans Jarvis.', continuer: 'non' });
    expect(siriAnswer(outcome({ reply, whole: true })).dire).toBe(reply);
    expect(siriAnswer(outcome({ reply: `${reply} Je l’ajoute à ta liste ?` })).continuer).toBe('oui');
  });

  it('une question de Jarvis : le raccourci peut réécouter', () => {
    expect(siriAnswer(outcome({ reply: 'Sur quelle liste ?' }))).toEqual({ dire: 'Sur quelle liste ?', continuer: 'oui' });
    expect(siriContinues('Tu veux dire 1000 watts ? ')).toBe(true);
    expect(siriContinues('C’est noté.')).toBe(false);
    expect(siriContinues('Tu voulais quoi ? Je n’ai pas compris.')).toBe(false);
  });

  it('carte refusée : la phrase d’accord, jamais le texte du modèle', () => {
    expect(siriAnswer(outcome({ reply: 'Tu as refusé, je n’ai rien fait.', refused: true }))).toEqual({
      dire: SIRI_CONFIRMATION_REFUSAL,
      continuer: 'non',
    });
  });

  it('mission proposée : jamais lancée, c’est dit', () => {
    expect(siriAnswer(outcome({ reply: 'Objectif : ranger les photos.', missionProposal: true }))).toEqual({
      dire: SIRI_MISSION_PROPOSAL,
      continuer: 'non',
    });
  });

  it('erreur ou rien : toujours une phrase', () => {
    expect(siriAnswer(outcome({ error: 'Ollama ne répond pas.' }))).toEqual({ dire: 'Ollama ne répond pas.', continuer: 'non' });
    expect(siriAnswer(outcome({ error: 'x'.repeat(400) }))).toEqual({ dire: SIRI_FAILED, continuer: 'non' });
    expect(siriAnswer(outcome())).toEqual({ dire: SIRI_EMPTY_REPLY, continuer: 'non' });
    // Une réponse déjà là passe avant l'erreur arrivée après.
    expect(siriAnswer(outcome({ reply: 'Voilà.', error: 'coupure' }))).toEqual({ dire: 'Voilà.', continuer: 'non' });
  });

  it('l’adresse à recopier dans le raccourci', () => {
    expect(SIRI_PATH).toBe('/api/siri');
    expect(siriEndpoint('https://pc-essai.tail1a2b.ts.net')).toBe('https://pc-essai.tail1a2b.ts.net/api/siri');
    expect(siriEndpoint('https://pc-essai.tail1a2b.ts.net/')).toBe('https://pc-essai.tail1a2b.ts.net/api/siri');
  });

  it('aucun réglage nouveau : les clés du raccourci vivent hors de settings.json', () => {
    const keys = JSON.stringify(parseSettings({}));
    expect(keys).not.toMatch(/siri|raccourci|shortcut/i);
  });
});
