/**
 * Essais du carnet de réponses et des documents.
 * **Entrées, questions et documents inventés pour les essais** : rien ne vient de l'utilisateur.
 */
import { describe, expect, it } from 'vitest';
import {
  ajouterAuCarnet,
  CARNET_SAVOIR_MAX,
  carnetVide,
  consulterCarnet,
  corrigerEntree,
  exporterCarnet,
  lireCarnetSavoir,
  marquerRetour,
  normaliserQuestion,
  supprimerEntree,
  type CarnetSavoir,
  type EntreeCarnet,
} from './carnet.js';
import { decouperDocument, documentsPour, extensionAcceptee, extraitsDuDocument, indexVide, lireIndexDocuments } from './documents.js';
import { analyserQuestion } from './questions.js';

const QUESTION = 'Quel fusible pour la clim de ma voiture ?';
const CLIO = { id: 'clio', nom: 'Clio IV' };
const MAINTENANT = new Date('2026-11-29T10:00:00Z');

function entree(extra: Partial<EntreeCarnet> = {}): EntreeCarnet {
  return {
    id: 'e1',
    question: normaliserQuestion(QUESTION),
    titre: QUESTION,
    reponse: 'C’est le fusible F23, de 15 A.',
    sources: [{ url: 'https://specialise-un.test/fusibles', titre: 'Page inventée', niveau: 'specialise' }],
    niveau: 'specialise',
    confiance: 'probable',
    element: CLIO,
    date: '2026-11-12T09:00:00Z',
    retour: null,
    date_compte: false,
    ...extra,
  };
}

function carnet(...entrees: EntreeCarnet[]): CarnetSavoir {
  return { version: 1, entrees };
}

describe('normaliserQuestion', () => {
  it('garde les mots utiles, sans accents, triés', () => {
    expect(normaliserQuestion(QUESTION)).toBe('climatisation fusible voiture');
    expect(normaliserQuestion('  quel FUSIBLE pour la climatisation de ma voiture')).toBe('climatisation fusible voiture');
    expect(normaliserQuestion('Le fusible de la clim de la voiture, c’est lequel ?')).toBe('climatisation fusible lequel voiture');
  });

  it('deux questions différentes ne se confondent pas', () => {
    expect(normaliserQuestion('Quel relais pour la clim de ma voiture ?')).not.toBe(normaliserQuestion(QUESTION));
    expect(normaliserQuestion('Pourquoi la clim de ma voiture ne marche plus ?')).not.toBe(normaliserQuestion(QUESTION));
  });
});

