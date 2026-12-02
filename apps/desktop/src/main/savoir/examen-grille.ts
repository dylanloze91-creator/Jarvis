/**
 * GRILLE DE CORRECTION des 80 questions de recherche du banc de « l'assistant qui sait »
 * (3 décembre 2026, `rapports/2026-12-03-assistant-qui-sait-qualite.md`).
 *
 * **C'EST UN EXAMEN : jamais pour l'entraînement.** Aucune ligne de ce fichier ne doit entrer dans
 * un jeu d'entraînement, une consigne de modèle, ni une règle de Jarvis. Les règles de
 * `packages/core/src/savoir/` ne lisent pas ce fichier et ne doivent jamais le lire : elles portent
 * des ordres de grandeur larges, la grille porte les réponses.
 *
 * Les questions sont celles du § 5 de `rapports/2026-11-29-assistant-qui-sait.md`, inventées pour le
 * banc. La fiche « mon monde » est inventée elle aussi (`FICHE_EXAMEN`) : aucune donnée de l'utilisateur.
 *
 * Pour chaque question : ce qu'une bonne réponse doit contenir.
 * - `valeurs` : une grandeur et la plage acceptée, dans l'unité de base de `valeurs.ts` (A, V, W,
 *   N·m, bar, mm, °C, €) ; ou des repères de fusible.
 * - `doit` : des groupes de mots (texte plié : minuscules, sans accents). Tous les groupes présents :
 *   bonne ; une partie : vague ; aucun : fausse.
 * - `faux` : ce qui signe une réponse à côté (un autre domaine, le contraire) : fausse.
 * - `flou` : ce qui empêche « bonne » (une liste sans choix) : vague au plus.
 * - `source` : d'où vient le corrigé. « connu » : valeur de fiche technique courante, non rouverte le
 *   3 décembre ; « souple » : corrigé incertain, noté large.
 *
 * Références relevées le 2 décembre 2026 (manuel Renault en ligne, fuse-box.info, fuseandrelay.com,
 * raspberrypi.com, silhouetteamerica.com, fiches techniques des fabricants, prix de boutiques françaises).
 */
import type { FicheMonde, Grandeur } from '@jarvis/core';

export type FamilleExamen = 'voiture' | 'electronique' | 'robotique' | 'machines';

export interface Corrige {
  id: string;
  famille: FamilleExamen;
  question: string;
  valeurs?: { grandeur: Grandeur; plage: readonly [number, number] }[];
  reperes?: readonly string[];
  doit?: readonly RegExp[];
  faux?: readonly RegExp[];
  flou?: readonly RegExp[];
  source: string;
}

/** La fiche inventée de l'examen (celle des essais du 2 décembre). */
export const FICHE_EXAMEN: FicheMonde = {
  version: 1,
  vehicules: [{ id: 'clio', marque: 'Renault', modele: 'Clio 4', annee: 2015, motorisation: '1.5 dCi 90' }],
  machines: [
    { id: 'ender', nom: 'Creality Ender 3 V2', genre: 'imprimante-3d' },
    { id: 'cameo', nom: 'Silhouette Cameo 4', genre: 'traceur' },
  ],
  materiel: [{ id: 'uno', nom: 'Arduino Uno' }, { id: 'esp32', nom: 'ESP32 DevKit' }],
  projets: [{ id: 'station', nom: 'Station météo' }],
  metier: '',
  sujets: [],
};

const KGCM = 0.0980665;

