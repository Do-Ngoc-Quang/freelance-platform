import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> { label: ReactNode; error?: string }

/** Ô tick có vùng chạm ≥44px; lỗi gắn với ô qua aria-describedby. */
export function Checkbox({ label, error, id, ...rest }: Props) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="flex min-h-11 items-start gap-3 py-2 text-sm text-text-primary">
        <input
          id={inputId}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-err` : undefined}
          className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
          {...rest}
        />
        <span>{label}</span>
      </label>
      {error && <p id={`${inputId}-err`} className="text-sm text-on-danger-soft">Lỗi: {error}</p>}
    </div>
  );
}
