import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

const control =
  'w-full rounded-lg border bg-bg-surface text-base text-text-primary shadow-sm transition-colors duration-fast ' +
  'placeholder:text-text-placeholder hover:border-text-placeholder focus:border-primary focus:outline-2 focus:outline-offset-0 focus:outline-primary-soft';

function Message({ id, error, hint }: { id: string; error?: string; hint?: string }) {
  if (!error && !hint) return null;
  return (
    <p id={id} className={`text-sm ${error ? 'font-medium text-on-danger-soft' : 'text-text-secondary'}`}>
      {error ? `Lỗi: ${error}` : hint}
    </p>
  );
}

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string; hint?: string; error?: string;
  /** Biểu tượng nằm trong ô, bên trái. */
  icon?: ReactNode;
}

/** Nhãn nằm trên ô nhập; lỗi gắn với ô qua aria-describedby. */
export function Field({ label, hint, error, id, icon, className = '', ...rest }: FieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const descId = `${inputId}-desc`;
  const message = error ?? hint;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-text-primary">{label}</label>
      <div className="relative">
        {icon ? <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-text-placeholder [&_svg]:size-4">{icon}</span> : null}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? descId : undefined}
          className={`${control} h-11 ${icon ? 'pl-9 pr-3' : 'px-3'} ${error ? 'border-danger' : 'border-border-control'} ${className}`}
          {...rest}
        />
      </div>
      <Message id={descId} error={error} hint={hint} />
    </div>
  );
}

export interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string; hint?: string; error?: string;
}

/** Ô nhập nhiều dòng, cùng quy ước nhãn/gợi ý/lỗi với Field. */
export function TextAreaField({ label, hint, error, id, className = '', rows = 4, ...rest }: TextAreaFieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const descId = `${inputId}-desc`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-text-primary">{label}</label>
      <textarea
        id={inputId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? descId : undefined}
        className={`${control} p-3 ${error ? 'border-danger' : 'border-border-control'} ${className}`}
        {...rest}
      />
      <Message id={descId} error={error} hint={hint} />
    </div>
  );
}

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string; hint?: string; error?: string;
}

/** Ô chọn gốc của trình duyệt (tiếp cận tốt sẵn), cùng quy ước nhãn/gợi ý/lỗi. */
export function SelectField({ label, hint, error, id, className = '', children, ...rest }: SelectFieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const descId = `${inputId}-desc`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-text-primary">{label}</label>
      <select
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? descId : undefined}
        className={`${control} h-11 px-3 ${error ? 'border-danger' : 'border-border-control'} ${className}`}
        {...rest}
      >
        {children}
      </select>
      <Message id={descId} error={error} hint={hint} />
    </div>
  );
}
