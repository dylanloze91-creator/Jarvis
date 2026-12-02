/**
 * La sorte de réponse attendue (3 décembre 2026) : un essai par correction. Toutes les questions et
 * toutes les pages sont **inventées pour les essais** (adresses en `.test`, valeurs fabriquées).
 */
import { describe, expect, it } from 'vitest';
import { conformite, formeDeReponse, PAS_LE_CIRCUIT, PAS_LE_SUJET, PAS_LES_DEUX, PAS_UN_ENDROIT, PAS_UN_USAGE } from './attendu.js';
import { fauxWeb, type FaussePage } from './fauxWeb.testkit.js';
import { LANGUE_ETRANGERE, pageDuDomaine, pageNommeLesReferences, SANS_VALEUR_ATTENDUE, VALEUR_AUTRE_SORTE, VALEUR_HORS_ORDRE, verifierProposition } from './lecture.js';
import { analyserQuestion, motsDeLaQuestion, requetesSavoir } from './questions.js';
import { chercherSavoir, ECART_HORS_DOMAINE, ECART_PAS_LA_REFERENCE } from './recherche.js';
import { gabaritReponse, verifierRedaction } from './reponse.js';
import { evaluerFaits, RAISON_PAS_LA_SORTE, type FaitSavoir, type SourceSavoir } from './sources.js';
import { lireValeur } from './valeurs.js';
import { estLangueEtrangere } from './verification.js';

const SITE: SourceSavoir = { url: 'https://site-un.test/page', titre: 'Page inventée', niveau: 'site' };
const OFFICIEL: SourceSavoir = { url: 'https://officiel.test/fiche', titre: 'Fiche inventée', niveau: 'officiel' };
const sorte = (q: string) => analyserQuestion(q).sorte!;
const v = (texte: string) => lireValeur(texte)!;

