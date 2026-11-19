/** Thanh tiến độ có nhãn cho trình đọc màn hình. */
export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-2 w-full overflow-hidden rounded-full bg-bg-subtle">
      <div className="h-full rounded-full bg-linear-to-r from-primary to-accent transition-all duration-base" style={{ width: `${pct}%` }} />
    </div>
  );
}
