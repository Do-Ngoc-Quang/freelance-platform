type Kind = 'success' | 'danger' | 'info';

const styles: Record<Kind, string> = {
  success: 'bg-success-soft text-on-success-soft',
  danger: 'bg-danger-soft text-on-danger-soft',
  info: 'bg-info-soft text-on-info-soft',
};

interface Props { kind?: Kind; message: string }

/** Thông báo ngắn. Lỗi dùng role="alert", còn lại role="status". */
export function Toast({ kind = 'info', message }: Props) {
  return (
    <div
      role={kind === 'danger' ? 'alert' : 'status'}
      className={`rounded-md border border-border-default px-4 py-3 text-sm font-medium shadow-md ${styles[kind]}`}
    >
      {message}
    </div>
  );
}

/** Vùng cố định góc dưới để xếp các Toast. */
export function ToastRegion({ children }: { children: React.ReactNode }) {
  return <div className="fixed bottom-20 right-4 z-50 flex w-72 flex-col gap-2 lg:bottom-4">{children}</div>;
}
