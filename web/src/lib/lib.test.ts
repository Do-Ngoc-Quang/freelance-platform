import { describe, expect, it } from 'vitest';
import { formatMoney } from './format';
import { allStatuses, statusInfo } from './status';
import { scan } from '../../scripts/check-raw-values.mjs';
import { contrast } from '../../scripts/contrast.mjs';

describe('formatMoney', () => {
  it('định dạng VND', () => expect(formatMoney(1500000)).toMatch(/^1\.500\.000\s?₫$/));
  it('từ chối số lẻ và tiền tệ lạ', () => {
    expect(() => formatMoney(1.5)).toThrow();
    expect(() => formatMoney(100, 'USD')).toThrow();
  });
});

describe('status', () => {
  it('mọi trạng thái đều có nhãn tiếng Việt không rỗng', () => {
    for (const kind of Object.values(allStatuses)) for (const s of Object.values(kind)) expect(s.label.length).toBeGreaterThan(0);
  });
  it('báo lỗi với trạng thái không biết', () => expect(() => statusInfo('job', 'lol')).toThrow());
});

describe('lint giá trị thô', () => {
  it('bắt hex, rgb, kích thước tuỳ ý', () => {
    expect(scan('const c = "#fff"').length).toBe(1);
    expect(scan('className="mt-[7px]"').length).toBe(1);
    expect(scan('color: rgb(1,2,3)').length).toBe(1);
  });
  it('cho qua mã dùng token', () => expect(scan('className="bg-primary p-4 rounded-md"')).toEqual([]));
});

describe('contrast', () => {
  it('trắng/đen là 21', () => expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21, 0));
});

import { MOCK_JOBS, queryJobs } from './jobs-mock';

describe('queryJobs', () => {
  it('lọc theo tên hoặc kỹ năng, không phân biệt hoa thường', () => {
    expect(queryJobs(MOCK_JOBS, 'postgresql', 1, 10).total).toBe(2);
    expect(queryJobs(MOCK_JOBS, 'NESTJS', 1, 10).items[0].id).toBe('j1');
  });
  it('phân trang và kẹp số trang hợp lệ', () => {
    const p = queryJobs(MOCK_JOBS, undefined, 99, 5);
    expect(p.totalPages).toBe(2);
    expect(p.page).toBe(2);
    expect(p.items.length).toBe(2);
    expect(queryJobs(MOCK_JOBS, undefined, -3, 5).page).toBe(1);
  });
  it('không có kết quả thì totalPages vẫn là 1', () => {
    const p = queryJobs(MOCK_JOBS, 'không-có', 1, 5);
    expect(p.total).toBe(0);
    expect(p.totalPages).toBe(1);
  });
});
