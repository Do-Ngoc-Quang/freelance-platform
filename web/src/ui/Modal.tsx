'use client';
import { useEffect, useRef, type ReactNode } from 'react';

interface Props { open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }

/** Hộp thoại dùng <dialog> gốc: tự khoá focus, đóng bằng Esc. */
export function Modal({ open, title, onClose, children, footer }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="modal-title"
      className="m-auto w-full max-w-md rounded-2xl border border-border-default bg-bg-surface p-0 text-text-primary shadow-lg backdrop:bg-bg-inverse/50 backdrop:backdrop-blur-sm"
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 id="modal-title" className="text-lg font-bold">{title}</h2>
        <div className="text-sm text-text-secondary">{children}</div>
        {footer ? <div className="flex justify-end gap-2">{footer}</div> : null}
      </div>
    </dialog>
  );
}
