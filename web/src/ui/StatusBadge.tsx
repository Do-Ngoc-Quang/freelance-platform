import { statusInfo, type StatusKind, type Tone } from '@/lib/status';

const tones: Record<Tone, string> = {
  neutral: 'bg-bg-subtle text-text-secondary',
  info: 'bg-info-soft text-on-info-soft',
  success: 'bg-success-soft text-on-success-soft',
  warning: 'bg-warning-soft text-on-warning-soft',
  danger: 'bg-danger-soft text-on-danger-soft',
};
const marks: Record<Tone, string> = { neutral: '○', info: 'ℹ', success: '✓', warning: '!', danger: '✕' };

/** Luôn kèm ký hiệu + chữ: không chỉ dựa vào màu để truyền nghĩa. */
export function StatusBadge({ kind, value }: { kind: StatusKind; value: string }) {
  const { label, tone } = statusInfo(kind, value);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${tones[tone]}`}>
      <span aria-hidden="true">{marks[tone]}</span>
      {label}
    </span>
  );
}
