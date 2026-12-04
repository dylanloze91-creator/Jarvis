import { describe, expect, it } from 'vitest';
import { callClaude, emptyRenfortLedger, addRenfortSpend, type ClaudeCaller, type RenfortLedger } from '../developer/renfort/renfort.js';
import { parseSettings } from '../settings.js';
import { sansReponsesDeClaude } from '../savoir/tour.js';
import { RAPPEL_SECURITE, type LectureVision } from './regarder.js';
import {
  capsYeux,
  empechementRenfortYeux,
  finirReponseClaudeYeux,
  mentionClaudeYeux,
  modeleYeux,
  questionDeSecurite,
  raisonRenfortYeux,
  regarderAvecClaude,
  yeuxNeVoientPas,
  YEUX_CAP_DEFAUT_EUR,
  YEUX_MAX_SORTIE,
  YEUX_PHOTO_MAX_OCTETS,
  YEUX_RENFORT_ID,
} from './renfortYeux.js';

/**
 * Claude en renfort pour les yeux : quand il est appelé (règles, jamais le modèle local), ce qui
 * l'empêche (enceinte, clé, photo trop lourde, plafond), l'appel compté et ce qui est dit.
 * Questions et réponses inventées pour l'essai.
 */
const vision = (reponse: string, plus: Partial<LectureVision> = {}): LectureVision => ({ description: 'Une carte.', texteLu: [], reponse, doutes: [], brute: false, ...plus });
const photo = { octets: new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]), type: 'image/jpeg' as const, prisA: 0, taille: 7, camera: 'Photo jointe' };
const NOW = Date.UTC(2026, 11, 4, 12);

function depense(eur: number): RenfortLedger {
  return addRenfortSpend(emptyRenfortLedger(), YEUX_RENFORT_ID, 'Yeux', { quand: NOW, modele: 'claude-sonnet-5-5', etape: 'photo', inputTokens: 1, outputTokens: 1, usd: eur, eur });
}

describe('quand appeler Claude', () => {
  it('une question de sécurité part toujours, sans attendre le modèle local', () => {
    for (const q of [
      'Tu vois la soudure entre les fils ? Elle est isolée ?',
      'Je peux le mettre sous tension ?',
      'mon câblage est bon ?',
      'il y a un fil dénudé ?',
      'ça risque un court-circuit ?',
      'je peux l’allumer comme ça ?',
      'les fils sont à nu ?',
    ]) {
      expect(questionDeSecurite(q), q).toBe(true);
      expect(raisonRenfortYeux({ question: q })).toBe('securite');
    }
  });

  it('une question ordinaire ne part pas tant que le modèle local répond', () => {
    for (const q of ["c'est quoi cette carte ?", 'le plateau est vide ?', 'quelle est la marque de cette imprimante ?', 'qu’est-ce que tu vois ?']) {
      expect(questionDeSecurite(q), q).toBe(false);
      expect(raisonRenfortYeux({ question: q })).toBeNull();
      expect(raisonRenfortYeux({ question: q, vision: vision('Une carte ESP32-S3.') })).toBeNull();
    }
  });

  it('le modèle local dit qu’il ne voit pas : Claude regarde', () => {
    for (const r of [
      'Le nombre de fils n’est pas visible sur la photo.',
      'Je ne peux pas distinguer les broches.',
      'La photo est trop sombre pour répondre.',
      'Il est difficile de dire de quel module il s’agit.',
      'Le texte est illisible.',
    ]) {
      expect(yeuxNeVoientPas(vision(r)), r).toBe(true);
      expect(raisonRenfortYeux({ question: 'combien de fils ?', vision: vision(r) })).toBe('pas-vu');
    }
    expect(yeuxNeVoientPas(vision('', { description: '' }))).toBe(true);
    expect(yeuxNeVoientPas(vision('x', { brute: true }))).toBe(true);
    expect(yeuxNeVoientPas(vision('Cinq fils.', { coupee: true }))).toBe(true);
    // Un doute seul ne suffit pas : il y en a presque toujours un.
    expect(yeuxNeVoientPas(vision('Cinq fils.', { doutes: ['photo un peu floue'] }))).toBe(false);
  });

  it('« demande à Claude » part', () => {
    expect(raisonRenfortYeux({ question: 'demande à Claude ce que c’est' })).toBe('demande');
  });
});

