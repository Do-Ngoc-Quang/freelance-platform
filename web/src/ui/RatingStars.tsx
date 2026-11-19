import { ratingText } from '@/lib/profile';
import { Star } from './icons';

/** Số sao trực quan; trình đọc màn hình nhận chữ "4,5 trên 5". */
export function RatingStars({ value, count }: { value: number | string | null; count?: number }) {
  const v = value == null ? 0 : Number(value);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className="flex">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} className={`size-4 ${i <= Math.round(v) ? 'fill-rating text-rating' : 'text-border-control'}`} strokeWidth={1.5} />
        ))}
      </span>
      <span className="text-sm font-medium text-text-primary">
        {count === 0 ? 'Chưa có đánh giá' : <>{ratingText(v)}{count != null ? <span className="font-normal text-text-secondary"> ({count})</span> : null}</>}
      </span>
    </span>
  );
}
