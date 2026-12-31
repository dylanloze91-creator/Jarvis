// Tout ce qui s'affiche est inventé\u00a0: aucune phrase, aucun projet, aucun rendez-vous de quelqu'un.
const T = (d, x = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${x}</svg>`;
export const I = {
  micro: T('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>'),
  appel: T('<path d="M6.6 3.8 9 3.2l2 4.4-2 1.6a12 12 0 0 0 5.8 5.8l1.6-2 4.4 2-.6 2.4a3 3 0 0 1-3.2 2.3A15.6 15.6 0 0 1 4.3 7a3 3 0 0 1 2.3-3.2Z"/>'),
  fin: T('<path d="M3 14.5c5-5 13-5 18 0l-1.8 2.7-4-1.2v-2.3a11 11 0 0 0-6.4 0V16l-4 1.2Z"/>'),
  envoyer: T('<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>'),
  plus: T('<path d="M12 5v14M5 12h14"/>'),
  grand: T('<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>'),
  petit: T('<path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7"/>'),
  fermer: T('<path d="M6 6l12 12M18 6 6 18"/>'),
  jour: T('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  musique: T('<circle cx="7" cy="17.5" r="2.5"/><circle cx="17" cy="15.5" r="2.5"/><path d="M9.5 17.5V6l10-2v11.5"/>'),
  piece: T('<path d="M12 3 4 7.5v9L12 21l8-4.5v-9ZM4 7.5l8 4.5 8-4.5M12 12v9"/>'),
  machine: T('<path d="M4 15a8 8 0 1 1 16 0M12 15l4-5"/><path d="M4 19h16"/>'),
  reglages: T('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  code: T('<path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5"/>'),
  ok: T('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  menu: T('<path d="M4 8h16M4 16h16"/>'),
  bulle: T('<path d="M5 5h14v10h-8l-4 4v-4H5Z"/>'),
};
export const VOLETS = [['jour', 'Aujourd’hui'], ['musique', 'Musique'], ['piece', 'Pièces 3D'], ['machine', 'Machine'], ['reglages', 'Réglages']];
const toi = (x) => `<div class="msg toi"><p>${x}</p></div>`;
const lui = (x) => `<div class="msg lui"><p>${x}</p></div>`;
const etapes = (...l) => `<div class="etapes">${l.map((x) => `<span>${I.ok}${x}</span>`).join('')}</div>`;
export const CARTE = `<section class="carte" role="alertdialog" aria-label="Confirmation"><div class="carte-t"><i>${I.piece}</i><div><h3>Lancer l’impression\u00a0?</h3><p>Support de casque, 2\u00a0h\u00a010, 38\u00a0g de fil. Le plateau doit être vide.</p></div></div><div class="carte-b"><button class="oui">Oui, lance</button><button class="non">Pas maintenant</button></div></section>`;
const piece = toi('Fais-moi un support mural pour un casque, 8\u00a0cm de large.') + etapes('Pièce dessinée', 'Solidité contrôlée') + lui('C’est dessiné\u00a0: 8\u00a0cm de large, un crochet arrondi pour ne pas marquer la mousse, et deux trous pour des vis de 4.') + CARTE;
export const FIL = {
  petit: piece,
  tel: piece,
  'tel-long': toi('Il me reste quoi pour demain matin\u00a0?') + lui('Deux choses\u00a0: sortir le bac jaune avant 8\u00a0h, et rappeler le garage.') + piece,
  grand: toi('Il me reste quoi pour demain matin\u00a0?') + lui('Deux choses\u00a0: sortir le bac jaune avant 8\u00a0h, et rappeler le garage. Je te le redis à 7\u00a0h\u00a030\u00a0?') + toi('Oui, à 7\u00a0h\u00a030.') + piece,
  dev: toi('Ajoute un minuteur à chaque étape d’une recette.')
    + lui('J’ai lu le projet\u00a0: la page montre déjà les étapes une par une. J’ajoute le minuteur là, sans toucher au reste.')
    + `<section class="mission"><h3>Un minuteur par étape <small>Carnet de recettes</small></h3><ol><li class="fait"><b>Comprendre</b><span>4 fichiers lus</span></li><li class="fait"><b>Écrire</b><span>3 fichiers changés</span></li><li class="cours"><b>Tester</b><span>18 sur 24</span></li><li><b>Relire</b><span>à venir</span></li></ol></section>`
    + lui('Une question avant de finir\u00a0: le minuteur doit sonner même si la page est fermée\u00a0?')
    + '<div class="choix"><button>Oui, toujours</button><button>Seulement page ouverte</button></div>',
};
export const CODE = `<header><h3>Ce qui change</h3><button data-va="code" title="Replier">${I.fermer}</button></header><ul class="fichiers"><li class="la"><b>minuteur.js</b><em>+64</em></li><li><b>etape.js</b><em>+12 <s>−3</s></em></li><li><b>etape.css</b><em>+20</em></li></ul><pre><span class="p">export function creerMinuteur(secondes) {</span><span class="p">  const fin = Date.now() + secondes * 1000;</span><span class="p">  return {</span><span class="p">    reste: () => Math.max(0, fin - Date.now()),</span><span class="p">    fini: () => Date.now() >= fin,</span><span class="p">  };</span><span class="p">}</span></pre><p class="note">Rien n’est appliqué à ton projet tant que tu n’as pas dit oui.</p>`;
export const VOLET = `<header><h3>Aujourd’hui</h3><button data-va="volet" title="Replier">${I.fermer}</button></header><ul class="liste"><li><time>7\u00a0h\u00a030</time><span>Sortir le bac jaune</span></li><li><time>10\u00a0h</time><span>Rappeler le garage</span></li><li><time>18\u00a0h</time><span>Arroser les plantes</span></li></ul><p class="note">La discussion garde sa place. Échap replie le volet.</p>`;
export const DITS = {
  attend: ['Il attend', 'Parle quand tu veux.'],
  ecoute: ['Il t’écoute', '«\u00a0Et si je le voulais plus large, disons 10\u00a0cm\u00a0?\u00a0»'],
  reflechit: ['Il réfléchit', 'Je reprends la pièce et je refais le contrôle.'],
  parle: ['Il parle', '10\u00a0cm, ça tient. Compte 20 minutes de plus.'],
};
