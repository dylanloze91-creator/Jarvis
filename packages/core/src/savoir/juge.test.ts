/**
 * Suite des règles du 3 décembre 2026 : la valeur que le modèle range mal, le paragraphe recopié en
 * entier, et le juge (question oui/non au modèle local). Pages et questions **inventées pour les essais**.
 */
import { describe, expect, it } from 'vitest';
import { fauxWeb, type FaussePage } from './fauxWeb.testkit.js';
import { aJuger } from './attendu.js';
import { demandeDePiece, estQuestionSavoir } from './questions.js';
import { consigneJugeSavoir, demandeJugeSavoir, lireJugeSavoir, PRIX_AUTRE_MODELE, prixDuBonModele, REJET_DU_JUGE, resserrerExtrait, verifierProposition } from './lecture.js';
import { analyserQuestion } from './questions.js';
import { chercherSavoir } from './recherche.js';
import type { SourceSavoir } from './sources.js';
import { EXTRAIT_MAL_TAILLE } from './verification.js';

const SITE: SourceSavoir = { url: 'https://site-un.test/page', titre: 'Page inventée', niveau: 'site' };

describe('ce que le modèle range dans « valeur »', () => {
  it('une question qui n’attend pas de valeur : « H7 » ou « GPIO21 » ne fait pas jeter la phrase', () => {
    const q = analyserQuestion('Quelle ampoule pour les feux de croisement de ma voiture ?');
    const page = 'Ampoules de l’Exemple Auto (page inventée)\nL’ampoule de feu de croisement de l’Exemple Auto est une H7.';
    const r = verifierProposition(page, { reponse: 'C’est une H7.', valeur: 'H7', unite: '', extrait: 'L’ampoule de feu de croisement de l’Exemple Auto est une H7.' }, SITE, q);
    expect('fait' in r && r.fait.reponse).toBe('C’est une H7.');
    expect('fait' in r && r.fait.valeur).toBeUndefined();
  });

  it('une valeur attendue, écrite avec une unité illisible : cherchée dans la phrase citée', () => {
    const q = analyserQuestion('Combien coûte une carte Exemple S9 ?');
    const page = 'Carte Exemple S9 (page inventée)\nLa carte Exemple S9 est vendue 12,90 € pièce.\nCarte Exemple S9 : $14.50 aux États-Unis.';
    const euros = verifierProposition(page, { reponse: 'Elle coûte 12,90 €.', valeur: '12,90', unite: 'euros TTC pièce', extrait: 'La carte Exemple S9 est vendue 12,90 € pièce.' }, SITE, q);
    expect('fait' in euros && euros.fait.valeur?.affichage).toBe('12,9 €');
    // Aucune valeur de la sorte attendue dans la phrase : jetée, jamais convertie ni devinée.
    expect('rejet' in verifierProposition(page, { reponse: 'Elle coûte 14,50 $.', valeur: 14.5, unite: '$', extrait: 'Carte Exemple S9 : $14.50 aux États-Unis.' }, SITE, q)).toBe(true);
  });
});

describe('le paragraphe recopié en entier', () => {
  const remplissage = 'La carte Exemple S9 existe en trois couleurs et se range dans une boîte en carton recyclé fournie avec une notice en six langues. ';
  const page = `Carte Exemple S9 (page inventée)\n${remplissage}${remplissage}La carte Exemple S9 consomme 2 W au repos. ${remplissage}`;
  const paragraphe = `${remplissage}${remplissage}La carte Exemple S9 consomme 2 W au repos. ${remplissage}`.trim();

  it('la phrase du paragraphe qui porte la seule valeur attendue est gardée', () => {
    const q = analyserQuestion('Combien consomme une carte Exemple S9 ?');
    expect(resserrerExtrait(page, paragraphe, q)).toBe('La carte Exemple S9 consomme 2 W au repos.');
    const r = verifierProposition(page, { reponse: 'Elle consomme 2 W au repos.', valeur: 2, unite: 'W', extrait: paragraphe }, SITE, q);
    expect('fait' in r && r.fait.extrait).toBe('La carte Exemple S9 consomme 2 W au repos.');
  });

  it('un paragraphe qui n’est pas dans la page, ou sans phrase qui réponde, reste jeté', () => {
    const q = analyserQuestion('Combien consomme une carte Exemple S9 ?');
    expect(resserrerExtrait(page, `${paragraphe} Phrase ajoutée par le modèle.`, q)).toBeNull();
    const sans = `${remplissage}${remplissage}${remplissage}`.trim();
    expect(verifierProposition(page, { reponse: 'Elle consomme peu.', extrait: sans }, SITE, q)).toEqual({ rejet: EXTRAIT_MAL_TAILLE });
  });
});

