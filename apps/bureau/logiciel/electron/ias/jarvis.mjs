/**
 * Jarvis derrière son personnage, par la porte qu'il ouvre déjà pour un téléphone, sur ce PC seulement
 * (`apps/desktop/src/main/phone/server.ts`). C'est Jarvis qui répond, avec ses règles, ses outils et ses demandes d'accord :
 * le bureau ne parle jamais à son modèle. Il garde son caractère et sa mémoire, donc il ne prend pas le poste d'un autre.
 */
import { parTours, surCePC } from './file.mjs';

const MESSAGE_MAX = 4000; // la limite de sa porte

export function jarvis(_reglages, r) {
  const { nom = 'Jarvis' } = r;
  const adresse = String(r.adresse ?? 'http://127.0.0.1:53130').replace(/\/+$/, '');
  const FERMEE = `${nom} ne répond pas. Ouvre-le, et regarde que l’accès du téléphone est allumé : Réglages, puis « Téléphone ».`;
  const aller = async (chemin, secret, corps, signal = AbortSignal.timeout(15_000)) =>
    fetch(`${adresse}${chemin}`, { signal, redirect: 'error', headers: { ...(secret ? { authorization: `Bearer ${secret}` } : {}), ...(corps ? { 'content-type': 'application/json' } : {}) }, ...(corps ? { method: 'POST', body: JSON.stringify(corps) } : {}) });
  const PERDU = `${nom} ne reconnaît plus le bureau. Rebranche-le\u00a0: c’est un nouveau code à six chiffres.`;

  return {
    sorte: 'jarvis', nom, messageMax: MESSAGE_MAX,
    modeles: async () => ({ modeles: [{ valeur: 'jarvis', nom, dit: '' }] }),

    /** Le code à six chiffres montré par Jarvis, contre un jeton que lui seul reconnaît. */
    async brancher(saisie) {
      const code = String(saisie ?? '').replace(/\s/g, '');
      if (!/^\d{6}$/.test(code)) return { refus: 'Le code a six chiffres.' };
      if (!surCePC(adresse)) return { refus: `L’adresse de ${nom} dans les réglages n’est pas sur ce PC.` };
      let rep;
      try {
        rep = await aller('/api/pair', null, { code, name: 'Le bureau 3D' });
      } catch {
        return { refus: FERMEE };
      }
      const x = await rep.json().catch(() => ({}));
      if (rep.ok && typeof x.token === 'string') return { secret: x.token };
      return { refus: rep.status === 401 ? String(x.error ?? 'Ce code n’est pas le bon.').slice(0, 200) : `${nom} a refusé (${rep.status}).` };
    },

    async ouvrir({ p, secret, surNouvelle, surDemande, surFin }) {
      if (!secret) return { refus: `${nom} n’est pas branché. Ouvre sa fiche pour le brancher.` };
      if (!surCePC(adresse)) return { refus: `L’adresse de ${nom} dans les réglages n’est pas sur ce PC.` };
      try {
        const rep = await aller('/api/me', secret);
        rep.body?.cancel().catch(() => {});
        if (rep.status === 401) return { refus: PERDU };
        if (!rep.ok) return { refus: `${nom} a rendu une erreur (${rep.status}).` };
      } catch {
        return { refus: FERMEE };
      }

      /** Quand Jarvis garde une seule discussion pour le PC, le téléphone et les enceintes, c'est celle-là. */
      async function conversation() {
        const x = await aller('/api/discussion', secret).then((rep) => (rep.ok ? rep.json() : null), () => null);
        return x?.shared && x.id ? x.id : (p.suite.conversation ?? null);
      }

      const file = parTours({
        surFin,
        async jouer({ uuid, texte }, coupe) {
          let fini = false;
          let panne;
          const evenement = (x) => {
            if (x.type === 'started') {
              p.suite.conversation = x.conversationId;
              surNouvelle({ quoi: 'lu', uuid });
            } else if (x.type === 'delta') surNouvelle({ quoi: 'lettres', texte: x.text });
            else if (x.type === 'waiting' || x.type === 'tool_progress') surNouvelle({ quoi: 'pense', texte: x.message.charAt(0).toLowerCase() + x.message.slice(1) });
            else if (x.type === 'tool_start') surNouvelle({ quoi: 'agit', id: x.callId, phrase: x.summary ?? 'se sert d’un outil', detail: x.toolName });
            else if (x.type === 'tool_result') surNouvelle({ quoi: 'rendu', id: x.callId, bon: x.status === 'ok', texte: x.content });
            else if (x.type === 'confirm') surDemande({ id: x.requestId, phrase: 'fait ce qui est écrit ici', exact: x.command ? `${x.details}\n\n${x.command}` : x.details });
            else if (x.type === 'fichier') surNouvelle({ quoi: 'note', texte: `${nom} a fabriqué « ${x.nom} ». Ouvre ${nom} pour le voir.` });
            else if (x.type === 'mission_proposal') surNouvelle({ quoi: 'note', texte: `${nom} propose une mission. Elle se lance dans sa fenêtre, pas d’ici.` });
            else if (x.type === 'error') panne = x.message;
            else if (x.type === 'done') {
              fini = true;
              if (x.conversationId) p.suite.conversation = x.conversationId;
              const messages = x.messages ?? [];
              const lui = messages.slice(messages.findLastIndex((m) => m.role === 'user') + 1).filter((m) => m.role === 'assistant' && m.content);
              surNouvelle({ quoi: 'dit', texte: lui.map((m) => m.content).join('\n\n') });
            }
          };
          try {
            const rep = await aller('/api/chat', secret, { text: texte, conversationId: await conversation(), source: 'text' }, coupe);
            if (!rep.ok) {
              rep.body?.cancel().catch(() => {});
              panne = rep.status === 401 ? PERDU : `${nom} a rendu une erreur (${rep.status}).`;
            } else {
              const lire = new TextDecoder();
              let reste = '';
              for await (const d of rep.body) {
                reste += lire.decode(d, { stream: true });
                for (let i; (i = reste.indexOf('\n')) >= 0; ) {
                  const ligne = reste.slice(0, i);
                  reste = reste.slice(i + 1);
                  if (ligne.trim()) evenement(JSON.parse(ligne));
                }
              }
              if (!fini && !coupe.aborted) panne ??= `J’ai perdu la suite de sa réponse. Elle est peut-être dans ${nom}.`;
            }
          } catch {
            if (!coupe.aborted) panne ??= p.suite.conversation && !fini ? `J’ai perdu ${nom} en route. Sa réponse est peut-être dans sa fenêtre.` : FERMEE;
          }
          surNouvelle({ quoi: 'fini', ...(panne ? { panne } : {}) });
        },
      });
      /**
       * Il ne l'a que s'il le dit. Une adresse fermée ou un refus (4xx) : pas arrivée, c'est sûr. Le reste (coupé en route,
       * trop long, 5xx) ne se sait pas : la même réponse repart, Jarvis ignore la seconde s'il avait eu la première.
       */
      async function accord(id, approved) {
        let doute = false;
        for (let essai = 0; essai < 3; essai++) {
          if (essai) await new Promise((r) => setTimeout(r, 400));
          let pourquoi;
          try {
            const rep = await aller('/api/confirm', secret, { requestId: id, approved }, AbortSignal.timeout(5000));
            rep.body?.cancel().catch(() => {});
            if (rep.ok) return {};
            if (rep.status >= 500) doute = true;
            else pourquoi = rep.status === 401 ? PERDU : `${nom} a rendu une erreur (${rep.status}).`;
          } catch (e) {
            if (e.cause?.code === 'ECONNREFUSED') pourquoi = FERMEE;
            else doute = true;
          }
          if (pourquoi && !doute) return { perdue: `Ta réponse n’est pas arrivée à ${nom}. Rien n’a été accepté. ${pourquoi}` };
        }
        return { incertaine: `Je ne sais pas si ta réponse est arrivée à ${nom}. Regarde dans sa fenêtre ce qu’il a fait.` };
      }
      return {
        lien: {
          dire: file.ajouter,
          /** Écrire pendant une demande : elle est refusée, puis le message part. Jarvis peut la refaire. */
          repondre(id, { oui, ecrit }) {
            if (ecrit) file.ajouter(ecrit);
            return accord(id, oui === true);
          },
          interrompre: () => void aller('/api/cancel', secret, {}).then((rep) => rep.ok, () => false).then((bon) => bon || surNouvelle({ quoi: 'note', texte: `${nom} n’a pas reçu l’ordre de s’arrêter. Arrête-le dans sa fenêtre.`, alerte: true })),
          fermer: () => file.fermer(2000),
        },
      };
    },
  };
}
