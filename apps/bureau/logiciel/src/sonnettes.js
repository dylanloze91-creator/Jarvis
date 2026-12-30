/** La sonnette d'un agent du cloud : sa partie de fiche, et la petite fenêtre qui explique comment la brancher. */
import { Guetteur } from './etat/guetteur.js';

const PAGE = 'https://claude.ai/code/routines';
const QUAND = { 'a-verifier': 'Une carte à vérifier', 'a-corriger': 'Une carte à corriger', 'a-faire': 'Une carte à faire' };

export function sonnettes({ reglages, stockage, cle, el, lien, heure, surChange }) {
  const cadre = document.getElementById('brancher');
  const guetteur = new Guetteur(reglages?.equipe ?? [], stockage, cle);
  let etats = null; // `null` : dans un simple navigateur, personne ne peut sonner
  let occupe = false;
  let retour = null;

  async function demander(corps) {
    if (location.protocol !== 'bureau:') return null;
    try {
      const r = await fetch('./sonnettes', corps && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) });
      if (!r.ok) return 'Le bureau n’a pas pu le faire.';
      const { postes, refus } = await r.json();
      etats = postes;
      return refus;
    } catch {
      return 'Le bureau n’a pas pu le faire.';
    }
  }

  async function geste(corps) {
    if (occupe) return null;
    occupe = true;
    surChange();
    const refus = await demander(corps);
    occupe = false;
    surChange();
    return refus;
  }

  /** Réveille ceux que des cartes attendent. Un essai chacun. */
  async function reveiller() {
    if (occupe || !etats) return;
    const qui = guetteur.aReveiller(etats, Date.now());
    for (const poste of qui) await geste({ geste: 'sonner', cle: poste });
  }

  const bouton = (texte, agir, classe = '') => {
    const b = el('button', classe, texte);
    b.type = 'button';
    b.addEventListener('click', agir);
    return b;
  };

  /** Dans sa fiche. */
  function partie(m) {
    if (!m.sonnette) return [];
    const s = etats?.[m.cle];
    const titre = el('h3', '', 'Sa sonnette');
    if (!s) return [titre, el('p', '', 'Elle marche dans le logiciel du bureau, pas dans un navigateur.')];
    const quand = QUAND[m.sonnette.statut] ?? 'Une carte pour lui';
    if (!s.branchee)
      return [titre, el('p', '', `Pas encore branchée. ${m.reveil ? 'Il se réveille une fois par heure.' : ''}`),
        el('div', 'gestes', bouton('Brancher la sonnette', () => ouvrir(m)))];
    const bloque = s.pasAvant > Date.now();
    const reveil = bouton(occupe ? 'Un instant…' : 'Réveiller maintenant', () => geste({ geste: 'sonner', cle: m.cle }), 'principal');
    reveil.disabled = occupe || bloque;
    return [
      titre,
      s.ennui
        ? el('p', 'alerte', `${s.ennui}${m.reveil && !s.aRebrancher ? ' Son réveil de l’heure prend le relais.' : ''}`)
        : el('p', '', el('span', 'pastille'), `Branchée. ${quand} le réveille en quelques minutes.`),
      s.dernier || bloque ? el('p', 'discret', [s.dernier && `Dernier réveil à ${heure(s.dernier)}.`, bloque && `Prochain possible à ${heure(s.pasAvant)}.`].filter(Boolean).join(' ')) : null,
      s.passagere ? el('p', 'discret', 'Ce PC ne sait pas chiffrer le jeton : il sera oublié à la fermeture.') : null,
      el('div', 'gestes', s.aRebrancher ? bouton('Rebrancher', () => ouvrir(m), 'principal') : reveil, bouton('Débrancher', () => geste({ geste: 'debrancher', cle: m.cle }))),
    ].filter(Boolean);
  }

  function fermer() {
    cadre.hidden = true;
    cadre.replaceChildren(); // le jeton tapé s'en va avec
    if (retour?.isConnected) retour.focus();
  }

  function ouvrir(m) {
    retour = document.activeElement;
    const champ = (nom, type, exemple) => {
      const i = el('input');
      Object.assign(i, { type, placeholder: exemple, autocomplete: 'off', spellcheck: false, required: true });
      return [i, el('label', '', nom, i)];
    };
    const [adresse, a] = champ('L’adresse', 'text', 'https://api.anthropic.com/…/fire');
    const [jeton, j] = champ('Le jeton', 'password', 'sk-ant-oat01-…');
    const dit = el('p', 'alerte');
    dit.setAttribute('role', 'alert');
    const valider = el('button', 'principal', 'Brancher');
    const f = el('form', '', a, j, dit, el('div', 'gestes', valider, bouton('Annuler', fermer)));
    f.noValidate = true;
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      valider.disabled = true;
      const refus = await geste({ geste: 'brancher', cle: m.cle, adresse: adresse.value, jeton: jeton.value });
      if (!refus) return fermer();
      dit.textContent = refus;
      valider.disabled = false;
    });
    const croix = bouton('×', fermer, 'fermer');
    croix.setAttribute('aria-label', 'Fermer');
    const titre = el('h2', '', `Brancher la sonnette : ${m.poste}`);
    titre.id = 'titre-brancher';
    const etape = (...x) => el('li', '', ...x);
    cadre.replaceChildren(el('div', 'boite', croix, titre,
      el('p', 'discret', 'Deux minutes, une seule fois. Garde cette fenêtre ouverte à côté.'),
      el('ol', '',
        etape('Ouvre ', lien('claude.ai/code/routines', PAGE), ` et clique sur la tâche programmée de cet agent (${m.poste}).`),
        etape('Ouvre le menu à côté de son nom, puis ', el('b', '', 'Modifier'), ' (« Edit »).'),
        etape('Sur la ligne des déclencheurs (« Trigger »), clique sur ', el('b', '', '+'), ', puis ', el('b', '', 'API'), '.'),
        etape('Copie l’adresse (« Fire URL ») et colle-la ici.'),
        etape('Clique sur ', el('b', '', 'Générer le jeton'), ' (« Generate token »). Il ne s’affiche qu’une fois : copie-le tout de suite et colle-le ici.')),
      f,
      el('p', 'discret', 'Le jeton ne sait faire qu’une chose : lancer cette tâche. Il est chiffré par Windows sur ce PC, ne part que vers Anthropic et ne se réaffiche jamais. Chaque réveil compte dans ton abonnement.')));
    cadre.hidden = false;
    adresse.focus();
  }
  cadre.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      return fermer();
    }
    if (e.key !== 'Tab') return;
    const tous = [...cadre.querySelectorAll('button:not(:disabled), a, input')];
    const [un, der] = [tous[0], tous.at(-1)];
    if (document.activeElement === (e.shiftKey ? un : der)) {
      e.preventDefault();
      (e.shiftKey ? der : un).focus();
    }
  });

  return {
    partie, reveiller,
    pret: demander(),
    suivre: (cartes, t) => guetteur.suivre(cartes, t),
    active: () => Object.values(etats ?? {}).some((s) => s.branchee && !s.aRebrancher),
    /** L'heure d'un réveil envoyé depuis peu, dont on n'a encore rien vu. */
    enRoute(p, maintenant) {
      const t = etats?.[p.cle]?.dernier;
      return t && maintenant - t < 30 * 60_000 && !(p.derniere?.precis && p.derniere.t > t) ? t : null;
    },
  };
}
