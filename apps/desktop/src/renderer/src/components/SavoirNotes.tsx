import { useEffect, useState, type ReactNode } from 'react';
import type { EntreeCarnet, FicheMonde, GenreMachine } from '@jarvis/core';
import type { CarnetAction } from '../../../shared/ipc';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirmButton';
import { Input, Select, Textarea } from '@/components/ui/field';

/** Carte 10, morceau 3 : « Mon monde » (ses voitures, ses machines) et le carnet des réponses trouvées. Hors de `settings.json`. */
/** L'année telle qu'il la tape : Jarvis la contrôle à l'enregistrement. */
type Brouillon = Omit<FicheMonde, 'vehicules'> & { vehicules: (Omit<FicheMonde['vehicules'][number], 'annee'> & { annee?: number | string })[] };
const VIDE: Brouillon = { version: 1, vehicules: [], machines: [], materiel: [], projets: [], metier: '', sujets: [] };
const GENRES: { id: GenreMachine; label: string }[] = [
  { id: 'imprimante-3d', label: 'Imprimante 3D' },
  { id: 'traceur', label: 'Traceur de découpe' },
  { id: 'autre', label: 'Autre' },
];
const CONFIANCE: Record<EntreeCarnet['confiance'], string> = { sur: 'Sûr', probable: 'Probable', 'pas-sur': 'Pas sûr' };
const RETOUR = { marche: 'ça a marché', faux: 'c’était faux, plus jamais donnée' } as const;

let made = 0;
const newId = (): string => `nouveau-${(made += 1)}`;
const replaced = <T,>(list: readonly T[], index: number, value: T): T[] => list.map((one, i) => (i === index ? value : one));
/** Un élément neuf n'a pas encore d'identifiant : Jarvis le tire de son nom. */
const cleaned = <T extends { id: string }>(list: readonly T[]) => list.map(({ id, ...rest }) => (id.startsWith('nouveau-') ? rest : { id, ...rest }));
const day = (iso: string): string => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

