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


