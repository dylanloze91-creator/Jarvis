import { choisirModele, comparerExamens, HEAD_MIN_RAM_BYTES, modeleDe, modelNumCtx, OLLAMA_RECOMMENDED_NUM_CTX, teteAPart, teteRepondATout, type ResultatExamen, type RoleModele, type Settings } from '@jarvis/core';
import { Undo2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import type { EtatExamen, RuntimeStatus } from '../../../shared/ipc';

interface Installe {
  name: string;
  capabilities?: string[] | undefined;
  contextLength?: number | undefined;
}

const ROLES: ReadonlyArray<{ role: RoleModele; titre: string; sert: string }> = [
  { role: 'tete', titre: 'La tête', sert: 'Le travail lourd : réfléchir, comparer, lire un long texte, dessiner une pièce.' },
  { role: 'discussion', titre: 'La discussion', sert: 'Celui qui te parle vite, et qui confie ta demande à la bonne équipe.' },
  { role: 'code', titre: 'Le code', sert: 'Celui qui écrit le code des missions (Jarvis Développeur).' },
];

const jetons = (n: number): string => `lit ${(Math.round(n / 1000) * 1000).toLocaleString('fr-FR')} jetons d’un coup`;

/** Ce qu'Ollama annonce de ce modèle, en mots simples. */
export function saitFaire(modele: Installe | undefined): string {
  if (!modele) return '';
  const { capabilities: dit, contextLength } = modele;
  return [dit?.includes('tools') ? 'outils' : dit ? 'sans outils' : null, dit?.includes('vision') ? 'images' : null, dit?.includes('thinking') ? 'réflexion' : null, contextLength ? jetons(contextLength) : null].filter(Boolean).join(', ');
}

/**
 * Carte 14 : quel modèle sert à quoi. C'est la seule page où le nom d'un modèle compte ; partout ailleurs, c'est Jarvis.
 * Un choix s'enregistre tout de suite, et « Revenir » le défait d'un clic.
 */
export function ModelesSettingsSection({ settings, active, brouillon = false, onSaved }: { settings: Settings; active: boolean; /** Des réglages changés ne sont pas encore enregistrés. */ brouillon?: boolean; onSaved: (saved: { settings: Settings; status: RuntimeStatus }) => void }) {
  const [installes, setInstalles] = useState<Installe[] | null>(null);
  const [etat, setEtat] = useState<EtatExamen | null>(null);
  const [candidat, setCandidat] = useState('');
  const lire = useCallback(() => void window.jarvis.modeles.examen().then(setEtat, () => undefined), []);

  useEffect(() => {
    if (!active) return;
    void window.jarvis.settings.ollamaStatus(settings.baseUrl).then((vu) => setInstalles(vu.models), () => setInstalles([]));
  }, [active, settings.baseUrl]);
  const passe = etat?.enCours != null;
  useEffect(() => {
    if (!active) return;
    lire();
    if (!passe) return;
    const minuterie = setInterval(lire, 1_000);
    return () => clearInterval(minuterie);
  }, [active, passe, lire, settings]);

  const noms = (installes ?? []).map((un) => un.name).filter((nom) => !/embed/i.test(nom)).sort((a, b) => a.localeCompare(b, 'fr'));
  const choisir = (role: RoleModele, modele: string): void => {
    void window.jarvis.modeles.choisir(role, modele).then(onSaved);
  };
  const tete = modeleDe('tete', settings);
  const note = (modele: string): ResultatExamen | null => etat?.examens.find((un) => un.modele === modele) ?? null;
  const nouveau = candidat ? note(candidat) : null;
  const ancien = note(tete);

  return (
    <div className="flex flex-col gap-4" data-settings-highlight="modeles-roles">
      {brouillon ? <p role="status" className="text-xs leading-snug text-amber-200">Enregistre d’abord les réglages que tu viens de changer : les modèles se choisissent ensuite.</p> : null}
      {ROLES.map(({ role, titre, sert }) => {
        const modele = modeleDe(role, settings);
        const possible = choisirModele(settings, role, modele || 'x') !== null;
        const libre = possible && !brouillon;
        const avant = etat?.avant[role];
        const manque = installes !== null && modele !== '' && !noms.includes(modele);
        const sait = saitFaire(installes?.find((un) => un.name === modele));
        const pourquoi = possible ? (role === 'tete' && settings.orchestra?.enabled && !teteAPart(settings) && modelNumCtx(modele, 'carte', HEAD_MIN_RAM_BYTES) <= OLLAMA_RECOMMENDED_NUM_CTX ? ' Le même modèle sert aussi à parler : il ne lira pas de très longs textes.' : '') : role === 'discussion' && teteRepondATout(settings.orchestra) ? ' La tête répond à tout : elle te parle aussi.' : ' Allume d’abord « Chef d’orchestre », juste en dessous.';
        return (
          <Field key={role} label={titre} hint={`${sert}${pourquoi}${manque ? ' Ce modèle n’est pas dans Ollama.' : sait ? ` Il sait : ${sait}.` : ''}`}>
            <div className="flex flex-wrap items-center gap-2">
              <Select className="min-w-0 flex-1" aria-label={titre} value={modele} disabled={!libre} onChange={(event) => choisir(role, event.target.value)}>
                {modele && !noms.includes(modele) ? <option value={modele}>{modele}{manque ? ' (pas installé)' : ''}</option> : null}
                {role === 'code' || !modele ? <option value="">Pas choisi</option> : null}
                {noms.map((nom) => (
                  <option key={nom} value={nom}>{nom}</option>
                ))}
              </Select>
              {avant && avant !== modele && libre ? (
                <Button type="button" size="sm" variant="subtle" onClick={() => void window.jarvis.modeles.revenir(role).then(onSaved)}>
                  <Undo2 className="size-3.5" /> Revenir à {avant}
                </Button>
              ) : null}
            </div>
          </Field>
        );
      })}

      <div className="flex flex-col gap-3 rounded-lg border border-white/8 bg-white/[0.02] p-3" data-settings-highlight="modeles-examen">
        <Field
          label="Faire passer l’examen à un autre modèle"
          hint="Jarvis lui pose les mêmes questions qu’à sa tête, et te montre les deux côte à côte. Il ne change rien tout seul et ne télécharge rien. Compte plusieurs minutes, la carte graphique est prise."
        >
          <div className="flex flex-wrap items-center gap-2">
            <Select className="min-w-0 flex-1" aria-label="Modèle à examiner" value={candidat} disabled={passe} onChange={(event) => setCandidat(event.target.value)}>
              <option value="">Choisis un modèle installé</option>
              {noms.map((nom) => (
                <option key={nom} value={nom}>{nom}{nom === tete ? ' (ta tête)' : ''}</option>
              ))}
            </Select>
            {passe ? (
              <Button type="button" size="sm" variant="subtle" onClick={() => void window.jarvis.modeles.arreter().then(setEtat)}>Arrêter</Button>
            ) : (
              <Button type="button" size="sm" disabled={!candidat} onClick={() => void window.jarvis.modeles.examiner(candidat).then(setEtat)}>Passer l’examen</Button>
            )}
          </div>
        </Field>
        <p role="status" className="text-xs leading-snug text-slate-300">
          {etat?.enCours ? `${etat.enCours.modele} passe l’examen. ${etat.enCours.texte}` : etat?.dit}
        </p>
        {nouveau ? (
          <Comparaison
            ancien={candidat === tete ? null : ancien}
            nouveau={nouveau}
            tete={tete}
            onExaminerTete={passe || candidat === tete || ancien ? null : () => void window.jarvis.modeles.examiner(tete).then(setEtat)}
            onChoisir={brouillon || candidat === tete || choisirModele(settings, 'tete', candidat) === null ? null : () => choisir('tete', candidat)}
          />
        ) : null}
      </div>
    </div>
  );
}

function Comparaison({ ancien, nouveau, tete, onExaminerTete, onChoisir }: { ancien: ResultatExamen | null; nouveau: ResultatExamen; tete: string; onExaminerTete: (() => void) | null; onChoisir: (() => void) | null }) {
  const { lignes, avis } = comparerExamens(ancien, nouveau);
  const vu = (note: { reussies: number; total: number } | null): string => (note?.total ? `${note.reussies} sur ${note.total}` : 'pas vérifié');
  const temps = (examen: ResultatExamen): string => (examen.secondes === null ? 'pas mesuré' : `${examen.secondes.toLocaleString('fr-FR')} s`);
  const rangs = [...lignes.map((ligne) => ({ nom: ligne.nom, a: vu(ligne.ancien), n: vu(ligne.nouveau), mieux: ligne.mieux })), { nom: 'Attente pour une réponse', a: ancien ? temps(ancien) : 'pas mesuré', n: temps(nouveau), mieux: null }];
  const fort = (oui: boolean): string => `py-1.5 pl-3 text-right tabular-nums ${oui ? 'font-semibold text-cyan-200' : 'text-slate-300'}`;
  return (
    <div className="flex flex-col gap-2">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-slate-400">
            <th className="py-1 font-medium">Épreuve</th>
            {ancien ? <th className="py-1 pl-3 text-right font-medium">{ancien.modele} (aujourd’hui)</th> : null}
            <th className="py-1 pl-3 text-right font-medium">{nouveau.modele}</th>
          </tr>
        </thead>
        <tbody>
          {rangs.map((rang) => (
            <tr key={rang.nom} className="border-t border-white/8">
              <th scope="row" className="py-1.5 text-left font-normal text-slate-200">{rang.nom}</th>
              {ancien ? <td className={fort(rang.mieux === 'ancien')}>{rang.a}</td> : null}
              <td className={fort(rang.mieux === 'nouveau')}>{rang.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm leading-snug text-slate-100">{ancien ? avis : onExaminerTete ? `Pour comparer, fais aussi passer l’examen à ta tête (${tete}).` : ''}</p>
      {nouveau.rates.length ? (
        <details className="text-xs text-slate-400">
          <summary className="cursor-pointer">Ce qu’il a raté ({nouveau.rates.length})</summary>
          <ul className="mt-1 list-disc pl-4">{nouveau.rates.map((rate) => <li key={rate}>{rate}</li>)}</ul>
        </details>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {onExaminerTete ? <Button type="button" size="sm" variant="subtle" onClick={onExaminerTete}>Examiner ma tête aussi</Button> : null}
        {onChoisir ? <Button type="button" size="sm" onClick={onChoisir}>En faire ma tête</Button> : null}
      </div>
    </div>
  );
}
