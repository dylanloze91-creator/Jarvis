/**
 * Où en est chacun, en un coup d'œil. Quatre états, pas un de plus : au travail, attend ta réponse, terminé, arrêté ; et une
 * ligne de cinq mots au plus. Pur. Ce qui est mesuré sur ce PC passe avant ce que l'agent écrit, qui passe avant ce qu'on
 * lit sur les cartes. Rien n'est inventé : sans preuve qu'il travaille, il n'est pas « au travail ».
 */
import { duree, sansAccent } from './lecture.js';

export const ETATS = {
  travaille: { un: 'au travail', des: 'au travail' },
  attend: { un: 't’attend', des: 't’attendent' },
  fini: { un: 'terminé', des: 'terminés' },
  arret: { un: 'arrêté', des: 'arrêtés' },
};
const MIN = 60_000;
export const VRAI_TRAVAIL = 10 * MIN; // plus court, sans carte : il s'est réveillé pour rien, ou il a dit bonjour

const calme = (ici) => ['repos', 'arrete'].includes(ici.maintenant.genre);

/**
 * `p` : la personne (`calculer`, demandes déjà réglées retirées). `ici` : son agent dans le bureau, s'il en a un. `trace` :
 * ce que ses fichiers disent sur ce PC. `attendu` : le patron a une réponse à lui donner. `reveil` : heure d'un réveil envoyé.
 */
export function situation({ p, ici = null, trace = null, attendu = false, reveil = null, maintenant, heure }) {
  const a = (t) => (heure(t).startsWith('le ') ? heure(t) : `à ${heure(t)}`);
  const carte = p.tache ? ` · carte ${p.tache.id}` : '';
  const dit = (genre, texte) => ({ genre, texte });
  if (attendu || ici?.demande) return dit('attend', 'Attend ta réponse');
  const auRepos = (t, prochain) => {
    if (ici?.nonLu) return dit('fini', 'T’a répondu');
    if (ici?.etape === 'entretien') return dit('fini', 'Vient d’arriver');
    if (p.pretes?.length) return dit('arret', prochain ? `Reprend ${a(prochain)}` : 'Arrêté, une carte l’attend');
    return dit('fini', t && p.oeuvre ? 'Terminé' : 'Rien à faire');
  };
  if (ici) {
    const { genre, depuis } = ici.maintenant;
    if (['travaille', 'demarre', 'attend'].includes(genre)) return dit('travaille', `Au travail${carte}`);
    if (genre === 'quota') return dit('arret', 'Limite de l’abonnement atteinte');
    if (genre === 'panne') return dit('arret', 'En panne');
    if (ici.pause) return dit('arret', 'En pause');
    return auRepos(depuis, ici.prochain);
  }
  const lui = finDite(p);
  if (trace && trace.genre !== 'inconnu') {
    if (['travail', 'attente'].includes(trace.genre)) return dit('travaille', `Au travail${carte}`);
    if (trace.genre === 'accord') return dit('arret', 'Arrêté sur une question'); // plus vieille que ce qu'on montre comme attente
    if (trace.genre === 'jeu') return dit('arret', 'Un jeu tourne');
    if (trace.genre === 'quota') return dit('arret', 'Limite de l’abonnement atteinte');
    if (trace.genre === 'panne') return dit('arret', 'En panne');
    // il l'a écrit en s'arrêtant : il sait mieux que ses cartes s'il lui en reste une à prendre
    return lui && lui > trace.depuis - 15 * MIN ? dit('fini', `Terminé ${a(lui)}`) : auRepos(trace.depuis, null);
  }
  const muet = () => dit('arret', p.derniere?.precis ? `Sans nouvelles depuis ${duree(maintenant - p.derniere.t)}` : 'Aucune nouvelle');
  if (p.sommeil?.manque) return dit('arret', `Attendu depuis ${heure(p.sommeil.manque)}`);
  if (lui) return dit('fini', `Terminé ${a(lui)}`);
  if (p.dit?.genre === 'arret' && !repris(p)) return dit('arret', p.dit.texte && p.dit.texte.split(/\s+/).length <= 5 ? p.dit.texte : 'Arrêté');
  if (p.tache || (p.dit?.genre === 'travaille' && !p.sommeil)) return p.frais ? dit('travaille', `Au travail${carte}`) : muet();
  if (reveil) return dit('arret', `Réveil envoyé ${a(reveil)}`);
  if (p.pretes?.length) {
    if (p.sommeil?.prochain) return dit('arret', `Reprend ${a(p.sommeil.prochain)}`);
    return p.frais ? dit('travaille', `Vu ${a(p.derniere.t)}`) : muet();
  }
  return dit('fini', 'Rien à faire');
}

/** Il a pris une carte après l'avoir écrit : sa ligne « État » est vieille. */
const repris = (p) => Boolean(p.dit?.t && p.prise > p.dit.t + 2 * MIN);
/** L'heure où il a écrit « terminé », si c'est encore vrai. */
export const finDite = (p) => (p.dit?.genre === 'fini' && !repris(p) ? (p.dit.t ?? p.rapport) : null);

/**
 * Pour la notification : a-t-il vraiment terminé ? `fini` : l'heure de son arrêt, ou `null` (au travail, coincé, en pause, ou
 * pas encore sûr). `travaille` : une preuve qu'il a eu du vrai travail. `lu` : l'heure de la dernière lecture des cartes.
 */
export function finDe({ p, s, ici = null, lu, maintenant }) {
  const temps = ici && s.genre === 'travaille' ? maintenant - ici.maintenant.depuis : 0;
  const travaille = s.genre === 'travaille' && Boolean(p.tache || temps >= VRAI_TRAVAIL || (!ici && p.dit?.genre === 'travaille'));
  let fini = null;
  // Lancé d'ici : sa session s'arrête et aucune carte ne lui reste, d'après des cartes lues après son arrêt.
  if (ici) fini = calme(ici) && !ici.pause && !ici.demande && ici.etape === 'poste' && s.genre === 'fini' && lu > ici.maintenant.depuis ? ici.maintenant.depuis : null;
  else if (s.genre === 'fini') fini = finDite(p);
  return { cle: p.cle, fini, travaille, oeuvre: p.oeuvre ?? 0 };
}

const enTete = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/** Comment on l'appelle : son nom s'il est seul à le porter, sinon son poste (« Claude » est à cinq personnes). */
export function appeler(m, equipe) {
  const partage = equipe.filter((x) => sansAccent(x.nom) === sansAccent(m.nom)).length > 1;
  return partage && m.poste ? { titre: enTete(m.poste), sous: '' } : { titre: m.nom, sous: m.poste ?? '' };
}
/** Dans une phrase : « le testeur », « l’apprenti », « Nora ». */
export function designer(m, equipe) {
  const { titre } = appeler(m, equipe);
  if (titre === m.nom) return titre;
  return /^[aeiouyh]/.test(sansAccent(m.poste)) ? `l’${m.poste}` : `le ${m.poste}`;
}
export const lister = (noms) => (noms.length < 2 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}`);
/** « Le testeur a terminé », « Le testeur et Nora ont terminé ». */
export const phraseFin = (gens, equipe) => `${enTete(lister(gens.map((m) => designer(m, equipe))))} ${gens.length > 1 ? 'ont' : 'a'} terminé`;

/** D'une demande, la première phrase entière. `reste` : il y a autre chose à lire. Jamais coupée au milieu. */
export function premierePhrase(texte) {
  const un = /^.{12,}?[.!?…](?=\s+[\p{Lu}\d«])/u.exec(texte)?.[0] ?? texte;
  return { phrase: un, reste: un.length < texte.trim().length };
}