describe('consulterCarnet', () => {
  it('une entrée « ça a marché » est donnée sans recherche, avec sa date', () => {
    const r = consulterCarnet(carnet(entree({ retour: 'marche' })), QUESTION, CLIO, MAINTENANT, { timeZone: 'UTC' });
    expect(r.kind).toBe('reponse');
    if (r.kind === 'reponse') expect(r.texte).toBe('D’après ton carnet, vérifié le 12 novembre 2026 : C’est le fusible F23, de 15 A.');
  });

  it('une entrée confirmée ne vieillit pas', () => {
    const vieille = entree({ retour: 'marche', date: '2024-01-01T00:00:00Z' });
    expect(consulterCarnet(carnet(vieille), QUESTION, CLIO, MAINTENANT).kind).toBe('reponse');
  });

  it('une entrée sans retour, de moins de 6 mois, est donnée en disant d’où elle vient et sa confiance', () => {
    const r = consulterCarnet(carnet(entree()), QUESTION, CLIO, MAINTENANT, { timeZone: 'UTC' });
    expect(r.kind).toBe('reponse');
    if (r.kind === 'reponse') {
      expect(r.texte).toContain('D’après ton carnet');
      expect(r.texte).toContain('probable');
      expect(r.texte).toContain('pas encore confirmée');
    }
  });

  it('une entrée sans retour de plus de 6 mois : nouvelle recherche', () => {
    expect(consulterCarnet(carnet(entree({ date: '2026-03-01T00:00:00Z' })), QUESTION, CLIO, MAINTENANT)).toMatchObject({ kind: 'rechercher', raison: 'ancien' });
  });

  it('un prix ancien : nouvelle recherche, même confirmé', () => {
    const prix = entree({ date_compte: true, retour: 'marche', date: '2026-11-01T00:00:00Z' });
    expect(consulterCarnet(carnet(prix), QUESTION, CLIO, MAINTENANT)).toMatchObject({ kind: 'rechercher', raison: 'prix' });
    // Un prix de la semaine est encore bon.
    expect(consulterCarnet(carnet(entree({ date_compte: true, date: '2026-11-27T00:00:00Z' })), QUESTION, CLIO, MAINTENANT).kind).toBe('reponse');
    // La question d'aujourd'hui est un prix, l'entrée ne le disait pas : la date compte quand même.
    expect(consulterCarnet(carnet(entree({ date: '2026-11-01T00:00:00Z' })), QUESTION, CLIO, MAINTENANT, { dateCompte: true }).kind).toBe('rechercher');
  });

  it('une entrée « c’était faux » n’est plus jamais donnée', () => {
    expect(consulterCarnet(carnet(entree({ retour: 'faux' })), QUESTION, CLIO, MAINTENANT)).toMatchObject({ kind: 'rechercher', raison: 'faux' });
  });

  it('une réponse est liée à son élément : une autre voiture ne la reçoit pas', () => {
    expect(consulterCarnet(carnet(entree({ retour: 'marche' })), QUESTION, { id: 'golf' }, MAINTENANT).kind).toBe('rechercher');
    expect(consulterCarnet(carnet(entree({ retour: 'marche' })), QUESTION, null, MAINTENANT).kind).toBe('rechercher');
  });

  it('une entrée confirmée passe devant une plus récente sans retour', () => {
    const c = carnet(entree({ id: 'a', retour: 'marche', reponse: 'Confirmée.' }), entree({ id: 'b', date: '2026-11-20T00:00:00Z', reponse: 'Plus récente.' }));
    const r = consulterCarnet(c, QUESTION, CLIO, MAINTENANT);
    expect(r.kind === 'reponse' && r.entree.id).toBe('a');
  });

  it('rien au carnet : nouvelle recherche', () => {
    expect(consulterCarnet(carnetVide(), QUESTION, CLIO, MAINTENANT)).toEqual({ kind: 'rechercher', raison: 'absent' });
  });
});

describe('retouches du carnet', () => {
  it('ajouter remplace l’ancienne réponse de la même question, mais garde une entrée « faux »', () => {
    const fausse = entree({ id: 'vieux', retour: 'faux' });
    const c = ajouterAuCarnet(ajouterAuCarnet(carnet(fausse), entree({ id: 'n1' })), entree({ id: 'n2', reponse: 'Nouvelle.' }));
    expect(c.entrees.map((e) => e.id).sort()).toEqual(['n2', 'vieux']);
  });

  it('« ça a marché », « c’était faux », corriger, supprimer', () => {
    let c = carnet(entree());
    c = marquerRetour(c, 'e1', 'marche');
    expect(c.entrees[0]!.retour).toBe('marche');
    c = marquerRetour(c, 'e1', 'faux');
    expect(consulterCarnet(c, QUESTION, CLIO, MAINTENANT).kind).toBe('rechercher');
    // La correction de l'utilisateur devient la réponse confirmée.
    c = corrigerEntree(c, 'e1', '  C’est le F12, de 20 A.  ', MAINTENANT);
    expect(c.entrees[0]).toMatchObject({ reponse: 'C’est le F12, de 20 A.', retour: 'marche', corrigee: true, date: MAINTENANT.toISOString() });
    expect(corrigerEntree(c, 'e1', '   ', MAINTENANT)).toBe(c);
    expect(supprimerEntree(c, 'e1').entrees).toEqual([]);
  });

  it('garde 2 000 réponses au plus, les confirmées en dernier à partir', () => {
    let c = carnet(entree({ id: 'confirmee', question: 'a', retour: 'marche', date: '2020-01-01T00:00:00Z' }));
    for (let i = 0; i < CARNET_SAVOIR_MAX + 5; i += 1) c = ajouterAuCarnet(c, entree({ id: `e${i}`, question: `question ${i}`, date: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() }));
    expect(c.entrees).toHaveLength(CARNET_SAVOIR_MAX);
    expect(c.entrees.some((e) => e.id === 'confirmee')).toBe(true);
    expect(c.entrees.some((e) => e.id === 'e0')).toBe(false);
  });

  it('se relit depuis le fichier, ignore une entrée abîmée, refuse ce qui n’est pas un carnet', () => {
    const texte = JSON.stringify({ version: 1, entrees: [entree({ ia: true }), { id: 'x' }, 'n’importe quoi'] });
    const lu = lireCarnetSavoir(texte);
    expect(lu.entrees).toHaveLength(1);
    expect(lu.entrees[0]).toMatchObject({ id: 'e1', ia: true, niveau: 'specialise' });
    expect(() => lireCarnetSavoir('{}')).toThrow();
    expect(() => lireCarnetSavoir('pas du json')).toThrow();
  });

  it('s’exporte en texte lisible', () => {
    const texte = exporterCarnet(carnet(entree({ retour: 'marche', ia: true })), 'UTC');
    expect(texte).toContain(`## ${QUESTION}`);
    expect(texte).toContain('ça a marché');
    expect(texte).toContain('Clio IV');
    expect(texte).toContain('écrite par Claude');
  });
});