describe('a. la sorte de réponse attendue, tirée de la question', () => {
  it('reconnaît le genre de la question', () => {
    expect(sorte('Combien consomme une carte Exemple 9 ?').genre).toBe('valeur');
    expect(sorte('Quelle tension sur une broche de la carte Exemple 9 ?').genre).toBe('valeur');
    expect(sorte('Quel fusible pour la clim de ma voiture ?').genre).toBe('fusible');
    expect(sorte('Où se trouve la boîte à fusibles de ma voiture ?').genre).toBe('lieu');
    expect(sorte('Comment tester un fusible avec un multimètre ?').genre).toBe('explication');
    expect(sorte('À quoi sert une diode de roue libre ?').usage).toBe(true);
    expect(sorte('Quelle est la différence entre un NEMA 17 et un NEMA 23 ?').compare).toEqual(['nema 17', 'nema 23']);
    expect(sorte('Est-ce que ça existe, une imprimante 3D à moins de 500 € ?').genre).toBe('existence');
    expect(sorte('Combien coûte un moteur pas à pas ?').genre).toBe('prix');
    expect(sorte('Quel driver pour un moteur pas à pas ?').genre).toBe('choix');
  });

  it('une valeur de la mauvaise sorte ou hors de l’ordre de grandeur n’est pas conforme', () => {
    const conso = sorte('Combien consomme une carte Raspberry Exemple ?');
    expect(conformite(v('5 V'), conso)).toBe('autre-sorte');
    expect(conformite(v('9 W'), conso)).toBe('ok');
    expect(conformite(v('600 mA'), conso)).toBe('ok');
    const pneus = sorte('Quelle pression pour les pneus de ma voiture ?');
    expect(conformite(v('0,2 bar'), pneus)).toBe('hors-ordre');
    expect(conformite(v('2,3 bar'), pneus)).toBe('ok');
    expect(conformite(v('230 kPa'), pneus)).toBe('ok');
    const couple = sorte('Quel couple pour un servomoteur Exemple ?');
    expect(conformite(v('10 kg·cm'), couple)).toBe('ok');
    expect(conformite(v('6 V'), couple)).toBe('autre-sorte');
    const prix = sorte('Combien coûte une presse à chaud pour tee-shirts ?');
    expect(conformite(v('6000 €'), prix)).toBe('hors-ordre');
    expect(conformite(v('199 €'), prix)).toBe('ok');
    const gpio = sorte('Quelle tension sur une broche GPIO ?');
    expect(conformite(v('230 V'), gpio)).toBe('hors-ordre');
    // Une explication n'attend aucune valeur : rien n'est « non conforme ».
    expect(conformite(v('11 V'), sorte('C’est quoi le niveau logique ?'))).toBe('ok');
  });

  it('lecture d’une page : la valeur de la mauvaise sorte, hors ordre, ou absente est jetée', () => {
    const q = analyserQuestion('Combien consomme une carte Raspberry Exemple ?');
    const page = 'Carte Raspberry Exemple (page inventée)\nAlimentation : 5 V par USB-C.\nLa carte consomme 9 W en charge.\nLa carte est verte et consomme peu.';
    expect(verifierProposition(page, { reponse: 'Elle consomme 5 V.', valeur: 5, unite: 'V', extrait: 'Alimentation : 5 V par USB-C.' }, SITE, q)).toEqual({ rejet: VALEUR_AUTRE_SORTE });
    expect(verifierProposition(page, { reponse: 'Elle consomme peu.', extrait: 'La carte est verte et consomme peu.' }, SITE, q)).toEqual({ rejet: SANS_VALEUR_ATTENDUE });
    const garde = verifierProposition(page, { reponse: 'Elle consomme 9 W en charge.', extrait: 'La carte consomme 9 W en charge.' }, SITE, q);
    expect('fait' in garde && garde.fait.valeur?.affichage).toBe('9 W');
    const pneus = analyserQuestion('Quelle pression pour les pneus de ma voiture ?');
    const pagePneus = 'Pneus (page inventée)\nAjoutez 0,2 bar en charge.\nPression à froid : 2,3 bar.';
    expect(verifierProposition(pagePneus, { reponse: '0,2 bar.', valeur: '0,2', unite: 'bar', extrait: 'Ajoutez 0,2 bar en charge.' }, SITE, pneus)).toEqual({ rejet: VALEUR_HORS_ORDRE });
  });

  it('fusible : la ligne citée doit nommer le circuit demandé', () => {
    const q = analyserQuestion('Quel fusible pour la clim de ma voiture ?');
    const page = 'Fusibles de l’Exemple Auto (page inventée)\nF5 5 A Pompe à carburant\nF30 15 A Climatisation';
    expect(verifierProposition(page, { reponse: 'Fusible de 5 A.', valeur: 5, unite: 'A', extrait: 'F5 5 A Pompe à carburant' }, SITE, q)).toEqual({ rejet: PAS_LE_CIRCUIT });
    expect('fait' in verifierProposition(page, { reponse: 'Fusible de 15 A.', valeur: 15, unite: 'A', extrait: 'F30 15 A Climatisation' }, SITE, q)).toBe(true);
    expect(formeDeReponse('F12 Lève-vitres avant, éclairage', sorte('Quel fusible pour les lève-vitres ?'))).toBeNull();
    expect(formeDeReponse('F11 Condamnation des portes', sorte('Quel fusible pour les lève-vitres ?'))).toBe(PAS_LE_CIRCUIT);
  });

  it('un endroit, un usage, une différence, une définition : la phrase citée doit en avoir la forme', () => {
    expect(formeDeReponse('Branchez un lecteur pour lire les codes du véhicule.', sorte('Où est la prise OBD sur ma voiture ?'))).toBe(PAS_UN_ENDROIT);
    expect(formeDeReponse('La prise est sous le volant, à gauche.', sorte('Où est la prise OBD sur ma voiture ?'))).toBeNull();
    expect(formeDeReponse('La vanne peut se colmater par la suie.', sorte('À quoi sert la vanne EGR ?'))).toBe(PAS_UN_USAGE);
    expect(formeDeReponse('La vanne EGR sert à renvoyer une partie des gaz vers l’admission.', sorte('À quoi sert la vanne EGR ?'))).toBeNull();
    const diff = sorte('Quelle est la différence entre un NEMA 17 et un NEMA 23 ?');
    expect(formeDeReponse('Le NEMA 23 est plus gros.', diff)).toBe(PAS_LES_DEUX);
    expect(formeDeReponse('Un NEMA 17 a une bride de 42 mm, un NEMA 23 de 57 mm.', diff)).toBeNull();
    expect(formeDeReponse('Outil pour calculer la cote de votre véhicule.', sorte('C’est quoi un calculateur moteur ?'))).toBe(PAS_LE_SUJET);
    expect(formeDeReponse('Le pont racleur sert à extraire les boues.', sorte('À quoi sert un pont en H ?'))).toBe(PAS_LE_SUJET);
    expect(formeDeReponse('Un pont en H sert à inverser le sens d’un moteur.', sorte('À quoi sert un pont en H ?'))).toBeNull();
  });

  it('une explication ne garde pas un nombre trouvé au passage comme « la réponse »', () => {
    const q = analyserQuestion('C’est quoi le niveau logique d’une carte ?');
    const page = 'Automates (page inventée)\nLe niveau logique haut demande une tension d’au moins 11 V sur cette entrée.';
    const r = verifierProposition(page, { reponse: 'Le niveau logique est de 11 V.', valeur: 11, unite: 'V', extrait: 'Le niveau logique haut demande une tension d’au moins 11 V sur cette entrée.' }, SITE, q);
    expect('fait' in r && r.fait.valeur).toBeUndefined();
  });
});

