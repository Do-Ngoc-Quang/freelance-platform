/** Khối giữ chỗ khi đang tải. Ẩn khỏi trình đọc màn hình; vùng cha nên có aria-busy. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-xl bg-border-default ${className}`} />;
}
