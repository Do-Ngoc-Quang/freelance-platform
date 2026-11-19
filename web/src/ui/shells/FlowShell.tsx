import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '../Logo';
import { X } from '../icons';
import { SkipLink } from './SkipLink';
import { Stepper } from './Stepper';

interface Props {
  children: ReactNode;
  title: string;
  steps: string[];
  currentStep: number;
  /** Nút Quay lại / Tiếp tục, cố định ở đáy. */
  actions: ReactNode;
  exitHref?: string;
}

/** Khung quy trình: một cột hẹp, thanh bước, nút hành động cố định đáy. */
export function FlowShell({ children, title, steps, currentStep, actions, exitHref = '/' }: Props) {
  return (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <header className="border-b border-border-default bg-bg-surface">
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-between gap-3 px-4">
          <Logo />
          <Link href={exitHref} className="flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-medium text-text-secondary hover:bg-bg-subtle">
            <X aria-hidden="true" className="size-4" />Thoát
          </Link>
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 pb-28 pt-8">
        <h1 className="text-2xl font-semibold text-text-primary">{title}</h1>
        <Stepper steps={steps} current={currentStep} />
        <div className="rounded-xl border border-border-default bg-bg-surface p-5 shadow-sm sm:p-6">{children}</div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border-default bg-bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">{actions}</div>
      </div>
    </div>
  );
}