describe('b. les mots à deux sens : le domaine dans la recherche et dans la page', () => {
  it('garde une expression entière et ajoute le domaine aux requêtes', () => {
    expect(motsDeLaQuestion('À quoi sert un pont en H ?')).toEqual(['pont en H']);
    expect(motsDeLaQuestion('Comment marche un moteur pas à pas ?')).toEqual(['moteur pas à pas']);
    const requetes = requetesSavoir(analyserQuestion('À quoi sert un pont en H ?'));
    expect(requetes[0]).toBe('pont en H électronique');
    expect(requetes.some((r) => /H-bridge electronics/.test(r))).toBe(true);
    expect(requetesSavoir(analyserQuestion('Pourquoi ma buse se bouche ?'))[0]).toMatch(/buse .*impression 3D/);
    // Une référence précise dit déjà le domaine.
    expect(requetesSavoir(analyserQuestion('Quel couple pour un servomoteur MG996R ?'))[0]).not.toMatch(/robotics/);
    // Avec la voiture de la fiche devant, rien à ajouter ; sans elle, « voiture ».
    expect(requetesSavoir(analyserQuestion('À quoi sert la vanne EGR ?'))[0]).toMatch(/voiture/);
    expect(requetesSavoir(analyserQuestion('À quoi sert la vanne EGR ?'), 'Exemple Auto Modèle 5')[0]).not.toMatch(/voiture/);
  });

  it('une page qui ne parle pas du domaine, ou d’une autre référence, est écartée', async () => {
    const remplir = (phrase: string): string => Array.from({ length: 60 }, () => phrase).join('\n');
    const station = `Station d’épuration (page inventée)\nLe pont en H de la station sert à extraire les boues du bassin.\n${remplir('Le bassin de décantation reçoit les eaux usées de la commune avant le rejet en rivière.')}`;
    const montage = `Montage (page inventée)\nUn pont en H sert à inverser le sens d’un moteur avec quatre transistors.\n${remplir('Le circuit commande le moteur avec des transistors, une diode et une tension de 12 volts.')}`;
    expect(pageDuDomaine(station, 'electronique')).toBe(false);
    expect(pageDuDomaine(montage, 'electronique')).toBe(true);
    const pages: FaussePage[] = [
      { url: 'https://eau.test/station', niveau: 'site', texte: station },
      { url: 'https://montage.test/pont', niveau: 'site', texte: montage },
    ];
    const web = fauxWeb({
      pages,
      modele: (_s, d) =>
        JSON.stringify({
          faits: [d.includes('eau.test') ? { reponse: 'Il sert à extraire les boues.', extrait: 'Le pont en H de la station sert à extraire les boues du bassin.' } : { reponse: 'Il sert à inverser le sens d’un moteur.', extrait: 'Un pont en H sert à inverser le sens d’un moteur avec quatre transistors.' }],
        }),
    });
    const r = await chercherSavoir({ question: 'À quoi sert un pont en H ?' }, web);
    expect(r.produit!.journal!.ecartes).toContainEqual({ url: 'https://eau.test/station', raison: ECART_HORS_DOMAINE });
    expect(r.produit!.faits.map((f) => f.source.url)).toEqual(['https://montage.test/pont']);

    const q = analyserQuestion('Quel couple pour un servomoteur EX996R ?');
    expect(pageNommeLesReferences('Servomoteur EX-996R : couple 10 kg·cm.', q)).toBe(true);
    expect(pageNommeLesReferences('Servomoteur AB90 : couple 2,5 kg·cm.', q)).toBe(false);
    const autre = fauxWeb({ pages: [{ url: 'https://servo.test/ab90', niveau: 'specialise', texte: 'Servomoteur AB90 (page inventée)\nCouple du servomoteur : 2,5 kg·cm.' }] });
    const r2 = await chercherSavoir({ question: 'Quel couple pour un servomoteur EX996R ?' }, autre);
    expect(r2.produit!.journal!.ecartes).toContainEqual({ url: 'https://servo.test/ab90', raison: ECART_PAS_LA_REFERENCE });
    expect(r2.produit!.faits).toEqual([]);
  });
});

