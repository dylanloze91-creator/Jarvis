import { useCallback, useEffect, useState } from 'react';
import { House, Loader2, Smartphone } from 'lucide-react';
import { ALERT_ACTION, ALERT_CRYPTO, INITIATIVE_LEVELS, NIGHT_END_DEFAULT, NIGHT_START_DEFAULT, TOPO_HOURS, type InitiativeLevel, type Settings } from '@jarvis/core';
import { SecretInput } from '@/components/SecretInput';
import { Button } from '@/components/ui/button';
import { Field, Select, Toggle } from '@/components/ui/field';
import type { InitiativeStatus } from '../../../shared/ipc';

type Initiative = NonNullable<Settings['initiative']>;

const LEVELS: Record<InitiativeLevel, { label: string; hint: string }> = {
  discret: { label: 'Discret', hint: 'Le point du jour seulement si tu dis bonjour ou « quoi de neuf ? ». Une annonce par heure au plus.' },
  normal: { label: 'Normal', hint: 'Au premier message de la journée, une ou deux phrases sur ce qui t’attend. Trois annonces par heure au plus.' },
  bavard: { label: 'Bavard', hint: 'Le point du jour aussi après quatre heures de silence. Six annonces par heure au plus.' },
};
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/**
 * Réglages → Parler → Initiative (outils manquants, lot 6). Le mode maison ou dehors et la
 * reprise de l'adresse s'appliquent tout de suite ; le reste avec « Enregistrer ».
 */
