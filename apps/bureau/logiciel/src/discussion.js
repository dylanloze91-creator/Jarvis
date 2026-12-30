/** La discussion avec un agent : ce qu'il écrit, ce qu'il fait, ce qu'il demande, et de quoi lui répondre. */
import { autourDeFiche } from './etat/conversation.js';
import { phraseManques } from './etat/ias.js';
import { court } from './etat/lecture.js';
import { mettreEnForme } from './texte.js';

const ETATS = { envoye: 'Envoyé', lu: 'Lu', perdu: 'Pas arrivé' };
const REPONSES = { oui: 'Tu as accepté.', non: 'Tu as refusé.', ecrit: 'Tu as répondu par écrit : rien n’a été accepté.', annulee: 'Elle n’attend plus de réponse.' };
const PART = 'Ta réponse part… Rien n’est encore accepté.';

export function discussion({ el, heure, agents, ias, changerIA, stockage, postes, fermer, voirFiche, demandesDe, repondu }) {
  const cadre = document.getElementById('discussion');
  let cle = null;
  const dessines = new Map(); // id → { v, noeud }
  const ouverts = new Set(); // les détails dépliés

  const bouton = (texte, agir, classe = '') => {
    const b = el('button', classe, texte);
    b.type = 'button';
    b.addEventListener('click', agir);
    return b;
  };
  const garde = {
    cle: () => `bureau:brouillon:${cle}`,
    lire: () => {
      try {
        return stockage?.getItem(garde.cle()) ?? '';
      } catch {
        return '';
      }
    },
    ecrire: (x) => {
      try {
        if (x) stockage?.setItem(garde.cle(), x);
        else stockage?.removeItem(garde.cle());
      } catch {
        // Le brouillon vit seulement dans la fenêtre.
      }
    },
  };

  const titre = el('h2');
  titre.id = 'titre-discussion';
  const etat = el('p', 'etat');
  const sonIA = el('small', 'son-ia');
  const liste = el('div', 'fil');
  liste.setAttribute('role', 'log');
  liste.tabIndex = 0;
  const souci = el('p', 'alerte');
  souci.setAttribute('role', 'alert');
  const champ = el('textarea');
  champ.rows = 2;
  champ.maxLength = 20_000;
  const envoyer = el('button', 'principal', 'Envoyer');
  const stop = bouton('Interrompre', () => agents.demander({ geste: 'interrompre', cle }));
  const croix = bouton('×', () => fermer(), 'fermer');
  croix.setAttribute('aria-label', 'Fermer la discussion');
  const rappel = el('div', 'rappel');
  const pied = el('form', '', rappel, souci, champ, el('div', 'gestes', envoyer, stop, el('small', 'aide', 'Maj + Entrée : aller à la ligne')));
  cadre.append(el('header', '', croix, titre, etat, el('div', 'onglets', el('b', '', 'Discussion'), bouton('Sa fiche', () => voirFiche(cle)), sonIA)), liste, pied);

  /** Il vient d'écrire à quelqu'un dont le rapport demande quelque chose : on propose, on n'efface pas. Il a pu parler d'autre chose. */
  const aProposer = new Set();
  let propose = null;
  function dessinerRappel() {
    const l = aProposer.has(cle) ? demandesDe(cle) : [];
    if (!l.length) aProposer.delete(cle);
    const v = l.length ? JSON.stringify([cle, l.map((q) => q.texte)]) : '';
    if (v === propose) return;
    propose = v;
    rappel.hidden = !l.length;
    rappel.replaceChildren(...(l.length ? [
      el('p', '', el('b', '', 'Tu viens de répondre à ça ?')),
      ...l.map((q, i) => el('div', '', el('p', '', court(q.texte, 220)), el('div', 'petits', bouton('J’ai répondu', () => repondu(q), 'petit'), i === l.length - 1 ? bouton('Non, je parlais d’autre chose', () => {
        aProposer.delete(cle);
        dessinerRappel();
      }, 'petit') : null))),
    ] : []));
  }

  const grandir = () => {
    champ.style.height = 'auto';
    champ.style.height = `${Math.min(190, champ.scrollHeight + 2)}px`;
  };
  champ.addEventListener('input', () => {
    garde.ecrire(champ.value);
    grandir();
  });
  champ.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      pied.requestSubmit();
    }
  });
  pied.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texte = champ.value.trim();
    if (!texte || envoyer.disabled) return;
    const a = cle; // on répond à celui qui est affiché, même s'il change pendant l'envoi
    const enDirect = agents.de(a)?.demande; // il répond à une demande posée ici même
    envoyer.disabled = true;
    souci.textContent = '';
    const r = await agents.demander({ geste: 'dire', cle: a, texte });
    envoyer.disabled = false;
    if (r.refus) {
      if (cle === a) souci.textContent = `${r.refus} Ton texte est gardé.`;
      return;
    }
    if (!enDirect) aProposer.add(a);
    dessinerRappel();
    if (cle === a && champ.value.trim() === texte) {
      champ.value = '';
      garde.ecrire('');
      grandir();
      champ.focus();
    }
    colle = true;
  });

  // On suit la fin de la discussion, sauf si l'on est remonté lire plus haut.
  let colle = true;
  liste.addEventListener('scroll', () => (colle = liste.scrollHeight - liste.scrollTop - liste.clientHeight < 40));

  const deplier = (id, resume, ...corps) => {
    const d = el('details', '', el('summary', '', resume), ...corps);
    d.open = ouverts.has(id);
    d.addEventListener('toggle', () => (d.open ? ouverts.add(id) : ouverts.delete(id)));
    return d;
  };
  const repondre = async (corps, noeud) => {
    for (const b of noeud.querySelectorAll('button')) b.disabled = true;
    const r = await agents.demander({ cle, ...corps });
    if (r.refus) {
      souci.textContent = r.refus;
      for (const b of noeud.querySelectorAll('button')) b.disabled = false;
    }
  };

  const FORMES = {
    patron(e) {
      const suite = [el('div', 'bulle', e.texte), el('small', `suivi ${e.etat}`, `${ETATS[e.etat] ?? ''} · ${heure(e.t)}`)];
      if (e.etat === 'perdu') suite.push(bouton('Remettre dans le champ', () => {
        champ.value = champ.value ? `${champ.value}\n${e.texte}` : e.texte;
        garde.ecrire(champ.value);
        grandir();
        champ.focus();
      }, 'petit'));
      return suite;
    },
    lui(e) {
      const [avant, apres] = e.fiche ? autourDeFiche(e.texte) : [e.texte];
      const bulle = (x) => (x ? el('div', 'bulle', ...mettreEnForme(x, el)) : null);
      return [bulle(avant), e.fiche ? ficheProposee(e) : null, bulle(apres), e.encours ? null : el('small', 'suivi', heure(e.t))];
    },
    actions(e) {
      const n = e.liste.length;
      const der = e.liste.at(-1);
      const encours = der.etat === 'encours';
      const rate = e.liste.filter((a) => a.etat === 'rate').length;
      return [deplier(e.id, el('span', encours ? 'encours' : '', n === 1 ? der.phrase : `${encours ? `${der.phrase} · ` : ''}${n} actions${rate ? `, dont ${rate} sans succès` : ''}`),
        ...e.liste.map((a) => deplier(a.id, `${a.phrase}${a.etat === 'rate' ? ' (sans succès)' : ''}`, el('pre', '', a.detail), a.rendu ? el('pre', 'rendu', a.rendu) : null)))];
    },
    bureau: (e) => [deplier(e.id, 'Le bureau lui a écrit', el('p', '', e.texte))],
    note: (e) => [el('p', e.alerte ? 'alerte' : '', e.texte)],
    accord(e) {
      const suite = [el('p', 'quoi', el('b', '', e.reponse ? 'Il demandait ton accord.' : 'Il te demande ton accord.'), ` ${e.reponse ? 'L’action' : 'Si tu acceptes'} : il ${e.phrase}.`), e.raison ? el('p', 'discret', e.raison) : null, el('p', 'discret', 'L’action exacte, en entier :'), el('pre', '', e.exact)];
      if (e.reponse) return [...suite, el('p', e.reponse === 'incertaine' ? 'alerte' : 'reponse', REPONSES[e.reponse] ?? e.texte)];
      if (e.part) return [...suite, el('p', 'reponse', PART)];
      if (e.echec) suite.push(el('p', 'alerte', e.echec));
      const g = el('div', 'gestes', bouton('Refuser', () => repondre({ geste: 'repondre', element: e.id, oui: false }, g)), bouton('Accepter cette fois', () => repondre({ geste: 'repondre', element: e.id, oui: true }, g), 'principal'));
      return [...suite, g, el('p', 'discret', 'Pas clair ? Écris-lui en bas « ça veut dire quoi ? » : rien n’est accepté en attendant.')];
    },
    question(e) {
      if (e.reponse) return [...e.questions.map((q) => el('p', 'quoi', q.question)), el('p', 'reponse', e.reponse === 'choix' ? `Ta réponse : ${e.texte}` : REPONSES[e.reponse] ?? e.texte)];
      if (e.part) return [...e.questions.map((q) => el('p', 'quoi', q.question)), el('p', 'reponse', PART)];
      const choix = {};
      const seule = e.questions.length === 1 && !e.questions[0].plusieurs;
      const valider = bouton('Répondre', () => repondre({ geste: 'repondre', element: e.id, choix }, bloc), 'principal');
      valider.disabled = true;
      const bloc = el('div', '', ...e.questions.map((q) => {
        const boutons = q.options.map((o) => {
          const b = bouton('', () => {
            if (seule) return repondre({ geste: 'repondre', element: e.id, choix: { [q.question]: o.label } }, bloc);
            const pris = b.getAttribute('aria-pressed') === 'true';
            if (!q.plusieurs) for (const x of boutons) x.setAttribute('aria-pressed', 'false');
            b.setAttribute('aria-pressed', String(!pris));
            choix[q.question] = boutons.filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.dataset.label).join(', ');
            valider.disabled = e.questions.some((x) => !choix[x.question]);
          });
          b.dataset.label = o.label;
          if (!seule) b.setAttribute('aria-pressed', 'false');
          b.append(el('b', '', o.label), o.description ? el('small', '', o.description) : '');
          return b;
        });
        return el('div', '', el('p', 'quoi', q.question), el('div', 'choix', ...boutons));
      }), seule ? null : el('div', 'gestes', valider));
      return [e.echec ? el('p', 'alerte', e.echec) : null, bloc, el('p', 'discret', 'Ou réponds avec tes mots, en bas.')];
    },
  };

  /** Sa fiche, à lire avant le oui. Seule la dernière peut être acceptée. */
  function ficheProposee(e) {
    const g = agents.de(cle);
    const f = agents.fil(cle);
    const derniere = f?.ordre.findLast((id) => f.elements.get(id)?.fiche) === e.id;
    const n = el('div', 'proposition', el('p', 'quoi', el('b', '', `Sa fiche : ${e.fiche.poste || 'poste sans nom'}`)), ...mettreEnForme(e.fiche.texte, el));
    const r = e.fiche.reveil;
    n.append(el('p', 'reveil', !r ? 'Il ne se réveille pas seul : il travaille quand tu lui écris.' : r.heures?.length ? `Il se réveille ${r.heures.length} fois par jour. Chaque réveil use un peu ton abonnement.` : 'Attention : il se réveille 24 fois par jour, même la nuit. Chaque réveil use ton abonnement.'));
    if (r && !r.heures?.length) n.lastChild.classList.add('alerte');
    if (g?.etape !== 'entretien') n.append(el('p', 'reponse', derniere ? 'Tu as dit oui.' : 'Remplacée par une fiche plus récente.'));
    else if (!derniere) n.append(el('p', 'reponse', 'Remplacée par une fiche plus récente.'));
    else if (e.fiche.manque) n.append(el('p', 'alerte', `${e.fiche.manque} Demande-lui de la récrire.`));
    else {
      if (e.fiche.texte.toLowerCase().includes(g.nom.toLowerCase())) n.append(el('p', 'alerte', `Le nom « ${g.nom} » y est écrit : tout le monde pourra le lire. Demande-lui de l’enlever si tu ne veux pas.`));
      const ia = ias.de(g.ia);
      const manque = ia && phraseManques(ia.nom, ia.sorte, e.fiche.besoins);
      n.append(manque ? el('p', 'alerte', `${manque} Donne-lui d’abord une autre IA : il garde son nom et votre discussion.`)
        : el('p', 'discret', ia?.sorte === 'claude' ? 'Elle ira sur GitHub, que tout le monde peut lire. Après ton oui, il pourra écrire du code dans sa copie, à lui.' : 'Elle reste sur ce PC. Avec cette IA, il discute : il n’écrit rien dans le projet.'));
      const accepter = (texte, classe) => bouton(texte, () => repondre({ geste: 'accepter', element: e.id, quandMeme: Boolean(manque) }, gestes), classe);
      const gestes = el('div', 'gestes', ...(manque ? [bouton('Changer d’IA', () => changerIA(cle), 'principal'), accepter('Oui quand même')] : [accepter('Oui, c’est ton poste', 'principal')]), bouton('À changer', () => champ.focus()));
      n.append(gestes);
    }
    return n;
  }

  function dessinerFil() {
    const f = agents.fil(cle);
    const g = agents.de(cle);
    if (agents.coupe()) souci.textContent = 'Le bureau ne retrouve pas le programme qui tient les agents. Il réessaie…';
    else if (souci.textContent.startsWith('Le bureau ne retrouve pas')) souci.textContent = '';
    if (!f) return liste.replaceChildren();
    for (const id of dessines.keys()) if (!f.ordre.includes(id)) dessines.delete(id);
    const noeuds = f.ordre.map((id) => f.elements.get(id)).filter(Boolean).map((e) => {
      const la = dessines.get(e.id);
      const v = `${e.v}${e.fiche ? `${g?.etape}${g?.ia}${f.ordre.length}` : ''}`; // une fiche change d'aspect quand une autre la remplace
      if (la?.v === v) return la.noeud;
      const n = la?.noeud ?? el('div', `element ${e.genre}`);
      n.classList.toggle('ouverte', (e.genre === 'accord' || e.genre === 'question') && !e.reponse);
      n.replaceChildren(...FORMES[e.genre](e).filter(Boolean));
      dessines.set(e.id, { v, noeud: n });
      return n;
    });
    // Ne remet que ce qui a changé de place : un détail déplié ou un texte sélectionné ne bouge pas.
    noeuds.forEach((n, i) => liste.children[i] !== n && liste.insertBefore(n, liste.children[i] ?? null));
    while (liste.children.length > noeuds.length) liste.lastChild.remove();
    if (colle) liste.scrollTop = liste.scrollHeight;
    if (g?.nonLu && !cadre.hidden && !document.hidden && document.hasFocus()) agents.demander({ geste: 'lu', cle });
  }

  function dessinerTete() {
    const g = agents.de(cle);
    if (!g) return;
    titre.replaceChildren(g.nom, el('small', '', g.poste || 'nouveau'));
    const ia = ias.de(g.ia);
    sonIA.textContent = [ia?.nom === g.nom ? null : ia?.nom, g.nomModele].filter(Boolean).join(' · ');
    const e = agents.etat(cle);
    etat.className = `etat ${e.genre}`;
    etat.replaceChildren(el('i', 'point'), `${e.texte.charAt(0).toUpperCase()}${e.texte.slice(1)}`);
    champ.placeholder = g.demande ? `Répondre à ${g.nom}, ou lui demander d’expliquer` : `Écrire à ${g.nom}`;
    champ.setAttribute('aria-label', champ.placeholder);
    envoyer.textContent = `Envoyer à ${g.nom}`;
    stop.hidden = !['travaille', 'demarre'].includes(g.maintenant.genre);
  }

  return {
    ouverte: () => cle,
    montrer(nouvelle) {
      cadre.hidden = !nouvelle;
      if (nouvelle && nouvelle !== cle) {
        cle = nouvelle;
        dessines.clear();
        liste.replaceChildren();
        souci.textContent = '';
        champ.value = garde.lire();
        colle = true;
        cadre.style.setProperty('--teinte', postes[cle]?.teinte ?? '#7b8aa3');
      }
      if (!nouvelle) return void (cle = null);
      dessinerTete();
      dessinerRappel();
      dessinerFil();
      grandir();
    },
    maj(tout = true) {
      if (!cle) return;
      if (tout) dessinerTete();
      dessinerFil();
    },
    ecrire: () => champ.focus(),
  };
}
