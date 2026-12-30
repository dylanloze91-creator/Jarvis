/** Ce qui s'écrit par-dessus la pièce : les noms, les nouvelles, ce qui attend le patron, la fiche de chacun. */
import { SourceGitHub, verifierReglages } from './etat/github.js';
import { calculer, commenceParRien, phraseDeNouvelle } from './etat/lecture.js';
import { Sonnette, faitNuit } from './etat/moments.js';
import { Repondues } from './etat/repondues.js';
import { sonner } from './son.js';
import { sonnettes } from './sonnettes.js';
import { horaires } from './horaires.js';
import { agentsDuPC } from './agents.js';
import { discussion } from './discussion.js';
import { embauche } from './embauche.js';
import { lesIAs } from './ias.js';

const LOGICIEL = location.protocol === 'bureau:';
const GENRES = {
  prise: 'prend', rendue: 'rend', renvoyee: 'renvoie', bonne: 'trouve bonne', validee: 'valide', question: 'demande',
};
// Une sonnette branchée : une carte rendue doit réveiller quelqu'un en moins de six minutes, même fenêtre cachée.
const MINUTES_SONNETTE = 4;

function el(balise, classe, ...enfants) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  e.append(...enfants.filter((x) => x !== null && x !== undefined && x !== ''));
  return e;
}

function lien(texte, url) {
  const a = el('a', 'lien', texte);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noreferrer';
  return a;
}

let erreurReglages = null;
export async function chargerReglages() {
  try {
    const r = await (await fetch('./reglages.json')).json();
    const bons = verifierReglages(r);
    if (r.repli) erreurReglages = r.repli;
    return bons;
  } catch (e) {
    erreurReglages = e.name === 'ErreurLecture' ? e.message : 'Le fichier de réglages est illisible.';
    return null;
  }
}

