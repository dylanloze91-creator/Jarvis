import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plug, Plus, RefreshCw } from 'lucide-react';
import type { ReglageOutil } from '@jarvis/core';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirmButton';
import type { PriseVue, ReponsePrise } from '../../../shared/ipc';

/**
 * Réglages → Ce que Jarvis sait faire → Logiciels branchés (carte 15g). Appliqué tout de suite, sans
 * « Enregistrer » : l'état vit dans `userData/prises.json`. Tout ce qu'un logiciel écrit est montré
 * comme du texte, jamais comme une page.
 */
const LIBELLES: Record<ReglageOutil, string> = {
  accord: 'Me demander à chaque fois',
  lecture: 'Regarder sans demander',
  non: 'Jamais',
};

const CHAMP = 'w-full rounded border border-white/10 bg-transparent px-2 py-1 text-xs text-slate-200';

export function PrisesSettingsSection() {
  const [prises, setPrises] = useState<PriseVue[] | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [souci, setSouci] = useState('');
  const [formulaire, setFormulaire] = useState(false);

  useEffect(() => {
    void window.jarvis.prises.liste().then(setPrises).catch(() => setSouci('La liste des logiciels n’a pas pu être lue.'));
  }, []);

  const faire = useCallback(async (action: () => Promise<ReponsePrise>): Promise<boolean> => {
    setOccupe(true);
    setSouci('');
    try {
      const reponse = await action();
      setPrises(reponse.prises);
      setSouci(reponse.souci ?? '');
      return !reponse.souci;
    } catch {
      setSouci('Ça n’a pas marché. Réessaie.');
      return false;
    } finally {
      setOccupe(false);
    }
  }, []);

  return (
    <div className="flex flex-col gap-3 text-xs text-slate-200">
      <p className="leading-snug text-slate-400">
        Relie à Jarvis un logiciel qui a une prise « MCP » : Blender, FreeCAD, ou un autre. Ensuite, dis par exemple
        « dans Blender, ajoute un cube ». Il faut le chef d’orchestre. Jarvis n’installe rien : le logiciel et sa prise
        doivent déjà être sur ce PC. L’imprimante 3D ne passe jamais par ici.
      </p>
      {prises?.map((prise) => (
        <FichePrise
          key={prise.id}
          prise={prise}
          occupe={occupe}
          onRegler={(outil, reglage) => void faire(() => window.jarvis.prises.regler(prise.id, outil, reglage))}
          onAccepter={() => void faire(() => window.jarvis.prises.accepter(prise.id))}
          onActiver={(active) => void faire(() => window.jarvis.prises.activer(prise.id, active))}
          onEssayer={() => void faire(() => window.jarvis.prises.essayer(prise.id))}
          onRetirer={() => void faire(() => window.jarvis.prises.retirer(prise.id))}
        />
      ))}
      {prises?.length === 0 && !formulaire ? <p className="text-slate-400">Aucun logiciel branché.</p> : null}
      {souci ? <p role="alert" className="text-amber-200">{souci}</p> : null}
      {formulaire ? (
        <FormulaireDePrise
          occupe={occupe}
          onAnnuler={() => setFormulaire(false)}
          onBrancher={async (fiche, variables) => {
            if (await faire(() => window.jarvis.prises.ajouter(fiche, variables))) setFormulaire(false);
          }}
        />
      ) : (
        <div>
          <Button size="sm" variant="subtle" disabled={occupe} onClick={() => setFormulaire(true)} data-settings-highlight="prises-ajouter">
            <Plus className="size-3.5" />
            Brancher un logiciel
          </Button>
        </div>
      )}
    </div>
  );
}

