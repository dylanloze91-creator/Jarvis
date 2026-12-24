import { describe, expect, it } from 'vitest';
import type { OrchestraTeam } from './orchestraTeams.js';
import { missingInfoQuestion } from './textQuestion.js';

const ask = (reply: string, request: string, team?: OrchestraTeam) => missingInfoQuestion(reply, { request, ...(team ? { team } : {}) });

describe('une question écrite en texte vaut `demander_precision`', () => {
  const ASKED: [OrchestraTeam, string, string][] = [
    ['concentration', 'Bloque ce site.', 'Quel site souhaitez-vous bloquer ?'],
    ['pc', "Ferme l'appli.", 'Quel logiciel souhaitez-vous fermer ?'],
    ['conversation', "Ouvre l'appli.", 'Quel programme voulez-vous ouvrir ?'],
    ['fichiers', 'Supprime le fichier.', 'D’accord. Lequel veux-tu supprimer ?'],
    ['fichiers', "Déplace-le dans l'autre dossier.", 'Quel est l’autre dossier ?'],
    ['fichiers', 'Déplace le devis.', 'Dans quel dossier dois-je le mettre ?'],
    ['google', 'envoi le mél a qui tu sé', 'À qui dois-je envoyer ce mail ?'],
    ['google', 'Envoie un mail.', 'Je peux le préparer. Tu veux l’envoyer à qui ?'],
    ['pc', 'ferme le truc', 'Vous voulez fermer **quel programme** ?'],
    ['concentration', 'bloque le site', 'Pourrais-tu me préciser l’adresse du site ?'],
    ['concentration', 'bloque le site', 'Précise-moi le nom du site à bloquer.'],
    ['web', 'Quel temps fait-il ?', 'Pour quelle ville ?'],
    ['musique', 'Mets de la musique.', 'Que veux-tu écouter ?'],
    ['fichiers', 'range la facture', 'Où ?'],
    ['fichiers', 'cherche les photos', 'Pourriez-vous me dire dans quel dossier vous souhaitez que je commence ?'],
    ['concentration', 'Lance le mode concentration', 'Combien de minutes veux-tu que cela dure ?'],
    ['fichiers', 'supprime le fichier', 'Lequel veux-tu supprimer ? Donne-moi son nom exact.'],
  ];
  it.each(ASKED)('%s : « %s » → « %s »', (team, request, reply) => {
    expect(ask(reply, request, team)).not.toBeNull();
  });

  it('les choix écrits dans le texte sont gardés', () => {
    expect(ask('Quel dossier ? Bureau, Documents ou Images ?', 'Range la facture.', 'fichiers')).toEqual({
      question: 'Quel dossier ?',
      choices: ['Bureau', 'Documents', 'Images'],
    });
    expect(ask('Le Bureau ou Documents ?', 'Crée un dossier Vacances', 'fichiers')?.choices).toEqual(['Le Bureau', 'Documents']);
    expect(ask('Lequel veux-tu ouvrir ?\n- Steam\n- **OBS Studio**', "Ouvre l'appli", 'pc')).toEqual({
      question: 'Lequel veux-tu ouvrir ?',
      choices: ['Steam', 'OBS Studio'],
    });
    expect(ask('Lequel ?\n1. a\n2. b\n3. c\n4. d', "Ouvre l'appli", 'pc')?.choices).toEqual([]);
  });

  const NOT_ASKED: [OrchestraTeam, string, string][] = [
    // Politesses et offres.
    ['pc', 'Ferme Discord', 'Discord est introuvable. Autre chose ?'],
    ['pc', 'Ferme Discord', 'Souhaitez-vous que je ferme autre chose ?'],
    ['pc', 'Ouvre Zorglub', 'Je ne le trouve pas. Tu veux que je cherche un autre nom ?'],
    ['pc', 'Ferme Discord', 'Quel autre programme veux-tu fermer ?'],
    ['fichiers', 'trouve le devis', 'Le voici. Que veux-tu que je fasse ensuite ?'],
    ['pc', 'Ferme Discord', 'Je continue ou pas ?'],
    ['pc', 'Ferme Discord', 'Discord est fermé.'],
    ['google', 'Regarde mes mails', 'Voulez-vous que je cherche un mail précis ou que je montre les derniers ?'],
    ['pc', 'Allume le salon', 'Je ne pilote pas les lampes. Pouvez-vous me dire ce que je peux faire pour vous ?'],
    ['pc', 'Allume le salon', 'Je ne pilote pas les lampes. Que souhaitez-vous faire ?'],
    ['musique', 'Coupe le son', 'La musique est-elle coupée ou faut-il un changement ?'],
    ['pc', 'Mon PC rame', 'Il est chargé. Tu veux que je regarde quels programmes prennent le plus ?'],
    ['web', 'La météo à Lyon', 'Pourriez-vous me donner l’autorisation de chercher ?'],
    // Une vraie discussion.
    ['conversation', "J'ai passé une sale journée", 'Mince. Qu’est-ce que tu as fait ?'],
    ['conversation', 'Tu préfères les films ou les séries ?', 'Les films. Et toi, quel film préfères-tu ?'],
    ['conversation', 'Raconte-moi une histoire', 'Avec plaisir. Quel héros veux-tu ?'],
    ['conversation', 'Salut', 'Salut ! Que veux-tu faire ?'],
    ['code', "C'est quoi une boucle ?", 'Une répétition. Quel langage utilises-tu ?'],
  ];
  it.each(NOT_ASKED)('pas une précision : %s, « %s » → « %s »', (team, request, reply) => {
    expect(ask(reply, request, team)).toBeNull();
  });

  it('un morceau de phrase n’est pas un choix', () => {
    expect(ask('Tu l’envoies à qui ? Tu veux l’envoyer tout de suite ou tu préfères un brouillon ?', 'Envoie un mail', 'google')).toEqual({
      question: 'Tu l’envoies à qui ?',
      choices: [],
    });
  });

  it('une longue réponse qui finit par une question n’en est pas une', () => {
    expect(ask(`${'Voici ce que je sais du sujet. '.repeat(20)}Quel site ?`, 'bloque le site', 'concentration')).toBeNull();
  });

  it('sans équipe connue (enceinte) : seulement si la demande est un ordre', () => {
    expect(ask('Quel site souhaitez-vous bloquer ?', 'Bloque ce site.')).not.toBeNull();
    expect(ask('Et toi, quel film préfères-tu ?', "J'aime les vieux films")).toBeNull();
  });
});
