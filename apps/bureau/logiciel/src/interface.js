/** Ce qui s'écrit par-dessus la pièce : les noms, les nouvelles, ce qui attend le patron, la fiche de chacun. */
import { SourceGitHub, verifierReglages } from './etat/github.js';
import { calculer, phraseDeNouvelle } from './etat/lecture.js';

const LOGICIEL = location.protocol === 'bureau:';
const GENRES = {
  prise: 'prend', rendue: 'rend', renvoyee: 'renvoie', bonne: 'trouve bonne', validee: 'valide', question: 'demande',
};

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

export function bureauVivant({ reglages, postes, photo }) {
  const $ = (id) => document.getElementById(id);
  const etiquettes = {};
  let etat = null;
  let ouverte = null;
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

  document.title = reglages?.titre ?? 'Le bureau';
  $('titre').textContent = document.title;

  for (const [cle, p] of Object.entries(postes)) {
    const m = reglages.equipe.find((x) => x.cle === cle);
    const e = el('button', `nom${p.vide ? ' vide' : ''}`);
    e.type = 'button';
    e.style.setProperty('--teinte', p.teinte);
    e.append(el('span', 'qui', el('b', '', m.nom), el('small', '', m.poste), el('i', 'demande')));
    if (!p.vide) e.append(el('span', 'tache'), el('span', 'quand'));
    e.addEventListener('click', () => ouvrir(ouverte === cle ? null : cle));
    document.body.append(e);
    etiquettes[cle] = e;
    p.vivre?.(false);
  }

  const heure = (t) => {
    const f = { timeZone: reglages.fuseau };
    const h = new Date(t).toLocaleTimeString('fr-FR', { ...f, hour: 'numeric', minute: '2-digit' }).replace(':', ' h ');
    const jour = (x) => new Date(x).toLocaleDateString('fr-FR', { ...f, day: 'numeric', month: 'numeric' });
    return jour(t) === jour(Date.now()) ? h : `le ${jour(t)} à ${h}`;
  };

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
      tache.textContent = p.tache
        ? `${p.tache.id} · ${p.tache.titre.replace(/\s*\([^)]*\)$/, '')}`
        : p.missions
          ? `${p.missions.faites} mission${p.missions.faites > 1 ? 's' : ''} réussie${p.missions.faites > 1 ? 's' : ''} sur ${p.missions.prevues}`
          : 'aucune tâche en cours sur les cartes';
      quand.textContent = phraseDeNouvelle(p, maintenant);
      e.classList.toggle('silence', !p.frais);
      e.classList.toggle('attend', p.questions.length > 0);
      e.title = p.tache?.titre ?? '';
      e.querySelector('.demande').textContent = p.questions.length ? `question pour ${etat.patron}` : '';
      postes[p.cle].vivre?.(p.frais);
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

  function dessinerAttente() {
    const n = etat?.questions.length ?? 0;
    $('attente').hidden = !etat || ouverte !== null || (!n && !etat.enAttente.length);
    if ($('attente').hidden) return;
    $('titre-attente').textContent = n ? `${n} question${n > 1 ? 's' : ''} pour ${etat.patron}` : 'Aucune question en ce moment';
    $('attente').classList.toggle('calme', !n);
    $('liste-attente').replaceChildren(
      ...etat.questions.map((q) => {
        const li = el('li', '', el('div', 'entete', el('b', '', nomDe(q.cle, q.qui)), q.ecrit ? el('time', '', heure(q.ecrit)) : null), el('p', '', q.texte));
        li.style.setProperty('--teinte', postes[q.cle]?.teinte ?? '#f0b84a');
        return li;
      }),
    );
    const c = etat.enAttente;
    $('cartes-attente').replaceChildren(
      ...(c.length ? [`Carte${c.length > 1 ? 's' : ''} en attente d’un oui : `, ...c.flatMap((x, i) => {
        const a = lien(x.id, source.lienCarte(x.fichier));
        a.title = x.titre;
        return i ? [', ', a] : [a];
      })] : []),
    );
  }

  function dessinerFiche(maintenant) {
    const p = etat?.personnes.find((x) => x.cle === ouverte);
    const m = reglages?.equipe.find((x) => x.cle === ouverte);
    $('fiche').hidden = !m;
    for (const [cle, e] of Object.entries(etiquettes)) e.classList.toggle('choisi', cle === ouverte);
    if (!m) return;
    const fermer = el('button', 'fermer', '×');
    fermer.type = 'button';
    fermer.setAttribute('aria-label', 'Fermer la fiche');
    fermer.addEventListener('click', () => ouvrir(null));
    const corps = [fermer, el('h2', '', m.nom, el('small', '', m.poste))];
    $('fiche').style.setProperty('--teinte', postes[ouverte]?.teinte ?? '#7b8aa3');
    if (m.allure === 'vide') corps.push(el('p', '', 'Cette place attend quelqu’un.'));
    else if (!p) corps.push(el('p', '', 'Pas encore de nouvelles lues.'));
    else {
      const rang = (nom, ...v) => corps.push(el('h3', '', nom), ...v);
      const phrase = phraseDeNouvelle(p, maintenant);
      corps.push(el('p', 'premiere', `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}${p.derniere?.precis ? ` (${heure(p.derniere.t)})` : ''}`));
      if (p.tache) {
        rang('Sa tâche', el('p', '', lien(`${p.tache.id} · ${p.tache.titre}`, source.lienCarte(p.tache.fichier))));
        if (p.autres.length) corps.push(el('p', 'discret', `Aussi ouvertes à son nom : ${p.autres.map((a) => a.id).join(', ')}`));
      }
      if (p.missions) rang('Ses missions', el('p', '', `${p.missions.faites} réussies sur ${p.missions.prevues} prévues`));
      if (p.questions.length) rang(`Il demande à ${etat.patron}`, el('ul', 'questions', ...p.questions.map((q) => el('li', '', q))));
      if (p.points.length)
        rang(p.rapportePar ? `Ce qu’en dit le rapport (${p.rapportePar.toLowerCase()})` : 'Son rapport',
          el('ul', '', ...p.points.map((x) => el('li', '', x.etiquette ? el('b', '', `${x.etiquette} : `) : null, x.texte))));
      if (p.nouvelles.length)
        rang('Ce qu’il a fait', el('ul', '', ...p.nouvelles.map((n) => el('li', '', el('time', '', heure(n.t)), n.carte ? ` · ${n.carte} · ` : ' · ', n.texte))));
      corps.push(el('p', 'discret', `En ce moment, au travail ou arrêté : inconnu, GitHub ne le dit pas.${p.modele ? ` Modèle : ${p.modele}.` : ''}`));
    }
    $('fiche').replaceChildren(...corps);
  }

  function dessiner() {
    const d = source?.donnees();
    const maintenant = Date.now();
    etat = d ? calculer(d, reglages, maintenant) : null;
    etatGeneral();
    dessinerNoms(maintenant);
    dessinerEchanges();
    dessinerAttente();
    const defile = $('fiche').scrollTop;
    dessinerFiche(maintenant);
    $('fiche').scrollTop = defile;
    // Ceux qui n'ont pas de personnage
    $('sans-place').replaceChildren(...(etat?.personnes ?? []).filter((p) => !postes[p.cle]).map((p) => {
      const b = el('button', '', `${p.nom} · ${p.poste}${p.tache ? ` : ${p.tache.id}` : ''}`, el('small', '', phraseDeNouvelle(p, maintenant)));
      b.type = 'button';
      b.addEventListener('click', () => ouvrir(ouverte === p.cle ? null : p.cle));
      return b;
    }));
  }

  function ouvrir(cle) {
    ouverte = cle;
    dessiner();
    if (cle) $('fiche').scrollTop = 0;
  }

  async function lire() {
    if (!source || lecture || Date.now() < repriseA) return dessiner();
    derniereTentative = Date.now();
    lecture = source.lire();
    etatGeneral();
    try {
      await lecture;
      erreur = erreurReglages;
      repriseA = 0;
    } catch (e) {
      erreur = e.name === 'ErreurLecture' ? e.message : 'Je n’ai pas réussi à lire les cartes.';
      repriseA = e.reprise ?? 0;
      if (e.name !== 'ErreurLecture') console.error(e);
    }
    lecture = null;
    dessiner();
  }

  const enPause = () => jeu;
  const dormir = () => document.hidden || jeu;

  async function regarderJeu() {
    if (!LOGICIEL || document.hidden) return;
    try {
      const avant = jeu;
      jeu = (await (await fetch('./jeu')).json()).jeu === true;
      if (avant !== jeu) battre();
    } catch {
      jeu = false;
    }
  }

  function battre() {
    if (document.hidden) return;
    if (jeu) return etatGeneral();
    if (Date.now() - derniereTentative >= reglages.minutesEntreLectures * 60_000) lire();
    else dessiner();
  }

  $('actualiser').addEventListener('click', () => {
    // Deux clics de suite ne mangent pas les lectures permises.
    if (Date.now() - derniereTentative > 20_000) lire();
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

  dessiner(); // tout de suite, ce qui était connu, avec son heure
  let premiere = Promise.resolve();
  if (source) {
    premiere = regarderJeu().then(() => (dormir() ? undefined : lire()));
    if (!photo) {
      setInterval(battre, 30_000);
      setInterval(regarderJeu, 15_000);
      document.addEventListener('visibilitychange', battre);
    }
  }
  return {
    etiquettes, enPause, ouvrir, premiere,
    panne(message) {
      $('panne').hidden = false;
      $('panne').textContent = message;
    },
  };
}
