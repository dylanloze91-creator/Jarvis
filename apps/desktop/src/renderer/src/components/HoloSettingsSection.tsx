import type { Settings } from '@jarvis/core';

/**
 * Réglages → Ce que Jarvis sait faire → « Holo desk » (Jarvis Test seulement).
 * Absent du fichier ou décoché : rien ne change, aucune fenêtre, aucune caméra.
 */
export function HoloSettingsSection({ value, onChange }: { value: Settings['holo']; onChange: (next: Settings['holo']) => void }) {
  const enabled = value?.enabled === true;
  return (
    <div className="space-y-2 text-xs text-slate-200">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={enabled} onChange={(event) => onChange({ ...value, enabled: event.target.checked })} />
        Activer le Holo desk
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={value?.arrondi === 'mm'}
          disabled={!enabled}
          onChange={(event) => {
            const { arrondi: _arrondi, ...reste } = value ?? {};
            onChange(event.target.checked ? { ...reste, arrondi: 'mm' } : reste);
          }}
        />
        Cotes arrondies au millimètre (sinon au dixième)
      </label>
      <p className="leading-snug text-slate-400">
        La pièce de l’atelier apparaît dans l’image de ta webcam : tu l’attrapes, tu la tournes et tu l’étires avec les mains. Dis « Jarvis, ouvre le Holo
        desk », ou clique « Ouvrir dans le Holo desk » sous une pièce de l’atelier. Le choix des webcams et le réglage de profondeur se font dans la fenêtre
        du Holo desk (bouton « Webcams »).
      </p>
      <p className="leading-snug text-slate-500">
        La caméra ne s’allume que dans cette fenêtre, et s’éteint dès qu’elle se ferme. Rien n’est enregistré : ni image, ni vidéo. Aucun geste ne lance une
        impression. Jamais de caméra dans une chambre.
      </p>
    </div>
  );
}