describe('ce qui empêche l’appel', () => {
  const base = { enceinte: false, cle: true, photo, ledger: emptyRenfortLedger(), caps: capsYeux(), now: NOW };

  it('rien : appel permis ; plafond de 2 € par défaut', () => {
    expect(YEUX_CAP_DEFAUT_EUR).toBe(2);
    expect(capsYeux().parMois).toBe(2);
    expect(capsYeux({ capPerMonthEur: 0.5 }).parMois).toBe(0.5);
    expect(empechementRenfortYeux(base)).toBeNull();
  });

  it('enceinte, clé absente, photo trop lourde, plafond atteint', () => {
    expect(empechementRenfortYeux({ ...base, enceinte: true })).toMatch(/enceinte/);
    expect(empechementRenfortYeux({ ...base, cle: false })).toMatch(/clé/);
    expect(empechementRenfortYeux({ ...base, photo: { ...photo, taille: YEUX_PHOTO_MAX_OCTETS + 1 } })).toMatch(/trop lourde/);
    expect(empechementRenfortYeux({ ...base, ledger: depense(1.99) })).toMatch(/plafond du mois est atteint/);
    expect(empechementRenfortYeux({ ...base, caps: capsYeux({ capPerMonthEur: 0 }) })).toMatch(/plafond/);
    // La dépense d'un autre mois ne compte pas.
    expect(empechementRenfortYeux({ ...base, ledger: depense(1.99), now: Date.UTC(2027, 0, 15) })).toBeNull();
  });
});

describe('l’appel compté', () => {
  const fauxClaude = (texte: string, vus: unknown[] = [], stopReason = 'end_turn'): ClaudeCaller => async (input) => {
    vus.push(input);
    return { text: texte, usage: { inputTokens: 2500, outputTokens: 400 }, stopReason, model: input.model };
  };
  const appel = (caller: ClaudeCaller, ledger = emptyRenfortLedger()) =>
    regarderAvecClaude({ photo, systeme: 'consigne', demande: 'Question : la soudure est isolée ?', etape: 'photo regardée', ledger, caps: capsYeux(), caller, now: () => NOW });

  it('la photo part en base64, Sonnet, sortie bornée ; le coût réel est ajouté au registre', async () => {
    const vus: { model: string; maxTokens: number; images?: { mediaType: string; data: string }[] }[] = [];
    const r = await appel(fauxClaude('La soudure est à nu.', vus));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(vus[0]!.model).toBe(modeleYeux().id);
    expect(modeleYeux().famille).toBe('sonnet');
    expect(vus[0]!.maxTokens).toBe(YEUX_MAX_SORTIE);
    expect(vus[0]!.images).toEqual([{ mediaType: 'image/jpeg', data: Buffer.from(photo.octets).toString('base64') }]);
    // 2 500 jetons lus à 2 $ et 400 écrits à 10 $ le million : 0,9 centime.
    expect(r.appel.eur).toBeCloseTo(0.009, 6);
    expect(r.ledger.applis[YEUX_RENFORT_ID]!.appels).toHaveLength(1);
    expect(mentionClaudeYeux({ modele: r.modele.nom, appel: r.appel, ledger: r.ledger, caps: capsYeux(), now: NOW })).toMatch(
      /Vu par Claude Sonnet 5\.5 : la photo a été envoyée à Anthropic\. Coût : 1 centime \(ce mois-ci : 1 centime sur 2,00 €\)/,
    );
  });

  it('plafond dépassé juste avant l’appel : rien ne part', async () => {
    const vus: unknown[] = [];
    const r = await appel(fauxClaude('x', vus), depense(1.99));
    expect(r.ok).toBe(false);
    expect(vus).toEqual([]);
    if (!r.ok) expect(r.raison).toMatch(/plafond/);
  });

  it('erreur avant toute réponse : rien n’est compté ; refus ou réponse vide : compté, pas servi', async () => {
    const vide = emptyRenfortLedger();
    const panne = await appel(async () => {
      throw new Error('Claude n’a pas répondu : la clé est refusée.');
    }, vide);
    expect(panne).toMatchObject({ ok: false, raison: 'il n’a pas répondu : la clé est refusée' });
    expect(panne.ledger).toBe(vide);
    const refus = await appel(fauxClaude('', [], 'refusal'), vide);
    expect(refus.ok).toBe(false);
    expect(refus.ledger.applis[YEUX_RENFORT_ID]!.appels).toHaveLength(1);
    const muet = await appel(fauxClaude('   '), vide);
    expect(muet).toMatchObject({ ok: false, raison: 'il n’a rien répondu' });
  });
});

