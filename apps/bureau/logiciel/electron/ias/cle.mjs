/**
 * Une IA d'une autre maison, jointe par Internet avec une clé (Mistral, et toutes celles qui parlent pareil : l'adresse est
 * dans les réglages). Elle discute, c'est tout : aucun outil ne lui est donné. Elle ne garde rien d'une fois sur l'autre :
 * vos derniers messages repartent à chaque fois.
 * Notice : https://docs.mistral.ai/api/endpoint/chat
 */
import { adresseSure, parTours } from './file.mjs';

const BUDGET = 60_000; // lettres renvoyées au plus : au-delà, le début de la conversation est oublié, et le prix ne grimpe pas
const SILENCE = 120_000;
const REPONSE_MAX = 8000;

const ECHECS = (nom) => ({
  401: `${nom} refuse la clé. Elle a peut-être expiré : rebranche-le avec une clé neuve.`,
  402: `${nom} n’a plus de crédit, ou n’en a jamais eu. Rien ne marche sans crédit acheté d’avance, et je n’achète rien.`,
  403: `${nom} n’ouvre pas ce modèle à ton compte. Choisis-en un autre dans sa fiche.`,
  404: `${nom} ne connaît plus ce modèle. Choisis-en un autre dans sa fiche.`,
  429: `${nom} demande d’attendre : trop de messages, ou la limite de ton compte est atteinte.`,
});
const echec = (nom, code) => ECHECS(nom)[code] ?? `${nom} a rendu une erreur (${code}). Réessaie dans un moment.`;

/** Ce qui repart à chaque message : la discussion depuis le début de cette conversation, dans la limite. */
export function histoire(fil, depuis, uuid) {
  const debut = Math.max(0, fil.findIndex((e) => e.uuid === depuis));
  const tours = [];
  let place = BUDGET;
  // En remontant depuis le message à envoyer : ceux qui attendent derrière lui ne sont pas encore dits.
  const ici = fil.findIndex((e) => e.uuid === uuid);
  for (let i = ici; i >= debut; i--) {
    const e = fil[i];
    const role = e.genre === 'lui' ? 'assistant' : ['patron', 'bureau'].includes(e.genre) ? 'user' : null;
    if (!role || !e.texte || (e.etat === 'perdu' && i !== ici)) continue;
    const content = e.genre === 'bureau' ? `[Le bureau] ${e.texte}` : e.texte;
    if ((place -= content.length) < 0 && tours.length) break;
    if (tours[0]?.role === role) tours[0].content = `${content}\n\n${tours[0].content}`;
    else tours.unshift({ role, content });
  }
  while (tours[0]?.role === 'assistant') tours.shift();
  return tours;
}

/** Les morceaux d'une réponse au fil de l'eau (`data: {…}`). */
export async function* morceaux(corps) {
  const lire = new TextDecoder();
  let reste = '';
  for await (const d of corps) {
    reste += lire.decode(d, { stream: true });
    for (let i; (i = reste.indexOf('\n')) >= 0; ) {
      const ligne = reste.slice(0, i).trim();
      reste = reste.slice(i + 1);
      if (!ligne.startsWith('data:')) continue;
      const x = ligne.slice(5).trim();
      if (x === '[DONE]') return;
      try {
        yield JSON.parse(x);
      } catch {
        // une ligne abîmée : la suite arrive quand même
      }
    }
  }
}

