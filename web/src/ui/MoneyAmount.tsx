import { formatMoney } from '@/lib/format';

export function MoneyAmount({ amount, currency = 'VND', className = '' }: { amount: number; currency?: string; className?: string }) {
  return <span className={`tabular-nums ${className}`}>{formatMoney(amount, currency)}</span>;
}