describe('ce qui est dit', () => {
  it('conseil d’agir retiré, rappel de sécurité ajouté, mention à la fin', () => {
    const texte = finirReponseClaudeYeux({
      texte: 'La soudure est à nu. Tu peux mettre sous tension sans crainte.',
      question: 'la soudure est isolée ?',
      mention: '_Vu par Claude._',
    });
    expect(texte).toContain('La soudure est à nu.');
    expect(texte).not.toContain('sans crainte');
    expect(texte).toContain(RAPPEL_SECURITE);
    expect(texte.endsWith('_Vu par Claude._')).toBe(true);
  });
});

describe('autour', () => {
  it('le corps envoyé à Anthropic : image puis texte ; sans image, le corps d’avant', async () => {
    const corps: Record<string, unknown>[] = [];
    const faux = (async (_url: unknown, init?: { body?: unknown }) => {
      corps.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({ model: 'claude-sonnet-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200 });
    }) as typeof fetch;
    const caller = callClaude(faux, 'cle-inventee');
    await caller({ model: 'claude-sonnet-5-5', system: 's', prompt: 'p', maxTokens: 10, images: [{ mediaType: 'image/png', data: 'QUJD' }] });
    await caller({ model: 'claude-sonnet-5-5', system: 's', prompt: 'p', maxTokens: 10 });
    expect(corps[0]!.messages).toEqual([
      { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } }, { type: 'text', text: 'p' }] },
    ]);
    expect(corps[1]).toEqual({ model: 'claude-sonnet-5-5', max_tokens: 10, system: 's', messages: [{ role: 'user', content: 'p' }] });
    expect(JSON.stringify(corps)).not.toMatch(/temperature|thinking/);
  });

  it('réglages : rien par défaut ; le bloc se lit', () => {
    expect(parseSettings({}).yeux).toBeUndefined();
    expect(parseSettings({ yeux: { enabled: true, claude: { enabled: true, capPerMonthEur: 3 } } }).yeux?.claude).toEqual({ enabled: true, capPerMonthEur: 3 });
  });

  it('un tour regardé par Claude ne part jamais à l’apprentissage', () => {
    const messages = [
      { role: 'user', content: 'bonjour' },
      { role: 'assistant', content: 'Bonjour.' },
      { role: 'user', content: 'la soudure est isolée ?', yeux: { parClaude: true } },
      { role: 'assistant', content: 'Non, elle est à nu.' },
      { role: 'user', content: 'le plateau est vide ?', yeux: {} },
      { role: 'assistant', content: 'Oui.' },
    ];
    expect(sansReponsesDeClaude(messages).map((m) => m.content)).toEqual(['bonjour', 'Bonjour.', 'le plateau est vide ?', 'Oui.']);
  });
});
