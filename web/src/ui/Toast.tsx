import { CheckCircle2, CircleAlert, Info, type LucideIcon } from './icons';

type Kind = 'success' | 'danger' | 'info';

const styles: Record<Kind, string> = {
  success: 'bg-success-soft text-on-success-soft border-success-soft',
  danger: 'bg-danger-soft text-on-danger-soft border-danger-soft',
  info: 'bg-info-soft text-on-info-soft border-info-soft',
};
const icons: Record<Kind, LucideIcon> = { success: CheckCircle2, danger: CircleAlert, info: Info };

interface Props { kind?: Kind; message: string }

/** Thông báo ngắn. Lỗi dùng role="alert", còn lại role="status". */
export function Toast({ kind = 'info', message }: Props) {
  const Icon = icons[kind];
  return (
    <div
      role={kind === 'danger' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm font-medium ${styles[kind]}`}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

/** Vùng cố định góc dưới để xếp các Toast. */
export function ToastRegion({ children }: { children: React.ReactNode }) {
  return <div className="fixed bottom-20 right-4 z-50 flex w-72 flex-col gap-2 shadow-md lg:bottom-4">{children}</div>;
}
