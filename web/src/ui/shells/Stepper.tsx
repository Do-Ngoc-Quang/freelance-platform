import { Check } from '../icons';

interface Props { steps: string[]; current: number }

/** Thanh bước cho quy trình nhiều bước. `current` đếm từ 0. */
export function Stepper({ steps, current }: Props) {
  return (
    <ol aria-label="Các bước" className="flex items-center gap-2">
      {steps.map((s, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo';
        const dot =
          state === 'current'
            ? 'bg-primary text-on-primary ring-4 ring-primary-soft'
            : state === 'done'
              ? 'bg-success text-on-primary'
              : 'border border-border-control bg-bg-surface text-text-secondary';
        return (
          <li key={s} aria-current={state === 'current' ? 'step' : undefined} className="flex min-w-0 flex-1 items-center gap-2 last:flex-none">
            <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${dot}`}>
              {state === 'done' ? <Check aria-hidden="true" className="size-4" strokeWidth={3} /> : i + 1}
            </span>
            <span className={`truncate text-sm font-medium ${state === 'todo' ? 'text-text-secondary' : 'text-text-primary'}`}>
              <span className="sr-only">Bước {i + 1}{state === 'done' ? ' (đã xong)' : ''}: </span>{s}
            </span>
            {i < steps.length - 1 ? <span aria-hidden="true" className={`h-0.5 min-w-4 flex-1 rounded-full ${state === 'done' ? 'bg-success' : 'bg-border-default'}`} /> : null}
          </li>
        );
      })}
    </ol>
  );
}
