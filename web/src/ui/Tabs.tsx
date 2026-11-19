'use client';
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface Tab { id: string; label: string; content: ReactNode }

export function Tabs({ tabs, initial }: { tabs: Tab[]; initial?: string }) {
  const base = useId();
  const [active, setActive] = useState(initial ?? tabs[0]?.id);
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const n = tabs[(i + step + tabs.length) % tabs.length];
    setActive(n.id);
    document.getElementById(`${base}-tab-${n.id}`)?.focus();
  };
  return (
    <div>
      <div role="tablist" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-lg bg-bg-subtle p-1">
        {tabs.map((t, i) => {
          const sel = t.id === active;
          return (
            <button
              key={t.id}
              id={`${base}-tab-${t.id}`}
              role="tab"
              type="button"
              aria-selected={sel}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={sel ? 0 : -1}
              onClick={() => setActive(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={`min-h-10 whitespace-nowrap rounded-md px-4 text-sm font-medium transition-colors duration-fast ${
                sel ? 'bg-bg-surface text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`${base}-panel-${t.id}`} role="tabpanel" aria-labelledby={`${base}-tab-${t.id}`} hidden={t.id !== active} className="pt-5">
          {t.content}
        </div>
      ))}
    </div>
  );
}
