import { useEffect, useState } from 'react';
import type { EntreeCarnet } from '@jarvis/core';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirmButton';
import { Textarea } from '@/components/ui/field';

/**
 * Réglages → Moi → « Carnet » (Jarvis Test seulement) : les réponses que Jarvis a trouvées.
 * Voir, dire « ça a marché » ou « c'était faux », corriger, supprimer, exporter.
 */
const CONFIANCE: Record<EntreeCarnet['confiance'], string> = { sur: 'Sûr', probable: 'Probable', 'pas-sur': 'Pas sûr' };

function jour(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}

export function CarnetSavoirSection() {
  const api = window.jarvis.savoir;
  const [entrees, setEntrees] = useState<EntreeCarnet[] | null>(null);
  const [edition, setEdition] = useState<{ id: string; texte: string } | null>(null);
  const [avis, setAvis] = useState('');

  useEffect(() => {
    void api?.carnet().then(setEntrees);
  }, [api]);

  if (!api) return null;
  if (!entrees) return <p className="text-xs text-slate-500">Chargement…</p>;
  const triees = [...entrees].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs leading-snug text-slate-400">
        Chaque réponse trouvée est gardée ici, pour répondre tout de suite la fois suivante. « Ça a marché » en fait la réponse la plus sûre ; « C’était faux » fait qu’elle
        n’est plus jamais donnée.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={entrees.length === 0}
          onClick={() => void api.exporter().then((r) => setAvis(r.ok ? 'Carnet exporté.' : (r.error ?? 'Export impossible.')))}
        >
          Exporter le carnet
        </Button>
        <span className="text-xs text-slate-400">
          {entrees.length} réponse{entrees.length > 1 ? 's' : ''}
        </span>
        {avis ? <span className="text-xs text-slate-300">{avis}</span> : null}
      </div>
      {triees.length === 0 ? <p className="text-xs text-slate-500">Le carnet est vide : il se remplit quand tu poses des questions.</p> : null}
      <div className="flex max-h-[420px] flex-col gap-2 overflow-auto">
        {triees.map((e) => (
          <div key={e.id} className="rounded-lg border border-white/10 px-3 py-2">
            <p className="text-sm text-slate-100">{e.titre}</p>
            {edition?.id === e.id ? (
              <div className="mt-1 flex flex-col gap-1.5">
                <Textarea rows={3} value={edition.texte} onChange={(event) => setEdition({ id: e.id, texte: event.target.value })} />
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    disabled={!edition.texte.trim()}
                    onClick={() =>
                      void api.corriger(e.id, edition.texte).then((suivant) => {
                        setEntrees(suivant);
                        setEdition(null);
                      })
                    }
                  >
                    Garder ma correction
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setEdition(null)}>
                    Annuler
                  </Button>
                </div>
              </div>
            ) : (
              <p className="mt-0.5 text-xs leading-snug text-slate-300">{e.reponse}</p>
            )}
            <p className="mt-1 text-[11px] text-slate-500">
              {jour(e.date)} · {CONFIANCE[e.confiance]}
              {e.element ? ` · ${e.element.nom}` : ''}
              {e.retour === 'marche' ? ' · ça a marché' : e.retour === 'faux' ? ' · c’était faux (plus jamais donnée)' : ' · pas de retour'}
              {e.ia ? ' · écrite par Claude' : ''}
              {e.corrigee ? ' · corrigée par toi' : ''}
            </p>
            {e.sources.length ? (
              <p className="truncate text-[11px] text-slate-500" title={e.sources.map((s) => s.url).join('\n')}>
                Sources : {e.sources.map((s) => s.titre).join(' ; ')}
              </p>
            ) : null}
            <div className="mt-1.5 flex flex-wrap gap-1">
              <Button type="button" size="sm" variant={e.retour === 'marche' ? 'default' : 'subtle'} onClick={() => void api.retour(e.id, e.retour === 'marche' ? null : 'marche').then(setEntrees)}>
                Ça a marché
              </Button>
              <Button type="button" size="sm" variant={e.retour === 'faux' ? 'danger' : 'subtle'} onClick={() => void api.retour(e.id, e.retour === 'faux' ? null : 'faux').then(setEntrees)}>
                C’était faux
              </Button>
              <Button type="button" size="sm" onClick={() => setEdition({ id: e.id, texte: e.reponse })}>
                Corriger
              </Button>
              <ConfirmButton label="Supprimer" confirmLabel="Supprimer pour de bon" onConfirm={() => void api.supprimer(e.id).then(setEntrees)} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
