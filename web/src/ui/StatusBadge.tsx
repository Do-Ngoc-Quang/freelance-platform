import { statusInfo, type StatusKind, type Tone } from '@/lib/status';
import { Check, CircleAlert, CircleDashed, Info, XCircle, type LucideIcon } from './icons';

const tones: Record<Tone, string> = {
  neutral: 'bg-bg-subtle text-text-secondary ring-border-default',
  info: 'bg-info-soft text-on-info-soft ring-info-soft',
  success: 'bg-success-soft text-on-success-soft ring-success-soft',
  warning: 'bg-warning-soft text-on-warning-soft ring-warning-soft',
  danger: 'bg-danger-soft text-on-danger-soft ring-danger-soft',
};
const marks: Record<Tone, LucideIcon> = { neutral: CircleDashed, info: Info, success: Check, warning: CircleAlert, danger: XCircle };

/** Luôn kèm biểu tượng + chữ: không chỉ dựa vào màu để truyền nghĩa. */
export function StatusBadge({ kind, value }: { kind: StatusKind; value: string }) {
  const { label, tone } = statusInfo(kind, value);
  const Icon = marks[tone];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}>
      <Icon aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
      {label}
    </span>
  );
}