describe('documents', () => {
  const MANUEL = ['Manuel inventé de l’Exemple Auto', ...Array.from({ length: 60 }, (_, i) => `Chapitre ${i} : entretien courant, pneus, niveaux et éclairage du véhicule.`), 'Fusible de la climatisation : F23, 15 A.', 'Fin du manuel.'].join('\n');

  it('découpe un texte sans couper une ligne', () => {
    const morceaux = decouperDocument(MANUEL, 400);
    expect(morceaux.length).toBeGreaterThan(5);
    expect(morceaux.every((m) => m.length <= 400)).toBe(true);
    expect(morceaux.join('\n')).toContain('Fusible de la climatisation : F23, 15 A.');
  });

  it('retrouve les morceaux qui parlent de la question, sans modèle', () => {
    const extraits = extraitsDuDocument(MANUEL, analyserQuestion(QUESTION), 2, 400);
    expect(extraits).toContain('F23, 15 A');
    expect(extraits.length).toBeLessThanOrEqual(801);
    expect(extraitsDuDocument(MANUEL, analyserQuestion('Quel couple pour un servomoteur ?'))).toBe('');
  });

  it('les documents d’un élément d’abord, puis ceux rattachés à rien', () => {
    const index = lireIndexDocuments(
      JSON.stringify({
        version: 1,
        documents: [
          { id: 'general', nom: 'Général.pdf', elementId: null, ajoute: '2026-11-29T00:00:00Z', caracteres: 10 },
          { id: 'manuel-clio', nom: 'Manuel.pdf', elementId: 'clio', ajoute: '2026-11-29T00:00:00Z', caracteres: 10 },
          { id: 'manuel-golf', nom: 'Autre.pdf', elementId: 'golf', ajoute: '2026-11-29T00:00:00Z', caracteres: 10 },
          { id: '../evasion', nom: 'x' },
        ],
      }),
    );
    expect(index.documents).toHaveLength(3);
    expect(documentsPour(index, 'clio').map((d) => d.id)).toEqual(['manuel-clio', 'general']);
    expect(documentsPour(index, null).map((d) => d.id)).toEqual(['general']);
    expect(documentsPour(indexVide(), 'clio')).toEqual([]);
    expect(() => lireIndexDocuments('{}')).toThrow();
  });

  it('accepte les PDF et le texte, rien d’autre', () => {
    expect(extensionAcceptee('Manuel.PDF')).toBe(true);
    expect(extensionAcceptee('notes.txt')).toBe(true);
    expect(extensionAcceptee('programme.exe')).toBe(false);
  });
});
