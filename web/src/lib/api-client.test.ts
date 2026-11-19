import { afterEach, describe, expect, it, vi } from 'vitest';
import { problemMessage } from './api';
import { call } from './client';
import { canDispute, nextAction } from './contract-actions';
import { toProposalPayload, validateLogin, validateProposal } from './proposal';
import { roleFromToken } from './session';
import { ENDPOINTS } from '@/generated/endpoints';
import { pendingTasks } from '@/ui/DashboardView';

const jwt = (p: object) => `h.${btoa(JSON.stringify(p)).replace(/=/g, '')}.s`;

afterEach(() => vi.unstubAllGlobals());

describe('lỗi RFC 9457', () => {
  it('ghép detail và errors; hỗ trợ dạng cũ', () => {
    expect(problemMessage({ detail: 'Sai', errors: ['a', 'b'] })).toBe('Sai; a; b');
    expect(problemMessage({ message: ['x', 'y'] })).toBe('x; y');
    expect(problemMessage({ title: 'Không có quyền' })).toBe('Không có quyền');
    expect(problemMessage({})).toBe('Có lỗi xảy ra');
  });
});

describe('client sinh từ OpenAPI', () => {
  it('danh sách endpoint có các đường chính', () => {
    expect(ENDPOINTS).toContain('POST /auth/login');
    expect(ENDPOINTS).toContain('POST /milestones/{id}/fund');
  });
  it('thay tham số đường dẫn, mã hoá và thêm query', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', f);
    await call('GET /contracts/{id}', { params: { id: 'a/b' }, query: { x: 1, y: undefined } });
    expect((f.mock.calls[0] as unknown[])[0]).toMatch(/\/contracts\/a%2Fb\?x=1$/);
    await call('POST /auth/login', { body: { a: 1 } });
    expect((f.mock.calls[1] as unknown as [string, RequestInit])[1]).toMatchObject({ method: 'POST', body: '{"a":1}' });
  });
  it('thiếu tham số đường dẫn thì báo lỗi', () => {
    expect(() => call('GET /contracts/{id}')).toThrow(/Thiếu tham số/);
  });
});

describe('vai trò từ token', () => {
  it('đọc role hợp lệ, bỏ qua rác', () => {
    expect(roleFromToken(jwt({ role: 'client' }))).toBe('client');
    expect(roleFromToken(jwt({ role: 'hacker' }))).toBeNull();
    expect(roleFromToken('rac')).toBeNull();
    expect(roleFromToken(null)).toBeNull();
  });
});

describe('hành động milestone theo vai trò', () => {
  it('khớp máy trạng thái', () => {
    expect(nextAction('client', 'pending')?.action).toBe('fund');
    expect(nextAction('freelancer', 'funded')?.action).toBe('submit');
    expect(nextAction('client', 'submitted')?.action).toBe('approve');
    expect(nextAction('freelancer', 'pending')).toBeNull();
    expect(nextAction('client', 'released')).toBeNull();
    expect(nextAction(null, 'pending')).toBeNull();
    expect(canDispute('funded')).toBe(true);
    expect(canDispute('pending')).toBe(false);
  });
  it('gom việc cần xử lý', () => {
    const c = [{ id: 'c1', status: 'active', milestones: [{ id: 'm1', title: 'A', amount: '100', status: 'pending' }, { id: 'm2', title: 'B', amount: 5, status: 'released' }] }] as never;
    expect(pendingTasks('client', c)).toHaveLength(1);
    expect(pendingTasks('freelancer', c)).toHaveLength(0);
  });
  it('hợp đồng đã hủy không còn việc cần xử lý', () => {
    const c = [{ id: 'c1', status: 'cancelled', milestones: [{ id: 'm1', title: 'A', amount: '100', status: 'pending' }] }] as never;
    expect(pendingTasks('client', c)).toHaveLength(0);
  });
});

describe('form báo giá và đăng nhập', () => {
  it('kiểm tra và chuẩn hoá', () => {
    expect(Object.keys(validateProposal({ coverLetter: 'ngắn', bidAmount: '' }))).toEqual(['coverLetter', 'bidAmount']);
    expect(validateProposal({ coverLetter: 'x'.repeat(20), bidAmount: '1.500.000' })).toEqual({});
    expect(toProposalPayload({ coverLetter: ' hi ', bidAmount: '1.500.000' })).toEqual({ coverLetter: 'hi', bidAmount: 1500000 });
    expect(validateLogin('x', '')).toEqual({ email: 'Email không hợp lệ', password: 'Nhập mật khẩu' });
    expect(validateLogin('a@b.vn', 'p')).toEqual({});
  });
});
