interface Props { steps: string[]; current: number }

/** Thanh bước cho quy trình nhiều bước. `current` đếm từ 0. */
export function Stepper({ steps, current }: Props) {
  return (
    <ol aria-label="Các bước" className="flex flex-wrap gap-2">
      {steps.map((s, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo';
        const style =
          state === 'current'
            ? 'bg-primary text-on-primary'
            : state === 'done'
              ? 'bg-success-soft text-on-success-soft'
              : 'bg-bg-subtle text-text-secondary';
        return (
          <li key={s} aria-current={state === 'current' ? 'step' : undefined} className={`rounded-full px-3 py-1 text-sm font-medium ${style}`}>
            {i + 1}. {s}
          </li>
        );
      })}
    </ol>
  );
}