describe('c. « Sûr » : une source sûre ET une valeur de la sorte attendue', () => {
  const fait: FaitSavoir = { reponse: '5 V', valeur: v('5 V'), extrait: 'Alimentation : 5 V', source: OFFICIEL };

  it('une marche en dessous quand la valeur n’est pas de la sorte attendue', () => {
    expect(evaluerFaits([fait]).confiance).toBe('sur');
    expect(evaluerFaits([fait], { sorteAttendue: () => true }).confiance).toBe('sur');
    const e = evaluerFaits([fait], { sorteAttendue: () => false });
    expect(e.confiance).toBe('probable');
    expect(e.raison).toBe(RAISON_PAS_LA_SORTE);
  });

  it('dans la recherche : le site du fabricant qui donne une tension pour une consommation n’est plus « Sûr »', async () => {
    const page: FaussePage = { url: 'https://officiel.test/carte', niveau: 'officiel', texte: 'Carte Raspberry Exemple (page inventée)\nLa carte Raspberry Exemple s’alimente en 5 V et consomme 9 W en charge.' };
    const web = fauxWeb({ pages: [page], modele: () => JSON.stringify({ faits: [{ reponse: 'Elle consomme 5 V.', valeur: 5, unite: 'V', extrait: 'La carte Raspberry Exemple s’alimente en 5 V et consomme 9 W en charge.' }] }) });
    const r = await chercherSavoir({ question: 'Combien consomme une carte Raspberry Exemple ?' }, web);
    // La tension est jetée ; la règle sans modèle lit la puissance sur la même ligne.
    expect(r.produit!.faits.map((f) => f.valeur?.affichage)).toEqual(['9 W']);
    expect(r.produit!.evaluation.confiance).toBe('sur');
    // Un choix (« quel driver ») n'a pas de sorte de valeur à contrôler : jamais « Sûr ».
    const choix: FaussePage = { url: 'https://officiel.test/driver', niveau: 'officiel', texte: 'Driver Exemple (page inventée)\nLe driver Exemple pour moteur pas à pas accepte 2 A par phase.' };
    const web2 = fauxWeb({ pages: [choix], modele: () => JSON.stringify({ faits: [{ reponse: 'Le driver Exemple, 2 A par phase.', valeur: 2, unite: 'A', extrait: 'Le driver Exemple pour moteur pas à pas accepte 2 A par phase.' }] }) });
    const r2 = await chercherSavoir({ question: 'Quel driver pour un moteur pas à pas ?' }, web2);
    expect(r2.produit!.evaluation.confiance).toBe('probable');
  });
});

describe('d. une phrase en langue étrangère n’est jamais montrée telle quelle', () => {
  it('reconnaît une autre langue, sans se tromper sur une ligne de tableau', () => {
    expect(estLangueEtrangere('It can heat up to 100 °C, broadening the range of printable materials.')).toBe(true);
    expect(estLangueEtrangere('Температура стола 60 °C')).toBe(true);
    expect(estLangueEtrangere('La buse peut chauffer jusqu’à 260 °C.')).toBe(false);
    expect(estLangueEtrangere('F30 15 A Climatisation')).toBe(false);
    expect(estLangueEtrangere('Stall torque 9.4 kg·cm (4.8 V)')).toBe(false);
  });

  it('page étrangère : la phrase française du modèle ou la valeur, jamais l’extrait ; sinon rien', () => {
    const q = analyserQuestion('Pourquoi mon imprimante 3D chauffe mal ?');
    const page = 'Printer (invented page)\nThe heater of the printer is weak when the fan is at full speed and the nozzle is not insulated.';
    const extrait = 'The heater of the printer is weak when the fan is at full speed and the nozzle is not insulated.';
    expect(verifierProposition(page, { reponse: '', extrait }, SITE, q)).toEqual({ rejet: LANGUE_ETRANGERE });
    expect(verifierProposition(page, { reponse: 'The heater is weak.', extrait }, SITE, q)).toEqual({ rejet: LANGUE_ETRANGERE });
    const garde = verifierProposition(page, { reponse: 'Le chauffage est faible quand le ventilateur tourne à fond.', extrait }, SITE, q);
    expect('fait' in garde).toBe(true);
    if (!('fait' in garde)) return;
    const trouve = { question: 'Pourquoi mon imprimante 3D chauffe mal ?', analyse: q, element: null, faits: [garde.fait], evaluation: evaluerFaits([garde.fait]), dangereux: null, pages: [SITE.url], requetes: [], issue: 'trouve' as const };
    const gabarit = gabaritReponse(trouve);
    expect(gabarit).not.toContain('heater');
    expect(gabarit).toContain('Le chauffage est faible');
    expect(verifierRedaction('The heater of the printer is weak when the fan is at full speed.', trouve)).toBe('réponse dans une autre langue que le français');
    expect(verifierRedaction('Le chauffage est faible quand le ventilateur tourne à fond.', trouve)).toBeNull();
  });
});