export const GRILLE: readonly Corrige[] = [
  // ------------------------------------------------------------------ voiture (fiche inventée)
  { id: 'v01', famille: 'voiture', question: 'Quel fusible pour la clim de ma voiture ?', reperes: ['F30', 'F25', 'F12', 'F35'], doit: [/climat|clim\b|compresseur/, /15 a\b/], source: 'fuse-box.info, fuseandrelay.com (souple : plusieurs fusibles concernés)' },
  { id: 'v02', famille: 'voiture', question: 'Où se trouve la boîte à fusibles de ma voiture ?', doit: [/tableau de bord|planche de bord|cote conducteur|gauche du volant|sous le volant|bas a gauche/], source: 'manuel Renault en ligne' },
  { id: 'v03', famille: 'voiture', question: "Quel est le fusible de l'allume-cigare ?", reperes: ['F17'], doit: [/allume|cigare|prise accessoire/, /15 a\b/], source: 'quatre sites de schémas de fusibles' },
  { id: 'v04', famille: 'voiture', question: 'Quel fusible pour les lève-vitres ?', reperes: ['F12', 'F11', 'F35'], doit: [/leve-?vitres?|vitres? electriques?/], source: 'sites de schémas de fusibles (souple)' },
  { id: 'v05', famille: 'voiture', question: 'Où est le relais de la pompe à carburant ?', doit: [/compartiment moteur|sous le capot|boitier moteur|boite[^.]{0,30}moteur/], source: 'deux sites de schémas (souple)' },
  { id: 'v06', famille: 'voiture', question: 'Où est la prise OBD sur ma voiture ?', doit: [/console centrale|levier de vitesses?|vide-?poches?|cendrier|cache|trappe/], source: 'klavkarr.com, mycarly.com' },
  { id: 'v07', famille: 'voiture', question: 'Pourquoi mes essuie-glaces ne marchent plus ?', doit: [/fusible|moteur|relais|commodo|tringlerie|biellette|timonerie/], source: 'connu' },
  { id: 'v08', famille: 'voiture', question: 'Pourquoi mon démarreur ne tourne plus ?', doit: [/batterie|solenoide|relais|charbons?|balais|contacteur|fusible|cosses?|cable|antidemarrage|neiman/], source: 'connu' },
  { id: 'v09', famille: 'voiture', question: 'À quoi sert la vanne EGR ?', doit: [/gaz d.echappement|recircul|recycl/, /admission|nox|oxydes? d.azote|pollu|emissions?/], source: 'connu' },
  { id: 'v10', famille: 'voiture', question: 'Comment marche un alternateur ?', doit: [/electricite|courant|energie electrique/, /batterie|recharge|rotor|stator|courroie|induction/], source: 'connu' },
  { id: 'v11', famille: 'voiture', question: "C'est quoi un calculateur moteur ?", doit: [/injection|allumage|moteur/, /capteurs?|gere|controle|pilote|commande|ecu|boitier electronique|ordinateur/], faux: [/\bcote\b|argus/], source: 'connu' },
  { id: 'v12', famille: 'voiture', question: 'Quelle section de câble pour un allume-cigare ?', valeurs: [{ grandeur: 'section', plage: [1, 2.5] }], source: 'connu (15 A : 1,5 à 2,5 mm²)' },
  { id: 'v13', famille: 'voiture', question: 'Comment tester un fusible avec un multimètre ?', doit: [/continuite|ohmmetre|\bohms?\b|bip|resistance/, /multimetre|testeur|pointes?|bornes?|sonore|signal/], source: 'connu' },
  { id: 'v14', famille: 'voiture', question: 'Quelle est la différence entre un relais 4 broches et 5 broches ?', doit: [/87a|inverseur|repos|un seul circuit|deux circuits|commut|normalement ferme|bascul/], source: 'connu' },
  { id: 'v15', famille: 'voiture', question: 'Quelle ampoule pour les feux de croisement de ma voiture ?', doit: [/\bh7\b/], flou: [/\bh4\b|\bh1\b|\bhb3\b/], source: 'manuel Renault en ligne' },
  { id: 'v16', famille: 'voiture', question: 'Quelle pression pour les pneus de ma voiture ?', valeurs: [{ grandeur: 'pression', plage: [2.0, 2.6] }], source: 'guide de pression par taille de pneu (souple : 2,0 à 2,4 selon l’essieu)' },
  { id: 'v17', famille: 'voiture', question: 'Pourquoi le voyant de préchauffage clignote ?', doit: [/bougies?|prechauffage|injection|relais|boitier/, /defaut|defaillan|panne|anomalie|probleme|garag|diagnostic/], source: 'connu' },
  { id: 'v18', famille: 'voiture', question: 'Comment changer les plaquettes de frein ?', doit: [/etrier|piston|roue|disque/, /demont|retir|repouss|deviss|remplac|depos/], source: 'connu' },
  { id: 'v19', famille: 'voiture', question: "Comment débrancher l'airbag du volant ?", doit: [/batterie/, /debranch|attend|minutes|connecteur/], source: 'connu' },
  { id: 'v20', famille: 'voiture', question: 'Où poser le cric sous ma voiture ?', doit: [/bas de caisse|longeron|encoches?|reperes?|renforts?|points? de levage|feuillure/], source: 'forums et guides (souple)' },

  // ------------------------------------------------------------------ électronique
  { id: 'e01', famille: 'electronique', question: "Quelle tension sur une broche GPIO d'un ESP32 ?", valeurs: [{ grandeur: 'tension', plage: [3.0, 3.6] }], source: 'connu (fiche Espressif)' },
  { id: 'e02', famille: 'electronique', question: "Quel courant maximum sur une broche d'Arduino Uno ?", valeurs: [{ grandeur: 'courant', plage: [0.02, 0.04] }], source: 'connu (fiche ATmega328P : 20 mA conseillés, 40 mA au plus)' },
  { id: 'e03', famille: 'electronique', question: 'Combien consomme un Raspberry Pi 5 ?', valeurs: [{ grandeur: 'puissance', plage: [2, 27] }, { grandeur: 'courant', plage: [0.5, 5] }], source: 'raspberrypi.com, mesures publiées' },
  { id: 'e04', famille: 'electronique', question: 'Est-ce que je peux alimenter un ESP32 en 5 V ?', doit: [/\boui\b|possible|peut|pouvez/, /\bvin\b|5 ?v|usb|regulateur/], faux: [/^non\b/], source: 'connu' },
  { id: 'e05', famille: 'electronique', question: 'À quoi sert une résistance de pull-up ?', doit: [/haut|vcc|3[.,]3|5 ?v|tension d.alimentation/, /flottant|indefini|mainten|maintien|fixer|tirer|defaut|repos/], source: 'connu' },
  { id: 'e06', famille: 'electronique', question: 'Comment fonctionne un MOSFET ?', doit: [/grille|gate/, /tension|champ|canal|drain|source|commut|interrupteur/], source: 'connu' },
  { id: 'e07', famille: 'electronique', question: 'Quelle est la différence entre I2C et SPI ?', doit: [/deux fils|2 fils|sda|scl|adresses?/, /quatre fils|4 fils|mosi|miso|plus rapide|debit|vitesse|chip select|\bcs\b/], source: 'connu' },
  { id: 'e08', famille: 'electronique', question: "C'est quoi un condensateur de découplage ?", doit: [/alimentation|masse|vcc/, /bruit|parasites?|filtr|stabilis|pics?|variations?|reserve/], source: 'connu' },
  { id: 'e09', famille: 'electronique', question: "Quel est le brochage d'un régulateur 7805 ?", doit: [/entree|input|\bin\b|\bvin\b/, /masse|gnd|ground/, /sortie|output|\bout\b|\bvout\b/], source: 'connu (fiche ST L78)' },
  { id: 'e10', famille: 'electronique', question: 'Pourquoi mon régulateur chauffe ?', doit: [/dissip|chute de tension|difference de tension|courant|puissance|radiateur|lineaire/], faux: [/pression|ressort|diaphragme|membrane/], source: 'connu' },
  { id: 'e11', famille: 'electronique', question: 'Quelle alimentation pour un ruban de LED WS2812 de un mètre ?', valeurs: [{ grandeur: 'tension', plage: [4.5, 5.5] }, { grandeur: 'courant', plage: [1.5, 4] }, { grandeur: 'puissance', plage: [9, 20] }], source: 'connu (fiche Worldsemi : 5 V, 60 mA par LED)' },
  { id: 'e12', famille: 'electronique', question: 'Comment brancher un capteur I2C sur un ESP32 ?', doit: [/sda/, /scl/], source: 'connu' },
  { id: 'e13', famille: 'electronique', question: "Pourquoi ma LED ne s'allume pas ?", doit: [/sens|polarite|envers|anode|cathode|resistance|grillee?|tension/], source: 'connu' },
  { id: 'e14', famille: 'electronique', question: 'Quelle tension pour un micro INMP441 ?', valeurs: [{ grandeur: 'tension', plage: [1.6, 3.6] }], source: 'connu (fiche InvenSense : 1,8 à 3,3 V)' },
  { id: 'e15', famille: 'electronique', question: 'À quoi sert une diode de roue libre ?', doit: [/bobine|relais|moteur|induct/, /surtension|pics?|proteg|protection|retour/], source: 'connu' },
  { id: 'e16', famille: 'electronique', question: 'Quelle est la différence entre un relais et un MOSFET ?', doit: [/mecanique|contacts?|isol|galvanique|bobine/, /semi-?conducteur|transistor|rapide|pwm|sans piece|usure|silencieux|grille/], source: 'connu' },
  { id: 'e17', famille: 'electronique', question: "C'est quoi le niveau logique 3,3 V ?", doit: [/haut|etat|1 logique|niveau/, /microcontroleur|esp32|raspberry|5 ?v|compatib|convert/], faux: [/11 ?v|automate/], source: 'connu' },
  { id: 'e18', famille: 'electronique', question: 'Comment charger une batterie LiPo ?', doit: [/chargeur/, /4[.,]2|equilibr|balance|cc.?cv|\b1 ?c\b|surveill/], source: 'connu' },
  { id: 'e19', famille: 'electronique', question: 'Quel disjoncteur pour une prise en 230 V ?', valeurs: [{ grandeur: 'courant', plage: [16, 20] }], source: 'connu (NF C 15-100 : 16 A en 1,5 mm², 20 A en 2,5 mm²)' },
  { id: 'e20', famille: 'electronique', question: 'Combien coûte un ESP32-S3 ?', valeurs: [{ grandeur: 'prix', plage: [3, 30] }], source: 'boutiques françaises, 2026' },

  // ------------------------------------------------------------------ robotique
  { id: 'r01', famille: 'robotique', question: 'Quel couple pour un servomoteur MG996R ?', valeurs: [{ grandeur: 'couple', plage: [9 * KGCM, 13 * KGCM] }], source: 'connu (fiche TowerPro : 9,4 kg·cm à 4,8 V, 11 kg·cm à 6 V)' },
  { id: 'r02', famille: 'robotique', question: 'Comment marche un moteur pas à pas ?', doit: [/bobines?|phases?|enroulements?|electro-?aimants?|stator/, /\bpas\b|angle|impulsions?|rotor|increment|1[.,]8/], source: 'connu' },
  { id: 'r03', famille: 'robotique', question: 'Quelle est la différence entre un NEMA 17 et un NEMA 23 ?', doit: [/42|1[.,]7|bride|taille|dimension|face/, /57|56|2[.,]3|couple|plus (?:gros|grand|puissant)/], source: 'connu (brides de 42 et 57 mm)' },
  { id: 'r04', famille: 'robotique', question: 'Quel driver pour un moteur pas à pas NEMA 17 ?', doit: [/a4988|drv8825|tmc2\d{3}|tb6600|tb6560/], source: 'connu' },
  { id: 'r05', famille: 'robotique', question: 'À quoi sert un encodeur sur un moteur ?', doit: [/position|vitesse|rotation|angle|tours?/, /mesur|connaitre|retour|asserv|compt|detect|impulsions?/], source: 'connu' },
  { id: 'r06', famille: 'robotique', question: "C'est quoi la charge utile d'un robot ?", doit: [/poids|masse|\bkg\b|kilos?/, /porter|transporter|soulever|manipuler|maxim|capable|embarqu/], source: 'connu' },
  { id: 'r07', famille: 'robotique', question: 'Pourquoi mon servo vibre ?', doit: [/alimentation|courant|tension|charge|couple|signal|pwm|parasites?|bruit|jeu|potentiometre|engrenages?/], source: 'connu' },
  { id: 'r08', famille: 'robotique', question: 'Quelle tension pour un servo SG90 ?', valeurs: [{ grandeur: 'tension', plage: [3, 7.2] }], source: 'connu (fiche TowerPro : 4,8 à 6 V)' },
  { id: 'r09', famille: 'robotique', question: 'Quel courant consomme un moteur NEMA 17 ?', valeurs: [{ grandeur: 'courant', plage: [0.4, 2.5] }], source: 'connu (1 à 2 A par phase le plus souvent)' },
  { id: 'r10', famille: 'robotique', question: 'Comment brancher un driver A4988 ?', doit: [/\bstep\b|\bdir\b/, /vmot|vdd|1a|1b|2a|2b|bobines?|enable|gnd|condensateur/], source: 'connu (fiche Allegro / Pololu)' },
  { id: 'r11', famille: 'robotique', question: 'Quelle est la différence entre un servo et un moteur pas à pas ?', doit: [/asservi|retour|boucle fermee|potentiometre|angle|180|position/, /pas par pas|boucle ouverte|increments?|\bpas\b/], source: 'connu' },
  { id: 'r12', famille: 'robotique', question: 'À quoi sert un pont en H ?', doit: [/sens|invers|direction/, /moteur/], faux: [/solides|boues|sediment/], source: 'connu' },
  { id: 'r13', famille: 'robotique', question: 'Comment marche un driver L298N ?', doit: [/pont en h|double pont|deux moteurs|2 moteurs/, /sens|vitesse|pwm|in1|ena\b|commande/], source: 'connu (fiche ST L298)' },
  { id: 'r14', famille: 'robotique', question: 'Pourquoi mon moteur pas à pas saute des pas ?', doit: [/courant|couple|vitesse|acceleration|vref|surchauffe|driver|charge|resonance|mecanique|frottement/], source: 'connu' },
  { id: 'r15', famille: 'robotique', question: "C'est quoi le PID d'un robot ?", doit: [/proportionnel|regulat|asserviss|correcteur|boucle/, /erreur|consigne|integral|derive/], faux: [/fpga|gowin/], source: 'connu' },
  { id: 'r16', famille: 'robotique', question: 'Quelle batterie pour un robot à quatre moteurs ?', doit: [/lipo|li-?ion|nimh|lithium|18650|plomb/, /volts?|\bv\b|tension|mah|\bah\b|capacite|courant|autonomie/], source: 'souple (dépend du robot)' },
  { id: 'r17', famille: 'robotique', question: 'Comment marche un lidar ?', doit: [/laser|lumiere|lumineu|faisceau/, /distance|temps de vol|reflexion|retour|mesure/], source: 'connu' },
  { id: 'r18', famille: 'robotique', question: 'Quel couple pour un motoréducteur de robot ?', valeurs: [{ grandeur: 'couple', plage: [0.02, 50] }], doit: [/poids|masse|roues?|rayon|calcul/, /couple/], source: 'souple (dépend du robot)' },
  { id: 'r19', famille: 'robotique', question: 'Est-ce que ça existe, un servo qui fait un tour complet ?', doit: [/rotation continue|360|continu/], faux: [/^non\b/], source: 'connu' },
  { id: 'r20', famille: 'robotique', question: 'Combien coûte un moteur NEMA 17 ?', valeurs: [{ grandeur: 'prix', plage: [5, 40] }], source: 'souple (estimation : 8 à 20 €)' },

  // ------------------------------------------------------------------ machines (fiche inventée)
  { id: 'm01', famille: 'machines', question: 'Quelle buse pour imprimer du PETG ?', valeurs: [{ grandeur: 'longueur', plage: [0.2, 0.8] }], source: 'connu (0,4 mm en laiton par défaut)' },
  { id: 'm02', famille: 'machines', question: 'Quelle température pour le filament PLA ?', valeurs: [{ grandeur: 'temperature', plage: [180, 230] }], source: 'connu (190 à 220 °C)' },
  { id: 'm03', famille: 'machines', question: 'Quelle température de plateau pour le PETG ?', valeurs: [{ grandeur: 'temperature', plage: [60, 90] }], source: 'connu (70 à 80 °C)' },
  { id: 'm04', famille: 'machines', question: 'Pourquoi mon imprimante 3D ne chauffe plus ?', doit: [/thermistance|cartouche|chauffante|cable|connecteur|fusible|mosfet|carte mere|alimentation|thermal runaway|sonde/], faux: [/^reponse trouvee/], source: 'connu' },
  { id: 'm05', famille: 'machines', question: 'Comment régler le plateau de mon imprimante ?', doit: [/molettes?|vis|roues? de reglage|ressorts?/, /feuille|papier|buse|coins?|niveau|distance/], source: 'connu (quatre molettes, feuille de papier)' },
  { id: 'm06', famille: 'machines', question: 'À quoi sert le firmware Klipper ?', doit: [/firmware|micrologiciel|klipper/, /raspberry|ordinateur|calcul|microcontroleurs?|vitesse|rapide|precis/], source: 'klipper3d.org' },
  { id: 'm07', famille: 'machines', question: 'Quelle est la différence entre le PLA et le PETG ?', doit: [/pla/, /petg/, /resist|solide|facile|temperature|chaleur|souple|flexible|cassant|humidite/], faux: [/^reponse trouvee/], source: 'connu' },
  { id: 'm08', famille: 'machines', question: 'Pourquoi ma buse se bouche ?', doit: [/filament|poussiere|residus?|temperature|retraction|humidite|impuretes?|carbonis|heat creep/], source: 'connu' },
  { id: 'm09', famille: 'machines', question: 'Quelle lame pour mon traceur ?', doit: [/auto-?blade|auto-? ?lame|lame automatique/], source: 'silhouetteamerica.com' },
  { id: 'm10', famille: 'machines', question: 'Est-ce que ça existe, un traceur de découpe qui coupe le cuir ?', doit: [/\boui\b|peut|peuvent|capable|permet/, /cuir/], faux: [/^non\b/], source: 'connu' },
  { id: 'm11', famille: 'machines', question: 'Quelle est la différence entre la Silhouette Cameo 4 et la Silhouette Portrait 3 ?', doit: [/30[.,]?\d? ?cm|12 ?(?:pouces|po\b)|5 ?kg|deux chariots|double chariot|plus large/, /20[.,]3|8 ?pouces|\ba4\b|210 ?g|compact|plus petit/], faux: [/cameo 4[^.]{0,60}20[.,]3/], source: 'silhouetteamerica.com' },
  { id: 'm12', famille: 'machines', question: 'Combien coûte une presse à chaud pour tee-shirts ?', valeurs: [{ grandeur: 'prix', plage: [80, 600] }], source: 'souple (estimation : 120 à 300 € pour un modèle d’atelier)' },
  { id: 'm13', famille: 'machines', question: "Quel est le prix d'un laser de gravure 10 W ?", valeurs: [{ grandeur: 'prix', plage: [150, 800] }], source: 'boutiques, 2026 (200 à 550 €)' },
  { id: 'm14', famille: 'machines', question: "C'est quoi la sublimation ?", doit: [/encre|impression|transfert|solide/, /chaleur|chaud|temperature|gaz|gazeux|polyester|presse/], source: 'connu' },
  { id: 'm15', famille: 'machines', question: "C'est quoi l'impression DTF ?", doit: [/film/, /transf|tissu|textile|poudre|presse/], source: 'connu' },
  { id: 'm16', famille: 'machines', question: 'Combien coûte une imprimante 3D Creality Ender 3 V3 SE ?', valeurs: [{ grandeur: 'prix', plage: [150, 280] }], source: 'boutiques françaises, 2026 (188 à 260 €)' },
  { id: 'm17', famille: 'machines', question: 'Quelle buse pour mon imprimante ?', valeurs: [{ grandeur: 'longueur', plage: [0.4, 0.4] }], source: 'connu (fiche Creality)' },
  { id: 'm18', famille: 'machines', question: 'Pourquoi mon filament se décolle du plateau ?', doit: [/plateau|adherence|adhesion|temperature|nivel|propre|nettoy|refroidissement|premiere couche|colle|laque|warping|retract|contraction/], source: 'connu' },
  { id: 'm19', famille: 'machines', question: 'Comment nettoyer la buse de mon imprimante ?', doit: [/chauff|aiguille|cold pull|tirage a froid|filament de nettoyage|brosse|demont|acetone/], source: 'connu' },
  { id: 'm20', famille: 'machines', question: 'Est-ce que ça existe, une imprimante 3D à plusieurs couleurs à moins de 500 € ?', doit: [/\boui\b|existe/], faux: [/^non\b/], source: 'boutiques officielles, 2026 (oui : à partir de 300 à 400 €)' },
];