export function FichePrise({
  prise,
  occupe,
  onRegler,
  onAccepter,
  onActiver,
  onEssayer,
  onRetirer,
}: {
  prise: PriseVue;
  occupe: boolean;
  onRegler: (outil: string, reglage: ReglageOutil) => void;
  onAccepter: () => void;
  onActiver: (active: boolean) => void;
  onEssayer: () => void;
  onRetirer: () => void;
}) {
  const aRevoir = prise.outils.some((outil) => outil.aRevoir);
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-white/8 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Plug className="size-3.5 shrink-0 text-slate-400" />
        <span className="font-medium">{prise.nom}</span>
        <span className="text-slate-400">
          version {prise.version}, {prise.auteur}, {prise.licence}
        </span>
        <label className="ml-auto flex items-center gap-1.5">
          <input type="checkbox" checked={prise.active} disabled={occupe} onChange={(event) => onActiver(event.target.checked)} />
          Allumé
        </label>
      </div>
      <code className="break-all text-[11px] text-slate-400">{prise.commande}</code>
      {prise.variables.length ? <p className="text-slate-400">Variables gardées, chiffrées : {prise.variables.join(', ')}</p> : null}
      {prise.souci || aRevoir ? (
        <div className="flex flex-wrap items-center gap-2 text-amber-200">
          <span>{prise.souci ?? 'Des outils attendent que tu les regardes.'}</span>
          {aRevoir ? (
            <Button size="sm" variant="subtle" disabled={occupe} onClick={onAccepter}>
              J’ai regardé, les garder
            </Button>
          ) : null}
        </div>
      ) : null}
      <ul className="flex flex-col gap-2">
        {prise.outils.map((outil) => (
          <li key={outil.nom} className="flex items-start justify-between gap-3 border-t border-white/5 pt-2">
            <div className="min-w-0">
              <p className="font-medium break-words">
                {outil.nom}
                {outil.aRevoir ? <span className="text-amber-200"> · à regarder</span> : null}
              </p>
              <p className="line-clamp-4 break-words whitespace-pre-wrap text-slate-400" title={outil.description}>
                {outil.description || 'Aucune explication.'}
              </p>
              {outil.imprimante ? <p className="text-slate-400">Coupé : l’imprimante reste à l’atelier 3D.</p> : null}
              {outil.suspect && !outil.imprimante ? (
                <p className="text-amber-200">Attention : son texte essaie de donner des consignes à Jarvis. À n’allumer que si tu lui fais confiance.</p>
              ) : null}
            </div>
            <select
              className="shrink-0 rounded border border-white/10 bg-slate-900 px-1.5 py-1"
              aria-label={`Réglage de ${outil.nom}`}
              value={outil.reglage}
              disabled={occupe || outil.possibles.length < 2}
              onChange={(event) => onRegler(outil.nom, event.target.value as ReglageOutil)}
            >
              {outil.possibles.map((reglage) => (
                <option key={reglage} value={reglage}>
                  {LIBELLES[reglage]}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" disabled={occupe || !prise.active} onClick={onEssayer}>
          {occupe ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
          Relire ses outils
        </Button>
        <ConfirmButton label="Débrancher" confirmLabel="Débrancher ce logiciel" disabled={occupe} onConfirm={onRetirer} />
      </div>
    </div>
  );
}

/** « NOM=valeur », une par ligne. Une ligne illisible est gardée telle quelle : le contrôle la refusera. */
export function lireVariables(texte: string): Record<string, string> {
  return Object.fromEntries(
    texte
      .split('\n')
      .map((ligne) => ligne.trim())
      .filter(Boolean)
      .map((ligne) => {
        const egal = ligne.indexOf('=');
        return egal > 0 ? [ligne.slice(0, egal).trim(), ligne.slice(egal + 1).trim()] : [ligne, ''];
      }),
  );
}

type Fiche = Parameters<Window['jarvis']['prises']['ajouter']>[0];

export function FormulaireDePrise({
  occupe,
  onAnnuler,
  onBrancher,
}: {
  occupe: boolean;
  onAnnuler: () => void;
  onBrancher: (fiche: Fiche, variables: Record<string, string>) => void;
}) {
  const [texte, setTexte] = useState({ nom: '', programme: '', arguments: '', adresse: '', auteur: '', licence: '', version: '', variables: '' });
  const [relu, setRelu] = useState(false);
  const champ = (cle: keyof typeof texte, libelle: string, exemple: string, lignes = 0) => (
    <label className="flex flex-col gap-1">
      <span className="text-slate-400">{libelle}</span>
      {lignes ? (
        <textarea className={CHAMP} rows={lignes} placeholder={exemple} value={texte[cle]} onChange={(event) => setTexte({ ...texte, [cle]: event.target.value })} />
      ) : (
        <input className={CHAMP} placeholder={exemple} value={texte[cle]} onChange={(event) => setTexte({ ...texte, [cle]: event.target.value })} />
      )}
    </label>
  );
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-white/8 px-3 py-2">
      {champ('nom', 'Le nom que tu diras à Jarvis', 'Blender')}
      {champ('programme', 'Le programme à lancer', 'uvx, node, ou C:\\…\\python.exe')}
      {champ('arguments', 'Ses options, une par ligne', 'paquet==1.4.2', 3)}
      {champ('adresse', 'Ou bien l’adresse d’une prise déjà ouverte sur ce PC', 'http://127.0.0.1:9876/mcp')}
      <div className="grid grid-cols-3 gap-2">
        {champ('auteur', 'Auteur', 'Qui l’a écrit')}
        {champ('licence', 'Licence', 'MIT')}
        {champ('version', 'Version exacte', '1.4.2')}
      </div>
      {champ('variables', 'Variables, si sa notice en demande (NOM=valeur, une par ligne, gardées chiffrées)', '', 2)}
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={relu} onChange={(event) => setRelu(event.target.checked)} />
        <span>Le code de cette version a été relu.</span>
      </label>
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={occupe}
          onClick={() =>
            onBrancher(
              {
                nom: texte.nom,
                programme: texte.programme,
                arguments: texte.arguments.split('\n').map((ligne) => ligne.trim()).filter(Boolean),
                adresse: texte.adresse,
                auteur: texte.auteur,
                licence: texte.licence,
                version: texte.version,
                relu,
              },
              lireVariables(texte.variables),
            )
          }
        >
          {occupe ? <Loader2 className="size-3.5 animate-spin" /> : <Plug className="size-3.5" />}
          Brancher et essayer
        </Button>
        <Button size="sm" variant="ghost" disabled={occupe} onClick={onAnnuler}>
          Annuler
        </Button>
      </div>
    </div>
  );
}
