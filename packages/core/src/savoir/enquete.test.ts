/** La recherche vérifiée, avec de fausses pages et un faux modèle. **Pages, chiffres et adresses inventés.** */
import { describe, expect, it } from 'vitest';
import { stripSourcesFooter } from '../agent/citations.js';
import { confianceDe, controlerReponse, enqueter, type DepsEnquete, type PageLue } from './enquete.js';
import { analyserQuestion } from './questions.js';

const SERVO = 'Quel couple pour un servomoteur EX996R ?';
const FICHE = 'Servomoteur EX996R\nLe servomoteur EX996R fournit un couple de 9,4 kg·cm sous 4,8 V, et 11 kg·cm sous 6 V.\nTension : 4,8 à 7,2 V. Moteur et capteur compris.';
const PAGES: Record<string, string> = { 'https://www.pololu.com/ex996r': FICHE, 'https://boutique.test/ex996r': `Boutique d’essai\n${FICHE}` };
const COUPLE = 'Le servomoteur EX996R fournit un couple de 9,4 kg·cm sous 4,8 V, et 11 kg·cm sous 6 V.';

function web(reponses: unknown[], pages: Record<string, string> = PAGES) {
  const demandes: string[] = [];
  const deps: DepsEnquete = {
    chercher: async () => Object.keys(pages),
    lire: async (url) => pages[url] ?? null,
    modele: async (_systeme, demande) => {
      demandes.push(demande);
      const suivante = reponses.shift();
      if (suivante instanceof Error) throw suivante;
      return typeof suivante === 'string' ? suivante : JSON.stringify(suivante);
    },
    maintenant: () => new Date(2026, 11, 28, 15),
  };
  return { deps, demandes };
}

describe('une question, des pages, une réponse prouvée', () => {
  it('la réponse, sa confiance et ses sources ; la meilleure source en premier', async () => {
    const { deps, demandes } = web([{ trouve: true, reponse: 'Son couple est de 9,4 kg·cm sous 4,8 V.', preuves: [{ page: 1, extrait: COUPLE }] }]);
    const enquete = await enqueter(SERVO, deps);
    expect(enquete.issue).toBe('trouve');
    expect(enquete.texte).toContain('**Probable** : d’après un site spécialisé.');
    expect(enquete.texte).toContain('https://www.pololu.com/ex996r');
    expect(stripSourcesFooter(enquete.texte)).not.toContain('https://');
    expect(demandes[0]!.indexOf('pololu.com')).toBeLessThan(demandes[0]!.indexOf('boutique.test'));
  });

  it('un nombre inventé : la réponse est refusée, redemandée une fois avec la raison, puis abandonnée', async () => {
    const faux = { trouve: true, reponse: 'Son couple est de 15 kg·cm.', preuves: [{ page: 1, extrait: COUPLE }] };
    const { deps, demandes } = web([faux, faux]);
    const enquete = await enqueter(SERVO, deps);
    expect(enquete.issue).toBe('rien');
    expect(enquete.texte).toContain('Je n’ai rien trouvé de sûr');
    expect(enquete.texte).not.toContain('15 kg');
    expect(demandes).toHaveLength(2);
    expect(demandes[1]).toContain('nombre absent des preuves : 15');
  });

  it('la tête dit que rien ne répond : dit tout de suite, avec les pages lues', async () => {
    const { deps, demandes } = web([{ trouve: false }]);
    const enquete = await enqueter(SERVO, deps);
    expect([enquete.issue, demandes.length]).toEqual(['rien', 1]);
    expect(enquete.texte).toContain('boutique.test');
  });

  it('aucune page, ou un modèle en panne : dit, jamais une réponse de mémoire', async () => {
    expect((await enqueter(SERVO, web([], {}).deps)).issue).toBe('pas-de-page');
    expect((await enqueter(SERVO, web([new Error('Ollama arrêté')]).deps)).issue).toBe('pas-lu');
  });

  it('« ma voiture » sans modèle : Jarvis le demande, sans rien chercher', async () => {
    const { deps, demandes } = web([]);
    const enquete = await enqueter('Quel fusible pour la clim de ma voiture ?', deps);
    expect([enquete.issue, demandes.length]).toEqual(['quel-modele', 0]);
    expect((await enqueter('Quel fusible pour la clim de ma Zorglub 4 de 2016 ?', web([], {}).deps)).issue).toBe('pas-de-page');
  });

  it('un arrêt demandé arrête tout', async () => {
    const { deps } = web([]);
    await expect(enqueter(SERVO, deps, { signal: AbortSignal.abort() })).rejects.toThrow();
  });
});

