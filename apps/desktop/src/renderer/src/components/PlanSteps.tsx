import { PLAN_STEP_MARKS, type ChatPlan, type PlanStepState } from '@jarvis/core';
import { cn } from '@/lib/utils';

const TONES: Record<PlanStepState, string> = {
  attente: 'text-white/45',
  cours: 'text-cyan-200',
  fait: 'text-emerald-300',
  rate: 'text-rose-300',
  refuse: 'text-rose-300',
  question: 'text-amber-200',
  saute: 'text-white/45',
};

/** Les étapes d'une demande, cochées au fur et à mesure. */
export function PlanSteps({ plan }: { plan: ChatPlan }) {
  return (
    <ol className="mb-2 mr-2 ml-auto w-fit max-w-[85%] space-y-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs" aria-label="Étapes de la demande">
      {plan.steps.map((step, index) => {
        const { mark, label } = PLAN_STEP_MARKS[step.state];
        return (
          <li key={index} className="flex items-baseline gap-2" title={label}>
            <span aria-hidden="true" className={cn('w-3 shrink-0 text-center font-semibold', TONES[step.state])}>
              {mark}
            </span>
            <span className={step.state === 'attente' || step.state === 'saute' ? 'text-white/55' : 'text-white/85'}>{step.text}</span>
            <span className="sr-only">, {label}</span>
          </li>
        );
      })}
    </ol>
  );
}