describe('e. le juge : une question oui/non au modèle local', () => {
  it('lit oui, non, et rien d’autre', () => {
    expect(lireJugeSavoir('non')).toBe(false);
    expect(lireJugeSavoir(' Non. La phrase parle d’autre chose.')).toBe(false);
    expect(lireJugeSavoir('"oui"')).toBe(true);
    expect(lireJugeSavoir('yes')).toBe(true);
    expect(lireJugeSavoir('{"answer": "non"}')).toBe(false);
    expect(lireJugeSavoir('{ "avis": "oui" }')).toBe(true);
    expect(lireJugeSavoir('{}')).toBeNull();
    expect(lireJugeSavoir('peut-être')).toBeNull();
    expect(lireJugeSavoir('')).toBeNull();
    expect(demandeJugeSavoir('Où est la prise ?', 'Exemple Auto', 'Sous le volant.')).toContain('Sentence: """Sous le volant."""');
  });

  const pages: FaussePage[] = [
    { url: 'https://garage-un.test/freins', niveau: 'site', texte: 'Freins de l’Exemple Auto (page inventée)\nLe changement des plaquettes de frein coûte cher chez un garagiste.' },
    { url: 'https://garage-deux.test/freins', niveau: 'site', texte: 'Freins de l’Exemple Auto (page inventée)\nPour changer les plaquettes de frein, démontez la roue puis repoussez le piston de l’étrier.' },
  ];
  const lecture = (demande: string): string =>
    JSON.stringify({
      faits: [
        demande.includes('garage-un')
          ? { reponse: 'Le changement coûte cher.', extrait: 'Le changement des plaquettes de frein coûte cher chez un garagiste.' }
          : { reponse: 'Il faut démonter la roue puis repousser le piston.', extrait: 'Pour changer les plaquettes de frein, démontez la roue puis repoussez le piston de l’étrier.' },
      ],
    });
  const modele = (avis: (demande: string) => string) => (systeme: string, demande: string) => (systeme === consigneJugeSavoir() ? avis(demande) : lecture(demande));
  const QUESTION = 'Comment changer les plaquettes de frein ?';

  it('sans le juge, les deux phrases sont gardées ; avec lui, un « non » clair jette', async () => {
    const sans = await chercherSavoir({ question: QUESTION }, fauxWeb({ pages, modele: modele(() => 'non') }));
    expect(sans.produit!.faits).toHaveLength(2);
    const avec = await chercherSavoir({ question: QUESTION }, { ...fauxWeb({ pages, modele: modele((d) => (d.includes('coûte cher') ? 'non' : 'oui')) }), juge: true });
    expect(avec.produit!.faits.map((f) => f.source.url)).toEqual(['https://garage-deux.test/freins']);
    expect(avec.produit!.journal!.lectures.flatMap((l) => l.rejets)).toEqual([REJET_DU_JUGE]);
  });

  it('un juge muet, illisible ou en erreur ne fait rien perdre', async () => {
    for (const avis of ['', 'je ne sais pas']) {
      const r = await chercherSavoir({ question: QUESTION }, { ...fauxWeb({ pages, modele: modele(() => avis) }), juge: true });
      expect(r.produit!.faits).toHaveLength(2);
    }
    const web = fauxWeb({ pages, modele: lecture.length ? (s, d) => (s === consigneJugeSavoir() ? (() => { throw new Error('modèle arrêté'); })() : lecture(d)) : undefined });
    const r = await chercherSavoir({ question: QUESTION }, { ...web, juge: true });
    expect(r.produit!.faits).toHaveLength(2);
  });
});

describe('le juge ne relit que les questions sans règle de forme', () => {
  it('« comment », « c’est quoi », « est-ce que ça existe » : oui ; valeur, fusible, endroit, usage, cause : non', () => {
    const juge = (q: string) => aJuger(analyserQuestion(q).sorte!);
    expect(juge('Comment changer les plaquettes de frein ?')).toBe(true);
    expect(juge('C’est quoi la charge utile d’un robot ?')).toBe(true);
    expect(juge('Est-ce que ça existe, un servo qui fait un tour complet ?')).toBe(true);
    expect(juge('Quel fusible pour la clim de ma voiture ?')).toBe(false);
    expect(juge('Quelle tension pour un servo Exemple ?')).toBe(false);
    expect(juge('Où est la prise OBD sur ma voiture ?')).toBe(false);
    expect(juge('À quoi sert un encodeur sur un moteur ?')).toBe(false);
    expect(juge('Pourquoi ma buse se bouche ?')).toBe(false);
  });

  it('une question de valeur n’appelle jamais le juge', async () => {
    let appels = 0;
    const page: FaussePage = { url: 'https://servo.test/ex', niveau: 'site', texte: 'Servo Exemple (page inventée)\nLe servo Exemple s’alimente sous une tension de 5 V.' };
    const web = fauxWeb({
      pages: [page],
      modele: (s) => {
        if (s === consigneJugeSavoir()) {
          appels += 1;
          return '{"avis":"non"}';
        }
        return JSON.stringify({ faits: [{ reponse: 'Il s’alimente en 5 V.', valeur: 5, unite: 'V', extrait: 'Le servo Exemple s’alimente sous une tension de 5 V.' }] });
      },
    });
    const r = await chercherSavoir({ question: 'Quelle tension pour un servo Exemple ?' }, { ...web, juge: true });
    expect(appels).toBe(0);
    expect(r.produit!.faits.map((f) => f.valeur?.affichage)).toEqual(['5 V']);
  });
});