export function SavoirNotes() {
  const api = window.jarvis.savoir;
  const [fiche, setFiche] = useState<Brouillon>(VIDE);
  const [carnet, setCarnet] = useState<EntreeCarnet[] | null>(null);
  const [changed, setChanged] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; lines: string[] } | null>(null);

  useEffect(() => {
    void api.get().then((all) => {
      setFiche(all.fiche);
      setCarnet(all.carnet);
    });
  }, [api]);

  if (!carnet) return <p className="text-xs text-slate-500">Chargement…</p>;
  const change = (next: Brouillon): void => {
    setFiche(next);
    setChanged(true);
    setNotice(null);
  };
  const save = (): void =>
    void api.setFiche({ ...fiche, vehicules: cleaned(fiche.vehicules), machines: cleaned(fiche.machines) }).then((result) => {
      if (!result.ok) return setNotice({ ok: false, lines: result.raisons });
      setFiche(result.fiche);
      setChanged(false);
      setNotice({ ok: true, lines: ['C’est enregistré.'] });
    });

  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-white/10 pt-3">
      <Block title="Mon monde" hint="Tes voitures et tes machines : « ma voiture » suffit alors pour que Jarvis cherche la bonne. Ces noms partent dans les recherches sur Internet. Jamais de plaque ni de numéro de série.">
        {fiche.vehicules.map((one, index) => {
          const set = (value: typeof one): void => change({ ...fiche, vehicules: replaced(fiche.vehicules, index, value) });
          return (
            <Row key={one.id} label={`la voiture ${one.modele || one.marque}`} onRemove={() => change({ ...fiche, vehicules: fiche.vehicules.filter((_, i) => i !== index) })}>
              <Input aria-label="Marque" placeholder="Marque" value={one.marque} onChange={(event) => set({ ...one, marque: event.target.value })} />
              <Input aria-label="Modèle" placeholder="Modèle" value={one.modele} onChange={(event) => set({ ...one, modele: event.target.value })} />
              <Input
                aria-label="Année"
                placeholder="Année"
                inputMode="numeric"
                maxLength={4}
                value={one.annee ?? ''}
                onChange={(event) => set({ ...one, annee: event.target.value })}
              />
              <Input aria-label="Moteur" placeholder="Moteur" value={one.motorisation ?? ''} onChange={(event) => set({ ...one, motorisation: event.target.value })} />
            </Row>
          );
        })}
        {fiche.machines.map((one, index) => {
          const set = (value: typeof one): void => change({ ...fiche, machines: replaced(fiche.machines, index, value) });
          return (
            <Row key={one.id} label={`la machine ${one.nom}`} onRemove={() => change({ ...fiche, machines: fiche.machines.filter((_, i) => i !== index) })}>
              <Input aria-label="Marque et modèle de la machine" placeholder="Marque et modèle" value={one.nom} onChange={(event) => set({ ...one, nom: event.target.value })} />
              <Select aria-label="Sorte de machine" value={one.genre} onChange={(event) => set({ ...one, genre: event.target.value as GenreMachine })}>
                {GENRES.map((genre) => (
                  <option key={genre.id} value={genre.id}>
                    {genre.label}
                  </option>
                ))}
              </Select>
            </Row>
          );
        })}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => change({ ...fiche, vehicules: [...fiche.vehicules, { id: newId(), marque: '', modele: '' }] })}>
            Ajouter une voiture
          </Button>
          <Button type="button" size="sm" onClick={() => change({ ...fiche, machines: [...fiche.machines, { id: newId(), nom: '', genre: 'imprimante-3d' }] })}>
            Ajouter une machine
          </Button>
          <Button type="button" size="sm" variant="default" disabled={!changed} onClick={save}>
            Enregistrer « Mon monde »
          </Button>
        </div>
        {notice?.lines.map((line) => (
          <p key={line} role="status" className={`text-xs ${notice.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
            {line}
          </p>
        ))}
      </Block>
      <Block title="Carnet de réponses" hint="Ce que Jarvis a trouvé, pour répondre tout de suite la fois suivante. Dis « ça a marché » ou « c’était faux » juste après une réponse, ou corrige ici.">
        <CarnetList entries={carnet} onAct={(action) => void api.act(action).then(setCarnet)} />
      </Block>
    </div>
  );
}

export function CarnetList({ entries, onAct }: { entries: readonly EntreeCarnet[]; onAct: (action: CarnetAction) => void }) {
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  if (!entries.length) return <p className="text-xs text-slate-500">Il est vide : il se remplit quand tu poses des questions.</p>;
  return (
    <div className="flex max-h-[360px] flex-col gap-2 overflow-auto">
      {[...entries]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((one) => (
          <div key={one.id} className="rounded-lg border border-white/10 px-3 py-2">
            <p className="text-sm text-slate-100">{one.titre}</p>
            {editing?.id === one.id ? (
              <div className="mt-1 flex flex-col gap-1.5">
                <Textarea aria-label="Ta correction" rows={3} value={editing.text} onChange={(event) => setEditing({ id: one.id, text: event.target.value })} />
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    disabled={!editing.text.trim()}
                    onClick={() => {
                      onAct({ kind: 'corriger', id: one.id, texte: editing.text });
                      setEditing(null);
                    }}
                  >
                    Garder ma correction
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
                    Annuler
                  </Button>
                </div>
              </div>
            ) : (
              <p className="mt-0.5 whitespace-pre-line text-xs leading-snug text-slate-300">{one.reponse}</p>
            )}
            <p className="mt-1 text-[11px] text-slate-500">
              {[day(one.date), one.corrigee ? 'corrigée par toi' : CONFIANCE[one.confiance], one.element?.nom, one.retour ? RETOUR[one.retour] : 'pas encore essayée'].filter(Boolean).join(' · ')}
            </p>
            {one.sources.length ? <p className="truncate text-[11px] text-slate-500">Lu sur : {one.sources.map((source) => source.titre).join(' ; ')}</p> : null}
            <div className="mt-1.5 flex flex-wrap gap-1">
              <Button type="button" size="sm" aria-pressed={one.retour === 'marche'} variant={one.retour === 'marche' ? 'default' : 'subtle'} onClick={() => onAct({ kind: 'retour', id: one.id, retour: one.retour === 'marche' ? null : 'marche' })}>
                Ça a marché
              </Button>
              <Button type="button" size="sm" aria-pressed={one.retour === 'faux'} variant={one.retour === 'faux' ? 'danger' : 'subtle'} onClick={() => onAct({ kind: 'retour', id: one.id, retour: one.retour === 'faux' ? null : 'faux' })}>
                C’était faux
              </Button>
              <Button type="button" size="sm" onClick={() => setEditing({ id: one.id, text: one.reponse })}>
                Corriger
              </Button>
              <ConfirmButton label="Supprimer" confirmLabel="Supprimer pour de bon" onConfirm={() => onAct({ kind: 'supprimer', id: one.id })} />
            </div>
          </div>
        ))}
    </div>
  );
}

function Block({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div>
        <p className="text-sm text-slate-100">{title}</p>
        <p className="text-xs leading-snug text-slate-400">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function Row({ label, onRemove, children }: { label: string; onRemove: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-white/10 p-2">
      <div className="grid grid-cols-2 gap-1.5">{children}</div>
      <button type="button" aria-label={`Retirer ${label}`} className="self-end text-xs text-slate-400 hover:text-rose-200" onClick={onRemove}>
        Retirer
      </button>
    </div>
  );
}
