import { useState } from 'react';
import { pieceInterdite, WEBCAMS_MAX, type WebcamYeux } from '@jarvis/core';

/** Les webcams, permises une par une. Les chercher n'en allume aucune. */
export function YeuxWebcams({ value, onChange }: { value: readonly WebcamYeux[]; onChange: (next: WebcamYeux[]) => void }) {
  const [vues, setVues] = useState<string[] | null>(null);
  const noms = [...new Set([...value.map(({ nom }) => nom), ...(vues ?? [])])];
  const cocher = (nom: string, oui: boolean) => onChange(oui ? [...value, { nom, piece: '' }] : value.filter((webcam) => webcam.nom !== nom));

  return (
    <div className="flex flex-col gap-2">
      <p className="leading-snug text-slate-400">
        Webcams : coche celles que Jarvis peut utiliser et écris la pièce. Dis ensuite « regarde le bureau ». Elle
        s’allume le temps d’une photo, seulement quand tu le demandes depuis ce PC.
      </p>
      <button type="button" className="self-start rounded border border-slate-600 px-2 py-1" onClick={() => void window.jarvis.yeux.webcams().then(setVues, () => setVues([]))}>
        Chercher les webcams
      </button>
      {vues?.length === 0 ? <p className="text-slate-400">Aucune webcam trouvée.</p> : null}
      {noms.map((nom) => {
        const enDouble = (vues ?? []).filter((vue) => vue === nom).length > 1;
        const choisie = value.find((webcam) => webcam.nom === nom);
        return (
          <div key={nom} className="flex flex-col gap-1">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(choisie)}
                disabled={!choisie && (enDouble || value.length >= WEBCAMS_MAX)}
                onChange={(event) => cocher(nom, event.target.checked)}
              />
              {nom}
              {vues && !vues.includes(nom) ? <span className="text-slate-500">(débranchée)</span> : null}
            </label>
            {enDouble ? <p className="ml-5 text-amber-300">Deux webcams portent ce nom : je ne sais pas les distinguer, je n’en ouvre aucune.</p> : null}
            {choisie ? (
              <input
                type="text"
                aria-label={`Pièce de ${nom}`}
                placeholder="Pièce : bureau, salon…"
                maxLength={40}
                value={choisie.piece}
                onChange={(event) => onChange(value.map((webcam) => (webcam.nom === nom ? { nom, piece: event.target.value } : webcam)))}
                className="ml-5 w-40 rounded border border-slate-600 bg-transparent px-2 py-1"
              />
            ) : null}
            {choisie && !choisie.piece.trim() ? <p className="ml-5 text-amber-300">Écris la pièce : sans elle, la webcam reste coupée.</p> : null}
            {choisie && pieceInterdite(choisie.piece) ? <p className="ml-5 text-amber-300">Jamais dans une chambre ni une salle de bain : elle reste coupée.</p> : null}
          </div>
        );
      })}
    </div>
  );
}
