import { useState } from 'react';
import { Rocket } from 'lucide-react';
import { CODE_MODEL_PLACE, MISSION_LABELS } from '@jarvis/core';
import { Button } from '@/components/ui/button';
import type { DeveloperApi, DeveloperState } from '../../../../../shared/developerIpc';

/** Une demande de code dans la discussion de Jarvis : la mission proposée, lancée seulement au clic (tâche 03g). */
export function MissionOfferCard({
  offer,
  codeModel,
  act,
}: {
  offer: NonNullable<DeveloperState['missionOffer']>;
  codeModel: string;
  act: (action: (api: DeveloperApi) => Promise<DeveloperState | void>) => void;
}) {
  const [refused, setRefused] = useState<string | null>(null);
  if (refused === offer.request) return null;
  return (
    <section className="no-drag flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-cyan-400/25 bg-cyan-950/30 px-3 py-2" data-dev-mission-offer>
      <p className="min-w-0 flex-1 text-xs text-slate-200">
        <span className="font-medium text-cyan-100">Mission proposée : {MISSION_LABELS[offer.kind]}</span>
        <span className="block text-[11px] text-slate-400">
          {codeModel ? `Modèle qui code : ${codeModel}` : `Aucun modèle choisi pour coder : Jarvis en prendra un (${CODE_MODEL_PLACE})`}
        </span>
      </p>
      <Button
        size="sm"
        data-dev-mission-offer-start
        onClick={() => act((api) => api.startMission(offer.kind, offer.request, false, offer.kind === 'new-project' ? undefined : offer.projectId))}
      >
        <Rocket className="size-3.5" /> Lancer la mission
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setRefused(offer.request)}>
        Non merci
      </Button>
    </section>
  );
}
