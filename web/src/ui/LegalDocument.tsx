import { parseLegal } from '@/lib/legal';

/** Hiển thị văn bản pháp lý kèm banner cảnh báo bản nháp chưa được luật sư xác nhận. */
export function LegalDocument({ source }: { source: string }) {
  const blocks = parseLegal(source);
  const render = (inl: { text: string; bold: boolean }[]) =>
    inl.map((s, i) => (s.bold ? <strong key={i}>{s.text}</strong> : <span key={i}>{s.text}</span>));
  return (
    <article className="mx-auto max-w-3xl">
      <div role="note" className="mb-6 rounded-md border border-border-default bg-warning-soft px-4 py-3 text-sm font-medium text-on-warning-soft">
        Bản nháp, chưa được luật sư xác nhận. Chưa có giá trị pháp lý và chưa mở cho người dùng thật.
      </div>
      {blocks.map((b, i) => {
        if (b.type === 'h1') return <h1 key={i} className="mb-4 text-2xl font-semibold text-text-primary">{b.text}</h1>;
        if (b.type === 'item') return <p key={i} className="mb-3 text-text-primary"><span className="font-medium">{b.n}. </span>{render(b.inline)}</p>;
        return <p key={i} className="mb-3 text-text-secondary">{render(b.inline)}</p>;
      })}
    </article>
  );
}