export function bureauVivant({ reglages, postes, photo, surEtat = () => {}, surArrivee = () => {}, surPanneau = () => {} }) {
  const $ = (id) => document.getElementById(id);
  const etiquettes = {};
  let etat = null;
  let ouverte = null;
  let cote = 'fiche'; // de la personne ouverte, on montre sa discussion ou sa fiche
  let jeu = false;
  let erreur = erreurReglages;
  let lecture = null;
  let derniereTentative = 0;
  let repriseA = 0;
  let stockage = null;
  try {
    stockage = localStorage;
  } catch {
    // Pas de mémoire dans ce navigateur : on relira tout.
  }
  const source = reglages && new SourceGitHub(reglages, { stockage });

  const sonnette = new Sonnette(stockage, source?.cleSon ?? 'bureau');
  const repondues = new Repondues(stockage, source?.cleSon ?? 'bureau');
  let dejaDeplie = false;
  const ailleurs = new Set(); // ceux qui ont quitté leur bureau pour la table

  document.title = reglages?.titre ?? 'Le bureau';
  $('titre').textContent = document.title;

  for (const [cle, p] of Object.entries(postes)) {
    const e = el('button', `nom${p.vide ? ' vide' : ''}`);
    e.type = 'button';
    e.style.setProperty('--teinte', p.teinte);
    e.append(el('span', 'qui', el('b', '', p.nom), p.poste ? el('small', '', p.poste) : null, el('i', 'demande')));
    if (!p.vide) e.append(el('span', 'tache'), el('span', 'quand'));
    e.addEventListener('click', () => (p.libre ? ajouterQuelquun() : ouvrir(ouverte === cle ? null : cle)));
    document.body.append(e);
    etiquettes[cle] = e;
    p.vivre?.(false);
  }

  const heure = (t) => {
    const f = { timeZone: reglages.fuseau };
    const h = new Date(t).toLocaleTimeString('fr-FR', { ...f, hour: 'numeric', minute: '2-digit' }).replace(':', ' h ');
    const jour = (x) => new Date(x).toLocaleDateString('fr-FR', { ...f, day: 'numeric', month: 'numeric' });
    // autour de minuit, l'heure suffit
    return jour(t) === jour(Date.now()) || Math.abs(t - Date.now()) < 6 * 3600_000 ? h : `le ${jour(t)} à ${h}`;
  };

  const cloches = sonnettes({ reglages, stockage, cle: source?.cleSon ?? 'bureau', el, lien, heure, surChange: () => dessiner() });

  const temps = horaires({ reglages, el, heure, teinte: (cle) => postes[cle]?.teinte ?? '#7b8aa3', surChange: () => dessiner() });

  const agents = agentsDuPC({
    heure,
    surChange() {
      // Son poste vient d'être décidé : son étiquette et les cartes à son nom le suivent.
      for (const m of reglages.equipe) {
        const g = m.embauche && agents.de(m.cle);
        if (!g?.poste || g.poste === m.poste) continue;
        Object.assign(m, { poste: g.poste, signatures: [g.poste.toLowerCase()] });
        etiquettes[m.cle].querySelector('small').textContent = g.poste;
      }
      dessiner();
      if (etat) peutEtreSonner();
    },
    surFil: () => parole.maj(cote === 'discussion'),
  });
  const ias = lesIAs({ reglages: reglages ?? {}, el, lien });
  const parole = discussion({ el, heure, agents, ias, changerIA: (cle) => embaucher.changer(cle), stockage, postes, fermer: () => ouvrir(null), voirFiche: (cle) => ouvrir(cle, 'fiche'),
    demandesDe: (cle) => etat?.questions.filter((q) => q.cle === cle && !q.ici) ?? [], repondu: (q) => jaiRepondu(q) });
  const embaucher = embauche({ reglages: reglages ?? {}, el, heure, agents, ias, ouvrir: (cle) => ouvrir(cle, 'discussion'), surChange: () => dessiner() });
  /** Ce que sa discussion dit de lui. Jarvis travaille aussi ailleurs : au calme ici, ce sont ses traces qui parlent. */
  const vifDe = (cle) => {
    const e = agents.etat(cle);
    if (ias.de(agents.de(cle)?.ia)?.sorte !== 'jarvis' || ['travaille', 'attend'].includes(e.genre)) return e;
    return temps.phrase(cle) ? null : { ...e, texte: e.genre === 'arret' ? e.texte : 'branché ici, tu peux lui écrire' };
  };
  function ajouterQuelquun() {
    ouvrir(null);
    embaucher.montrer();
  }

  function etatGeneral() {
    const s = $('source');
    const lu = source?.donnees()?.luA;
    s.className = erreur ? 'ennui' : '';
    if (jeu) s.textContent = 'En pause : un jeu tourne.';
    else if (erreur) s.textContent = `${erreur}${lu ? ` Voici ce que je savais à ${heure(lu)}.` : ''}${repriseA > Date.now() ? ` Nouvel essai à ${heure(repriseA)}.` : ''}`;
    else if (lecture && !lu) s.textContent = 'Première lecture des cartes…';
    else s.textContent = lu ? `Cartes lues à ${heure(lu)}` : '';
    $('actualiser').disabled = Boolean(lecture) || !source;
    const c = etat?.comptes;
    $('comptes').textContent = c?.total
      ? `${c.validees} tâches validées sur ${c.total} · ${c.enCours} en cours · ${c.aVerifier} à vérifier · ${c.aCorriger} à corriger`
      : '';
  }

  function dessinerNoms(maintenant) {
    for (const p of etat?.personnes ?? []) {
      const e = etiquettes[p.cle];
      if (!e || p.vide) continue;
      const [, tache, quand] = e.children;
      const ici = agents.de(p.cle);
      const vif = vifDe(p.cle);
      e.classList.toggle('repondu', Boolean(ici?.nonLu && !ici.demande));
      tache.textContent = ici?.etape === 'entretien' ? 'vient d’arriver, son poste se décide' : p.tache
        ? `${p.tache.id} · ${p.tache.titre.replace(/\s*\([^)]*\)$/, '')}`
        : temps.mission(p.cle) ?? (p.missions
          ? `${p.missions.faites} mission${p.missions.faites > 1 ? 's' : ''} réussie${p.missions.faites > 1 ? 's' : ''} sur ${p.missions.prevues}`
          : ici?.sorte === 'embauche' ? 'pas de carte à son nom' : 'aucune tâche en cours sur les cartes');
      const enRoute = cloches.enRoute(p, maintenant);
      const mesure = temps.phrase(p.cle);
      quand.textContent = vif?.texte ?? mesure ?? (enRoute ? `réveil envoyé à ${heure(enRoute)}` : phraseDeNouvelle(p, maintenant, heure));
      const auTravail = vif ? vif.genre === 'travaille' : (temps.travaille(p.cle) ?? p.frais);
      e.classList.toggle('silence', !auTravail);
      e.classList.toggle('arrete', vif ? vif.genre === 'arret' : ['accord', 'jeu', 'quota', 'panne'].includes(temps.genre(p.cle)));
      e.classList.toggle('manque', !vif && Boolean(p.sommeil?.manque));
      e.classList.toggle('attend', p.questions.length > 0);
      e.title = p.tache?.titre ?? '';
      e.querySelector('.demande').textContent = p.questions.length ? (p.questions.every(commenceParRien) ? `un mot pour ${etat.patron}` : `attend ${etat.patron ?? 'ta réponse'}`) : ici?.nonLu ? 't’a répondu' : '';
      postes[p.cle].vivre?.(auTravail, !ailleurs.has(p.cle));
    }
  }

  const nomDe = (cle, qui) => {
    const m = reglages.equipe.find((x) => x.cle === cle);
    return m ? `${m.nom} · ${m.poste}` : qui.charAt(0).toUpperCase() + qui.slice(1);
  };

  function dessinerEchanges() {
    $('echanges').hidden = !etat;
    if (!etat) return;
    const liste = etat.echanges.slice(0, 12).map((x) => {
      const cartes = x.cartes.length > 3 ? `${x.cartes.slice(0, 2).join(', ')} et ${x.cartes.length - 2} autres` : x.cartes.join(', ');
      const li = el('li', x.genre,
        el('div', 'entete', el('b', '', nomDe(x.cle, x.qui)), el('span', 'fait', `${GENRES[x.genre]} ${x.cartes.length > 1 ? 'les' : 'la'} ${cartes}`), el('time', '', heure(x.t))),
        el('p', '', x.texte));
      li.style.setProperty('--teinte', postes[x.cle]?.teinte ?? '#7b8aa3');
      return li;
    });
    $('liste-echanges').replaceChildren(...liste);
    if (!liste.length) $('liste-echanges').append(el('li', '', 'Rien d’écrit pour l’instant.'));
  }

  /** Il a répondu ailleurs : la demande s'en va tout de suite, sur ce PC seulement. L'agent n'en sait rien d'ici. */
  function jaiRepondu(x) {
    repondues.repondre(x);
    dessiner();
  }
  function boutonRepondu(x) {
    const b = el('button', 'petit', 'J’ai répondu');
    b.type = 'button';
    b.title = 'Elle quitte l’écran, sur ce PC seulement. Elle revient si la question change.';
    b.addEventListener('click', () => jaiRepondu(x));
    return b;
  }

  /** Ce qu'il a dit réglé et que le rapport demande encore : un clic de trop se rattrape. */
  function dessinerDejaRepondu() {
    const l = repondues.liste;
    $('deja-repondu').hidden = !l.length;
    if (!l.length) return $('deja-repondu').replaceChildren();
    const d = el('details', '', el('summary', '', `Déjà répondu : ${l.length}`), ...l.map((x) => {
      const b = el('button', 'petit', 'La remettre');
      b.type = 'button';
      b.addEventListener('click', () => {
        repondues.remettre(x);
        dessiner();
        if (etat) sonnette.retenir(etat); // il vient de la lire : pas de petit son
      });
      return el('div', '', el('p', '', x.carte ? `Carte ${x.carte} · ${x.titre ?? ''}` : `${x.qui} : ${x.texte}`), b);
    }));
    d.open = dejaDeplie;
    d.addEventListener('toggle', () => (dejaDeplie = d.open));
    $('deja-repondu').replaceChildren(d);
  }

  function dessinerAttente() {
    const n = (etat?.questions.length ?? 0) + (etat?.enAttente.length ?? 0);
    $('attente').hidden = !etat || ouverte !== null || (!n && !repondues.liste.length);
    if ($('attente').hidden) return;
    // Pas de nombre : une même ligne du rapport peut demander trois choses, et le compte serait faux.
    $('titre-attente').textContent = n ? `${!etat.enAttente.length && etat.questions.every((q) => commenceParRien(q.texte)) ? 'Un mot' : 'Demandes'} pour ${etat.patron ?? 'toi'}` : 'Aucune demande en ce moment';
    $('attente').classList.toggle('calme', !n);
    $('liste-attente').replaceChildren(
      ...etat.questions.map((q) => {
        const li = el('li', '', el('div', 'entete', el('b', '', nomDe(q.cle, q.qui)), q.ecrit ? el('time', '', heure(q.ecrit)) : null), el('p', '', q.texte));
        const gestes = el('div', 'petits', q.ici ? null : boutonRepondu(q));
        li.append(gestes);
        if (agents.de(q.cle)) {
          const b = el('button', 'petit', q.ici ? 'Voir et répondre' : 'En parler avec lui');
          b.type = 'button';
          b.addEventListener('click', () => ouvrir(q.cle, 'discussion'));
          gestes.prepend(b);
        }
        li.style.setProperty('--teinte', postes[q.cle]?.teinte ?? '#f0b84a');
        return li;
      }),
      ...etat.enAttente.map((c) => {
        const li = el('li', '', el('div', 'entete', el('b', '', `Carte ${c.id}`), el('span', 'fait', 'attend un oui'), c.depuis ? el('time', '', heure(c.depuis)) : null), el('p', '', lien(c.titre, source.lienCarte(c.fichier))), c.demande ? el('p', '', c.demande) : null, el('div', 'petits', boutonRepondu(c)));
        li.style.setProperty('--teinte', '#f0b84a');
        return li;
      }),
    );
    dessinerDejaRepondu();
  }

  function dessinerFiche(maintenant) {
    const p = etat?.personnes.find((x) => x.cle === ouverte);
    const m = reglages?.equipe.find((x) => x.cle === ouverte) ?? postes[ouverte];
    $('fiche').hidden = !m || cote !== 'fiche';
    parole.montrer(m && cote === 'discussion' ? ouverte : null);
    surPanneau(m && cote === 'discussion' ? innerWidth - $('discussion').offsetLeft : 0);
    for (const [cle, e] of Object.entries(etiquettes)) e.classList.toggle('choisi', cle === ouverte);
    if (!m || cote !== 'fiche') return;
    const fermer = el('button', 'fermer', '×');
    fermer.type = 'button';
    fermer.setAttribute('aria-label', 'Fermer la fiche');
    fermer.addEventListener('click', () => ouvrir(null));
    const corps = [fermer, el('h2', '', m.nom, el('small', '', m.poste))];
    $('fiche').style.setProperty('--teinte', postes[ouverte]?.teinte ?? '#7b8aa3');
    if (agents.de(ouverte)) {
      const b = el('button', '', 'Discussion');
      b.type = 'button';
      b.addEventListener('click', () => ouvrir(ouverte, 'discussion'));
      corps.push(el('div', 'onglets', b, el('b', '', 'Sa fiche')));
    }
    if (m.cloud) corps.push(el('div', 'pas-ici', el('b', '', 'On ne lui parle pas d’ici.'), el('p', '', 'Il travaille dans le cloud. Pour lui écrire : ', lien('ouvre claude.ai', 'https://claude.ai/code/routines'), ', choisis sa tâche, puis sa dernière conversation.')));
    if (m.allure === 'vide') corps.push(el('p', '', 'Cette place attend quelqu’un.'));
    else if (!p) corps.push(el('p', '', 'Pas encore de nouvelles lues.'), ...embaucher.partie(m, dessiner));
    else {
      const rang = (nom, ...v) => corps.push(el('h3', '', nom), ...v);
      const enRoute = cloches.enRoute(p, maintenant);
      const mesure = temps.phrase(p.cle);
      const vif = vifDe(p.cle);
      const phrase = vif?.texte ?? mesure ?? (enRoute ? `réveil envoyé à ${heure(enRoute)}, pas encore de nouvelle` : phraseDeNouvelle(p, maintenant, heure));
      corps.push(el('p', 'premiere', `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}${p.derniere?.precis ? ` (${p.sommeil || mesure ? 'dernière nouvelle ' : ''}${heure(p.derniere.t)})` : ''}`));
      if (vif) corps.push(...embaucher.partie(m, dessiner));
      else if (p.sommeil?.manque) corps.push(el('p', 'alerte', 'Deux réveils sont passés sans un mot de lui, alors qu’une carte l’attend.'));
      else if (!enRoute && p.sommeil?.prochain && p.derniere?.precis) corps.push(el('p', 'discret', 'Entre deux réveils : ce n’est pas une panne.'));
      if (!vif) corps.push(...embaucher.partie(m, dessiner));
      corps.push(...temps.partie(m, p), ...cloches.partie(m));
      if (p.tache) {
        rang('Sa tâche', el('p', '', lien(`${p.tache.id} · ${p.tache.titre}`, source.lienCarte(p.tache.fichier))));
        if (p.autres.length) corps.push(el('p', 'discret', `Aussi ouvertes à son nom : ${p.autres.map((a) => a.id).join(', ')}`));
      }
      if (p.missions) rang('Ses missions', el('p', '', `${p.missions.faites} réussies sur ${p.missions.prevues} prévues`));
      if (p.questions.length) rang(`Il demande à ${etat.patron}`, el('ul', 'questions', ...etat.questions.filter((q) => q.cle === p.cle && !q.ici).map((q) => el('li', '', q.texte, el('div', 'petits', boutonRepondu(q))))));
      if (p.points.length)
        rang(p.rapportePar ? `Ce qu’en dit le rapport (${p.rapportePar.toLowerCase()})` : 'Son rapport',
          el('ul', '', ...p.points.map((x) => el('li', '', x.etiquette ? el('b', '', `${x.etiquette} : `) : null, x.texte))));
      if (p.nouvelles.length)
        rang('Ce qu’il a fait', el('ul', '', ...p.nouvelles.map((n) => el('li', '', el('time', '', heure(n.t)), n.carte ? ` · ${n.carte} · ` : ' · ', n.texte))));
      corps.push(el('p', 'discret', `${mesure || vif ? '' : 'En ce moment, au travail ou arrêté : inconnu, GitHub ne le dit pas.'}${p.modele && !agents.de(p.cle) ? ` Modèle : ${p.modele}.` : ''}`));
    }
    $('fiche').replaceChildren(...corps);
  }

  function dessiner() {
    const d = source?.donnees();
    const maintenant = Date.now();
    etat = d ? agents.completer(repondues.retirer(calculer(d, reglages, maintenant))) : null;
    etatGeneral();
    dessinerNoms(maintenant);
    dessinerEchanges();
    dessinerAttente();
    temps.dessiner(etat);
    const defile = $('fiche').scrollTop;
    dessinerFiche(maintenant);
    $('fiche').scrollTop = defile;
    // Ceux qui n'ont pas de personnage
    $('sans-place').replaceChildren(...(etat?.personnes ?? []).filter((p) => !postes[p.cle]).map((p) => {
      const b = el('button', '', `${p.nom} · ${p.poste}${p.tache ? ` : ${p.tache.id}` : ''}`, el('small', '', phraseDeNouvelle(p, maintenant, heure)));
      b.type = 'button';
      b.addEventListener('click', () => ouvrir(ouverte === p.cle ? null : p.cle));
      return b;
    }), ...(etat?.inconnus ?? []).map((x) => {
      const quoi = [x.cartes.length ? `cartes ${x.cartes.slice(0, 4).join(', ')}` : null, x.ecrit ? `rapport à ${heure(x.ecrit)}` : null].filter(Boolean).join(' · ');
      return el('p', 'inconnu', el('b', '', x.nom), ` : poste absent des réglages${quoi ? ` (${quoi})` : ''}`);
    }));
  }

  /** Cliquer sur quelqu'un ouvre sa discussion quand il y en a une, sinon sa fiche. */
  function ouvrir(cle, quoi = agents.de(cle) ? 'discussion' : 'fiche') {
    ouverte = cle;
    cote = quoi;
    agents.ouvrir(quoi === 'discussion' ? cle : null);
    dessiner();
    if (cle && quoi === 'fiche') $('fiche').scrollTop = 0;
    if (cle && quoi === 'discussion') parole.ecrire();
  }

  /** Une carte change de mains, ou c'est l'heure du topo : la raison se lit en haut. `null` : fini. */
  function annoncer(r) {
    $('reunion').hidden = !r;
    if (!r) return;
    $('reunion').className = r.genre;
    if (r.genre === 'topo') {
      const rapports = etat.personnes.filter((p) => r.qui.includes(p.cle) && p.rapport).map((p) => `${p.poste} ${heure(p.rapport)}`);
      $('reunion').replaceChildren(
        el('div', 'entete', el('b', '', `Le topo de ${r.heure} h`)),
        el('p', '', rapports.length ? `Leurs rapports : ${rapports.join(', ')}.` : 'Ceux qui ont donné des nouvelles se réunissent.'));
      return;
    }
    const cartes = `${r.cartes.length > 1 ? 'les' : 'la'} ${r.cartes.slice(0, 3).join(', ')}`;
    const absent = r.absent && nomDe(r.absent, '');
    $('reunion').replaceChildren(
      el('div', 'entete', el('b', '', nomDe(r.de, '')), el('span', 'fait', `${GENRES[r.genre]} ${cartes} ${r.genre === 'renvoyee' ? 'à' : 'pour'} ${nomDe(r.a, '')}`), el('time', '', heure(r.t))),
      el('p', '', r.titre),
      // « À vérifier. » tout seul n'apprend rien de plus que la première ligne
      ...(r.texte.length > 20 ? [el('p', 'discret', r.texte)] : []),
      ...(absent ? [el('p', 'discret', `${absent} n’a pas donné de nouvelles récentes : la carte l’attend.`)] : []));
    $('reunion').style.setProperty('--teinte', postes[r.de]?.teinte ?? '#7b8aa3');
  }

  const muet = () => {
    try {
      return stockage?.getItem('bureau:muet') === '1';
    } catch {
      return false;
    }
  };
  function dessinerSon() {
    $('son').textContent = muet() ? 'Son coupé' : 'Son activé';
    $('son').setAttribute('aria-pressed', String(!muet()));
  }

  /** Une note, une seule fois, quand quelqu'un a besoin du patron. La nuit et pendant un jeu, elle attend. */
  async function peutEtreSonner() {
    if (photo || !etat) return;
    if (!sonnette.nouvelle(etat) || muet()) return sonnette.retenir(etat);
    if (faitNuit(Date.now(), reglages)) return;
    const vu = etat;
    await regarderJeu();
    if (jeu) return;
    if (await sonner()) sonnette.retenir(vu);
  }

  async function lire() {
    if (!source || lecture || Date.now() < repriseA) return dessiner();
    derniereTentative = Date.now();
    lecture = source.lire();
    let reussie = false;
    etatGeneral();
    try {
      await lecture;
      reussie = true;
      repondues.suivre(calculer(source.donnees(), reglages, Date.now()));
      erreur = erreurReglages;
      repriseA = 0;
    } catch (e) {
      erreur = e.name === 'ErreurLecture' ? e.message : 'Je n’ai pas réussi à lire les cartes.';
      repriseA = e.reprise ?? 0;
      if (e.name !== 'ErreurLecture') console.error(e);
    }
    lecture = null;
    dessiner();
    if (etat) surEtat(etat);
    if (reussie && !photo) {
      cloches.suivre(source.donnees().cartes, Date.now());
      cloches.reveiller();
    }
    peutEtreSonner();
  }

  const enPause = () => jeu;

  async function regarderJeu() {
    if (!LOGICIEL) return;
    try {
      const avant = jeu;
      jeu = (await (await fetch('./jeu')).json()).jeu === true;
      if (avant !== jeu) battre();
    } catch {
      jeu = false;
    }
  }

  function battre() {
    if (jeu) return etatGeneral();
    if (!document.hidden) temps.charger();
    // Fenêtre cachée : rien ne se dessine, mais on lit encore, deux fois moins souvent. Sans ça, le petit son ne servirait à rien.
    const minutes = cloches.active() ? Math.min(MINUTES_SONNETTE, reglages.minutesEntreLectures) : reglages.minutesEntreLectures * (document.hidden ? 2 : 1);
    if (Date.now() - derniereTentative >= minutes * 60_000) return void lire();
    cloches.reveiller(); // celui qui venait de l'être : dix minutes ont passé
    if (!document.hidden) {
      dessiner();
      peutEtreSonner(); // la nuit ou le jeu sont finis
    }
  }

  $('actualiser').addEventListener('click', () => {
    // Deux clics de suite ne mangent pas les lectures permises.
    if (Date.now() - derniereTentative > 20_000) lire();
  });
  dessinerSon();
  $('son').addEventListener('click', () => {
    const couper = !muet();
    try {
      stockage?.setItem('bureau:muet', couper ? '1' : '0');
    } catch {
      // Le choix ne sera pas retenu.
    }
    dessinerSon();
    if (!couper) sonner(); // pour savoir à quoi il ressemble
  });
  // Petite fenêtre : la pièce d'abord, les panneaux s'ouvrent d'un clic.
  const petite = innerWidth < 1350;
  for (const [bouton, panneau] of [['plier-echanges', 'echanges'], ['plier-attente', 'attente']]) {
    $(panneau).classList.toggle('plie', petite);
    $(bouton).setAttribute('aria-expanded', String(!petite));
    $(bouton).addEventListener('click', () => {
      const plie = $(panneau).classList.toggle('plie');
      $(bouton).setAttribute('aria-expanded', String(!plie));
    });
  }
  addEventListener('keydown', (e) => e.key === 'Escape' && ouvrir(null));
  addEventListener('focus', () => parole.maj());

  const arrivee = embaucher.arrivee();
  if (arrivee && postes[arrivee.cle]) {
    if (arrivee.arrive) surArrivee(arrivee.cle);
    ouvrir(arrivee.cle, 'discussion');
  }
  if (!photo) agents.commencer();
  dessiner(); // tout de suite, ce qui était connu, avec son heure
  let premiere = Promise.resolve();
  if (source) {
    if (etat && !photo) surEtat(etat);
    premiere = Promise.all([regarderJeu(), cloches.pret, ias.pret, temps.charger()]).then(() => (jeu ? undefined : lire()));
    if (!photo) {
      setInterval(battre, 30_000);
      setInterval(regarderJeu, 15_000);
      document.addEventListener('visibilitychange', battre);
    }
  }
  return {
    etiquettes, enPause, ouvrir: (cle) => (postes[cle]?.libre ? ajouterQuelquun() : ouvrir(cle)), premiere, annoncer,
    etat: () => etat,
    /** Il quitte son bureau (seul son nom le suit), ou il y revient. */
    deplacer(cle, chezLui) {
      if (chezLui) ailleurs.delete(cle);
      else ailleurs.add(cle);
      etiquettes[cle].classList.toggle('ailleurs', !chezLui);
      postes[cle].vivre?.((vifDe(cle) ? vifDe(cle).genre === 'travaille' : temps.travaille(cle)) ?? Boolean(etat?.personnes.find((p) => p.cle === cle)?.frais), chezLui);
    },
    panne(message) {
      $('panne').hidden = false;
      $('panne').textContent = message;
    },
  };
}
