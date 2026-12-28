import { MODELE_VISION_PROVISOIRE, type Settings } from '@jarvis/core';
import { YeuxWebcams } from './YeuxWebcams';

/** Réglages → Ce que Jarvis sait faire → Les yeux. */
export function YeuxSettingsSection({ value, onChange }: { value: Settings['yeux']; onChange: (next: Settings['yeux']) => void }) {
  return (
    <div className="flex flex-col gap-2 text-xs text-slate-200">
      <label className="flex items-center gap-2" data-settings-highlight="yeux">
        <input type="checkbox" checked={value?.enabled === true} onChange={(event) => onChange({ ...value, enabled: event.target.checked })} />
        Regarder les photos et les vidéos que je joins
      </label>
      <p className="leading-snug text-slate-400">
        Joins une photo et pose ta question : « c’est quoi ce composant ? », « qu’est-ce qui est écrit ? ». Tout se passe
        sur ce PC et la photo n’est pas enregistrée. Une référence lue sur la photo peut être cherchée sur Internet,
        jamais la photo. « Fais-en un sticker » va toujours à Jarvis Imager.
        D’une vidéo, il regarde 20 images au plus, dans les 3 premières minutes, et il écoute le son.
      </p>
      <p className="leading-snug text-slate-400">
        Il faut le modèle <span className="select-text">{MODELE_VISION_PROVISOIRE}</span> dans Ollama (3,3 Go).
      </p>
      {value?.enabled ? <YeuxWebcams value={value.webcams ?? []} onChange={(webcams) => onChange({ ...value, webcams })} /> : null}
    </div>
  );
}
