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
    const { deps, demandes } = web([{ trouve: false }]);
    const enquete = await enqueter(SERVO, deps);
    expect([enquete.issue, demandes.length]).toEqual(['rien', 1]);
    expect(enquete.texte).toContain('boutique.test');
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

  // Trois « rien trouvé » du 28 décembre : la bonne réponse, lue dans un tableau de fiche technique, était refusée.
  it.each([
    ['Quelle tension d’alimentation pour un ZX32 ?', 'VDD33 Power supply voltage 3.0 3.3 3.6 V', 'Il s’alimente en 3,3 V, entre 3,0 et 3,6 V.', 'ok'],
    ['Quel courant maximum pour un transistor 3N3333 ?', 'Collector Current - Continuous IC 600 mAdc', '600 mA.', 'ok'],
    ['Quel courant maximum pour un transistor 3N3333 ?', 'Collector current (DC) IC max 800 mA', '800 mA, soit 0,8 A.', 'ok'],
    // Un minimum, une version ou un calibre n'est pas la réponse (retour du testeur, 29 décembre).
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', '3,0 V.', 'ne donne pas'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', '3,3 V.', 'ne donne pas'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', '3,6 V.', 'ok'],
    ['Quelle est la tension minimale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', '3,6 V.', 'ne donne pas'],
    ['Quelle est la tension minimale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', '3,0 V.', 'ok'],
    ['Quelle tension d’alimentation pour un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', '3,3 V, et 3,0 V au maximum.', 'confondus'],
    ['Quelle tension d’alimentation pour un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', '3,0 V.', 'ne donne pas'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', 'La tension maximale est de 3,3 V (plage de 3,0 à 3,6 V).', 'confondus'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', 'La tension maximale est de 3,3 V pour une plage allant jusqu’à 3,6 V.', 'confondus'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', 'Le maximum est 3,3 V et non 3,6 V.', 'confondus'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', 'Le minimum est 3,6 V et le maximum 3,0 V.', 'confondus'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', '3,3 V, avec une plage de 3,0 à 3,6 V.', 'ne donne pas'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', '3,3 V typique, 3,6 V maximum.', 'ok'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', 'De 3,0 à 3,6 V.', 'ok'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', 'Le minimum est 3,0 V et le maximum 3,6 V.', 'ok'],
    ['Quelle est la tension maximale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', 'Il supporte 3,6 V au maximum, 3,3 V en valeur typique.', 'ok'],
    ['Quelle est la tension minimale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', 'La limite inférieure est 3,0 V.', 'ok'],
    ['Quelle est la tension minimale d’un ZX32 ?', 'Supply voltage 3.0 3.3 3.6 V', 'De 3,0 à 3,6 V.', 'ok'],
    ['Quelle tension d’alimentation pour un ZX32 ?', 'Supply voltage, VCC 4.5 5.0 5.5 V', '5 V.', 'ok'],
    ['Quelle tension d’alimentation pour un ZX32 ?', 'Alimentation 3.0 3.3 3.6 V', '3,3 V.', 'ok'],
    ['Quel fusible pour l’allume-cigare de la Zorglub 4 de 2016 ?', 'Allume-cigare de la Zorglub 4 : F23', 'C’est le fusible 23, sous le volant.', 'ok'],
    ['Quelle tension pour un module ZX32 ?', 'Compatible USB 2.0 3.0 5 V', '3 V.', 'valeur absente'],
    ['Quelle tension pour un module ZX32 ?', 'Firmware v 1.2 1.8 3 V', '1,8 V.', 'valeur absente'],
    ['Quelle tension pour un module ZX32 ?', 'Voltage version 1.2 1.8 3 V', '1,8 V.', 'valeur absente'],
    ['Quelle portée pour un capteur ZX-04 ?', 'Modèles QB 1.5 2.5 4 m', '1,5 m.', 'valeur absente'],
    ['Quel fusible pour l’allume-cigare de la Zorglub 4 de 2016 ?', 'Allume-cigare : fusible 15, 20 A selon version', 'C’est le F15.', 'absente'],
    // Ce qui n'est pas écrit reste refusé.
    ['Quelle tension d’alimentation pour un ZX32 ?', 'VDD33 Power supply voltage 3.0 3.3 3.6 V', 'Il s’alimente en 5 V.', 'valeur absente'],
    ['Quelle tension d’alimentation pour un ZX32 ?', 'ZX32 outputs 1 2 and pin 4 3.3 V', 'Il s’alimente en 4 V.', 'valeur absente'],
    ['Quel fusible pour l’allume-cigare de la Zorglub 4 de 2016 ?', 'Allume-cigare : fusible 12 15 20 A', 'Le fusible est de 12 A.', 'valeur absente'],
    ['Quelle tension pour un capteur ZX-04 ?', 'Capteur, broches 1 2 5 V : alimentation', 'Il lui faut 2 V.', 'valeur absente'],
    ['Quel courant maximum pour un module L398N ?', 'Connecteur J 1 2 5 A maximum du module', '2 A.', 'valeur absente'],
    ['Quel courant maximum pour un module L398N ?', 'Connecteur 1.2 2.5 3.3 A maximum du module', '2,5 A.', 'valeur absente'],
    ['Quelle est l’épaisseur de cuivre d’un PCB ?', 'Le cuivre fait 35 µm d’épaisseur', '35 µm.', 'ok'],
    ['Quel courant maximum pour un transistor 3N3333 ?', 'The board has 18 ADC channels and draws 5 mA', '18 A.', 'valeur absente'],
    ['Quel courant maximum pour un transistor 3N3333 ?', 'Collector current (DC) IC max 800 mA', '800 mA, soit 8 A.', 'nombre absent'],
  ])('%s « %s »', (question, extrait, reponse, attendu) => {
    const lu = controlerReponse(JSON.stringify({ trouve: true, reponse, preuves: [{ page: 1, extrait }] }), question, analyserQuestion(question), [{ url: 'https://a.test', titre: 'Fiche inventée', niveau: 'site', texte: extrait }]);
    expect(lu.ok ? 'ok' : lu.refus.join(' ; ')).toContain(attendu);
  });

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
    ['un angle pris pour une température', 'Quelle température pour le plateau avec du PLA ?', 'Le plateau du PLA pivote de 60° pour le nettoyage.', 'Le plateau se règle à 60 °C.'],
  ])('refuse %s', (_quoi, question, preuve, reponse) => expect(libre(question, preuve, reponse)).not.toBe('ok'));

  it.each([
    ['Quelle résistance de pull-up pour un capteur ?', 'La résistance de pull-up du capteur est de 4,7 kΩ.', 'Il faut 4,7 kilo-ohms.'],
    ['Quelle résistance de pull-up pour un capteur ?', 'Une résistance de pull-up de 4k7 suffit au capteur.', 'Il faut 4,7 kΩ.'],
    ['Quelle température pour le filament PETG ?', 'Buse pour le PETG : 230-250 °C.', 'De 230 à 250 degrés.'],
    ['Quelle température pour le filament PETG ?', 'Le PETG s’imprime à 240 degrés.', 'Il faut 240 °C.'],
    ['Quelle section de câble pour un allume-cigare ?', 'Câble de l’allume-cigare : 2,5 mm².', 'Il faut 2,5 millimètres carrés.'],
    ['À quoi sert un condensateur de découplage ?', 'Le condensateur de découplage filtre les parasites.', 'Il filtre les parasites.'],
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
