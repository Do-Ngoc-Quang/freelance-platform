import { useId, type InputHTMLAttributes } from 'react';

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string; hint?: string; error?: string;
}

/** Nhãn nằm trên ô nhập; lỗi gắn với ô qua aria-describedby. */
export function Field({ label, hint, error, id, className = '', ...rest }: FieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const descId = `${inputId}-desc`;
  const message = error ?? hint;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-text-primary">{label}</label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? descId : undefined}
        className={`h-11 rounded-md border bg-bg-surface px-3 text-base text-text-primary placeholder:text-text-placeholder ${
          error ? 'border-danger' : 'border-border-control'
        } ${className}`}
        {...rest}
      />
      {message && (
        <p id={descId} className={`text-sm ${error ? 'text-on-danger-soft' : 'text-text-secondary'}`}>
          {error ? `Lỗi: ${error}` : hint}
        </p>
      )}
    </div>
  );
}
