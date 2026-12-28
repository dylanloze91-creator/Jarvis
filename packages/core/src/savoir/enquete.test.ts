/** La recherche vérifiée, avec de fausses pages et un faux modèle. **Pages, chiffres et adresses inventés.** */
import { describe, expect, it } from 'vitest';
import { stripSourcesFooter } from '../agent/citations.js';
import { confianceDe, controlerReponse, enqueter, type DepsEnquete, type PageLue } from './enquete.js';
import { analyserQuestion } from './questions.js';

const SERVO = 'Quel couple pour un servomoteur EX996R ?';
const FICHE = 'Servomoteur EX996R\nLe servomoteur EX996R fournit un couple de 9,4 kg·cm sous 4,8 V, et 11 kg·cm sous 6 V.\nTension : 4,8 à 7,2 V. Moteur et capteur compris.';
const PAGES: Record<string, string> = { 'https://www.pololu.com/ex996r': FICHE, 'https://boutique.test/ex996r': `Boutique d’essai\n${FICHE}` };
const COUPLE = 'Le servomoteur EX996R fournit un couple de 9,4 kg·cm sous 4,8 V, et 11 kg·cm sous 6 V.';

function web(reponses: unknown[], pages: Record<string, string> = PAGES, verdicts: unknown[] = []) {
  const demandes: string[] = [];
  const deps: DepsEnquete = {
    chercher: async () => Object.keys(pages),
    lire: async (url) => pages[url] ?? null,
    modele: async (systeme, demande) => {
      if (systeme.startsWith('Tu contrôles')) return JSON.stringify(verdicts.shift() ?? { bonne: true });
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
    const sans = { 'https://boutique.test/ex996r': 'Servomoteur EX996R\nMoteur et capteur compris, pour robot. Tension : 4,8 à 7,2 V.' };
    const { deps, demandes } = web([{ trouve: false }], sans);
    const enquete = await enqueter(SERVO, deps);
    expect([enquete.issue, demandes.length]).toEqual(['rien', 1]);
    expect(enquete.texte).toContain('boutique.test');
  });

  it('… mais une page donne la grandeur demandée : ses lignes lui sont montrées, une seule fois', async () => {
    const non = web([{ trouve: false }, { trouve: false }]);
    expect((await enqueter(SERVO, non.deps)).issue).toBe('rien');
    expect(non.demandes).toHaveLength(2);
    expect(non.demandes[1]).toContain('page 1 (');
    expect(non.demandes[1]).toContain('9,4 kg·cm');
    const oui = await enqueter(SERVO, web([{ trouve: false }, { trouve: true, reponse: '9,4 kg·cm sous 4,8 V.', preuves: [{ page: 1, extrait: COUPLE }] }]).deps);
    expect(oui.issue).toBe('trouve');
    expect(oui.etapes).toEqual(['essai 1, contrôle : la tête dit que rien ne répond']);
  });

  it('une phrase de trop non prouvée : tout est refusé, puis redemandé plus court ; rien n’est jamais retiré', async () => {
    const bonne = { trouve: true, reponse: 'Son couple est de 9,4 kg·cm sous 4,8 V.', preuves: [{ page: 1, extrait: COUPLE }] };
    for (const suite of ['Il pèse 55 g.', 'En continu, comptez 3 kg·cm.', 'Sauf en continu, où il faut 7 kg·cm.']) {
      const trop = { ...bonne, reponse: `${bonne.reponse} ${suite}` };
      const { deps, demandes } = web([trop, bonne]);
      expect((await enqueter(SERVO, deps)).reponse, suite).toBe(bonne.reponse);
      expect(demandes[1]).toContain('réponds plus court');
      expect((await enqueter(SERVO, web([trop, trop]).deps)).issue, suite).toBe('rien');
    }
  });

  it('la contre-lecture refuse un contresens : redemandé, puis abandonné', async () => {
    const contresens = { trouve: true, reponse: 'Son couple est de 11 kg·cm sous 4,8 V.', preuves: [{ page: 1, extrait: COUPLE }] };
    const non = { bonne: false, raison: '11 kg·cm vaut pour 6 V' };
    const { deps, demandes } = web([contresens, contresens], PAGES, [non, non]);
    expect((await enqueter(SERVO, deps)).issue).toBe('rien');
    expect(demandes[1]).toContain('11 kg·cm vaut pour 6 V');
  });

  it('la raison d’une panne est gardée', async () => {
    expect((await enqueter(SERVO, web([new Error('Ollama est arrêté.')]).deps)).texte).toContain('Ollama est arrêté.');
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

  // Trouvé en relecture : ces réponses passaient, ou étaient refusées à tort.
  const libre = (question: string, preuve: string, reponse: string, titre = 'Page inventée') => {
    const page: PageLue = { url: 'https://a.test', titre, niveau: 'site', texte: preuve };
    const lu = controlerReponse(JSON.stringify({ trouve: true, reponse, preuves: [{ page: 1, extrait: preuve }] }), question, analyserQuestion(question), [page]);
    return lu.ok ? 'ok' : lu.refus.join(' ; ');
  };

  it.each([
    ['une tension venue de la question', 'Est-ce que je peux alimenter un EX32 en 12 V ?', 'La carte EX32 s’alimente par le port USB.', 'Oui, alimente-le en 12 V.'],
    ['un numéro de broche pris pour une tension', 'Quelle tension pour un capteur EX441 ?', 'Capteur EX441 : alimentation 3,3 V, broche 5.', 'Il lui faut 5 volts.'],
    ['le voisin du modèle demandé', 'Quelle tension pour un capteur EX44 ?', 'Le capteur EX441 accepte 24 V.', 'Il accepte 24 V.'],
    ['une variante du modèle demandé', 'Quelle tension sur la broche d’un EX32 ?', 'EX32-S3 : la broche VIN accepte 5 V.', 'La broche accepte 5 V.'],
    ['un numéro de fusible pris pour des ampères', 'Quel fusible pour l’allume-cigare de ma Zorglub ?', 'Fusible 12 - 20 A : allume-cigare.', 'C’est un fusible de 12 A.'],
    ['un numéro de broche au début d’une fausse plage', 'Quelle tension sur une broche GPIO ?', 'La broche GPIO 4 à 3,3 V maximum.', 'La broche accepte 4 V.'],
    ['une conversion fausse', 'Quel courant maximum pour un transistor EX2222 ?', 'EX2222 : IC Collector Current 0.6 A', '60 mA au maximum.'],
    ['des nombres sans unité dans un tableau', 'Quelle tension pour un capteur EX441 ?', 'Capteur EX441, version 1.0 2.0 3.3 V', 'Il lui faut 1 V.'],
    ['un nombre de même chiffre qu’une valeur convertie', 'Quel courant maximum pour un transistor EX2222 ?', 'EX2222 : IC Collector Current 0.6 A', '600 mA, pendant 600 secondes au plus.'],
    ['un grand nombre dont seule la fin est prouvée', 'Quel courant maximum pour un transistor EX2222 ?', 'Le EX2222 fournit 500 mA, 1 canal.', 'Le courant maximal est de 1 500 mA.'],
    ['le même avec une espace fine', 'Quelle puissance pour le laser 1 ?', 'Puissance du laser 1 : 200 W.', 'Sa puissance est de 1\u202f200 W.'],
    ['… ou une autre', 'Quelle puissance pour le laser 1 ?', 'Puissance du laser 1 : 200 W.', 'Sa puissance est de 1\u2009200 W.'],
    ['une valeur presque égale', 'Quelle tension pour un capteur EX441 ?', 'Capteur EX441 : 12.5 V', 'Il lui faut 12,51 V.'],
    ['un angle pris pour une température', 'Quelle température pour le plateau avec du PLA ?', 'Le plateau du PLA pivote de 60° pour le nettoyage.', 'Le plateau se règle à 60 °C.'],
  ])('refuse %s', (_quoi, question, preuve, reponse) => expect(libre(question, preuve, reponse)).not.toBe('ok'));

  it.each([
    ['Quelle résistance de pull-up pour un capteur ?', 'La résistance de pull-up du capteur est de 4,7 kΩ.', 'Il faut 4,7 kilo-ohms.'],
    ['Quelle résistance de pull-up pour un capteur ?', 'Une résistance de pull-up de 4k7 suffit au capteur.', 'Il faut 4,7 kΩ.'],
    ['Quelle température pour le filament PETG ?', 'Buse pour le PETG : 230-250 °C.', 'De 230 à 250 degrés.'],
    ['Quelle température pour le filament PETG ?', 'Le PETG s’imprime à 240 degrés.', 'Il faut 240 °C.'],
    ['Quelle section de câble pour un allume-cigare ?', 'Câble de l’allume-cigare : 2,5 mm².', 'Il faut 2,5 millimètres carrés.'],
    ['À quoi sert un condensateur de découplage ?', 'Le condensateur de découplage filtre les parasites.', 'Il filtre les parasites.'],
    ['Quel courant maximum pour un transistor EX2222 ?', 'EX2222 : IC Collector Current 0.6 A', '600 mA, soit 0,6 A.'],
    ['Quel courant maximum pour un transistor EX2222 ?', 'EX2222 : Collector Current (IC): 800mA', '800 mA (0,8 A) au maximum.'],
  ])('accepte la même valeur dite autrement : %s', (question, preuve, reponse) => expect(libre(question, preuve, reponse)).toBe('ok'));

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
        if (systeme.startsWith('Tu contrôles')) return '{"bonne":true}';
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