describe('ce que le code refuse', () => {
  const pages: PageLue[] = [{ url: 'https://www.pololu.com/ex996r', titre: 'Servomoteur EX996R', niveau: 'specialise', texte: FICHE }];
  const controle = (reponse: string, extrait = COUPLE, question = SERVO) => {
    const lu = controlerReponse(JSON.stringify({ trouve: true, reponse, preuves: [{ page: 1, extrait }] }), question, analyserQuestion(question), pages);
    return lu.ok ? 'ok' : lu.refus.join(' ; ');
  };

  it('ce qui est écrit passe, une plage aussi', () => {
    expect(controle('Le couple est de 11 kg·cm sous 6 V.')).toBe('ok');
    expect(controle('Il s’alimente de 4,8 V à 7,2 V.', 'Tension : 4,8 à 7,2 V.', 'Quelle tension pour un servomoteur EX996R ?')).toBe('ok');
  });

  it.each([
    ['une phrase reformulée', 'Le couple est de 11 kg·cm.', 'Le EX996R a un couple de 11 kg·cm.', 'introuvable'],
    ['la bonne valeur dans une autre unité', 'Le couple est de 11 N·m.', COUPLE, 'valeur absente'],
    ['une référence jamais lue', 'Le couple est de 11 kg·cm, comme le ZX955.', COUPLE, 'référence absente'],
    ['une autre grandeur que celle demandée', 'Il marche sous 6 V.', COUPLE, 'ne donne pas un couple'],
  ])('%s', (_quoi, reponse, extrait, raison) => expect(controle(reponse, extrait)).toContain(raison));

  it('une réponse illisible, sans preuve, ou une preuve d’une page qui n’existe pas', () => {
    const analyse = analyserQuestion(SERVO);
    for (const brut of ['bla', '{"trouve":true,"reponse":"11 kg·cm","preuves":[]}', `{"trouve":true,"reponse":"11 kg·cm","preuves":[{"page":7,"extrait":"${COUPLE}"}]}`]) expect(controlerReponse(brut, SERVO, analyse, pages).ok, brut).toBe(false);
  });
});

describe('« pourquoi » : plusieurs causes, et comment trancher', () => {
  it('la consigne le demande, la réponse garde ses lignes', async () => {
    const question = 'Pourquoi ma buse se bouche ?';
    const page = 'Buse bouchée sur une imprimante 3D\nUne buse se bouche quand la température est trop basse : montez de 10 °C pour vérifier.\nUn filament humide bouche aussi la buse : écoutez s’il crépite.\nImpression, plateau, extrudeur.';
    let consigne = '';
    const { deps } = web([], { 'https://atelier.test/buse': page });
    const reponse = '- Température trop basse : monte de 10 °C pour vérifier.\n- Filament humide : écoute s’il crépite.';
    const enquete = await enqueter(question, {
      ...deps,
      modele: async (systeme) => {
        consigne = systeme;
        return JSON.stringify({ trouve: true, reponse, preuves: [{ page: 1, extrait: 'Une buse se bouche quand la température est trop basse : montez de 10 °C pour vérifier.' }, { page: 1, extrait: 'Un filament humide bouche aussi la buse : écoutez s’il crépite.' }] });
      },
    });
    expect(consigne).toContain('deux à quatre causes');
    expect(enquete.texte).toContain(reponse);
    expect(enquete.confiance).toBe('Pas sûr');
  });
});

describe('la confiance vient des sites, jamais du modèle', () => {
  const preuve = (url: string, niveau: PageLue['niveau'], extrait = COUPLE) => ({ page: { url, titre: 't', niveau, texte: extrait }, extrait });
  const analyse = analyserQuestion(SERVO);
  const mot = (preuves: ReturnType<typeof preuve>[], danger = false) => confianceDe('11 kg·cm', analyse, preuves, danger).mot;

  it('fabricant ou deux spécialistes : sûr ; une page qui ne donne pas la valeur ne compte pas', () => {
    expect(mot([preuve('https://robotis.com/a', 'officiel')])).toBe('Sûr');
    expect(mot([preuve('https://a.test', 'specialise'), preuve('https://b.test', 'specialise')])).toBe('Sûr');
    expect(mot([preuve('https://a.test', 'specialise'), preuve('https://b.test', 'specialise')], true)).toBe('Probable');
    expect(mot([preuve('https://robotis.com/a', 'officiel', 'Un beau servomoteur.'), preuve('https://b.test', 'site')])).toBe('Pas sûr');
  });
});
