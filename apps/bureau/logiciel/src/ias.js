/** Les IA qu'on peut mettre derrière un personnage : ce qu'elles savent faire, ce qu'elles coûtent, et comment les brancher. */
import { MOYENS, SAIT } from './etat/ias.js';

export function lesIAs({ reglages, el, lien }) {
  const toutes = Object.fromEntries(Object.entries(reglages.ias ?? {}).map(([cle, r]) => [cle, { cle, sorte: r.sorte ?? cle, ...r }]));
  let branchees = [];
  let passageres = [];

  async function demander(corps) {
    if (location.protocol !== 'bureau:') return 'Ça marche dans le logiciel du bureau, pas dans un navigateur.';
    try {
      const r = await fetch('./ias', corps && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) });
      if (!r.ok) return 'Le bureau n’a pas pu le faire.';
      const x = await r.json();
      ({ branchees, passageres } = x);
      return x.refus;
    } catch {
      return 'Le bureau n’a pas pu le faire.';
    }
  }

  const prete = (ia) => ia.sorte === 'claude' || branchees.includes(ia.cle);

  /** Ce qu'elle sait faire, et ce qu'elle ne sait pas, avant de la choisir. */
  const moyens = (ia) => el('span', 'moyens', el('span', 'oui', 'Discuter'), ...Object.entries(MOYENS).map(([m, dit]) => {
    const oui = SAIT[ia.sorte]?.includes(m);
    const x = el('span', oui ? 'oui' : 'non', dit);
    if (!oui) x.prepend(el('span', 'cache', 'Ne sait pas : '));
    return x;
  }));

  /** La liste à choisir. Jarvis n'y est pas : il a son bureau. */
  function choix(prise, surChoix) {
    return el('fieldset', 'ias', el('legend', '', 'Son IA'), ...Object.values(toutes).filter((ia) => ia.sorte !== 'jarvis').map((ia) => {
      const i = el('input');
      Object.assign(i, { type: 'radio', name: 'ia', value: ia.cle, checked: ia.cle === prise });
      i.addEventListener('change', () => surChoix(ia.cle));
      return el('label', 'modele', i, el('span', '', el('b', '', ia.nom, el('small', '', ia.maison ?? '')), prete(ia) ? null : el('span', 'usage', 'À brancher'), el('span', 'phrase', ia.phrase ?? ''), moyens(ia)));
    }));
  }

  /** De quoi la brancher : ce que ça coûte d'abord, puis les étapes, puis la clé ou le code. */
  function guide(ia, { bon, annuler }) {
    const code = ia.sorte === 'jarvis';
    const champ = el('input');
    Object.assign(champ, { type: code ? 'text' : 'password', autocomplete: 'off', spellcheck: false, ...(code ? { inputMode: 'numeric', maxLength: 7, placeholder: '123456' } : {}) });
    const dit = el('p', 'alerte');
    dit.setAttribute('role', 'alert');
    const valider = el('button', 'principal', 'Brancher');
    const non = el('button', '', 'Annuler');
    non.type = 'button';
    non.addEventListener('click', annuler);
    const f = el('form', '', el('label', `nom-neuf${code ? ' code' : ' cle'}`, code ? 'Le code à six chiffres' : 'La clé', champ), dit, el('div', 'gestes', valider, non));
    f.noValidate = true;
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (valider.disabled) return;
      valider.disabled = true;
      valider.textContent = 'J’essaie…';
      dit.textContent = '';
      const refus = await demander({ geste: 'brancher', ia: ia.cle, saisie: champ.value });
      valider.disabled = false;
      valider.textContent = 'Brancher';
      if (!refus) {
        champ.value = '';
        return bon();
      }
      dit.textContent = refus;
      champ.focus();
    });
    const etape = (...x) => el('li', '', ...x);
    const site = (adresse) => lien(adresse.replace(/^https:\/\//, ''), adresse);
    const etapes = code
      ? [etape(`Ouvre ${ia.nom}, puis ses réglages, page `, el('b', '', 'Téléphone'), '. Allume l’accès s’il est coupé.'), etape('Clique sur ', el('b', '', 'Relier un téléphone'), ' : un code s’affiche, valable dix minutes.'), etape('Tape-le ici. Le bureau apparaîtra dans la liste, sous le nom « Le bureau 3D ».')]
      : [etape('Crée un compte et achète un peu de crédit. ', el('b', '', 'Sans crédit, la clé ne marche pas.'), ' N’allume pas la recharge automatique : ton crédit reste ta limite.'), etape('Ouvre ', site(ia.page), ' et crée une clé (« New key »).'), etape('Elle ne s’affiche qu’une fois : copie-la et colle-la ici.')];
    return {
      champ,
      corps: [
        ia.prix ? el('p', code ? 'prix gratuit' : 'prix', el('b', '', code ? 'Gratuit. ' : 'Payant. '), ia.prix.replace(/^(?:Payant, à part|Gratuit) : /, '').replace(/^./, (x) => x.toUpperCase())) : null,
        ia.tarif ? el('p', 'discret', ia.tarif) : null,
        el('ol', '', ...etapes), f,
        el('p', 'discret', code
          ? `C’est bien ${ia.nom} qui te répond, avec ses outils et ses demandes d’accord. Le bureau passe par la porte du téléphone, sans sortir de ce PC. Vos échanges sont aussi gardés dans ${ia.nom}.`
          : `${ia.donnees ?? ''} La clé est chiffrée par Windows sur ce PC, ne part que vers ${ia.nom} et ne se réaffiche jamais.`),
      ].filter(Boolean),
    };
  }

  return {
    toutes, prete, choix, guide,
    de: (cle) => toutes[cle] ?? null,
    passagere: (cle) => passageres.includes(cle),
    pret: location.protocol === 'bureau:' ? demander() : Promise.resolve(),
    debrancher: (cle) => demander({ geste: 'debrancher', ia: cle }),
  };
}