export function InitiativeSettingsSection({
  value,
  printer,
  orchestraEnabled,
  onChange,
  onPrinterChange,
  bourse,
  onBourseChange,
  onAddressTaken,
}: {
  value: Settings['initiative'];
  printer: Settings['printer'];
  orchestraEnabled: boolean;
  onChange: (next: Initiative) => void;
  onPrinterChange: (next: NonNullable<Settings['printer']>) => void;
  bourse: Settings['bourse'];
  onBourseChange: (next: NonNullable<Settings['bourse']>) => void;
  /** Le programme principal vient d'enregistrer l'adresse : le brouillon la reprend. */
  onAddressTaken: () => void;
}) {
  const [status, setStatus] = useState<InitiativeStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const read = (): void => void window.jarvis.initiative.get().then(setStatus).catch(() => undefined);
    read();
    return window.jarvis.initiative.onChanged(read);
  }, [orchestraEnabled, value?.enabled]);

  const run = useCallback((work: () => Promise<{ ok: boolean; text: string }>) => {
    setBusy(true);
    setNotice(null);
    void work()
      .then(setNotice)
      .catch(() => setNotice({ ok: false, text: 'Ça n’a pas marché. Réessaie.' }))
      .finally(() => setBusy(false));
  }, []);

  const initiative = value ?? {};
  const patch = (part: Partial<Initiative>): void => onChange({ ...initiative, ...part });
  const level = initiative.level ?? 'normal';
  const start = initiative.nightStart ?? NIGHT_START_DEFAULT;
  const end = initiative.nightEnd ?? NIGHT_END_DEFAULT;
  const address = initiative.ntfyAddress ?? '';
  const topoHours = initiative.topoHours ?? TOPO_HOURS;

  return (
    <div className="flex flex-col gap-3 text-xs text-slate-200">
      <p className="leading-snug text-slate-400">
        Jarvis prend la parole tout seul quand il a quelque chose d’utile à dire, avec des phrases écrites d’avance :
        aucun modèle n’invente une nouvelle.
      </p>
      {!orchestraEnabled ? (
        <p className="text-amber-200">Il faut d’abord allumer le chef d’orchestre (Réglages → Le cerveau de Jarvis).</p>
      ) : null}
      <div data-settings-highlight="initiative-enabled">
        <Toggle
          label="Prendre les devants"
          hint="Coupé : Jarvis ne parle que si tu lui parles, et « je sors » ou « je suis rentré » ne changent rien."
          checked={initiative.enabled === true}
          onChange={(enabled) => patch({ enabled })}
        />
      </div>
      {status?.on ? <ModeRow away={status.away} busy={busy} onSwitch={() => run(async () => ({ ok: true, text: await window.jarvis.initiative.setMode(!status.away) }))} /> : null}

      <div data-settings-highlight="initiative-level">
        <Field label="Combien il en dit" hint={LEVELS[level].hint}>
          <Select value={level} onChange={(event) => patch({ level: event.target.value as InitiativeLevel })}>
            {INITIATIVE_LEVELS.map((id) => (
              <option key={id} value={id}>
                {LEVELS[id].label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="flex flex-col gap-1.5" data-settings-highlight="initiative-night">
        <div className="flex flex-wrap items-center gap-2">
          <span>La nuit, de</span>
          <HourSelect label="Début de la nuit" value={start} onChange={(nightStart) => patch({ nightStart })} />
          <span>à</span>
          <HourSelect label="Fin de la nuit" value={end} onChange={(nightEnd) => patch({ nightEnd })} />
        </div>
        <p className="leading-snug text-slate-400">
          {start === end
            ? 'Deux heures égales : pas de nuit, Jarvis peut parler à toute heure.'
            : 'Rien à voix haute, aucune notification : les nouvelles attendent le matin et arrivent en une seule fois. Un rappel ou un réveil que tu as posé sonne toujours.'}
        </p>
      </div>

      <div data-settings-highlight="initiative-print">
        <Toggle
          label="Mes impressions 3D"
          hint="Quand une impression finit, rate ou se met en pause. Le même réglage que dans l’atelier 3D."
          checked={printer?.announce === true}
          onChange={(announce) => onPrinterChange({ ...printer, announce })}
        />
      </div>
      <div data-settings-highlight="initiative-work">
        <Toggle
          label="La fin d’un long travail"
          hint="Quand une réponse a pris plus de trois minutes et que tu n’étais plus devant."
          checked={initiative.longWork !== false}
          onChange={(longWork) => patch({ longWork })}
        />
      </div>
      <div data-settings-highlight="initiative-tasks">
        <Toggle
          label="Mes choses à faire"
          hint="Citées dans le point du jour, avec une tâche qui traîne depuis trois jours ou plus. Jamais une annonce à part."
          checked={initiative.tasks !== false}
          onChange={(tasks) => patch({ tasks })}
        />
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-white/8 px-3 py-2.5" data-settings-highlight="initiative-bourse">
        <Toggle
          label="Le point bourse du dimanche"
          hint="Tes actions et tes cryptos : dis « suis Airbus » ou « suis le bitcoin ». Des faits et leurs sources, jamais de conseil."
          checked={bourse?.report !== false}
          onChange={(report) => onBourseChange({ ...bourse, report })}
        />
        {bourse?.report !== false ? (
          <div className="flex flex-wrap items-center gap-2">
            <span>Le dimanche à partir de</span>
            <HourSelect label="Heure du point bourse" hours={REPORT_HOURS} value={bourse?.reportHour ?? 19} onChange={(reportHour) => onBourseChange({ ...bourse, reportHour })} />
          </div>
        ) : null}
        <Toggle
          label="Quand une valeur bouge beaucoup"
          hint="Une seule fois par valeur et par jour, jamais la nuit."
          checked={bourse?.alerts !== false}
          onChange={(alerts) => onBourseChange({ ...bourse, alerts })}
        />
        {bourse?.alerts !== false ? (
          <div className="flex flex-wrap items-center gap-2">
            <span>Une action de</span>
            <PercentSelect label="Seuil pour une action" value={bourse?.alertAction ?? ALERT_ACTION} onChange={(alertAction) => onBourseChange({ ...bourse, alertAction })} />
            <span>une crypto de</span>
            <PercentSelect label="Seuil pour une crypto" value={bourse?.alertCrypto ?? ALERT_CRYPTO} onChange={(alertCrypto) => onBourseChange({ ...bourse, alertCrypto })} />
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-white/8 px-3 py-2.5" data-settings-highlight="initiative-topo">
        <Toggle
          label="Topo de l’équipe"
          hint="Le point sur le travail de l’équipe qui construit Jarvis, en notification ntfy. Marche même si « Prendre les devants » est coupé, à la maison comme dehors."
          checked={initiative.topo === true}
          onChange={(topo) => patch({ topo })}
        />
        {initiative.topo ? (
          <>
            {!address.trim() ? <p className="text-amber-200">Il manque l’adresse ntfy, juste en dessous : sans elle, rien ne part.</p> : null}
            <div className="flex flex-wrap items-center gap-2">
              <span>À</span>
              {topoHours.map((hour, index) => (
                <HourSelect
                  key={index}
                  label={`Heure du topo ${index + 1}`}
                  value={hour}
                  onChange={(next) => patch({ topoHours: topoHours.map((one, place) => (place === index ? next : one)) })}
                />
              ))}
            </div>
            <Toggle
              label="Relu par le testeur avant l’envoi"
              hint="S’arrête tout seul après dix topos bons du premier coup, et reprend si l’un d’eux était faux. Décoché : Jarvis envoie directement."
              checked={initiative.topoCheck !== false}
              onChange={(topoCheck) => patch({ topoCheck })}
            />
          </>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-white/8 px-3 py-2.5" data-settings-highlight="initiative-ntfy">
        <Field
          label="Adresse ntfy"
          hint="Facultative : https://, le serveur, puis ton sujet. Dehors, Jarvis passe d’abord par les notifications de sa page du téléphone ; ntfy sert quand aucun téléphone ne les reçoit, et pour le topo de l’équipe. Gardée avec les clés, jamais montrée."
        >
          <SecretInput value={address} placeholder="https://ntfy.sh/mon-sujet" onChange={(ntfyAddress) => patch({ ntfyAddress })} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="subtle"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const taken = await window.jarvis.initiative.usePrinterAddress();
                if (taken.ok) onAddressTaken();
                return taken;
              })
            }
          >
            Reprendre l’adresse de l’imprimante
          </Button>
          <Button size="sm" variant="subtle" disabled={busy || !address.trim()} onClick={() => run(() => window.jarvis.initiative.testNtfy(address))}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
            Envoyer un essai
          </Button>
        </div>
      </div>
      {notice ? <p className={notice.ok ? 'text-emerald-300' : 'text-amber-200'}>{notice.text}</p> : null}
    </div>
  );
}

export function ModeRow({ away, busy, onSwitch }: { away: boolean; busy: boolean; onSwitch: () => void }) {
  const Icon = away ? Smartphone : House;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/30 bg-accent/10 px-3 py-2.5" data-settings-highlight="initiative-mode">
      <Icon className="size-5 shrink-0 text-cyan-300" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{away ? 'Mode dehors' : 'Mode maison'}</p>
        <p className="leading-snug text-slate-400">
          {away
            ? 'Mes nouvelles et tes rappels vont sur ton téléphone, rien sur les enceintes. Dis « je suis rentré » pour revenir.'
            : 'Mes nouvelles se disent à voix haute, sur l’enceinte de la pièce où tu es ou sur le PC. Dis « je sors » pour les recevoir sur ton téléphone.'}
        </p>
      </div>
      <Button size="sm" variant="subtle" disabled={busy} onClick={onSwitch}>
        {away ? 'Je suis rentré' : 'Je sors'}
      </Button>
    </div>
  );
}

const REPORT_HOURS = HOURS.slice(8, 22);
const PERCENTS = [2, 3, 5, 8, 10, 15, 20, 30];

function PercentSelect({ label, value, onChange }: { label: string; value: number; onChange: (percent: number) => void }) {
  return (
    <Select className="w-20" aria-label={label} value={value} onChange={(event) => onChange(Number(event.target.value))}>
      {[...new Set([...PERCENTS, value])].sort((a, b) => a - b).map((percent) => (
        <option key={percent} value={percent}>
          {percent} %
        </option>
      ))}
    </Select>
  );
}

function HourSelect({ label, value, onChange, hours = HOURS }: { label: string; value: number; onChange: (hour: number) => void; hours?: readonly number[] }) {
  return (
    <Select className="w-20" aria-label={label} value={value} onChange={(event) => onChange(Number(event.target.value))}>
      {hours.map((hour) => (
        <option key={hour} value={hour}>
          {hour} h
        </option>
      ))}
    </Select>
  );
}
