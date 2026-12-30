/** Le temps de chacun : sa ligne sous son nom, sa partie de fiche, et le tableau de toute l'équipe. Mesuré, ou « inconnu ». */
import { MIN, debutDuJour, septJours, sommes } from './etat/temps.js';

const JOUR = 24 * 60 * MIN;
const CASE = 3 * MIN; // la plus petite tranche dessinée
const FAMILLE = { travail: 'travail', attente: 'attente', accord: 'arret', jeu: 'arret', quota: 'arret', panne: 'arret' };
const NOMS = { travail: 'travail', attente: 'attente', accord: 'attend une réponse', jeu: 'un jeu', quota: 'quota', panne: 'panne' };
const RESULTATS = { reussie: 'réussie', ratee: 'ratée', arretee: 'arrêtée', 'a-verifier': 'à vérifier', 'en-cours': 'en cours', coupee: 'coupée (Jarvis fermé)' };
/** « 35 min », « 1 h 04 », « 31 h 20 » : jamais en jours, et sans coupure de ligne. */
const duree = (ms) => {
  const min = Math.floor(ms / MIN);
  return (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`).replaceAll(' ', '\u00a0');
};
const pluriel = (n, un, des = `${un}s`) => `${n} ${n > 1 ? des : un}`;

export function horaires({ reglages, el, heure, teinte, surChange }) {
  const cadre = document.getElementById('horaires');
  const bulle = document.getElementById('bulle');
  let lu = null; // { t, postes }
  let etat = null;
  let ouvert = false;
  let lecture = null;

  function charger() {
    if (location.protocol !== 'bureau:') return Promise.resolve();
    lecture ??= fetch('./temps').then((r) => (r.ok ? r.json() : null)).then((v) => {
      if (v?.postes) lu = v;
      surChange();
    }, () => {}).finally(() => (lecture = null));
    return lecture;
  }

  const de = (cle) => (lu?.postes?.[cle]?.source ? lu.postes[cle] : null);

  /** Ce qu'il fait là, en une phrase. `null` : rien ne le mesure. */
  function phrase(cle) {
    const m = de(cle)?.maintenant;
    if (!m) return null;
    // plus de deux minutes sans lecture (PC en veille) : ce n'est plus « maintenant »
    if (Date.now() - lu.t > 2 * MIN) return null;
    const depuis = duree(Math.max(0, Date.now() - m.depuis));
    return {
      travail: `travaille depuis ${depuis}`,
      attente: `attend depuis ${depuis}`,
      accord: `attend une réponse depuis ${depuis}`,
      jeu: 'arrêté : un jeu tourne',
      quota: `arrêté : quota atteint à ${heure(m.depuis)}`,
      panne: `arrêté : panne à ${heure(m.depuis)}`,
      repos: `au repos depuis ${heure(m.depuis)}`,
      inconnu: `plus de trace depuis ${heure(m.depuis)}`,
    }[m.genre];
  }

  const detail = (m) => [m?.autre ? `${m.quoi} (un autre modèle : ${m.autre})` : m?.quoi, m?.mission && `« ${m.mission} »`].filter(Boolean).join(' · ');

  /** « 1 h 40 de travail · 35 min d'attente » */
  function resume(morceaux, a, b) {
    const s = sommes(morceaux, a, b);
    const arret = s.accord + s.jeu + s.quota + s.panne;
    return [`${duree(s.travail)} de travail`, s.attente >= MIN && `${duree(s.attente)} d’attente`, arret >= MIN && `${duree(arret)} d’arrêt`].filter(Boolean).join(' · ');
  }

  const freins = (morceaux, a, b) => Object.entries(sommes(morceaux, a, b)).filter(([g, ms]) => g !== 'travail' && ms >= MIN).sort((x, y) => y[1] - x[1])
    .map(([g, ms]) => [{ attente: 'essais et commandes', accord: 'une réponse attendue', jeu: 'un jeu', quota: 'quota', panne: 'panne' }[g], ms]);

  function montrer(e, lignes) {
    bulle.replaceChildren(...lignes.map((l, i) => el(i ? 'span' : 'b', '', l)));
    bulle.hidden = false;
    const r = bulle.getBoundingClientRect();
    bulle.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX - r.width / 2))}px`;
    bulle.style.top = `${e.clientY - r.height - 14 < 8 ? e.clientY + 18 : e.clientY - r.height - 14}px`;
  }
  const cacher = () => (bulle.hidden = true);

  /** La journée, de minuit à minuit. Chaque tranche prend la couleur de ce qui l'a le plus remplie. */
  function ligneDuTemps(morceaux) {
    const maintenant = lu.t;
    const debut = debutDuJour(maintenant, reglages.fuseau);
    const piste = el('div', 'piste');
    const du = morceaux.filter((m) => m.a > debut);
    const bandes = [];
    for (let t = debut; t < maintenant; t += CASE) {
      const s = sommes(du, t, t + CASE);
      const f = { travail: s.travail, attente: s.attente, arret: s.accord + s.jeu + s.quota + s.panne };
      const [genre, ms] = Object.entries(f).sort((x, y) => y[1] - x[1])[0];
      if (ms < 20_000) continue;
      const avant = bandes.at(-1);
      if (avant?.genre === genre && avant.a === t) avant.a = t + CASE;
      else bandes.push({ genre, de: t, a: t + CASE });
    }
    for (const b of bandes) {
      const i = el('i', b.genre);
      i.style.left = `${((b.de - debut) / JOUR) * 100}%`;
      i.style.width = `${((Math.min(b.a, maintenant) - b.de) / JOUR) * 100}%`;
      piste.append(i);
    }
    const la = el('i', 'maintenant');
    la.style.left = `${((maintenant - debut) / JOUR) * 100}%`;
    piste.append(la);
    piste.addEventListener('pointermove', (e) => {
      const r = piste.getBoundingClientRect();
      const t = debut + ((e.clientX - r.left) / r.width) * JOUR;
      const b = bandes.find((x) => t >= x.de - CASE && t < x.a + CASE);
      if (!b) return cacher();
      const s = sommes(du, b.de, b.a);
      montrer(e, [`${heure(b.de)} – ${heure(Math.min(b.a, maintenant))}`, ...Object.entries(s).filter(([, ms]) => ms >= 20_000).sort((x, y) => y[1] - x[1]).map(([g, ms]) => `${ms < MIN ? 'moins d’une minute' : duree(ms)} : ${NOMS[g]}`)]);
    });
    piste.addEventListener('pointerleave', cacher);
    const reperes = el('div', 'reperes', ...[0, 6, 12, 18, 24].map((h) => {
      const s = el('span', '', `${h} h`);
      s.style.left = `${(h / 24) * 100}%`;
      return s;
    }));
    return el('div', 'jour', piste, reperes);
  }

  /** Sept colonnes, une par jour, à la même échelle pour tous. */
  function semaine(morceaux, sommet) {
    const cadreJours = el('div', 'semaine');
    for (const j of septJours(lu.t, reglages.fuseau).reverse()) {
      const ms = sommes(morceaux, j.de, j.a).travail;
      const nom = new Date(j.de + 12 * 3600_000).toLocaleDateString('fr-FR', { timeZone: reglages.fuseau, weekday: 'long' });
      const barre = el('i', ms ? '' : 'vide');
      barre.style.height = `${ms ? Math.max(6, (ms / sommet) * 100) : 0}%`;
      const c = el('div', '', el('span', 'colonne', barre), el('small', '', nom[0].toUpperCase()));
      c.addEventListener('pointermove', (e) => montrer(e, [ms ? duree(ms) : 'Aucun travail mesuré', nom]));
      c.addEventListener('pointerleave', cacher);
      cadreJours.append(c);
    }
    return cadreJours;
  }

  const legende = () => el('div', 'legende', ...[['travail', 'il travaille'], ['attente', 'il attend (essais, commandes)'], ['arret', 'arrêté (réponse, jeu, quota, panne)']].map(([g, t]) => el('span', '', el('i', g), t)));

  function missions(m) {
    const depuis = septJours(lu.t, reglages.fuseau).at(-1).de;
    const la = m.missions.filter((x) => x.de >= depuis);
    const n = (r) => la.filter((x) => x.resultat === r).length;
    return { la, texte: la.length ? [n('en-cours') && `${n('en-cours')} en cours`, n('reussie') && pluriel(n('reussie'), 'réussie'), n('ratee') && pluriel(n('ratee'), 'ratée'), n('a-verifier') && `${n('a-verifier')} à vérifier`, n('arretee') + n('coupee') && pluriel(n('arretee') + n('coupee'), 'arrêtée')].filter(Boolean).join(' · ') : 'aucune mission' };
  }

  function bilan(p) {
    const b = p?.bilan;
    if (!b || !(b.rendues + b.aJuge)) return 'aucune carte rendue';
    return [b.aJuge && pluriel(b.aJuge, 'carte jugée', 'cartes jugées'), b.rendues && pluriel(b.rendues, 'carte rendue', 'cartes rendues'), b.jugees && `bonnes du premier coup : ${b.premierCoup} sur ${b.jugees}`, b.renvoyees && pluriel(b.renvoyees, 'renvoi')].filter(Boolean).join(' · ');
  }

  /** Pourquoi on ne sait pas. */
  const pourquoi = (m) => m.traces ? 'Pas de trace trouvée sur ce PC.' : m.cloud ? 'Il tourne chez Anthropic, qui ne donne pas ses heures.' : 'Rien ne mesure son temps ici.';

  /** Dans sa fiche. */
  function partie(m, p) {
    if (!lu || m.allure === 'vide') return [];
    const la = de(m.cle);
    const titre = el('h3', '', 'Son temps');
    if (!la) return [titre, el('p', '', `Inconnu. ${pourquoi(m)}`), el('p', 'discret', `Sept jours : ${bilan(p)}.`)];
    const debut = debutDuJour(lu.t, reglages.fuseau);
    const arrets = freins(la.morceaux, debut, lu.t);
    const suite = [titre, el('p', '', el('b', '', 'Aujourd’hui : '), `${resume(la.morceaux, debut, lu.t)}.`), ligneDuTemps(la.morceaux), legende()];
    if (la.maintenant && detail(la.maintenant)) suite.splice(1, 0, el('p', '', el('b', '', 'En ce moment : '), detail(la.maintenant)));
    if (arrets.length) suite.push(el('p', '', el('b', '', 'Ce qui l’arrête : '), arrets.map(([n, ms]) => `${n} (${duree(ms)})`).join(', ')));
    if (la.apprenti) {
      const { la: liste, texte } = missions(la);
      suite.push(el('h3', '', `Ses missions sur sept jours : ${texte}`), el('ul', '', ...liste.slice(0, 4).map((x) => el('li', x.resultat, el('time', '', heure(x.de)), ' · ', el('b', '', RESULTATS[x.resultat]), ` · ${x.quoi}`, x.raison ? el('span', 'raison', x.raison) : null))),
        el('p', 'discret', 'Réussie ou ratée d’après Jarvis : le testeur peut en juger autrement. Ses réponses dans la discussion ne sont pas comptées.'));
    } else suite.push(el('p', 'discret', `Sept jours : ${bilan(p)}.`));
    return suite;
  }

  function dessiner(etatNeuf) {
    etat = etatNeuf ?? etat;
    if (!ouvert) return;
    const corps = cadre.querySelector('.boite');
    const defile = corps?.scrollTop ?? 0;
    const dedans = cadre.contains(document.activeElement);
    const fermer = el('button', 'fermer', '×');
    fermer.type = 'button';
    fermer.setAttribute('aria-label', 'Fermer');
    fermer.addEventListener('click', () => ouvrir(false));
    const titre = el('h2', '', 'Qui travaille, et combien de temps');
    titre.id = 'titre-horaires';
    const boite = el('div', 'boite', fermer, titre);
    cadre.replaceChildren(boite);
    if (dedans) fermer.focus(); // sinon Échap ne ferme plus après une mise à jour
    if (!lu) {
      boite.append(el('p', '', location.protocol === 'bureau:' ? 'Je lis les traces de ce PC…' : 'Le temps se mesure dans le logiciel du bureau, pas dans un navigateur.'));
      return;
    }
    const debut = debutDuJour(lu.t, reglages.fuseau);
    const gens = reglages.equipe.filter((m) => m.allure !== 'vide');
    // Celui qu'on ne voit pas ailleurs d'abord, puis l'ordre des réglages : jamais un classement aux heures.
    const ordre = [...gens.filter((m) => m.traces?.missions), ...gens.filter((m) => !m.traces?.missions)];
    const semaines = septJours(lu.t, reglages.fuseau);
    const sommet = Math.max(2 * 60 * MIN, ...ordre.flatMap((m) => semaines.map((j) => sommes(de(m.cle)?.morceaux ?? [], j.de, j.a).travail)));
    const table = el('table', '', el('thead', '', el('tr', '', ...['', 'Aujourd’hui', 'Sept jours', 'Ce que ça a donné', 'Ce qui l’arrête aujourd’hui'].map((t) => {
      const th = el('th', '', t);
      th.scope = 'col';
      return th;
    }))));
    const lignes = el('tbody');
    for (const m of ordre) {
      const la = de(m.cle);
      const p = etat?.personnes.find((x) => x.cle === m.cle);
      const genre = la?.maintenant?.genre;
      const qui = el('th', '', el('span', 'qui', el('b', '', m.nom), el('small', '', m.poste)), el('span', `la ${FAMILLE[genre] ?? 'repos'}`, phrase(m.cle) ?? (la ? 'aucune trace récente' : 'inconnu')));
      qui.scope = 'row';
      qui.style.setProperty('--teinte', teinte(m.cle));
      if (genre && genre !== 'repos' && detail(la.maintenant)) qui.append(el('span', 'detail', detail(la.maintenant)));
      const cellules = la
        ? [el('td', '', ligneDuTemps(la.morceaux), el('span', 'somme', resume(la.morceaux, debut, lu.t))),
          el('td', '', semaine(la.morceaux, sommet), el('span', 'somme', `${duree(sommes(la.morceaux, semaines.at(-1).de, lu.t).travail)} de travail`))]
        : [el('td', 'inconnu', `Inconnu. ${pourquoi(m)}`), el('td', 'inconnu', 'Inconnu')];
      if (la?.apprenti) {
        const { la: liste, texte } = missions(la);
        const rate = liste.find((x) => x.resultat === 'ratee');
        cellules.push(el('td', '', el('b', '', `Missions : ${texte}`), rate ? el('span', 'raison', `La dernière ratée : ${rate.raison ?? 'sans raison écrite'}`) : null));
      } else cellules.push(el('td', p?.bilan?.renvoyees > 1 ? 'souvent' : '', el('b', '', bilan(p)), p?.bilan?.renvoyees > 1 ? el('span', 'raison', 'Revient souvent en correction') : null));
      const arrets = la ? freins(la.morceaux, debut, lu.t) : [];
      const attend = p?.questions.length && etat?.patron ? `Il attend ${etat.patron}` : null;
      cellules.push(el('td', '', attend ? el('b', 'attend', attend) : null, arrets.length ? el('ul', '', ...arrets.map(([n, ms]) => el('li', '', el('b', '', duree(ms)), ` ${n}`))) : attend ? null : el('span', 'inconnu', la ? 'Rien' : 'Inconnu')));
      lignes.append(el('tr', '', qui, ...cellules));
    }
    table.append(lignes);
    boite.append(legende(), table,
      el('p', 'discret', `Mesuré à ${heure(lu.t)} sur les traces de ce PC ; rien n’en sort. Une commande de plus d’une minute compte comme de l’attente. Les parties de jeu ne sont notées que bureau ouvert.`));
    boite.scrollTop = defile;
  }

  function ouvrir(oui) {
    ouvert = oui;
    cadre.hidden = !oui;
    cacher();
    if (!oui) {
      cadre.replaceChildren();
      document.getElementById('temps').focus();
      return;
    }
    dessiner();
    charger();
    cadre.querySelector('.fermer').focus();
  }
  document.getElementById('temps').addEventListener('click', () => ouvrir(true));
  cadre.addEventListener('click', (e) => e.target === cadre && ouvrir(false));
  cadre.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') e.preventDefault(); // un seul bouton
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    ouvrir(false);
  });

  return {
    charger, phrase, partie, dessiner,
    /** Sa mission du moment, pour l'étiquette de celui qui n'a pas de carte. */
    mission: (cle) => (phrase(cle) && de(cle).maintenant.genre !== 'inconnu' ? de(cle).maintenant.mission ?? null : null),
    /** Vrai ou faux s'il est mesuré, `null` sinon. */
    travaille: (cle) => (phrase(cle) ? de(cle).maintenant.genre === 'travail' : null),
    genre: (cle) => (phrase(cle) ? de(cle).maintenant.genre : null),
  };
}
