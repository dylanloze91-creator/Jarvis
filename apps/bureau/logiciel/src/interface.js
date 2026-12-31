/** Ce qui s'écrit par-dessus la pièce : les noms, les nouvelles, ce qui attend le patron, la fiche de chacun. */
import { SourceGitHub, verifierReglages } from './etat/github.js';
import { Fins } from './etat/fins.js';
import { blocages, devantQui } from './etat/blocages.js';
import { calculer, phraseDeNouvelle } from './etat/lecture.js';
import { Sonnette, faitNuit } from './etat/moments.js';
import { Repondues } from './etat/repondues.js';
import { attente } from './etat/rythme.js';
import { ETATS, appeler, designer, finDe, lister, phraseFin, premierePhrase, situation } from './etat/situation.js';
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
  const fins = new Fins(stockage, source?.cleSon ?? 'bureau');
  const deplies = new Set(); // ce qui est ouvert d'un clic, d'un dessin à l'autre
  let etats = {}; // cle → { genre, texte }
  let bloques = []; // ce que voit le chef d'atelier
  let lueA = 0; // la dernière lecture réussie depuis l'ouverture
  let rattrape = true; // la lecture qui suit l'ouverture ou une partie : ce qui s'est fini entre-temps se voit, sans s'annoncer
  const ailleurs = new Set(); // ceux qui ont quitté leur bureau pour la table

  document.title = reglages?.titre ?? 'Le bureau';
  $('titre').textContent = document.title;

  for (const [cle, p] of Object.entries(postes)) {
    const e = el('button', `nom${p.vide ? ' vide' : ''}${p.chef ? ' chef' : ''}`);
    e.type = 'button';
    e.style.setProperty('--teinte', p.teinte);
    const { titre, sous } = p.vide ? { titre: p.libre ? '+' : p.nom, sous: '' } : p.chef ? { titre: p.nom, sous: '' } : appeler(p, reglages.equipe);
    if (p.vide) e.title = p.libre ? 'Place libre : ajouter quelqu’un' : `${p.nom} : ${p.poste}`;
    if (p.libre) e.setAttribute('aria-label', e.title);
    e.append(el('i', 'forme'), el('span', 'qui', el('b', '', titre), sous ? el('small', '', sous) : null), el('span', 'ligne'));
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
        const { titre, sous } = appeler(m, reglages.equipe);
        etiquettes[m.cle].querySelector('.qui').replaceChildren(el('b', '', titre), ...(sous ? [el('small', '', sous)] : []));
      }
      dessiner();
      if (etat) peutEtreSonner();
    },
    surFil: () => parole.maj(cote === 'discussion'),
  });
  const ias = lesIAs({ reglages: reglages ?? {}, el, lien });
  const parole = discussion({ el, heure, agents, ias, changerIA: (cle) => embaucher.changer(cle), stockage, postes, fermer: () => ouvrir(null), voirFiche: (cle) => ouvrir(cle, 'fiche'),
    demandesDe: (cle) => [...(etat?.questions ?? []).filter((q) => q.cle === cle && !q.ici).map((q) => q.texte), ...(etat?.enAttente ?? []).filter((c) => c.cle === cle).map((c) => `Carte ${c.id}, ${c.titre}. ${c.demande ?? ''}`.trim())],
    repondu(cle) {
      if (etat) repondues.repondreA(cle, etat, Date.now());
      dessiner();
    } });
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

  /** Un détail replié, qui reste ouvert quand la fiche se redessine. */
  function plier(cle, titre, ...corps) {
    const d = el('details', '', el('summary', '', titre), ...corps);
    d.open = deplies.has(cle);
    d.addEventListener('toggle', () => (d.open ? deplies.add(cle) : deplies.delete(cle)));
    return d;
  }

  function etatGeneral() {
    const lu = source?.donnees()?.luA;
    const souci = jeu ? 'En pause : un jeu tourne.'
      : erreur ? `${erreur}${lu ? ` Voici ce que je savais à ${heure(lu)}.` : ''}${repriseA > Date.now() ? ` Nouvel essai à ${heure(repriseA)}.` : ''}` : '';
    $('souci').textContent = souci;
    $('souci').hidden = !souci;
    $('source').textContent = souci || (lecture && !lu ? 'Première lecture des cartes…' : lu ? `Cartes lues à ${heure(lu)}` : '');
    $('actualiser').disabled = Boolean(lecture) || !source;
    const c = etat?.comptes;
    $('comptes').textContent = c?.total
      ? `${c.validees} tâches validées sur ${c.total} · ${c.enCours} en cours · ${c.aVerifier} à vérifier · ${c.aCorriger} à corriger`
      : '';
  }

  /** En haut à gauche, sans compter sur les étiquettes : combien travaillent, ont fini, sont arrêtés, et qui m'attend. */
  function dessinerResume() {
    if (!etat) return $('resume').replaceChildren(el('li', '', lecture ? 'Première lecture…' : ''));
    const gens = reglages.equipe.filter((m) => etats[m.cle]);
    const de = (genre) => gens.filter((m) => etats[m.cle].genre === genre);
    const ligne = (genre, texte) => el('li', genre, el('i', 'forme'), texte);
    const attendent = de('attend');
    const cartes = etat.enAttente.filter((c) => !etats[c.cle]);
    const nom = lister(attendent.map((m) => designer(m, reglages.equipe)));
    $('resume').replaceChildren(
      attendent.length || cartes.length
        ? ligne('attend', attendent.length ? `${nom.charAt(0).toUpperCase()}${nom.slice(1)} ${attendent.length > 1 ? ETATS.attend.des : ETATS.attend.un}` : 'Une carte t’attend')
        : ligne('personne', 'Personne ne t’attend'),
      ...['travaille', 'fini', 'arret'].flatMap((g) => {
        const n = de(g).length;
        return n ? [ligne(g, `${n} ${n > 1 ? ETATS[g].des : ETATS[g].un}`)] : [];
      }));
  }

  const auTravail = (cle) => etats[cle]?.genre === 'travaille';
  function dessinerNoms(maintenant) {
    etats = {};
    for (const p of etat?.personnes ?? []) {
      if (p.vide) continue;
      const ici = agents.de(p.cle);
      const s = etats[p.cle] = situation({
        p, ici: vifDe(p.cle) ? ici : null, trace: temps.maintenant(p.cle), maintenant, heure, reveil: cloches.enRoute(p, maintenant),
        attendu: etat.questions.some((q) => q.cle === p.cle) || etat.enAttente.some((c) => c.cle === p.cle),
      });
      const e = etiquettes[p.cle];
      if (!e) continue;
      montrerEtat(e, s);
      e.classList.toggle('repondu', Boolean(ici?.nonLu && s.genre !== 'attend'));
      e.title = p.tache ? `${p.tache.id} · ${p.tache.titre}` : temps.mission(p.cle) ?? '';
      postes[p.cle].vivre?.(auTravail(p.cle), !ailleurs.has(p.cle));
      // Vu sur ce PC, pas deviné d'après ses cartes.
      if (s.genre === 'travaille' && (ici || temps.maintenant(p.cle))) p.mesure = 'travaille';
    }
    bloques = etat ? blocages(etat, { etats, equipe: reglages.equipe, maintenant, heure }) : [];
    // Il avait écrit « terminé », et une carte l'attend depuis longtemps : les deux étiquettes disent la même chose.
    for (const b of bloques) {
      if (b.sorte !== 'agent' || etats[b.cle]?.genre !== 'fini') continue;
      etats[b.cle] = { genre: 'arret', texte: 'Arrêté, une carte l’attend' };
      if (etiquettes[b.cle]) montrerEtat(etiquettes[b.cle], etats[b.cle]);
    }
    dessinerChef();
  }
  function montrerEtat(e, s) {
    e.dataset.etat = s.genre;
    e.querySelector('.ligne').textContent = s.texte;
  }

  /** Devant qui le chef d'atelier se place. Quelqu'un qui est à table n'est pas à son bureau : il l'attend. */
  const bloque = () => devantQui(bloques, (cle) => postes[cle]?.perso && !ailleurs.has(cle));
  const leChef = reglages?.equipe.find((m) => m.chef);
  function dessinerChef() {
    const e = leChef && etiquettes[leChef.cle];
    if (!e) return;
    const devant = bloque();
    const qui = devant && reglages.equipe.find((m) => m.cle === devant.cle);
    e.classList.toggle('alerte', bloques.length > 0);
    e.querySelector('.ligne').textContent = !etat ? '' : devant?.sorte === 'equipe' ? 'Toute l’équipe est arrêtée' : qui ? `Bloqué : ${designer(qui, reglages.equipe)}` : bloques.length ? 'Une carte est bloquée' : 'Rien n’est bloqué';
    e.title = bloques[0]?.texte ?? '';
    postes[leChef.cle].vivre?.(false);
  }

  /** « Le testeur a terminé » : une fois par arrêt, jamais pendant un jeu ni la nuit. Le signe sur son étiquette, lui, reste. */
  function suivreLesFins(maintenant) {
    if (!etat || photo) return;
    const muet = jeu || rattrape || !choix('prevenir') || faitNuit(maintenant, reglages);
    fins.suivre(etat.personnes.filter((p) => etats[p.cle]).map((p) => finDe({ p, s: etats[p.cle], ici: vifDe(p.cle) ? agents.de(p.cle) : null, lu: lueA, maintenant })), maintenant, { muet });
    const qui = fins.prendre(maintenant);
    if (qui.length) prevenir(qui.map((cle) => reglages.equipe.find((m) => m.cle === cle)));
  }
  function prevenir(gens) {
    const titre = phraseFin(gens, reglages.equipe);
    window.prevenus = [...(window.prevenus ?? []), titre];
    if (LOGICIEL) fetch('./prevenir', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ titre, cle: gens.length === 1 ? gens[0].cle : null }) }).catch(() => {});
  }
  /** Un clic sur la notification : la fenêtre est déjà revenue devant, on montre celui qui a fini. */
  async function suivreLesClics() {
    for (;;) {
      try {
        const r = await fetch('./clic');
        if (!r.ok) throw new Error('pas un clic');
        const { cle } = await r.json();
        ouvrir(postes[cle] ? cle : null);
      } catch {
        await new Promise((fini) => setTimeout(fini, 5000));
      }
    }
  }

  const nomDe = (cle, qui) => {
    const m = reglages.equipe.find((x) => x.cle === cle);
    return m ? appeler(m, reglages.equipe).titre : qui.charAt(0).toUpperCase() + qui.slice(1);
  };

  function dessinerEchanges() {
    $('echanges').hidden = !etat;
    if (!etat) return;
    const liste = etat.echanges.slice(0, 12).map((x) => {
      const cartes = x.cartes.length > 3 ? `${x.cartes.slice(0, 2).join(', ')} et ${x.cartes.length - 2} autres` : x.cartes.join(', ');
      const id = `echange:${x.t}|${x.qui}|${x.genre}|${x.cartes[0]}`;
      const li = el('li', x.genre, plier(id, el('span', 'entete', el('b', '', nomDe(x.cle, x.qui)), el('span', 'fait', `${GENRES[x.genre]} ${x.cartes.length > 1 ? 'les' : 'la'} ${cartes}`), el('time', '', heure(x.t))), el('p', '', x.texte)));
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
  const bouton = (texte, agir, classe = 'petit') => {
    const b = el('button', classe, texte);
    b.type = 'button';
    b.addEventListener('click', agir);
    return b;
  };
  /** Un seul geste par demande : lui répondre ici s'il est là, sinon dire que c'est fait ailleurs. */
  function geste(x, classe) {
    if (x.cle && agents.de(x.cle)) return bouton('Répondre', () => ouvrir(x.cle, 'discussion'), classe);
    const b = bouton('J’ai répondu', () => jaiRepondu(x), classe);
    b.title = 'Elle quitte l’écran tout de suite. Elle revient si on te redemande.';
    return b;
  }

  /** Ce qu'il a dit réglé et que le rapport demande encore : un clic de trop se rattrape. */
  function dessinerDejaRepondu() {
    const l = repondues.liste;
    $('deja-repondu').replaceChildren(...(l.length ? [plier('deja', `Déjà répondu : ${l.length}`, ...l.map((x) => el('div', '', el('p', '', x.carte ? `Carte ${x.carte} · ${x.titre ?? ''}` : `${x.qui} : ${x.texte}`), bouton('La remettre', () => {
      repondues.remettre(x);
      dessiner();
      if (etat) sonnette.retenir(etat); // il vient de la lire : pas de petit son
    }))))] : []));
  }

  function dessinerAttente() {
    dessinerDejaRepondu();
    const n = (etat?.questions.length ?? 0) + (etat?.enAttente.length ?? 0);
    $('attente').hidden = !n || ouverte !== null;
    if ($('attente').hidden) return;
    /** Une phrase ; le texte entier au clic. */
    const demande = (x, qui, texte, t, plus = null) => {
      const { phrase, reste } = premierePhrase(texte);
      const li = el('li', '', el('b', '', qui),
        reste || plus ? plier(`demande:${qui}|${texte}`, phrase, reste ? el('p', '', texte.slice(phrase.length).trim()) : null, plus, t ? el('p', 'discret', `Écrit ${heure(t).startsWith('le') ? '' : 'à '}${heure(t)}`) : null) : el('p', '', phrase),
        geste(x));
      li.style.setProperty('--teinte', postes[x.cle]?.teinte ?? '#f0b84a');
      return li;
    };
    $('liste-attente').replaceChildren(
      ...etat.questions.map((q) => demande(q, nomDe(q.cle, q.qui), q.texte, q.ici ? null : q.ecrit)),
      ...etat.enAttente.map((c) => demande(c, c.cle ? `${nomDe(c.cle, '')} · carte ${c.id}` : `Carte ${c.id}`, c.demande ?? c.titre, c.depuis, el('p', '', lien(c.titre, source.lienCarte(c.fichier))))),
    );
  }

  function dessinerFiche(maintenant) {
    const p = etat?.personnes.find((x) => x.cle === ouverte);
    const m = reglages?.equipe.find((x) => x.cle === ouverte) ?? postes[ouverte];
    $('fiche').hidden = !m || cote !== 'fiche';
    parole.montrer(m && cote === 'discussion' ? ouverte : null);
    surPanneau(m && cote === 'discussion' ? innerWidth - $('discussion').offsetLeft : 0);
    for (const [cle, e] of Object.entries(etiquettes)) e.classList.toggle('choisi', cle === ouverte);
    if (!m || cote !== 'fiche') return;
    const fermer = bouton('×', () => ouvrir(null), 'fermer');
    fermer.setAttribute('aria-label', 'Fermer la fiche');
    const { titre, sous } = appeler(m, reglages.equipe);
    const s = etats[ouverte];
    const ici = agents.de(ouverte);
    const corps = [fermer, el('h2', '', titre, sous ? el('small', '', sous) : null)];
    $('fiche').style.setProperty('--teinte', postes[ouverte]?.teinte ?? '#7b8aa3');
    if (s) {
      const e = el('p', 'etat', el('i', 'forme'), s.texte);
      e.dataset.etat = s.genre;
      corps.push(e);
    }
    const replis = [];
    const replier = (nom, ...v) => v.filter(Boolean).length && replis.push(plier(`${ouverte}:${nom}`, nom, ...v));
    if (m.allure === 'vide') corps.push(el('p', '', 'Cette place attend quelqu’un.'));
    else if (m.chef) corps.push(el('p', '', bloques.length ? 'Ce qui bloque en ce moment, d’après les cartes et les envois :' : 'Il regarde qui est arrêté alors qu’une carte l’attend, et ce qui traîne. En ce moment, rien n’est bloqué.'),
      ...(bloques.length ? [el('ul', 'blocages', ...bloques.map((b) => {
        const lui = reglages.equipe.find((x) => x.cle === b.cle);
        const li = el('li', '', lui ? el('b', '', appeler(lui, reglages.equipe).titre) : null, el('p', '', b.texte));
        li.style.setProperty('--teinte', postes[b.cle]?.teinte ?? '#ff9d3c');
        return li;
      }))] : []), el('p', 'discret', 'Il ne relance personne et ne change aucune carte.'));
    else if (!p) corps.push(el('p', '', 'Pas encore de nouvelles lues.'), ...embaucher.partie(m, dessiner));
    else {
      if (p.tache) corps.push(el('p', 'tache', lien(`${p.tache.id} · ${p.tache.titre}`, source.lienCarte(p.tache.fichier))));
      const demandes = [...etat.questions, ...etat.enAttente].filter((x) => x.cle === p.cle && !x.ici);
      for (const x of demandes) corps.push(el('div', 'demande', el('p', '', x.texte ?? x.demande ?? x.titre), ici ? null : geste(x)));
      // Un seul bouton : ce qu'on peut faire avec lui maintenant.
      const siennes = embaucher.partie(m, dessiner);
      if (ici) corps.push(el('div', 'gestes', bouton(s?.genre === 'attend' ? 'Répondre' : 'Discussion', () => ouvrir(ouverte, 'discussion'), 'principal')));
      else if (m.cloud) {
        if (!demandes.length) {
          const a = lien('Lui écrire sur claude.ai', 'https://claude.ai/code/routines');
          a.className = 'bouton';
          a.title = 'Il travaille dans le cloud : choisis sa tâche, puis sa dernière conversation.';
          corps.push(el('div', 'gestes', a));
        }
      } else corps.push(...siennes);
      const mesure = temps.phrase(p.cle);
      const enRoute = cloches.enRoute(p, maintenant);
      const vif = vifDe(p.cle);
      const phrase = vif?.texte ?? mesure ?? (enRoute ? `réveil envoyé à ${heure(enRoute)}, pas encore de nouvelle` : phraseDeNouvelle(p, maintenant, heure));
      replier('En ce moment',
        el('p', '', `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}${p.derniere?.precis ? ` (${p.sommeil || mesure ? 'dernière nouvelle ' : ''}${heure(p.derniere.t)})` : ''}`),
        p.sommeil?.manque && !vif ? el('p', 'alerte', 'Deux réveils sont passés sans un mot de lui, alors qu’une carte l’attend.') : null,
        !vif && !enRoute && !p.sommeil?.manque && p.sommeil?.prochain ? el('p', 'discret', 'Entre deux réveils : ce n’est pas une panne.') : null,
        p.autres.length ? el('p', 'discret', `Aussi ouvertes à son nom : ${p.autres.map((a) => a.id).join(', ')}`) : null,
        el('p', 'discret', `${mesure || vif ? '' : 'D’après ses cartes et son rapport : GitHub ne dit pas s’il est ouvert.'}${m.cloud ? ' Il travaille dans le cloud.' : ''}${p.modele && !ici ? ` Modèle : ${p.modele}.` : ''}`));
      if (p.points.length)
        replier(p.rapportePar ? `Ce qu’en dit le rapport (${p.rapportePar.toLowerCase()})` : 'Son rapport',
          el('ul', '', ...p.points.map((x) => el('li', '', x.etiquette ? el('b', '', `${x.etiquette} : `) : null, x.texte))));
      if (p.nouvelles.length)
        replier('Ce qu’il a fait', el('ul', '', ...p.nouvelles.map((n) => el('li', '', el('time', '', heure(n.t)), n.carte ? ` · ${n.carte} · ` : ' · ', n.texte))));
      if (p.missions) replier('Ses missions', el('p', '', `${p.missions.faites} réussies sur ${p.missions.prevues} prévues`));
      replier('Son temps', ...temps.partie(m, p));
      if (m.sonnette) replier('Sa sonnette', ...cloches.partie(m));
      if ((ici || m.cloud) && siennes.length) replier('Son IA et sa place', ...siennes);
      corps.push(...replis);
    }
    $('fiche').replaceChildren(...corps);
  }

  /** Une question posée dans sa fenêtre PowerShell, lue dans ses traces. Vieille d'une demi-journée, elle n'attend plus personne. */
  function avecFenetres(e, maintenant) {
    for (const m of reglages.equipe) {
      const t = agents.de(m.cle) ? null : temps.maintenant(m.cle);
      if (t?.genre === 'accord' && maintenant - t.depuis < 12 * 3600_000) e.questions.push({ cle: m.cle, qui: `fenetre:${m.cle}`, texte: `Il attend ta réponse dans sa fenêtre depuis ${heure(t.depuis)}.`, ecrit: t.depuis });
    }
    return e;
  }

  function dessiner() {
    if (!reglages) return etatGeneral();
    const d = source?.donnees();
    const maintenant = Date.now();
    etat = d ? agents.completer(repondues.retirer(avecFenetres(calculer(d, reglages, maintenant), maintenant))) : null;
    etatGeneral();
    dessinerNoms(maintenant);
    dessinerResume();
    suivreLesFins(maintenant);
    dessinerEchanges();
    dessinerAttente();
    temps.dessiner(etat);
    const defile = $('fiche').scrollTop;
    dessinerFiche(maintenant);
    $('fiche').scrollTop = defile;
    // Ceux qui n'ont pas de personnage
    $('sans-place').replaceChildren(...(etat?.personnes ?? []).filter((p) => !postes[p.cle]).map((p) => {
      const b = el('button', '', `${appeler(p, reglages.equipe).titre} : ${etats[p.cle]?.texte ?? ''}`);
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
      $('reunion').replaceChildren(el('div', 'entete', el('b', '', `Le topo de ${r.heure} h`)));
      return;
    }
    const cartes = `${r.cartes.length > 1 ? 'les' : 'la'} ${r.cartes.slice(0, 3).join(', ')}`;
    // La raison, entière, est dans « Leurs échanges ».
    $('reunion').title = r.texte;
    $('reunion').replaceChildren(
      el('div', 'entete', el('b', '', nomDe(r.de, '')), el('span', 'fait', `${GENRES[r.genre]} ${cartes} ${r.genre === 'renvoyee' ? 'à' : 'pour'} ${nomDe(r.a, '')}`)),
      r.absent ? el('p', 'discret', `${nomDe(r.absent, '')} n’a pas donné de nouvelles récentes.`) : '');
    $('reunion').style.setProperty('--teinte', postes[r.de]?.teinte ?? '#7b8aa3');
  }

  // Le petit son et les notifications : allumés tant qu'il ne les a pas coupés.
  const CHOIX = { son: 'bureau:muet', prevenir: 'bureau:sans-notification' };
  const choix = (quoi) => {
    try {
      return stockage?.getItem(CHOIX[quoi]) !== '1';
    } catch {
      return true;
    }
  };
  for (const quoi of Object.keys(CHOIX)) {
    $(quoi).checked = choix(quoi);
    $(quoi).addEventListener('change', () => {
      try {
        stockage?.setItem(CHOIX[quoi], $(quoi).checked ? '0' : '1');
      } catch {
        // Le choix ne sera pas retenu.
      }
      if (quoi === 'son' && $(quoi).checked) sonner(); // pour savoir à quoi il ressemble
    });
  }

  /** Une note, une seule fois, quand quelqu'un a besoin du patron. La nuit et pendant un jeu, elle attend. */
  async function peutEtreSonner() {
    if (photo || !etat) return;
    if (!sonnette.nouvelle(etat) || !choix('son')) return sonnette.retenir(etat);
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
      lueA = Date.now();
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
    if (reussie) rattrape = false;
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
      if (avant && !jeu) rattrape = true;
      if (avant !== jeu) battre();
    } catch {
      jeu = false;
    }
  }

  function battre() {
    if (jeu) return etatGeneral();
    if (!document.hidden) temps.charger();
    const regardee = !document.hidden && document.hasFocus();
    const minutes = cloches.active() ? Math.min(MINUTES_SONNETTE, reglages.minutesEntreLectures) : reglages.minutesEntreLectures;
    const pause = attente({ regardee, minutes, ...source.quota, maintenant: Date.now() });
    // Un agent d'ici vient de s'arrêter : on relit sans attendre, pour savoir s'il lui reste une carte.
    const arret = Object.values(agents.gens()).some((g) => ['repos', 'arrete'].includes(g.maintenant.genre) && g.maintenant.depuis > derniereTentative && Date.now() - g.maintenant.depuis < 10 * 60_000);
    if (Date.now() - derniereTentative >= (arret ? Math.min(pause, 30_000) : pause)) return void lire();
    cloches.reveiller(); // celui qui venait de l'être : dix minutes ont passé
    dessiner();
    if (!document.hidden) peutEtreSonner(); // la nuit ou le jeu sont finis
  }

  $('actualiser').addEventListener('click', () => {
    // Deux clics de suite ne mangent pas les lectures permises.
    if (Date.now() - derniereTentative > 20_000) lire();
  });
  for (const [quoi, panneau] of [['plier-echanges', 'echanges'], ['plier-attente', 'attente']])
    $(quoi).addEventListener('click', () => {
      const plie = $(panneau).classList.toggle('plie');
      $(quoi).setAttribute('aria-expanded', String(!plie));
    });
  const menu = (oui) => {
    $('menu').hidden = !oui;
    $('plus').setAttribute('aria-expanded', String(oui));
    $('plus').textContent = oui ? 'Moins' : 'Plus';
  };
  $('plus').addEventListener('click', () => menu($('menu').hidden));
  addEventListener('keydown', (e) => e.key === 'Escape' && ouvrir(null));
  addEventListener('focus', () => {
    parole.maj();
    if (source) battre(); // il revient regarder : ce qui a plus de 90 secondes se relit
  });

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
      if (LOGICIEL) suivreLesClics();
    }
  }
  return {
    etiquettes, enPause, ouvrir: (cle) => (postes[cle]?.libre ? ajouterQuelquun() : ouvrir(cle)), premiere, annoncer,
    etat: () => etat,
    /** La clé de celui devant qui le chef d'atelier doit être ; `null` : personne. */
    bloque: () => (jeu ? null : bloque()?.cle ?? null),
    /** Il quitte son bureau (seul son nom le suit), ou il y revient. */
    deplacer(cle, chezLui) {
      if (chezLui) ailleurs.delete(cle);
      else ailleurs.add(cle);
      etiquettes[cle].classList.toggle('ailleurs', !chezLui);
      postes[cle].vivre?.(auTravail(cle), chezLui);
    },
    panne(message) {
      $('panne').hidden = false;
      $('panne').textContent = message;
    },
  };
}
