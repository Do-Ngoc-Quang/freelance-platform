import { describe, expect, it } from 'vitest';
import { validateFile } from './api';
import { canCancelContract, canRequestChanges, MAX_REVISIONS, nextAction } from './contract-actions';
import { filterBy, fold } from './filters';

describe('lọc danh sách', () => {
  it('fold bỏ dấu tiếng Việt, kể cả đ', () => expect(fold('Thiết kế Đồ họa')).toBe('thiet ke do hoa'));
  const rows = [{ s: 'open', t: 'Xây API NestJS' }, { s: 'closed', t: 'Thiết kế logo' }, { s: 'open', t: 'Thiet ke web' }];
  const get = { status: (x: { s: string }) => x.s, text: (x: { t: string }) => x.t };
  it('lọc theo trạng thái và từ khóa không phân biệt dấu', () => {
    expect(filterBy(rows, {}, get)).toHaveLength(3);
    expect(filterBy(rows, { status: 'open' }, get)).toHaveLength(2);
    expect(filterBy(rows, { q: 'thiet ke' }, get).map((r) => r.t)).toEqual(['Thiết kế logo', 'Thiet ke web']);
    expect(filterBy(rows, { q: '  THIẾT KẾ ', status: 'open' }, get).map((r) => r.t)).toEqual(['Thiet ke web']);
    expect(filterBy(rows, { q: 'không có' }, get)).toEqual([]);
  });
});

describe('hành động giai đoạn và hợp đồng', () => {
  it('chỉ client yêu cầu chỉnh sửa khi đã nộp và còn lượt', () => {
    expect(canRequestChanges('client', 'submitted', 0)).toBe(true);
    expect(canRequestChanges('client', 'submitted', MAX_REVISIONS)).toBe(false);
    expect(canRequestChanges('client', 'funded', 0)).toBe(false);
    expect(canRequestChanges('freelancer', 'submitted', 0)).toBe(false);
    expect(canRequestChanges(null, 'submitted', 0)).toBe(false);
  });
  it('chỉ hủy hợp đồng đang chạy và không có giai đoạn chờ duyệt/tranh chấp', () => {
    expect(canCancelContract('active', [{ status: 'funded' }, { status: 'pending' }])).toBe(true);
    expect(canCancelContract('active', [{ status: 'submitted' }])).toBe(false);
    expect(canCancelContract('active', [{ status: 'disputed' }])).toBe(false);
    expect(canCancelContract('cancelled', [])).toBe(false);
    expect(canCancelContract('completed', [])).toBe(false);
  });
  it('nhãn nộp bài cho freelancer', () => expect(nextAction('freelancer', 'funded')?.label).toBe('Nộp bài'));
});

describe('kiểm tra tệp tải lên', () => {
  it('nhận PNG/JPEG/PDF trong giới hạn, từ chối loại khác, rỗng, quá lớn', () => {
    expect(validateFile({ type: 'image/png', size: 100 })).toBeNull();
    expect(validateFile({ type: 'application/pdf', size: 5 * 1024 * 1024 })).toBeNull();
    expect(validateFile({ type: 'text/html', size: 100 })).toMatch(/PNG/);
    expect(validateFile({ type: 'image/png', size: 0 })).toBe('Tệp rỗng');
    expect(validateFile({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
  });
});
