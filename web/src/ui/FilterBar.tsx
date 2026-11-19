'use client';
import { Field, SelectField } from './Field';
import { Search } from './icons';

/** Thanh lọc dùng chung cho các danh sách: ô tìm kiếm (không phân biệt dấu) và chọn trạng thái. */
export function FilterBar({ idPrefix, q, onQ, status, onStatus, options, label = 'Tìm kiếm' }: {
  idPrefix: string; q: string; onQ: (v: string) => void; status: string; onStatus: (v: string) => void;
  options: Record<string, string>; label?: string;
}) {
  return (
    <div role="search" aria-label={`Lọc ${label.toLowerCase()}`} className="mb-4 grid max-w-3xl gap-3 sm:grid-cols-[2fr_1fr]">
      <Field label={label} name={`${idPrefix}-q`} icon={<Search />} value={q} onChange={(e) => onQ(e.target.value)} />
      <SelectField id={`${idPrefix}-status`} label="Trạng thái" value={status} onChange={(e) => onStatus(e.target.value)}>
        <option value="">Tất cả</option>
        {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </SelectField>
    </div>
  );
}
