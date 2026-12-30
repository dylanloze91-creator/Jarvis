/** Ajouter quelqu'un, le mettre en pause, le retirer, le faire revenir. */
const USAGES = [null, 'Use peu ton abonnement', 'Use moyennement ton abonnement', 'Use beaucoup ton abonnement'];
const ARRIVEE = 'bureau:arrivee';

export function embauche({ reglages, el, heure, agents, ouvrir }) {
  const cadre = document.getElementById('embauche');
  let retour = null;
  let occupe = false;
  const dit = new Map(); // cle → { phrase, reste, quoi, ailleurs }

  const bouton = (texte, agir, classe = '') => {
    const b = el('button', classe, texte);
    b.type = 'button';
    b.addEventListener('click', agir);
    return b;
  };
  const pourcent = (l) => `${Math.round(l.part * 100)} %`;
  const consommation = () => {
    const n = agents.enRoute();
    const l = agents.limites();
    return `${n ? `${n} agent${n > 1 ? 's' : ''} travaille${n > 1 ? 'nt' : ''} en ce moment depuis ce bureau.` : 'Personne ne travaille en ce moment depuis ce bureau.'}${l?.semaine ? ` Abonnement déjà utilisé : ${pourcent(l.semaine)} de la semaine${l.cinqHeures ? `, ${pourcent(l.cinqHeures)} des cinq heures en cours` : ''} (vu à ${heure(l.t)}).` : ''} Rien n’est acheté : à la limite, ils attendent.`;
  };

  function fermer() {
    if (occupe) return;
    cadre.hidden = true;
    cadre.replaceChildren();
    if (retour?.isConnected) retour.focus();
  }

  /** La pièce se reconstruit avec une place de plus ; on retrouve sa discussion ouverte. */
  function recharger(cle, arrive) {
    try {
      sessionStorage.setItem(ARRIVEE, JSON.stringify({ cle, arrive }));
    } catch {
      // On la rouvrira d'un clic.
    }
    location.reload();
  }

  function famille(m) {
    const nom = `${m.valeur} ${m.nom}`.toLowerCase();
    return Object.entries(reglages.modeles ?? {}).find(([f]) => nom.includes(f))?.[1] ?? null;
  }

  function choixModele(m, coche) {
    const f = famille(m);
    const i = el('input');
    Object.assign(i, { type: 'radio', name: 'modele', value: m.valeur, checked: coche });
    const jauge = f ? el('span', `usage u${f.usage}`, el('i'), el('i'), el('i'), USAGES[f.usage]) : el('span', 'usage', 'Consommation inconnue');
    return el('label', 'modele', i, el('span', '', el('b', '', m.nom), el('span', 'phrase', f?.phrase ?? m.dit), jauge));
  }

  async function montrer() {
    retour = document.activeElement;
    const croix = bouton('×', fermer, 'fermer');
    croix.setAttribute('aria-label', 'Fermer');
    const titre = el('h2', '', 'Ajouter quelqu’un');
    titre.id = 'titre-embauche';
    const attente = el('p', 'discret', 'Je demande à Claude Code les modèles de ton compte…');
    const boite = el('div', 'boite', croix, titre, attente);
    cadre.replaceChildren(boite);
    cadre.hidden = false;
    croix.focus();
    const r = await agents.demander({ geste: 'modeles' });
    if (!boite.isConnected) return;
    const partis = Object.entries(agents.gens()).filter(([, g]) => g.etape === 'parti');
    const retours = partis.length ? [el('h3', '', 'Faire revenir quelqu’un'), el('div', 'gestes', ...partis.map(([cle, g]) => bouton(`${g.nom}${g.poste ? ` · ${g.poste}` : ''}`, () => faire(boite, 'Il revient…', { geste: 'revenir', cle }, () => recharger(cle, true)))))] : [];
    if (r.refus) {
      attente.className = 'alerte';
      attente.textContent = r.refus;
      boite.append(...retours);
      return;
    }
    const recents = r.modeles.filter((m) => !m.ancien);
    const anciens = r.modeles.filter((m) => m.ancien);
    const nom = el('input');
    Object.assign(nom, { type: 'text', maxLength: 24, autocomplete: 'off', spellcheck: false });
    const souci = el('p', 'alerte');
    souci.setAttribute('role', 'alert');
    const valider = el('button', 'principal', 'L’installer à son bureau');
    // Le moins gourmand qui sait tout faire d'abord : jamais le plus cher par défaut.
    const defaut = recents.find((m) => famille(m)?.usage === 2) ?? recents[0];
    const f = el('form', '',
      el('label', 'nom-neuf', 'Son petit nom', nom), el('p', 'discret', 'Il reste sur ce PC.'),
      el('fieldset', '', el('legend', '', 'Son modèle'), ...recents.map((m) => choixModele(m, m === defaut)),
        anciens.length ? el('details', '', el('summary', '', 'Versions plus anciennes'), ...anciens.map((m) => choixModele(m, false))) : null),
      el('p', 'discret', consommation()), souci, el('div', 'gestes', valider, bouton('Annuler', fermer)));
    f.noValidate = true;
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (occupe) return;
      occupe = true;
      valider.disabled = true;
      valider.textContent = 'Je prépare sa copie du code…';
      souci.textContent = '';
      const x = await agents.demander({ geste: 'embaucher', nom: nom.value, modele: new FormData(f).get('modele') });
      occupe = false;
      if (x.cle) return recharger(x.cle, true);
      souci.textContent = x.refus;
      valider.disabled = false;
      valider.textContent = 'L’installer à son bureau';
      if (!nom.value.trim()) nom.focus();
    });
    attente.replaceWith(el('p', '', 'Son rôle, vous le décidez ensuite en parlant. Avant ton oui sur sa fiche, il lit et discute, rien d’autre.'), f, ...retours);
    nom.focus();
  }

  async function faire(boite, phrase, q, bon) {
    if (occupe) return;
    occupe = true;
    for (const b of boite.querySelectorAll('button')) b.disabled = true;
    const p = el('p', 'discret', phrase);
    boite.append(p);
    const r = await agents.demander(q);
    occupe = false;
    if (!r.refus) return bon(r);
    p.className = 'alerte';
    p.textContent = r.refus;
    for (const b of boite.querySelectorAll('button')) b.disabled = false;
  }

  cadre.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      return fermer();
    }
    if (e.key !== 'Tab') return;
    const tous = [...cadre.querySelectorAll('button:not(:disabled), input, summary')].filter((x) => x.checkVisibility());
    const [un, der] = [tous[0], tous.at(-1)];
    if (document.activeElement === (e.shiftKey ? un : der)) {
      e.preventDefault();
      (e.shiftKey ? der : un).focus();
    }
  });

  /** Dans sa fiche : son poste, et les gestes pour le piloter. */
  function partie(m, redessiner) {
    const g = agents.de(m.cle);
    const d = dit.get(m.cle);
    const geste = async (q, apres) => {
      dit.set(m.cle, { phrase: 'Un instant…' });
      redessiner();
      const r = await agents.demander({ cle: m.cle, ...q });
      dit.delete(m.cle);
      if (r.refus) dit.set(m.cle, { phrase: r.refus, ailleurs: r.ailleurs });
      else if (r.reste) dit.set(m.cle, { reste: r.reste, quoi: q.quoi });
      else apres?.();
      redessiner();
    };
    const quitter = (quoi, comment) => geste({ geste: 'quitter', quoi, comment }, () => quoi === 'retirer' && comment !== 'pousser' && recharger(null));
    if (!g) {
      if (m.pilote)
        return [el('h3', '', 'Lui parler d’ici'), el('p', '', d?.phrase ?? 'Pour l’instant, il travaille dans sa fenêtre PowerShell. Pour lui parler ici : laisse-le pousser son travail, ferme sa fenêtre, puis clique. Une conversation neuve relit sa fiche et reprend sa carte.'),
          el('div', 'gestes', bouton('Le faire travailler dans le bureau', () => geste({ geste: 'demarrer' }, () => ouvrir(m.cle)), 'principal'), d?.ailleurs ? bouton('Sa fenêtre est bien fermée', () => geste({ geste: 'demarrer', force: true }, () => ouvrir(m.cle))) : null)];
      if (m.cloud) return [el('h3', '', 'Lui parler'), el('p', '', 'Il travaille dans le cloud, dans une conversation neuve à chaque réveil : d’ici, on ne peut pas lire ses réponses. Ouvre-le sur claude.ai.')];
      if (m.allure === 'robot') return [el('h3', '', 'Lui parler'), el('p', '', `Parle-lui dans ${m.nom}. D’ici, ce sera possible quand ${m.nom} aura une porte pour ça.`)];
      return [];
    }
    const suite = [];
    if (g.fiche) suite.push(el('h3', '', 'Son poste'), el('details', '', el('summary', '', `Lire sa fiche (${g.fichier})`), el('pre', 'texte', g.fiche)), el('p', 'discret', g.reveil ? `Il ${g.reveil}.` : 'Il ne se réveille pas seul.'));
    else if (g.etape === 'entretien') suite.push(el('h3', '', 'Son poste'), el('p', '', 'Pas encore décidé : parlez-en. En attendant, il lit et discute, rien d’autre.'));
    suite.push(el('h3', '', 'Le piloter'));
    if (d?.reste) {
      const r = d.reste;
      const quoi = r.inconnu ? 'Je ne sais pas si son travail est en sécurité sur GitHub.' : `Son travail n’est pas tout à fait en sécurité : ${[r.fichiers && `${r.fichiers} fichier${r.fichiers > 1 ? 's' : ''} pas enregistré${r.fichiers > 1 ? 's' : ''}`, r.envois && `${r.envois} enregistrement${r.envois > 1 ? 's' : ''} pas envoyé${r.envois > 1 ? 's' : ''}`].filter(Boolean).join(' et ')}.`;
      return [...suite, el('p', 'alerte', quoi), el('div', 'gestes', bouton('Le laisser l’envoyer d’abord', () => quitter(d.quoi, 'pousser'), 'principal'), bouton(d.quoi === 'retirer' ? 'Le retirer quand même' : 'L’arrêter quand même', () => quitter(d.quoi, 'maintenant')), bouton('Annuler', () => { dit.delete(m.cle); redessiner(); })), el('p', 'discret', 'Rien n’est effacé : sa copie du code reste sur ce PC.')];
    }
    if (d?.phrase) suite.push(el('p', 'alerte', d.phrase));
    suite.push(el('div', 'gestes',
      g.pause ? bouton('Le remettre au travail', () => geste({ geste: 'demarrer' }), 'principal') : bouton('Mettre en pause', () => quitter('pause')),
      g.etape === 'poste' && !g.pause ? bouton('Conversation neuve', () => geste({ geste: 'neuve' }, () => ouvrir(m.cle))) : null,
      d?.ailleurs ? bouton('Sa fenêtre est bien fermée', () => geste({ geste: 'demarrer', force: true })) : null,
      g.sorte === 'embauche' ? bouton('Le retirer', () => quitter('retirer')) : null));
    suite.push(el('p', 'discret', g.sorte === 'embauche' ? 'Retiré, sa place se libère ; sa fiche, son travail et vos discussions sont gardés. Il peut revenir.' : 'En pause, il ne se réveille plus. Vos discussions sont gardées.'));
    return suite;
  }

  return {
    montrer, partie,
    /** Après la reconstruction de la pièce : qui vient d'arriver. */
    arrivee() {
      try {
        const x = JSON.parse(sessionStorage.getItem(ARRIVEE) ?? 'null');
        sessionStorage.removeItem(ARRIVEE);
        return x?.cle ? x : null;
      } catch {
        return null;
      }
    },
  };
}
