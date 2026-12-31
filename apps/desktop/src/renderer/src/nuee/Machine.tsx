import { useEffect, useState } from 'react';
import type { Settings } from '@jarvis/core';
import { machineValue, Metric, micDetail, micDevice, micTitle, ramRatio, ramValue, versionValue } from '@/dashboard/cartes';
import { formatPercent } from '@/dashboard/format';
import type { useAccueil } from '@/dashboard/useAccueil';
import type { UseVoiceResult } from '@/voice/useVoice';
import type { RuntimeStatus } from '../../../shared/ipc';
import { raisonFigee, type Situation } from './cadence';
import type { MesureSphere } from './SphereNuee';

/** Le PC, le modèle, le micro, et ce que la sphère coûte : la colonne de droite d'avant, ouverte quand on en a besoin. */
export function Machine({
  accueil: { machine, temperature, openSettingsTab },
  settings,
  status,
  booting,
  voice,
  mesure,
  situation,
  onArreter,
}: {
  accueil: ReturnType<typeof useAccueil>;
  settings: Settings | null;
  status: RuntimeStatus | null;
  booting: boolean;
  voice: UseVoiceResult;
  mesure: { current: MesureSphere };
  situation: Situation;
  onArreter: (arretee: boolean) => void;
}) {
  const { snapshot, loading, error } = machine;
  const [vue, setVue] = useState(mesure.current);
  useEffect(() => {
    const timer = window.setInterval(() => setVue(mesure.current), 1000);
    return () => window.clearInterval(timer);
  }, [mesure]);
  const part = vue.coutMs === null ? null : (vue.coutMs * vue.imagesParSeconde) / 10;

  return (
    <div className="nuee-machine">
      <section aria-label="Système">
        <Metric label="Processeur" value={machineValue(loading, error, formatPercent(snapshot?.cpuPercent ?? null))} ratio={snapshot?.cpuPercent ?? null} detail={snapshot?.logicalCores ? `${snapshot.logicalCores.toLocaleString('fr-FR')} cœurs logiques` : null} />
        <Metric label="Mémoire" value={ramValue(loading, error, snapshot?.ramUsedBytes ?? null, snapshot?.ramTotalBytes ?? null)} ratio={ramRatio(snapshot?.ramUsedBytes ?? null, snapshot?.ramTotalBytes ?? null)} />
        <Metric label="Modèle" value={status?.model ?? (booting ? 'chargement' : 'indisponible')} detail={status?.providerLabel ?? null} />
        <Metric label="Température du modèle" value={temperature} />
        <Metric label="Version" value={versionValue(loading, error, snapshot?.version ?? null)} />
      </section>

      <section aria-label="Micro">
        <h3>{micTitle(settings, voice, booting)}</h3>
        <p>{micDetail(settings, voice, booting)}</p>
        <p>{micDevice(settings, voice)}</p>
        {settings?.voice.enabled && (voice.mic.phase === 'error' || voice.mic.phase === 'recovering') ? (
          <button type="button" onClick={voice.retryMicrophone}>Réessayer le micro</button>
        ) : null}
        {settings && !settings.voice.enabled ? <button type="button" onClick={() => openSettingsTab('voice')}>Activer l’écoute</button> : null}
        {voice.state === 'listening' ? (
          <div className="meter" aria-hidden>
            <span style={{ width: `${Math.round(Math.max(0, Math.min(1, voice.level)) * 100)}%` }} />
          </div>
        ) : null}
      </section>

      <section aria-label="La sphère" data-nuee-cout>
        <h3>La sphère</h3>
        {vue.absente ? (
          <p>Ce PC ne sait pas la dessiner : la fenêtre marche sans elle.</p>
        ) : (
          <>
            <p>{raisonFigee(situation) ?? `${vue.imagesParSeconde} images par seconde, ${vue.largeur} × ${vue.hauteur} points d’écran.`}</p>
            <p>
              {part === null
                ? 'Ce que ça coûte à la carte graphique ne se lit pas ici : arrête-la et compare dans le gestionnaire des tâches.'
                : `Carte graphique : ${vue.coutMs!.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ms par image, ${part.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % de son temps.`}
            </p>
            <button type="button" onClick={() => onArreter(!situation.arretee)}>{situation.arretee ? 'La remettre en marche' : 'L’arrêter'}</button>
          </>
        )}
      </section>
    </div>
  );
}
