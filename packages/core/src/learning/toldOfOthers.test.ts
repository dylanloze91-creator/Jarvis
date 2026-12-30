import { describe, expect, it } from 'vitest';
import { tellsOfOthers } from './saidFacts.js';

// Carte 04o — phrases inventées. Il raconte ce que fait ou dit quelqu'un d'autre : rien ne doit partir.
const RACONTE = [
  'mon voisin se lève à 4 heures tous les jours, il met deux réveils',
  'ma mère, elle, annule toujours ses rappels',
  'mon voisin se lève à 4 heures tous les jours il met deux réveils',
  'ma sœur met toujours trois minuteurs quand elle cuisine',
  'mon collègue lance Spotify dès qu’il arrive au bureau',
  'mon frère éteint son PC tous les soirs à 22 heures',
  'ma femme note tout dans son carnet',
  'mon père ferme toutes les fenêtres avant de partir',
  'ma copine supprime ses listes de courses chaque dimanche',
  'mon patron envoie des mails à minuit',
  'mon fils joue de la guitare, il monte le son à fond',
  'le chien de mon voisin aboie dès que le réveil sonne',
  'mes parents coupent le chauffage la nuit',
  'hier ma tante a vidé toute sa liste de courses',
  'mon cousin imprime des figurines toute la journée',
  'mon ami m’a dit d’éteindre la lumière avant de partir',
  'Paul m’a dit d’éteindre le PC',
  'Ma voisine m’a demandé de couper la musique hier soir',
  'mon pote m’a dit : crée-moi un site de voyage',
  'mon pote m’a dit « crée-moi un site de voyage »',
  'j’ai dit à ma femme de mettre un réveil à 6 heures',
  'mon chef m’a répété de lancer la sauvegarde tous les vendredis',
  'ma mère m’a écrit : rappelle-moi ce soir',
  'quelqu’un m’a dit de redémarrer la box',
  'mon voisin, tous les matins, il met la radio à fond',
  'mon frère arrive à 18 heures',
  'ma grand-mère règle son réveil sur 5 heures, elle ne dort presque pas',
  'mon collègue disait que son minuteur ne sonne jamais',
  'les gens mettent des rappels pour tout',
  'mon mari a supprimé toutes ses notes par erreur',
  // Mesure du testeur : ce qu'un autre attend de lui, et Jarvis pris à témoin.
  'ma cheffe veut que je vide tout mon dossier de l’an passé, tu te rends compte',
  'mon propriétaire exige que je repeigne tout, tu vois le genre',
  'mes parents voudraient que je vende la voiture, t’imagines',
  'mon coloc demande que je coupe le chauffage la nuit, tu vois le genre',
];

// Une demande, une question, ou un doute : le chemin d'avant.
const DEMANDE = [
  'mon frère arrive à 18 heures, rappelle-le-moi',
  'mon frère arrive à 18 heures rappelle-le-moi',
  'mon frère arrive à 18 heures mets un rappel à 17 heures',
  'mon frère arrive à 18 heures, mets un rappel',
  'ma mère dort, baisse le son',
  'ma mère dort, moins fort',
  'ma mère veut que tu mettes un réveil à 7 heures',
  'mon fils veut écouter du Disney',
  'ma femme a besoin d’un rappel pour ses médicaments à 8 heures',
  'mon voisin se lève à quelle heure ?',
  'est-ce que mon frère a appelé',
  'mets un réveil à 4 heures',
  'réveil à 7 heures',
  'un minuteur de 10 minutes',
  'mon PC plante tous les soirs',
  'la musique est trop forte',
  'Spotify est lent',
  'il faut que j’appelle ma mère à 18 heures',
  'il pleut',
  'il met deux réveils',
  'je voudrais un réveil comme celui de mon voisin',
  'rappelle-moi que mon voisin se lève à 4 heures',
  'ma sœur arrive, dis-lui bonjour',
  'mon père m’a dit de prendre mes médicaments, rappelle-le-moi à 8 heures',
  'imagine que mon voisin met dix réveils',
  'ma mère m’a dit que tu pouvais régler le chauffage',
  'ajoute du lait à la liste de ma femme',
  'annule les rappels de ma mère',
  'bonjour',
  'j’ai mis un réveil à 6 heures hier',
  'ma fille dort, coupe la musique s’il te plaît',
  'mon frère vient demain, n’oublie pas de me le rappeler',
  // « Veut que tu… » s'adresse à Jarvis ; une envie suivie d'un ordre reste une demande.
  'ma femme veut que tu baisses le son',
  // Relecture : sans prendre Jarvis à témoin, ce qu'un proche attend de lui peut être une demande.
  'ma femme veut que je mette un minuteur de dix minutes',
  // Seconde relecture : « tu vois » en fin de phrase est un tic, pas une prise à témoin.
  'ma femme veut que je mette un minuteur de dix minutes, tu vois',
  'mon fils veut que je lui mette de la musique',
  'ma fille veut qu’on écoute de la musique douce',
  'le médecin demande que je note ma tension tous les jours',
  'mon chef veut que je l’appelle demain, rappelle-le-moi',
  'tu te rends compte de l’heure, mets un réveil',
];

describe('raconter ce que fait ou dit quelqu’un d’autre (carte 04o)', () => {
  it.each(RACONTE)('« %s » : il raconte', (said) => {
    expect(tellsOfOthers(said)).toBe(true);
  });
  it.each(DEMANDE)('« %s » : pas un récit, le chemin d’avant', (said) => {
    expect(tellsOfOthers(said)).toBe(false);
  });
});
