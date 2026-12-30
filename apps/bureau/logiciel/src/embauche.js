/** Ajouter quelqu'un, changer son IA, le mettre en pause, le retirer, le faire revenir. */
import { phraseManques } from './etat/ias.js';

const USAGES = [null, 'Use peu ton abonnement', 'Use moyennement ton abonnement', 'Use beaucoup ton abonnement'];
const ARRIVEE = 'bureau:arrivee';

export function embauche({ reglages, el, heure, agents, ias, ouvrir, surChange }) {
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

  function choixModele(m, coche, ia) {
    const f = ia.sorte === 'claude' ? famille(m) : null;
    const i = el('input');
    Object.assign(i, { type: 'radio', name: 'modele', value: m.valeur, checked: coche });
    const jauge = ia.sorte !== 'claude' ? null : f ? el('span', `usage u${f.usage}`, el('i'), el('i'), el('i'), USAGES[f.usage]) : el('span', 'usage', 'Consommation inconnue');
    return el('label', 'modele', i, el('span', '', el('b', '', m.nom), el('span', 'phrase', f?.phrase ?? m.dit ?? ''), jauge));
  }

  /** La fenêtre du milieu : un titre, et ce qu'on y met. */
  function boite(texte, ...corps) {
    if (cadre.hidden) retour = document.activeElement;
    const croix = bouton('×', fermer, 'fermer');
    croix.setAttribute('aria-label', 'Fermer');
    const titre = el('h2', '', texte);
    titre.id = 'titre-embauche';
    const n = el('div', 'boite', croix, titre, ...corps);
    cadre.replaceChildren(n);
    cadre.hidden = false;
    cadre.scrollTop = 0;
    croix.focus();
    return n;
  }

  /** Brancher une IA, puis revenir là où on en était. */
  function brancher(ia, apres, annuler = fermer) {
    const g = ias.guide(ia, { bon: apres, annuler });
    boite(`Brancher ${ia.nom}`, ...g.corps);
    g.champ.focus();
  }

  /** L'IA, puis le modèle. `prise` : { ia, modele }. Rend le bloc à montrer et de quoi savoir ce qui est choisi. */
  function choixIA(prise, { surIA = () => {}, brancherPuis }) {
    let ia = ias.de(prise.ia) ?? ias.de('claude') ?? Object.values(ias.toutes)[0];
    const place = el('div', 'suite');
    const lister = async () => {
      const moi = ia;
      surIA(ia);
      if (!ias.prete(ia)) {
        place.replaceChildren(el('div', 'a-brancher', el('p', '', el('b', '', `${ia.nom} n’est pas encore branché. `), ia.prix ?? ''), el('div', 'gestes', bouton(`Voir comment brancher ${ia.nom}`, () => brancherPuis(ia)))));
        return;
      }
      const attente = el('p', 'discret', `Je demande à ${ia.nom} les modèles de ton compte…`);
      place.replaceChildren(attente);
      const r = await agents.demander({ geste: 'modeles', ia: ia.cle });
      if (ia !== moi || !place.isConnected) return;
      if (r.refus) {
        attente.className = 'alerte';
        attente.textContent = r.refus;
        if (ia.sorte !== 'claude') place.append(el('div', 'gestes', bouton('Le rebrancher', () => brancherPuis(ia))));
        return;
      }
      const recents = r.modeles.filter((m) => !m.ancien);
      const anciens = r.modeles.filter((m) => m.ancien);
      const deja = prise.ia === ia.cle ? r.modeles.find((m) => m.valeur === prise.modele) : null;
      // Le moins gourmand qui sait tout faire d'abord : jamais le plus cher par défaut.
      const defaut = deja ?? recents.find((m) => famille(m)?.usage === 2) ?? recents[0] ?? anciens[0];
      const plus = anciens.length ? el('details', '', el('summary', '', ia.sorte === 'claude' ? 'Versions plus anciennes' : 'Tous ses autres modèles'), ...anciens.map((m) => choixModele(m, m === defaut, ia))) : null;
      if (plus && anciens.includes(defaut)) plus.open = true;
      place.replaceChildren(el('fieldset', '', el('legend', '', 'Son modèle'), ...recents.map((m) => choixModele(m, m === defaut, ia)), plus));
    };
    const liste = ias.choix(ia.cle, (cle) => {
      ia = ias.de(cle);
      lister();
    });
    return { noeuds: [liste, place], lister, ia: () => ia };
  }

  async function montrer(deja = {}) {
    const partis = Object.entries(agents.gens()).filter(([, g]) => g.etape === 'parti');
    const nom = el('input');
    Object.assign(nom, { type: 'text', maxLength: 24, autocomplete: 'off', spellcheck: false, value: deja.nom ?? '' });
    const souci = el('p', 'alerte');
    souci.setAttribute('role', 'alert');
    const valider = el('button', 'principal', 'L’installer à son bureau');
    const role = el('p');
    const cout = el('p', 'discret');
    const c = choixIA({ ia: deja.ia ?? 'claude' }, {
      surIA(ia) {
        valider.disabled = !ias.prete(ia);
        role.textContent = ia.sorte === 'claude' ? 'Son rôle, vous le décidez ensuite en parlant. Avant ton oui sur sa fiche, il lit et discute, rien d’autre.' : 'Son rôle, vous le décidez ensuite en parlant. Avec cette IA, il ne pourra que discuter. Tu pourras lui en donner une autre plus tard : il gardera son nom et son poste.';
        cout.textContent = ia.sorte === 'claude' ? consommation() : ias.prete(ia) ? ia.prix ?? '' : ''; // pas branchée : le prix est déjà écrit au-dessus
      },
      brancherPuis: (ia) => {
        const retourIci = () => montrer({ nom: nom.value, ia: ia.cle });
        brancher(ia, retourIci, retourIci);
      },
    });
    const f = el('form', '', el('label', 'nom-neuf', 'Son petit nom', nom), el('p', 'discret', 'Il reste sur ce PC.'), ...c.noeuds, cout, souci, el('div', 'gestes', valider, bouton('Annuler', fermer)));
    f.noValidate = true;
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (occupe || valider.disabled) return;
      occupe = true;
      valider.disabled = true;
      valider.textContent = 'Je prépare son bureau…';
      souci.textContent = '';
      const x = await agents.demander({ geste: 'embaucher', nom: nom.value, ia: c.ia().cle, modele: new FormData(f).get('modele') });
      occupe = false;
      if (x.cle) return recharger(x.cle, true);
      souci.textContent = x.refus;
      valider.disabled = false;
      valider.textContent = 'L’installer à son bureau';
      if (!nom.value.trim()) nom.focus();
    });
    const b = boite('Ajouter quelqu’un', role, f);
    if (partis.length) b.append(el('h3', '', 'Faire revenir quelqu’un'), el('div', 'gestes', ...partis.map(([cle, g]) => bouton(`${g.nom}${g.poste ? ` · ${g.poste}` : ''}`, () => faire(b, 'Il revient…', { geste: 'revenir', cle }, () => recharger(cle, true))))));
    c.lister();
    nom.focus();
  }

  /** Une autre IA derrière le même personnage. Ce qui va manquer se lit avant de cliquer. */
  function changer(cle, prise) {
    const g = agents.de(cle);
    if (!g) return;
    const avis = el('div', 'avis');
    const souci = el('p', 'alerte');
    souci.setAttribute('role', 'alert');
    const valider = el('button', 'principal');
    let manque = null;
    const c = choixIA(prise ?? { ia: g.ia, modele: g.modele }, {
      surIA(ia) {
        souci.textContent = '';
        manque = phraseManques(ia.nom, ia.sorte, g.besoins);
        const impossible = manque && g.sorte === 'poste';
        valider.disabled = !ias.prete(ia) || Boolean(impossible);
        valider.textContent = manque && !impossible ? 'Changer quand même' : 'Changer d’IA';
        avis.replaceChildren(...[
          manque ? el('p', 'alerte', el('b', '', manque), impossible ? ' Garde son IA, ou choisis-en une qui sait.' : ' Il gardera son poste, mais il ne pourra qu’en parler.') : null,
          ia.cle !== g.ia ? el('p', 'discret', `${g.nom} garde son nom, son poste, ses tâches et vos discussions. Sa nouvelle IA commence une conversation neuve, avec vos derniers échanges.${ia.sorte === 'claude' ? '' : ' Ils partent donc chez elle.'}`) : null,
        ].filter(Boolean));
      },
      brancherPuis: (ia) => {
        const retourIci = () => changer(cle, { ia: ia.cle });
        brancher(ia, retourIci, retourIci);
      },
    });
    const f = el('form', '', ...c.noeuds, avis, souci, el('div', 'gestes', valider, bouton('Annuler', fermer)));
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (occupe || valider.disabled) return;
      occupe = true;
      valider.disabled = true;
      souci.textContent = '';
      const x = await agents.demander({ geste: 'changer', cle, ia: c.ia().cle, modele: new FormData(f).get('modele'), quandMeme: Boolean(manque) });
      occupe = false;
      valider.disabled = false;
      if (x.refus) return void (souci.textContent = x.refus);
      fermer();
      ouvrir(cle);
    });
    boite(`L’IA ${/^[aeiouyhàâéèêëîïôûœ]/i.test(g.nom) ? 'd’' : 'de '}${g.nom}`, el('p', 'discret', g.poste ? `Son poste : ${g.poste}.` : 'Son poste n’est pas encore décidé.'), f);
    c.lister();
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
    const sienne = ias.de(g?.ia ?? m.pilote?.ia);
    if (sienne?.sorte === 'jarvis') {
      const asseoir = () => geste({ geste: 'demarrer' }, () => {
        fermer();
        ouvrir(m.cle);
      });
      if (!g)
        return [el('h3', '', 'Lui parler d’ici'), el('p', '', d?.phrase ?? (ias.prete(sienne) ? `${m.nom} est branché.` : `Pas encore branché. ${m.nom} te donne un code, tu le tapes ici, et vous vous parlez depuis le bureau.`)),
          el('div', 'gestes', ias.prete(sienne) ? bouton('Ouvrir la discussion', asseoir, 'principal') : bouton(`Brancher ${m.nom}`, () => brancher(sienne, asseoir), 'principal'))];
      return [el('h3', '', 'Son IA'), el('p', '', `C’est lui, sur ton PC${m.modele ? `, avec ${m.modele}` : ''}. Son modèle se choisit dans ${m.nom}.`), el('p', 'discret', 'Ses missions se lancent dans sa fenêtre. D’ici, tu lui parles, et tu réponds à ses demandes d’accord.'), d?.phrase ? el('p', 'alerte', d.phrase) : null,
        el('div', 'gestes', bouton('Rebrancher', () => brancher(sienne, asseoir)), bouton('Débrancher', async () => {
          await ias.debrancher(sienne.cle);
          surChange();
        })), ias.passagere(sienne.cle) ? el('p', 'discret', 'Ce PC ne sait pas chiffrer son jeton : il sera oublié à la fermeture.') : null].filter(Boolean);
    }
    if (!g) {
      if (m.pilote)
        return [el('h3', '', 'Lui parler d’ici'), el('p', '', d?.phrase ?? 'Pour l’instant, il travaille dans sa fenêtre PowerShell. Pour lui parler ici : laisse-le pousser son travail, ferme sa fenêtre, puis clique. Une conversation neuve relit sa fiche et reprend sa carte.'),
          el('div', 'gestes', bouton('Le faire travailler dans le bureau', () => geste({ geste: 'demarrer' }, () => ouvrir(m.cle)), 'principal'), d?.ailleurs ? bouton('Sa fenêtre est bien fermée', () => geste({ geste: 'demarrer', force: true }, () => ouvrir(m.cle))) : null)];
      if (m.cloud) return [el('h3', '', 'Lui parler'), el('p', '', 'Il travaille dans le cloud, dans une conversation neuve à chaque réveil : d’ici, on ne peut pas lire ses réponses. Ouvre-le sur claude.ai.')];
      return [];
    }
    const suite = [];
    const manque = sienne && phraseManques(sienne.nom, sienne.sorte, g.besoins);
    if (g.fiche) suite.push(el('h3', '', 'Son poste'), el('details', '', el('summary', '', `Lire sa fiche${g.fichier ? ` (${g.fichier})` : ''}`), el('pre', 'texte', g.fiche)), el('p', 'discret', !g.reveil ? 'Il ne se réveille pas seul.' : manque ? `Il ${g.reveil}, mais pas avec cette IA.` : `Il ${g.reveil}.`));
    else if (g.etape === 'entretien') suite.push(el('h3', '', 'Son poste'), el('p', '', 'Pas encore décidé : parlez-en. En attendant, il lit et discute, rien d’autre.'));
    suite.push(el('h3', '', 'Son IA'), el('p', 'son-ia', el('b', '', sienne?.nom ?? g.ia), g.nomModele ? ` · ${g.nomModele}` : ''));
    if (manque) suite.push(el('p', 'alerte', manque));
    if (sienne?.sorte === 'cle') suite.push(el('p', 'discret', `${g.jetons ? `Environ ${g.jetons.toLocaleString('fr-FR')} jetons utilisés jusqu’ici. ` : ''}${sienne.prix ?? ''}`));
    if (sienne && ias.passagere(sienne.cle)) suite.push(el('p', 'discret', 'Ce PC ne sait pas chiffrer sa clé : elle sera oubliée à la fermeture.'));
    suite.push(el('div', 'gestes', bouton('Changer d’IA', () => changer(m.cle)), sienne?.sorte === 'cle' ? bouton(`Débrancher ${sienne.nom}`, async () => {
      await ias.debrancher(sienne.cle);
      dit.set(m.cle, { phrase: `${sienne.nom} est débranché : sa clé est effacée de ce PC. Supprime-la aussi chez ${sienne.nom} si tu ne t’en sers plus.` });
      surChange();
    }) : null));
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
    montrer: () => montrer(), partie, changer,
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
