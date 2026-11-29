import { useEffect, useState } from 'react';
import type { DocumentIndexe, FicheMonde, GenreMachine, Settings } from '@jarvis/core';
import type { SavoirEtatVue } from '../../../../shared/ipc';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/field';

/**
 * Réglages → Moi → « Mon monde » (Jarvis Test seulement) : l'interrupteur de « l'assistant qui
 * sait », la fiche que Jarvis ajoute à ses recherches, les documents (manuels, fiches techniques)
 * et le compteur de Claude en renfort.
 *
 * La fiche s'enregistre tout de suite par son propre bouton (elle vit hors de `settings.json`).
 * L'interrupteur et le plafond suivent le brouillon des réglages (« Enregistrer »).
 */
const VIDE: FicheMonde = { version: 1, vehicules: [], machines: [], materiel: [], projets: [], metier: '', sujets: [] };
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const GENRES: { id: GenreMachine; label: string }[] = [
  { id: 'imprimante-3d', label: 'Imprimante 3D' },
  { id: 'traceur', label: 'Traceur de découpe' },
  { id: 'autre', label: 'Autre' },
];

let compteurCle = 0;
const cle = (): string => `nouveau-${(compteurCle += 1)}`;

export function SavoirSettingsSection({
  value,
  orchestraEnabled,
  onChange,
}: {
  value: Settings['savoir'];
  orchestraEnabled: boolean;
  onChange: (next: Settings['savoir']) => void;
}) {
  const api = window.jarvis.savoir;
  const [etat, setEtat] = useState<SavoirEtatVue | null>(null);
  const [fiche, setFiche] = useState<FicheMonde>(VIDE);
  const [modifiee, setModifiee] = useState(false);
  const [avis, setAvis] = useState<{ ok: boolean; lignes: string[] } | null>(null);
  const [documents, setDocuments] = useState<DocumentIndexe[]>([]);
  const [rattache, setRattache] = useState('');
  const [avisDocs, setAvisDocs] = useState<string[]>([]);

  useEffect(() => {
    void api?.etat().then((e) => {
      setEtat(e);
      setFiche(e.fiche);
      setDocuments(e.documents);
    });
  }, [api]);

  if (!api || !etat) return <p className="text-xs text-slate-500">Chargement…</p>;
  if (!etat.disponible) return <p className="text-xs text-slate-400">Réservé à Jarvis Test.</p>;

  const enabled = value?.enabled === true;
  const changer = (suivante: FicheMonde): void => {
    setFiche(suivante);
    setModifiee(true);
    setAvis(null);
  };
  const enregistrer = (): void => {
    // Un élément neuf n'a pas encore d'identifiant : Jarvis le tire de son nom à l'enregistrement.
    const sansCleProvisoire = <T extends { id: string }>(liste: readonly T[]): (Omit<T, 'id'> & { id?: string })[] =>
      liste.map(({ id, ...reste }) => (id.startsWith('nouveau-') ? reste : { id, ...reste }));
    const aEnvoyer = {
      ...fiche,
      vehicules: sansCleProvisoire(fiche.vehicules),
      machines: sansCleProvisoire(fiche.machines),
      materiel: sansCleProvisoire(fiche.materiel),
      projets: sansCleProvisoire(fiche.projets),
      sujets: fiche.sujets.map((s) => s.trim()).filter(Boolean),
    };
    void api.ecrireFiche(aEnvoyer).then((r) => {
      if (r.ok) {
        setFiche(r.fiche);
        setModifiee(false);
        setAvis({ ok: true, lignes: ['Fiche enregistrée.'] });
      } else setAvis({ ok: false, lignes: r.raisons });
    });
  };
  const elements = [
    ...fiche.vehicules.map((v) => ({ id: v.id, nom: `${v.marque} ${v.modele}`.trim() })),
    ...fiche.machines.map((m) => ({ id: m.id, nom: m.nom })),
    ...fiche.materiel.map((m) => ({ id: m.id, nom: m.nom })),
    ...fiche.projets.map((p) => ({ id: p.id, nom: p.nom })),
  ].filter((e) => e.nom && !e.id.startsWith('nouveau-'));
  const ajouterDocuments = (dossier: boolean): void => {
    setAvisDocs(['Choisis le fichier, puis autorise la lecture…']);
    void api.ajouterDocuments(rattache || null, dossier).then((r) => {
      setDocuments(r.documents);
      setAvisDocs(r.messages);
    });
  };
  const veille = value?.veille;

  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center gap-2 text-xs text-slate-200">
        <input type="checkbox" checked={enabled} onChange={(event) => onChange({ ...value, enabled: event.target.checked })} />
        L’assistant qui sait
      </label>
      <p className="text-xs leading-snug text-slate-400">
        Pour les questions sur ta voiture, l’électronique, la robotique et tes machines : Jarvis cherche, vérifie chaque fait dans la page, et dit d’où il le sait et à quel
        point il en est sûr. Les calculs simples (loi d’Ohm, résistance d’une LED, autonomie, couple) sont faits sans modèle.
      </p>
      {enabled && !orchestraEnabled ? (
        <p className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
          Il lui faut le chef d’orchestre : active-le dans Le cerveau de Jarvis → Chef d’orchestre.
        </p>
      ) : null}

      <Bloc titre="Véhicules" aide="Marque, modèle, année, motorisation : Jarvis les ajoute à ses recherches. Jamais de plaque, de numéro VIN ni de numéro de série.">
        {fiche.vehicules.map((v, i) => (
          <div key={v.id} className="flex flex-col gap-1.5 rounded-lg border border-white/10 p-2">
            <div className="grid grid-cols-2 gap-1.5">
              <Input placeholder="Marque" value={v.marque} onChange={(e) => changer({ ...fiche, vehicules: remplacer(fiche.vehicules, i, { ...v, marque: e.target.value }) })} />
              <Input placeholder="Modèle" value={v.modele} onChange={(e) => changer({ ...fiche, vehicules: remplacer(fiche.vehicules, i, { ...v, modele: e.target.value }) })} />
              <Input
                placeholder="Année"
                inputMode="numeric"
                value={v.annee ?? ''}
                onChange={(e) => {
                  const annee = Number(e.target.value);
                  const { annee: _ancienne, ...sans } = v;
                  changer({ ...fiche, vehicules: remplacer(fiche.vehicules, i, /^\d{4}$/.test(e.target.value) ? { ...sans, annee } : sans) });
                }}
              />
              <Input placeholder="Motorisation" value={v.motorisation ?? ''} onChange={(e) => changer({ ...fiche, vehicules: remplacer(fiche.vehicules, i, { ...v, motorisation: e.target.value }) })} />
            </div>
            <Input placeholder="Note (facultative, jamais envoyée sur Internet)" value={v.note ?? ''} onChange={(e) => changer({ ...fiche, vehicules: remplacer(fiche.vehicules, i, { ...v, note: e.target.value }) })} />
            <Retirer onClick={() => changer({ ...fiche, vehicules: fiche.vehicules.filter((_, j) => j !== i) })} />
          </div>
        ))}
        <Ajouter onClick={() => changer({ ...fiche, vehicules: [...fiche.vehicules, { id: cle(), marque: '', modele: '' }] })}>Ajouter un véhicule</Ajouter>
      </Bloc>

      <Bloc titre="Machines" aide="Imprimante 3D, traceur de découpe, autres machines de l’atelier.">
        {fiche.machines.map((m, i) => (
          <div key={m.id} className="flex flex-col gap-1.5 rounded-lg border border-white/10 p-2">
            <div className="grid grid-cols-2 gap-1.5">
              <Input placeholder="Nom et modèle" value={m.nom} onChange={(e) => changer({ ...fiche, machines: remplacer(fiche.machines, i, { ...m, nom: e.target.value }) })} />
              <Select value={m.genre} onChange={(e) => changer({ ...fiche, machines: remplacer(fiche.machines, i, { ...m, genre: e.target.value as GenreMachine }) })}>
                {GENRES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </Select>
            </div>
            <Input placeholder="Note (facultative)" value={m.note ?? ''} onChange={(e) => changer({ ...fiche, machines: remplacer(fiche.machines, i, { ...m, note: e.target.value }) })} />
            <Retirer onClick={() => changer({ ...fiche, machines: fiche.machines.filter((_, j) => j !== i) })} />
          </div>
        ))}
        <Ajouter onClick={() => changer({ ...fiche, machines: [...fiche.machines, { id: cle(), nom: '', genre: 'autre' }] })}>Ajouter une machine</Ajouter>
      </Bloc>

      {(['materiel', 'projets'] as const).map((rubrique) => (
        <Bloc
          key={rubrique}
          titre={rubrique === 'materiel' ? 'Matériel électronique' : 'Projets'}
          aide={rubrique === 'materiel' ? 'Les cartes et les composants que tu as.' : 'Tes projets en cours : dire leur nom suffit pour que Jarvis sache de quoi tu parles.'}
        >
          {fiche[rubrique].map((c, i) => (
            <div key={c.id} className="flex items-center gap-1.5">
              <Input placeholder="Nom" value={c.nom} onChange={(e) => changer({ ...fiche, [rubrique]: remplacer(fiche[rubrique], i, { ...c, nom: e.target.value }) })} />
              <Input placeholder="Note" value={c.note ?? ''} onChange={(e) => changer({ ...fiche, [rubrique]: remplacer(fiche[rubrique], i, { ...c, note: e.target.value }) })} />
              <Retirer onClick={() => changer({ ...fiche, [rubrique]: fiche[rubrique].filter((_, j) => j !== i) })} />
            </div>
          ))}
          <Ajouter onClick={() => changer({ ...fiche, [rubrique]: [...fiche[rubrique], { id: cle(), nom: '' }] })}>Ajouter</Ajouter>
        </Bloc>
      ))}

      <Bloc titre="Métier" aide="En quelques mots.">
        <Input value={fiche.metier} onChange={(e) => changer({ ...fiche, metier: e.target.value })} />
      </Bloc>

      <Bloc titre="Sujets à suivre" aide="Un par ligne. Ils servent à la veille de la semaine (nouveautés et prix), si tu l’actives.">
        <Textarea
          rows={3}
          value={fiche.sujets.join('\n')}
          onChange={(e) => changer({ ...fiche, sujets: e.target.value.split('\n').map((s) => s.trimStart()).slice(0, 30) })}
        />
      </Bloc>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="default" disabled={!modifiee} onClick={enregistrer}>
          Enregistrer la fiche
        </Button>
        {modifiee ? <span className="text-xs text-amber-200">Fiche modifiée, pas encore enregistrée.</span> : null}
      </div>
      {avis ? (
        <ul className={`text-xs ${avis.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
          {avis.lignes.map((ligne) => (
            <li key={ligne}>{ligne}</li>
          ))}
        </ul>
      ) : null}

      <Bloc titre="Documents" aide="Un manuel de voiture ou une fiche technique (PDF ou texte) devient la meilleure source sur son sujet : Jarvis le lit avant Internet. Les fichiers restent sur ce PC.">
        <div className="flex flex-wrap items-center gap-1.5">
          <Select value={rattache} onChange={(e) => setRattache(e.target.value)} className="max-w-[240px]">
            <option value="">Rattaché à rien (sert à toutes les questions)</option>
            {elements.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nom}
              </option>
            ))}
          </Select>
          <Button type="button" size="sm" onClick={() => ajouterDocuments(false)}>
            Ajouter des fichiers…
          </Button>
          <Button type="button" size="sm" onClick={() => ajouterDocuments(true)}>
            Ajouter un dossier…
          </Button>
        </div>
        {avisDocs.length ? (
          <ul className="text-xs text-slate-300">
            {avisDocs.map((ligne, i) => (
              <li key={`${i}-${ligne}`}>{ligne}</li>
            ))}
          </ul>
        ) : null}
        {documents.map((d) => (
          <div key={d.id} className="flex items-center justify-between gap-2 border-t border-white/5 py-1 text-xs text-slate-300">
            <span className="truncate">
              {d.nom}
              <span className="text-slate-500"> · {elements.find((e) => e.id === d.elementId)?.nom ?? 'rattaché à rien'}</span>
            </span>
            <Retirer onClick={() => void api.retirerDocument(d.id).then(setDocuments)} />
          </div>
        ))}
      </Bloc>

      <Bloc titre="Claude en renfort, rarement" aide="Seulement quand Jarvis ne trouve rien, quand les sources se contredisent sur un sujet dangereux ou une dépense, ou quand tu dis « demande à Claude ». Toujours sur une carte, jamais depuis l’enceinte.">
        <p className="text-xs text-slate-200">{etat.compteur?.texte ?? 'Le compteur n’a pas pu être lu.'}</p>
        {!etat.cleClaude ? <p className="text-xs text-slate-400">Aucune clé Anthropic réglée : Claude n’est jamais appelé. Pour en mettre une : Développeur → « Claude en renfort ».</p> : null}
        <label className="flex items-center gap-2 text-xs text-slate-300">
          Plafond du mois pour le savoir (€)
          <Input
            className="w-24"
            inputMode="decimal"
            placeholder="1"
            value={value?.claudeCapPerMonthEur ?? ''}
            onChange={(e) => {
              const texte = e.target.value.replace(',', '.').trim();
              const { claudeCapPerMonthEur: _ancien, ...sans } = value ?? {};
              const n = Number(texte);
              onChange(texte && Number.isFinite(n) && n >= 0 && n <= 100 ? { ...sans, claudeCapPerMonthEur: n } : sans);
            }}
          />
        </label>
      </Bloc>

      <Bloc titre="Veille de la semaine" aide="Une fois par semaine, Jarvis cherche les nouveautés et les prix sur tes sujets à suivre : 5 au plus, et rien s’il n’y a rien de neuf.">
        <label className="flex items-center gap-2 text-xs text-slate-200">
          <input type="checkbox" checked={veille?.enabled === true} onChange={(e) => onChange({ ...value, veille: { ...veille, enabled: e.target.checked } })} />
          Activer la veille
        </label>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          Le
          <Select className="w-32" value={veille?.day ?? 1} onChange={(e) => onChange({ ...value, veille: { ...veille, day: Number(e.target.value) } })}>
            {JOURS.map((jour, i) => (
              <option key={jour} value={i}>
                {jour}
              </option>
            ))}
          </Select>
          à
          <Select className="w-24" value={veille?.hour ?? 9} onChange={(e) => onChange({ ...value, veille: { ...veille, hour: Number(e.target.value) } })}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {h} h
              </option>
            ))}
          </Select>
        </div>
      </Bloc>
    </div>
  );
}

function remplacer<T>(liste: readonly T[], index: number, valeur: T): T[] {
  return liste.map((x, i) => (i === index ? valeur : x));
}

function Bloc({ titre, aide, children }: { titre: string; aide: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div>
        <p className="text-sm text-slate-100">{titre}</p>
        <p className="text-xs leading-snug text-slate-400">{aide}</p>
      </div>
      {children}
    </div>
  );
}

function Ajouter({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <Button type="button" size="sm" className="self-start" onClick={onClick}>
      {children}
    </Button>
  );
}

function Retirer({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="self-end text-xs text-slate-400 hover:text-rose-200" onClick={onClick}>
      Retirer
    </button>
  );
}