describe('un prix : celui du modèle demandé, pas du voisin', () => {
  it('la ligne citée doit nommer les repères de modèle de la question', () => {
    const q = analyserQuestion('Combien coûte une imprimante 3D Exemple Z3 SE ?');
    expect(prixDuBonModele('199,00 € Exemple Z3 SE - Imprimante 3D', q)).toBe(true);
    expect(prixDuBonModele('292,40 € Exemple - Z3 KE - Imprimante 3D', q)).toBe(false);
    const page = 'Boutique (page inventée)\n292,40 € Exemple - Z3 KE - Imprimante 3D\n199,00 € Exemple Z3 SE - Imprimante 3D';
    expect(verifierProposition(page, { reponse: 'Elle coûte 292,40 €.', valeur: '292,40', unite: '€', extrait: '292,40 € Exemple - Z3 KE - Imprimante 3D' }, SITE, q)).toEqual({ rejet: PRIX_AUTRE_MODELE });
    expect('fait' in verifierProposition(page, { reponse: 'Elle coûte 199 €.', valeur: 199, unite: '€', extrait: '199,00 € Exemple Z3 SE - Imprimante 3D' }, SITE, q)).toBe(true);
  });
});

describe('une question générale se cherche sans le modèle de la fiche', () => {
  it('« à quoi sert », « c’est quoi », « comment marche » sans « mon / ma » : générale', () => {
    const g = (q: string) => analyserQuestion(q).sorte!.generale;
    expect(g('À quoi sert la vanne EGR ?')).toBe(true);
    expect(g('C’est quoi un calculateur moteur ?')).toBe(true);
    expect(g('Comment marche un alternateur ?')).toBe(true);
    expect(g('Comment marche mon imprimante ?')).toBe(false);
    expect(g('Quel fusible pour la clim de ma voiture ?')).toBe(false);
    expect(g('Comment changer les plaquettes de frein ?')).toBe(false);
  });

  it('la requête ne porte pas la voiture de la fiche, et une page générale n’est pas écartée', async () => {
    const page: FaussePage = { url: 'https://meca.test/egr', niveau: 'site', texte: 'La vanne EGR (page inventée)\nLa vanne EGR sert à renvoyer une partie des gaz d’échappement vers l’admission du moteur de la voiture.' };
    const web = fauxWeb({ pages: [page], modele: () => JSON.stringify({ faits: [{ reponse: 'Elle renvoie une partie des gaz d’échappement vers l’admission.', extrait: 'La vanne EGR sert à renvoyer une partie des gaz d’échappement vers l’admission du moteur de la voiture.' }] }) });
    const element = { rubrique: 'vehicules' as const, id: 'modele-5', nom: 'Modèle 5', contexte: 'Exemple Auto Modèle 5 2016' };
    const r = await chercherSavoir({ question: 'À quoi sert la vanne EGR ?', element }, web);
    expect(r.produit!.requetes[0]).toBe('vanne EGR voiture à quoi ça sert');
    expect(r.produit!.requetes.join(' ')).not.toContain('Exemple Auto');
    expect(r.produit!.faits).toHaveLength(1);
  });
});

describe('une pièce demandée comme un ordre', () => {
  it('« trouve une pompe à eau pour ma voiture » devient une question de savoir', () => {
    expect(demandeDePiece('trouve une pompe a eau pour ma voiture')).toBe('Quelle référence de pompe a eau pour ma voiture ?');
    expect(demandeDePiece('Jarvis, cherche-moi une buse pour mon imprimante 3D.')).toBe('Quelle référence de buse pour mon imprimante 3D ?');
    expect(demandeDePiece('Il me faut des plaquettes de frein pour ma voiture')).toBe('Quelle référence de plaquettes de frein pour ma voiture ?');
    for (const q of ['trouve une pompe a eau pour ma voiture', 'cherche une buse pour mon imprimante 3D']) expect(estQuestionSavoir(demandeDePiece(q)!)).toBe(true);
  });

  it('les autres ordres ne changent pas', () => {
    for (const q of ['trouve le fichier facture.pdf', 'cherche une chanson pour ma soirée', 'trouve un restaurant pour ce soir', 'cherche sur Internet la météo à Lyon', 'ouvre le bloc-notes']) {
      const p = demandeDePiece(q);
      expect(p === null || !estQuestionSavoir(p)).toBe(true);
    }
    expect(demandeDePiece('trouve un fichier pour mon dossier de travail') === null || !estQuestionSavoir(demandeDePiece('trouve un fichier pour mon dossier de travail')!)).toBe(true);
  });
});
