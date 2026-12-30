/** Les agents de ce PC vus par la fenêtre : ce que le gardien en dit, au fil de l'eau, et ce qu'on lui demande. */
const LOGICIEL = location.protocol === 'bureau:';
const VIDE = { v: 0, gens: {}, limites: null, fil: null };

export function agentsDuPC({ heure, surChange, surFil }) {
  let vue = VIDE;
  let empreinte = '';
  let ouverte = null;
  let coupe = false;
  let tour = 0;
  const fils = new Map(); // cle → { v, ordre, elements }

  async function demander(q) {
    if (!LOGICIEL) return { refus: 'Ça marche dans le logiciel du bureau, pas dans un navigateur.' };
    try {
      const r = await fetch('./agents', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q) });
      return r.ok ? await r.json() : { refus: 'Le bureau n’a pas pu le faire.' };
    } catch {
      return { refus: 'Le bureau n’a pas pu le faire.' };
    }
  }

  async function lire(v) {
    const cle = ouverte;
    const r = await demander({ geste: 'attendre', v, ouverte: cle, vFil: fils.get(cle)?.v ?? 0 });
    coupe = Boolean(r.coupe || !r.gens);
    if (coupe) return false;
    vue = r;
    if (r.fil) {
      const f = fils.get(r.fil.cle) ?? { elements: new Map() };
      for (const e of r.fil.change) f.elements.set(e.id, e);
      Object.assign(f, { v: r.fil.v, ordre: r.fil.ordre });
      fils.set(r.fil.cle, f);
      if (r.fil.cle === ouverte) surFil(r.fil.cle);
    }
    // La pièce ne se redessine pas à chaque lettre écrite.
    const e = JSON.stringify(Object.values(r.gens));
    if (e !== empreinte) {
      empreinte = e;
      surChange();
    }
    return true;
  }

  async function suivre() {
    const moi = ++tour;
    let v = 0;
    while (moi === tour) {
      const bon = await lire(v);
      // On vient d'ouvrir une autre discussion : on la demande tout de suite.
      v = ouverte && vue.gens[ouverte] && vue.fil?.cle !== ouverte ? -1 : vue.v;
      if (!bon) {
        surFil(ouverte);
        await new Promise((r) => setTimeout(r, 3000));
        v = 0;
      }
    }
  }

  const quoi = (g) => {
    const m = g.maintenant;
    const depuis = m.depuis ? ` depuis ${heure(m.depuis)}` : '';
    if (g.demande) return { genre: 'attend', texte: `attend ta réponse${depuis}` };
    if (m.genre === 'demarre') return { genre: 'travaille', texte: 'ouvre sa conversation…' };
    if (m.genre === 'attend') return { genre: 'travaille', texte: 'reçoit ta réponse' };
    if (m.genre === 'travaille') return { genre: 'travaille', texte: m.quoi ?? 'travaille' };
    if (m.genre === 'quota') return { genre: 'arret', texte: `limite de l’abonnement atteinte${g.quota ? `, retour à ${heure(g.quota)}` : ''}` };
    if (m.genre === 'panne') return { genre: 'arret', texte: `en panne${depuis}` };
    if (g.pause) return { genre: 'pause', texte: 'en pause' };
    if (m.genre === 'repos' && g.prochain) return { genre: 'repos', texte: `au repos, réveil à ${heure(g.prochain)}` };
    return { genre: 'repos', texte: 'au repos, il attend tes messages' };
  };

  return {
    demander, suivre,
    commencer: () => LOGICIEL && suivre(),
    ouvrir(cle) {
      if (ouverte === cle) return;
      ouverte = cle;
      if (LOGICIEL && cle && vue.gens[cle]) lire(-1);
    },
    gens: () => vue.gens,
    de: (cle) => vue.gens[cle] ?? null,
    fil: (cle) => fils.get(cle) ?? null,
    limites: () => vue.limites,
    coupe: () => coupe,
    etat: (cle) => (vue.gens[cle] ? quoi(vue.gens[cle]) : null),
    enRoute: () => Object.values(vue.gens).filter((g) => g.etape !== 'parti' && ['travaille', 'demarre'].includes(g.maintenant.genre)).length,
    /** Les demandes ouvertes ici rejoignent celles du rapport : même liste, même petit son. */
    completer(etat) {
      for (const [cle, g] of Object.entries(vue.gens)) {
        if (!g.demande || g.etape === 'parti') continue;
        const texte = `Attend ta réponse dans sa discussion (${heure(g.maintenant.depuis)}).`;
        etat.questions.unshift({ cle, qui: g.nom, texte, ecrit: g.maintenant.depuis, ici: true });
      }
      return etat;
    },
  };
}