export function cle(_reglages, r) {
  const { nom } = r;
  const adresse = String(r.adresse ?? '').replace(/\/+$/, '');
  const aller = (chemin, secret, options = {}) => fetch(`${adresse}${chemin}`, { redirect: 'error', ...options, headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' } });

  async function modeles({ secret }) {
    if (!secret) return { refus: `${nom} n’est pas encore branché.` };
    if (!adresseSure(adresse)) return { refus: `L’adresse de ${nom} dans les réglages n’est pas sûre : elle doit commencer par https.` };
    let rep;
    try {
      rep = await aller('/models', secret, { signal: AbortSignal.timeout(20_000) });
    } catch {
      return { refus: `Pas de réponse de ${nom} (Internet coupé ?).` };
    }
    if (!rep.ok) return { refus: echec(nom, rep.status) };
    const lus = ((await rep.json().catch(() => null))?.data ?? []).filter((m) => typeof m?.id === 'string' && m.capabilities?.completion_chat !== false && !m.deprecation);
    const connus = Object.keys(r.modeles ?? {});
    const uns = [...new Map(lus.map((m) => [m.id, m])).values()];
    const rang = (m) => (connus.includes(m.id) ? connus.indexOf(m.id) : connus.length);
    const tous = uns.sort((a, b) => rang(a) - rang(b)).map((m) => ({ valeur: m.id, nom: r.modeles?.[m.id]?.nom ?? m.id, dit: r.modeles?.[m.id]?.phrase ?? '', ancien: !connus.includes(m.id) }));
    return tous.length ? { modeles: tous } : { refus: `${nom} n’a rendu aucun modèle pour discuter.` };
  }

  return {
    sorte: 'cle', nom, modeles,

    /** Un essai qui ne coûte rien : la liste des modèles. */
    async brancher(saisie) {
      const secret = String(saisie ?? '').trim();
      if (!/^[\x21-\x7e]{16,400}$/.test(secret)) return { refus: 'Ce n’est pas une clé : elle est longue, sans espace.' };
      const x = await modeles({ secret });
      return x.refus ? x : { secret };
    },

    async ouvrir({ p, consigne, secret, fil, surNouvelle, surFin }) {
      if (!secret) return { refus: `${nom} n’est pas branché. Ouvre sa fiche, « Changer d’IA », puis branche ${nom}.` };
      if (!adresseSure(adresse)) return { refus: `L’adresse de ${nom} dans les réglages n’est pas sûre : elle doit commencer par https.` };
      const file = parTours({
        surFin,
        async jouer({ uuid }, coupe) {
          const garde = new AbortController();
          let montre;
          const vivant = () => {
            clearTimeout(montre);
            montre = setTimeout(() => garde.abort(), SILENCE);
          };
          let texte = '';
          let panne;
          let coupee = false;
          try {
            vivant();
            const rep = await aller('/chat/completions', secret, {
              method: 'POST', signal: AbortSignal.any([coupe, garde.signal]),
              body: JSON.stringify({ model: p.modele, stream: true, max_tokens: REPONSE_MAX, messages: [{ role: 'system', content: [consigne, p.suite.rappel].filter(Boolean).join('\n\n') }, ...histoire(fil(), p.suite.depuis, uuid)] }),
            });
            if (!rep.ok) {
              rep.body?.cancel().catch(() => {});
              panne = echec(nom, rep.status);
            } else {
              surNouvelle({ quoi: 'lu', uuid });
              for await (const x of morceaux(rep.body)) {
                vivant();
                const { delta, finish_reason: fin } = x.choices?.[0] ?? {};
                const bouts = Array.isArray(delta?.content) ? delta.content : [{ type: 'text', text: delta?.content ?? '' }];
                const lettres = bouts.map((b) => (b.type === 'text' ? b.text ?? '' : '')).join('');
                if (lettres) {
                  if (!texte) surNouvelle({ quoi: 'pense', texte: 'écrit sa réponse' });
                  texte += lettres;
                  surNouvelle({ quoi: 'lettres', texte: lettres });
                }
                if (fin === 'length') coupee = true;
                if (Number.isFinite(x.usage?.total_tokens)) p.jetons = (p.jetons ?? 0) + x.usage.total_tokens;
              }
              if (!texte.trim()) panne = `${nom} n’a rien répondu. Réessaie.`;
            }
          } catch {
            if (!coupe.aborted) panne = garde.signal.aborted ? `${nom} n’a plus rien envoyé pendant deux minutes. J’ai arrêté d’attendre.` : `${texte ? 'La connexion avec' : 'Pas de réponse de'} ${nom}${texte ? ' s’est coupée au milieu' : ' (Internet coupé ?)'}.`;
          }
          clearTimeout(montre);
          surNouvelle({ quoi: 'dit', texte });
          if (coupee) surNouvelle({ quoi: 'note', texte: 'Sa réponse était trop longue : elle est coupée. Demande-lui la suite.' });
          surNouvelle({ quoi: 'fini', ...(panne ? { panne } : {}) });
        },
      });
      return {
        lien: {
          dire({ uuid, rappel }) {
            if (rappel) Object.assign(p.suite, { rappel, depuis: uuid });
            else p.suite.depuis ??= uuid;
            file.ajouter({ uuid });
          },
          repondre() {}, // elle ne demande jamais d'accord : elle n'a aucun outil
          interrompre: file.couper,
          fermer: file.fermer,
        },
      };
    },
  };
}
