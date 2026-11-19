import { describe, expect, it } from 'vitest';
import { toCard } from './jobs';
import { toJobPayload, toMilestonePayload, validateJob, validateMilestones, validateNewPassword } from './milestones';
import { userIdFromToken } from './session';

describe('toCard', () => {
  it('đổi dòng API sang thẻ, ngân sách rỗng giữ null, số ngày không âm', () => {
    const now = Date.parse('2026-01-10T00:00:00Z');
    expect(toCard({ id: 'a', title: 'T', budget_min: '1000', budget_max: null, created_at: '2026-01-07T00:00:00Z', skills: ['X'] }, now))
      .toEqual({ id: 'a', title: 'T', budgetMin: 1000, budgetMax: null, skills: ['X'], postedDaysAgo: 3, status: 'open' });
    expect(toCard({ id: 'a', title: 'T', budget_min: null, budget_max: null, created_at: '2027-01-01T00:00:00Z' }, now).postedDaysAgo).toBe(0);
  });
});

describe('milestone', () => {
  it('tổng phải bằng giá chào', () => {
    expect(validateMilestones([{ title: 'A', amount: '600.000' }, { title: 'B', amount: '400.000' }], 1_000_000)).toBeNull();
    expect(validateMilestones([{ title: 'A', amount: '1' }], 2)).toMatch(/phải bằng/);
    expect(validateMilestones([], 2)).toMatch(/ít nhất/);
    expect(validateMilestones([{ title: ' ', amount: '2' }], 2)).toMatch(/tên/);
    expect(validateMilestones([{ title: 'A', amount: 'abc' }], 2)).toMatch(/nguyên dương/);
    expect(toMilestonePayload([{ title: ' A ', amount: '1.000' }])).toEqual([{ title: 'A', amount: 1000 }]);
  });
});

describe('form đăng job và mật khẩu', () => {
  it('kiểm tra job', () => {
    expect(Object.keys(validateJob({ title: 'a', description: 'b', budgetMin: '', budgetMax: '' }))).toEqual(['title', 'description']);
    expect(validateJob({ title: 'Tiêu đề dài', description: 'x'.repeat(20), budgetMin: '10', budgetMax: '5' }).budgetMax).toMatch(/lớn hơn/);
    expect(toJobPayload({ title: ' T ', description: 'd', budgetMin: '1.000', budgetMax: '', skills: 'A, B,, ' }))
      .toEqual({ title: 'T', description: 'd', budgetMin: 1000, skills: ['A', 'B'] });
  });
  it('kiểm tra mật khẩu mới', () => {
    expect(validateNewPassword('', '123', '')).toEqual({ current: 'Nhập mật khẩu hiện tại', next: 'Mật khẩu mới tối thiểu 8 ký tự' });
    expect(validateNewPassword('a', '12345678', '1234567').again).toMatch(/không khớp/);
    expect(validateNewPassword('a', '12345678', '12345678')).toEqual({});
  });
  it('đọc id người dùng từ token', () => {
    expect(userIdFromToken(`h.${btoa(JSON.stringify({ sub: 'u1' }))}.s`)).toBe('u1');
    expect(userIdFromToken('rac')).toBeNull();
  });
});
