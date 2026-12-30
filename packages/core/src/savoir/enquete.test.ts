/** La recherche vérifiée, avec de fausses pages et un faux modèle. **Pages, chiffres et adresses inventés.** */
import { describe, expect, it } from 'vitest';
import { valeursDansTexte } from './valeurs.js';
import { stripSourcesFooter } from '../agent/citations.js';
import { CONDITIONS, confianceDe, consigneEnquete, controlerReponse, enqueter, type DepsEnquete, type PageLue } from './enquete.js';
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

describe('quatrième examen (29 décembre) : un détail sans preuve n’emporte plus la réponse', () => {
  const RELAIS = 'Un relais ZRD-05VDC coupe combien d’ampères ?';
  const PAGE_RELAIS = 'Relais ZRD-05VDC\nContact rating of the ZRD-05VDC relay: 10A 250VAC.\nModule électronique, broche, alimentation.';
  const preuves = [{ page: 1, extrait: 'Contact rating of the ZRD-05VDC relay: 10A 250VAC.' }];
  const chercher = (reponses: unknown[], verdicts: unknown[] = [], question = RELAIS, pages: Record<string, string> = { 'https://boutique.test/relais': PAGE_RELAIS }) => {
    const faux = web(reponses, pages, verdicts);
    return enqueter(question, faux.deps).then((enquete) => ({ enquete, demandes: faux.demandes }));
  };

  // Testeur, 29/12 au soir : 41 précisions de Qwen 4 sur 47 perdues pour leur forme (« extrait » au lieu de « texte » et
  // « preuve »). Pièce et pages inventées ; seules les formes sont celles qu'il écrit.
  describe('une précision est jugée sur son contenu, pas sur ses noms de champs', () => {
    const PAGE = `${PAGE_RELAIS}\nAbove 60 °C the ZRD-05VDC contact rating drops to 7A.\nAu-dessus de 60 °C, le relais ZRD-05VDC ne coupe plus que 7 A.`;
    const CHAUD_EN = 'Above 60 °C the ZRD-05VDC contact rating drops to 7A.';
    const CHAUD_FR = 'Au-dessus de 60 °C, le relais ZRD-05VDC ne coupe plus que 7 A.';
    const avec = (precisions: unknown) => chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions, preuves }], [], RELAIS, { 'https://boutique.test/relais': PAGE });

    it('la consigne montre la forme attendue', () => {
      expect(consigneEnquete(analyserQuestion(RELAIS), false)).toContain('"precisions":[{"texte":"…","page":1,"extrait":"…"}]');
    });

    it.each([
      ['la forme demandée', [{ texte: 'Il tombe à 7 A au-dessus de 60 °C.', page: 1, extrait: CHAUD_EN }]],
      ['« texte » et « preuve » en objet', [{ texte: 'Il tombe à 7 A au-dessus de 60 °C.', preuve: { page: 1, extrait: CHAUD_EN } }]],
      ['« phrase » et « preuve » en texte, sans numéro de page', [{ phrase: 'Il tombe à 7 A au-dessus de 60 °C.', preuve: CHAUD_EN }]],
      ['« raison » et « preuve »', [{ preuve: { page: 1, extrait: CHAUD_EN }, raison: 'Il tombe à 7 A au-dessus de 60 °C.' }]],
    ])('dite avec sa propre preuve : %s', async (_forme, precisions) => {
      const { enquete } = await avec(precisions);
      expect(enquete.reponse).toBe('Il coupe 10 A. Il tombe à 7 A au-dessus de 60 °C.');
      expect(enquete.texte).not.toContain(CONDITIONS);
    });

    // Relecture du 29/12 : un passage dit tel quel était sa propre preuve ; découpé, il changeait de sens.
    it.each([
      ['en français', CHAUD_FR],
      ['en anglais', CHAUD_EN],
      ['découpé : la condition a disparu', 'le relais ZRD-05VDC ne coupe plus que 7 A'],
      ['découpé : le sens est inversé', 'ce relais peut couper 30 A dans une voiture'],
      ['une ligne de tableau', 'Tension de bobine | 5 V | Courant de bobine | 70 mA'],
      ['en espagnol', 'La tensión de la bobina no debe superar los 6 V en ningún caso.'],
      ['sans rapport', 'Livraison gratuite pour toute commande de plus de 50 euros en France.'],
    ])('un passage recopié n’est jamais dit à la place d’une phrase : %s', async (_quoi, extrait) => {
      const page = `${PAGE}\nIl est faux que ce relais peut couper 30 A dans une voiture.\nTension de bobine | 5 V | Courant de bobine | 70 mA\nLa tensión de la bobina no debe superar los 6 V en ningún caso.\nLivraison gratuite pour toute commande de plus de 50 euros en France.`;
      for (const precisions of [[{ extrait, page: 1 }], [{ texte: 'Il ne faut jamais le brancher sur le secteur.', extrait, page: 1 }]]) {
        const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions, preuves }], [], RELAIS, { 'https://boutique.test/relais': page });
        expect(enquete.reponse).toBe('Il coupe 10 A.');
        expect(enquete.texte).toContain(CONDITIONS);
      }
    });

    // Vérificateur, 30/12, dixième passage : la phrase et sa preuve étaient le même passage.
    it.each([
      ['« note » et « extrait » identiques, en anglais', { note: CHAUD_EN, page: 1, extrait: CHAUD_EN }],
      ['« texte » et « extrait » identiques, en anglais', { texte: CHAUD_EN, page: 1, extrait: CHAUD_EN }],
      ['une phrase anglaise à elle', { texte: 'The rating drops to 7A above 60 °C.', page: 1, extrait: CHAUD_EN }],
      ['un morceau de page découpé, en français', { texte: 'ce relais peut couper 30 A dans une voiture', page: 1, extrait: 'ce relais peut couper 30 A dans une voiture' }],
      ['le même morceau, sans preuve', 'ce relais peut couper 30 A dans une voiture'],
      ['une phrase française recopiée en entier', { texte: CHAUD_FR, page: 1, extrait: CHAUD_FR }],
    ])('une phrase recopiée d’une page, ou dans une autre langue, n’est pas dite : %s', async (_quoi, precision) => {
      const page = `${PAGE}\nIl est faux que ce relais peut couper 30 A dans une voiture.`;
      const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions: [precision], preuves }], [], RELAIS, { 'https://boutique.test/relais': page });
      expect(enquete.reponse).toBe('Il coupe 10 A.');
      expect(enquete.texte).toContain(CONDITIONS);
    });

    // Testeur, 30/12, 1 h 38 : 29 précisions jetées sur 54, dont plusieurs par des lectures fausses.
    it('la preuve de la première précision reste quand la deuxième est contrôlée', async () => {
      const page = `${PAGE}\nThe coil of the ZRD-05VDC needs 5 V and draws 70 mA.`;
      const precisions = [
        { texte: 'Il tombe à 7 A au-dessus de 60 °C.', page: 1, extrait: CHAUD_EN },
        { texte: 'Sa bobine demande 70 mA.', page: 1, extrait: 'The coil of the ZRD-05VDC needs 5 V and draws 70 mA.' },
      ];
      const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions, preuves }], [], RELAIS, { 'https://boutique.test/relais': page });
      expect(enquete.reponse).toBe('Il coupe 10 A. Il tombe à 7 A au-dessus de 60 °C. Sa bobine demande 70 mA.');
      expect(enquete.texte).not.toContain(CONDITIONS);
    });

    it('« module relais 1 canal » n’est pas un repère', async () => {
      const page = `${PAGE}\nOn a 1-channel ZRD-05VDC module the contacts are limited to 2.5 A.`;
      const precisions = [{ texte: 'Sur un module relais 1 canal, les contacts sont limités à 2,5 A.', page: 1, extrait: 'On a 1-channel ZRD-05VDC module the contacts are limited to 2.5 A.' }];
      const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions, preuves }], [], RELAIS, { 'https://boutique.test/relais': page });
      expect(enquete.reponse).toBe('Il coupe 10 A. Sur un module relais 1 canal, les contacts sont limités à 2,5 A.');
      // Un vrai repère reste un repère.
      expect(valeursDansTexte('le relais 3 est celui de la pompe').map((v) => v.cle)).toContain('repere:R3');
      expect(valeursDansTexte('module relais 4 canaux').map((v) => v.cle)).not.toContain('repere:R4');
    });

    // Vérificateur, 30/12, 2 h 20 : un nom de prise n'est pas une valeur.
    it.each(['one USB 3.0-A port', 'Type 3-A', 'Fig. 4-A', 'WiFi 2.4-G', 'section 5-W'])('« %s » ne porte aucune mesure', (texte) => {
      expect(valeursDansTexte(texte).filter((v) => v.genre === 'mesure')).toEqual([]);
    });

    it('un nom de prise ne prouve pas un courant : rien de sûr', async () => {
      const question = 'Quel courant maximum fournit le chargeur ZK-700 ?';
      const page = 'Chargeur ZK-700 (page inventée)\nThe ZK-700 charger has one USB 3.0-A port and one USB-C port.\nAlimentation, module, broche.';
      const reponse = { trouve: true, reponse: 'Le chargeur ZK-700 fournit 3 A.', preuves: [{ page: 1, extrait: 'The ZK-700 charger has one USB 3.0-A port and one USB-C port.' }] };
      const { enquete } = await chercher([reponse, reponse], [], question, { 'https://boutique.test/zk700': page });
      expect(enquete.issue).not.toBe('trouve');
      expect(enquete.texte).not.toContain('3 A');
    });

    // Vérificateur, 30/12, 2 h 20 : ne pas signaler demande d'être sûr que ce n'est pas une condition. On ne l'est jamais.
    it.each([
      'Il faut une diode de roue libre avec une bobine.',
      'Il doit être monté avec un dissipateur.',
      'Une diode de protection est obligatoire.',
      'Cette valeur vaut pour une charge résistive.',
      'Sur une charge inductive, la valeur est plus basse.',
      'La valeur baisse fortement en courant continu.',
      'Montez toujours un fusible en série.',
      'A heatsink is required.',
      'Only for resistive loads.',
      'Ne dépassez pas la valeur indiquée.',
      'Il est conseillé de le monter sur un support.',
    ])('« %s », sans chiffre : pas dite, mais signalée', async (texte) => {
      const { enquete } = await avec([{ texte, page: 1, extrait: 'Module électronique, broche, alimentation.' }]);
      expect(enquete.reponse).toBe('Il coupe 10 A.');
      expect(enquete.texte).toContain(CONDITIONS);
    });

    it('« model-dependent » : le site qui le dit n’appuie pas la valeur', () => {
      const de = (url: string, extrait: string) => ({ page: { url, titre: 't', niveau: 'site' as const, texte: extrait }, extrait });
      const sites = [de('https://un.test/r', 'Contact rating of the ZRD-05VDC relay: 15A 250VAC.'), de('https://deux.test/r', 'Up to 15 A (series rating; model-dependent)')];
      expect(confianceDe('Il coupe 15 A.', analyserQuestion(RELAIS), sites, false, RELAIS).mot).toBe('Pas sûr');
    });

    it('une précision vide n’allume pas la phrase sur les conditions', async () => {
      const { enquete } = await avec(['', '  ']);
      expect(enquete.reponse).toBe('Il coupe 10 A.');
      expect(enquete.texte).not.toContain(CONDITIONS);
    });

    it('une condition qui n’est pas dite est toujours signalée : deux phrases dans un objet, « Aucune » avec un passage, un autre nom de champ', async () => {
      const deux = await avec([{ texte: 'Il tombe à 7 A au-dessus de 60 °C.', condition: 'Jamais sur du 400 V.', page: 1, extrait: CHAUD_EN }]);
      expect(deux.enquete.reponse).toBe('Il coupe 10 A. Il tombe à 7 A au-dessus de 60 °C.');
      expect(deux.enquete.texte).toContain(CONDITIONS);
      const aucune = await avec([{ texte: 'Aucune', extrait: CHAUD_EN }]);
      expect(aucune.enquete.texte).toContain(CONDITIONS);
      for (const cle of ['précisions', 'conditions']) {
        const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', [cle]: ['Jamais sur du 400 V.'], preuves }], [], RELAIS, { 'https://boutique.test/relais': PAGE });
        expect(enquete.texte, cle).toContain(CONDITIONS);
      }
    });

    it('la bonne forme ne fait rien passer : preuve inventée, ou nombre absent de sa preuve, la précision n’est pas dite', async () => {
      for (const fausse of [
        [{ texte: 'Il tombe à 5 A au-dessus de 60 °C.', page: 1, extrait: 'Above 60 °C the ZRD-05VDC contact rating drops to 5A.' }],
        [{ texte: 'Il tombe à 5 A au-dessus de 60 °C.', page: 1, extrait: CHAUD_EN }],
        [{ texte: 'Il tombe à 7 A au-dessus de 60 °C.', page: 4, extrait: CHAUD_EN }],
        [{ texte: 'Il tient 400 V.' }],
      ]) {
        const { enquete } = await avec(fausse);
        expect(enquete.reponse, JSON.stringify(fausse)).toBe('Il coupe 10 A.');
        expect(enquete.texte).toContain(CONDITIONS);
      }
    });

    // Testeur, 29/12, 23 h 12 : « plusieurs sites le disent » alors que le second site n'appuyait que la précision.
    it('la preuve d’une précision ne rend pas la réponse plus sûre', async () => {
      const pages = { 'https://un.test/relais': PAGE_RELAIS, 'https://deux.test/chaud': `Relais ZRD-05VDC\n${CHAUD_EN}\nModule électronique, broche.` };
      const precision = [{ texte: 'Il tombe à 7 A au-dessus de 60 °C.', page: 2, extrait: CHAUD_EN }];
      const avecPrecision = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions: precision, preuves }], [], RELAIS, pages);
      const sans = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions: [], preuves }], [], RELAIS, pages);
      expect(avecPrecision.enquete.reponse).toContain('7 A');
      expect(avecPrecision.enquete.confiance).toBe(sans.enquete.confiance);
      expect(avecPrecision.enquete.texte).not.toContain('plusieurs sites');
      // Le calcul lui-même : le second site ne dit que la valeur de la précision.
      const preuve = (url: string, extrait: string) => ({ page: { url, titre: 't', niveau: 'site' as const, texte: extrait }, extrait });
      const deux = [preuve('https://un.test/relais', 'Contact rating of the ZRD-05VDC relay: 10A 250VAC.'), preuve('https://deux.test/chaud', CHAUD_EN)];
      expect(confianceDe('Il coupe 10 A.', analyserQuestion(RELAIS), deux, false, RELAIS).mot).toBe('Pas sûr');
    });

    it('un site ne compte que s’il donne toutes les valeurs annoncées, et sans dire que ça dépend du modèle', () => {
      const question = 'L’écran ZLED-1306, il s’alimente en combien ?';
      const analyse = analyserQuestion(question);
      const preuve = (url: string, extrait: string) => ({ page: { url, titre: 't', niveau: 'site' as const, texte: extrait }, extrait });
      const premier = preuve('https://un.test/a', 'Operating voltage 3.0V to 5.5V');
      const reponse = 'L’écran ZLED-1306 s’alimente entre 3,0 V et 5,5 V.';
      for (const autre of ['It can be powered with 3.3V or 5V from a board', 'Runs at 5.5 V only', 'VCC 7 V', 'From 3.0V to 5.5V depending on the model'])
        expect(confianceDe(reponse, analyse, [premier, preuve('https://deux.test/b', autre)], false).mot, autre).toBe('Pas sûr');
      expect(confianceDe(reponse, analyse, [premier, preuve('https://deux.test/b', 'Supply: 3.0 V - 5.5 V')], false).mot).toBe('Probable');
      // Le fabricant donne 60 à 65 : « entre 55 et 65 » n'est pas « écrit sur le site du fabricant ».
      const ramollit = 'À quelle température ramollit le plastique ZLA ?';
      const officiel = { page: { url: 'https://fabricant.test/zla', titre: 't', niveau: 'officiel' as const, texte: '' }, extrait: 'La transition vitreuse du ZLA se situe entre 60 °C et 65 °C' };
      expect(confianceDe('Le ZLA ramollit entre 55 et 65 °C.', analyserQuestion(ramollit), [officiel], false).mot).not.toBe('Sûr');
      expect(confianceDe('Le ZLA ramollit entre 60 et 65 °C.', analyserQuestion(ramollit), [officiel], false).mot).toBe('Sûr');
    });

    // Vérificateur, 29/12, 23 h 26 : une phrase inventée était dite, et un commentaire prenait la place de la condition.
    it.each([
      ['un passage « recopié » qui n’est dans aucune page', [{ extrait: 'Ce relais supporte aussi les moteurs en courant continu.', page: 1 }]],
      ['le même sous « preuve », sans page', [{ preuve: 'Aucun radiateur n’est nécessaire avec ce relais.' }]],
      ['une phrase qui redit la valeur et ajoute une affirmation', [{ extrait: 'Ce relais coupe 10 A même sur une charge inductive en continu.', page: 1 }]],
      ['la même, en phrase, sans preuve', ['Il coupe 10 A même sur une charge inductive en continu.']],
      ['un commentaire à la place de la condition', [{ extrait: CHAUD_EN, page: 1, note: 'Condition importante.' }]],
      ['une raison qui ne dit rien', [{ preuve: { page: 1, extrait: CHAUD_EN }, raison: 'Cette phrase confirme la réponse.' }]],
      ['un passage anglais sans petits mots', [{ extrait: 'Requires heatsink above 1A.', page: 1 }]],
      ['une phrase sans valeur, même avec une vraie preuve', [{ texte: 'Il ne faut jamais le brancher sur le secteur.', page: 1, extrait: CHAUD_EN }]],
    ])('rien n’est dit que ce qu’une preuve dit : %s', async (_quoi, precisions) => {
      const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions, preuves }], [], RELAIS, { 'https://boutique.test/relais': `${PAGE}\nRequires heatsink above 1A.` });
      expect(enquete.reponse).toBe('Il coupe 10 A.');
      expect(enquete.texte).toContain(CONDITIONS);
    });

    it('de bout en bout : le site qui ne prouve que la précision ne fait pas dire « plusieurs sites »', async () => {
      const question = 'L’écran ZLED-1306, il s’alimente en combien ?';
      const pages = { 'https://un.test/zled': 'Écran ZLED-1306\nOperating voltage of the ZLED-1306 display: 3.0V to 5.5V.\nModule électronique.', 'https://deux.test/zled': 'Écran ZLED-1306\nThe ZLED-1306 display can be powered with 3.3V or 5V from a board.\nModule électronique.' };
      const { enquete } = await chercher(
        [{ trouve: true, reponse: 'L’écran ZLED-1306 s’alimente entre 3,0 V et 5,5 V.', precisions: [{ texte: 'On peut l’alimenter en 3,3 V ou en 5 V.', page: 2, extrait: 'The ZLED-1306 display can be powered with 3.3V or 5V from a board.' }], preuves: [{ page: 1, extrait: 'Operating voltage of the ZLED-1306 display: 3.0V to 5.5V.' }] }],
        [],
        question,
        pages,
      );
      expect(enquete.issue).toBe('trouve');
      expect(enquete.reponse).toContain('3,3 V');
      expect(enquete.confiance).toBe('Pas sûr');
      expect(enquete.texte).not.toContain('plusieurs sites');
    });

    it('une fiche qui donne les valeurs sur deux lignes compte ; la valeur de la question n’est pas à prouver', () => {
      const fiche = (extrait: string) => ({ page: { url: 'https://servos.test/zs90', titre: 't', niveau: 'specialise' as const, texte: extrait }, extrait });
      const couple = 'Quel est le couple du servomoteur ZS-90 ?';
      const deuxLignes = [fiche('Stall torque (4.8V): 9.4 kg·cm'), fiche('Stall torque (6V): 11 kg·cm')];
      expect(confianceDe('Son couple est de 9,4 kg·cm sous 4,8 V et de 11 kg·cm sous 6 V.', analyserQuestion(couple), deuxLignes, false, couple).mot).toBe('Probable');
      const bornes = 'L’écran ZLED-1306, il s’alimente en combien ?';
      expect(confianceDe('Il s’alimente entre 3,0 V et 5,5 V.', analyserQuestion(bornes), [fiche('min 3.0 V'), fiche('max 5.5 V')], false, bornes).mot).toBe('Probable');
      // Une seule des deux lignes : la fiche ne donne pas tout ce qui est annoncé.
      expect(confianceDe('Il s’alimente entre 3,0 V et 5,5 V.', analyserQuestion(bornes), [fiche('min 3.0 V')], false, bornes).mot).toBe('Pas sûr');
      const douze = 'Est-ce que je peux alimenter un ZX32 en 12 V ?';
      const cinq = [fiche('The ZX32 board accepts 5 V at most.')];
      expect(confianceDe('Non, pas en 12 V : la carte ZX32 accepte 5 V au plus.', analyserQuestion(douze), cinq, false, douze).mot).toBe('Probable');
      expect(confianceDe('Non : la carte ZX32 accepte 5 V au plus.', analyserQuestion(douze), cinq, false, douze).mot).toBe('Probable');
    });

    it('relecture : la valeur de la question, seule dans la réponse, doit être donnée par le site ; « selon la version » d’une autre grandeur ne retire rien', () => {
      const de = (url: string, niveau: 'specialise' | 'officiel' | 'site', extrait: string) => ({ page: { url, titre: 't', niveau, texte: extrait }, extrait });
      const choix = 'Quelle tension pour la carte ZX32, 5 V ou 12 V ?';
      const donne = de('https://un.test/zx32', 'specialise', 'The ZX32 board accepts 5 V at most on its input.');
      for (const autre of ['The ZX32 board is powered through its USB port.', 'The ZX32 board needs 12 V on VIN.']) {
        expect(confianceDe('Il lui faut 5 V.', analyserQuestion(choix), [donne, de('https://deux.test/zx32', 'specialise', autre)], false, choix).mot, autre).toBe('Probable');
        expect(confianceDe('Il lui faut 5 V.', analyserQuestion(choix), [de('https://un.test/zx32', 'site', donne.extrait), de('https://fabricant.test/zx32', 'officiel', autre)], false, choix).mot, autre).toBe('Pas sûr');
      }
      const version = de('https://un.test/relais', 'specialise', 'Le relais ZRD-05VDC coupe 10 A ; la tension de bobine varie selon la version.');
      expect(confianceDe('Il coupe 10 A.', analyserQuestion(RELAIS), [version], false, RELAIS).mot).toBe('Probable');
      expect(confianceDe('Il coupe 10 A.', analyserQuestion(RELAIS), [de('https://un.test/relais', 'specialise', 'Le relais ZRD coupe 10 A ou 15 A selon le modèle.')], false, RELAIS).mot).toBe('Pas sûr');
      // Deux valeurs, chacune sur un site : pas sûr, mais sans dire « une seule page ».
      const partage = [de('https://fabricant.test/relais', 'officiel', 'Contact rating of the ZRD-05VDC relay: 10A.'), de('https://deux.test/relais', 'site', CHAUD_EN)];
      expect(confianceDe('Il coupe 10 A, et 7 A au-dessus de 60 °C.', analyserQuestion(RELAIS), partage, false, RELAIS)).toEqual({ mot: 'Pas sûr', raison: 'aucun site ne le dit en entier à lui seul' });
    });

    it('une preuve de la réponse sans numéro de page n’est pas rangée sur une page au hasard', () => {
      const pages = [{ url: 'https://fabricant.test/zrd', titre: 'Gamme ZRD', texte: 'Gamme ZRD. Modèle 12 V : Rated current: 10A. Autres modèles : voir fiche.' }, { url: 'https://forum.test/zrd', titre: 'ZRD-05VDC', texte: 'ZRD-05VDC relay. Rated current: 10A.' }];
      const brut = JSON.stringify({ trouve: true, reponse: 'Il coupe 10 A.', preuves: [{ extrait: 'Rated current: 10A' }] });
      expect(controlerReponse(brut, RELAIS, analyserQuestion(RELAIS), pages as never).ok).toBe(false);
    });

    it('« 5V » tout court est une réponse, pas une réponse vide', () => {
      const question = 'Quelle tension d’alimentation pour une carte Zorglub 4 ?';
      const page = [{ url: 'https://fabricant.test/z4', titre: 'Zorglub 4', texte: 'The Zorglub 4 board requires a good quality supply capable of delivering 5V at 3A.' }];
      const brut = JSON.stringify({ trouve: true, reponse: '5V', precisions: [], preuves: [{ page: 1, extrait: page[0]!.texte }] });
      expect(controlerReponse(brut, question, analyserQuestion(question), page as never)).toMatchObject({ ok: true });
    });
  });

  it('le nom de la pièce n’est pas une tension à prouver', async () => {
    const { enquete, demandes } = await chercher([{ trouve: true, reponse: 'Le relais ZRD-05VDC coupe 10 A.', precisions: [], preuves }]);
    expect([enquete.issue, enquete.reponse, demandes.length]).toEqual(['trouve', 'Le relais ZRD-05VDC coupe 10 A.', 1]);
  });

  it('mais une vraie tension jamais lue reste refusée', async () => {
    const faux = { trouve: true, reponse: 'Le relais ZRD-05VDC coupe 10 A avec une bobine de 5 V.', preuves };
    const { enquete } = await chercher([faux, faux]);
    expect(enquete.issue).toBe('rien');
  });

  it('une précision prouvée est dite ; une précision inventée ne l’est pas, et sa condition est signalée', async () => {
    const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A', precisions: ['C’est sous 250 V.', 'Il tombe à 7 A au-dessus de 60 °C.'], preuves }]);
    expect(enquete.reponse).toBe('Il coupe 10 A. C’est sous 250 V.');
    expect(enquete.texte).toContain(CONDITIONS);
    expect(enquete.texte).not.toContain('7 A');
  });

  it.each([
    ['en une phrase', 'Attention, seulement en courant continu à 24 V.'],
    ['en objets', [{ texte: 'Pas à plus de 24 V.', preuve: 'p' }]],
    ['en trois', ['C’est sous 250 V.', 'C’est écrit pour 250 V.', 'Jamais à chaud.']],
    ['en objet, la preuve devant', [{ preuve: 'Contact rating', texte: 'Pas à plus de 24 V.' }]],
    ['illisible', [{ page: 1 }]],
    ['sans mot connu', ['Hors charge de 3 A.']],
  ])('une précision perdue est toujours signalée : %s', async (_quoi, precisions) => {
    const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions, preuves }]);
    expect(enquete.issue).toBe('trouve');
    expect(enquete.texte).toContain(CONDITIONS);
    expect(enquete.texte).not.toMatch(/24 V|3 A/);
  });

  it('la précision d’un premier essai refusé est signalée au second', async () => {
    const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 9 A.', precisions: ['Jamais en alternatif.'], preuves }, { trouve: true, reponse: '10 A.', preuves }]);
    expect(enquete.reponse).toBe('10 A.');
    expect(enquete.texte).toContain(CONDITIONS);
  });

  it.each([
    ['Est-ce que le ventilateur DC-24V marche ?', 'Ce ventilateur fonctionne avec une alimentation USB seulement.', 'Oui, le ventilateur fonctionne en DC-24V.'],
    ['Est-ce que je peux brancher un module AC-230V sur ce relais ?', 'Le relais commute une charge en courant continu uniquement.', 'Oui, le relais accepte le AC-230V.'],
  ])('une tension écrite comme une pièce reste à prouver : %s', (question, extrait, reponse) => {
    expect(controlerReponse(JSON.stringify({ trouve: true, reponse, preuves: [{ page: 1, extrait }] }), question, analyserQuestion(question), [{ url: 'https://12volts.test', titre: 'Page inventée', niveau: 'site', texte: extrait }]).ok).toBe(false);
  });

  it('« aucune » n’est ni dit, ni signalé', async () => {
    const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions: 'Aucune.', preuves }]);
    expect(enquete.reponse).toBe('Il coupe 10 A.');
    expect(enquete.texte).not.toContain(CONDITIONS);
  });

  it('une phrase enlevée de la réponse, par les règles ou la contre-lecture, est signalée', async () => {
    const parRegles = await chercher([{ trouve: true, reponse: 'Il coupe 10 A. Pas en alternatif 777.', preuves }]);
    const parLecture = await chercher([{ trouve: true, reponse: 'Il coupe 10 A. Pas en alternatif.', preuves }], [{ bonne: false, raison: 'non écrit' }, { bonne: true }]);
    for (const { enquete } of [parRegles, parLecture]) {
      expect(enquete.reponse).toBe('Il coupe 10 A.');
      expect(enquete.texte).toContain(CONDITIONS);
    }
  });

  it('un détail inventé n’est jamais dit', async () => {
    const { enquete } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions: ['Il pèse 12 g.'], preuves }]);
    expect(enquete.texte).toContain('Il coupe 10 A.');
    expect(enquete.texte).not.toContain('12 g');
  });

  it('la contre-lecture refuse la précision : la réponse est relue seule', async () => {
    const { enquete, demandes } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A.', precisions: ['Il tient 250 V sans limite de durée.'], preuves }], [{ bonne: false, raison: 'durée non écrite' }, { bonne: true }]);
    expect([enquete.reponse, demandes.length]).toEqual(['Il coupe 10 A.', 1]);
    expect(enquete.texte).toContain(CONDITIONS);
  });

  it('au second essai, seule la valeur est demandée ; la condition perdue reste signalée', async () => {
    const { enquete, demandes } = await chercher([{ trouve: true, reponse: 'Il coupe 10 A, mais 7 A au maximum en continu.', preuves }, { trouve: true, reponse: '10 A.', preuves }]);
    expect(demandes[1]).toContain('la valeur demandée seule');
    expect(enquete.reponse).toBe('10 A.');
    expect(enquete.texte).toContain(CONDITIONS);
  });

  it('un site nommé dans la réponse n’est ni une pièce ni un nombre', async () => {
    const page = 'Imprimer du TPU\nPour le TPU, réglez la buse entre 210 et 230 °C.\nFilament, plateau, impression 3D.';
    const lu = await chercher([{ trouve: true, reponse: 'D’après exemple3dfrance, la buse se règle entre 210 et 230 °C pour du TPU.', preuves: [{ page: 1, extrait: 'Pour le TPU, réglez la buse entre 210 et 230 °C.' }] }], [], 'Quelle température de buse pour du TPU ?', { 'https://www.exemple3dfrance.fr/tpu': page });
    expect(lu.enquete.issue).toBe('trouve');
  });

  it.each([
    ['Quelle densité pour le PLA ?', 'Densité (g/cm³) 1,24', 'La densité du PLA est de 1,24 g/cm³.', 'ok'],
    ['Quelle densité pour le PLA ?', 'PLA density: 1.24 g/cm3', 'Elle est de 1,24 g/cm³.', 'ok'],
    ['Quelle densité pour le PLA ?', 'Densité (g/cm³) 1,24', 'Elle est de 1,27 g/cm³.', 'absent'],
    ['Quelle densité pour le PLA ?', 'Densité du PLA : 1,24 g/cm 3', 'Elle est de 1,24 g/cm³.', 'ok'],
    ['Quelle densité pour le PLA ?', 'Densité du PLA : 1,24 kg/dm³', 'Elle est de 1,24 kg/dm³.', 'ok'],
    ['Quelle est la tension de la mémoire DDR4 ?', 'La mémoire DDR4 fonctionne sous 1,2 V.', 'Elle est de 1,2 V.', 'ok'],
    ['Quelle densité pour le PLA ?', 'Bobine de PLA de 1,24 kg', 'Elle est de 1,24 g/cm³.', 'valeur absente'],
    ['Un Arduino Nano, ça a combien de mémoire vive ?', 'Arduino Nano : SRAM 2 KB, Flash Memory 32 KB', 'Il a 2 Ko de mémoire vive.', 'ok'],
    ['Un Arduino Nano, ça a combien de mémoire vive ?', 'Arduino Nano : SRAM 2 KB, Flash Memory 32 KB', 'Il a 2 Mo de mémoire vive.', 'valeur absente'],
    ['Un Arduino Nano, ça a combien de mémoire vive ?', 'Arduino Nano : SRAM 16 Kb', 'Il a 16 Ko de mémoire vive.', 'valeur absente'],
    ['Le filetage standard M6, c’est quel pas ?', 'Filetage M6 : pas standard 1 mm, perçage 5 mm', 'Le pas standard est de 1 mm.', 'ok'],
  ])('%s « %s » → « %s »', (question, extrait, reponse, attendu) => {
    const lu = controlerReponse(JSON.stringify({ trouve: true, reponse, preuves: [{ page: 1, extrait }] }), question, analyserQuestion(question), [{ url: 'https://a.test', titre: 'Page inventée', niveau: 'site', texte: extrait }]);
    expect(lu.ok ? 'ok' : lu.refus.join(' ; ')).toContain(attendu);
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
