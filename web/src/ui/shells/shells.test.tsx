import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AdminShell, AppShell, FlowShell, PublicShell, Stepper } from './index';

const nav = [{ href: '/a', label: 'Tổng quan' }, { href: '/b', label: 'Job' }];

describe('shells', () => {
  it('PublicShell có skip link, main, đăng nhập/đăng ký', () => {
    const h = renderToStaticMarkup(<PublicShell>nội dung</PublicShell>);
    expect(h).toContain('href="#main"');
    expect(h).toContain('id="main"');
    expect(h).toContain('Đăng nhập');
    expect(h).toContain('Đăng ký');
  });
  it('AppShell đánh dấu mục hiện tại và giới hạn 5 mục ở thanh dưới', () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ href: `/p${i}`, label: `Mục ${i}` }));
    const h = renderToStaticMarkup(<AppShell nav={many} current="/p0" userLabel="Quang">x</AppShell>);
    expect(h).toContain('aria-current="page"');
    expect(h.match(/Điều hướng chính \(điện thoại\)[\s\S]*?<\/nav>/)![0].match(/<li/g)!.length).toBe(5);
  });
  it('AdminShell hiện dải cảnh báo', () => {
    const h = renderToStaticMarkup(<AdminShell nav={nav} userLabel="Admin" alert="Hệ thống đang bảo trì">x</AdminShell>);
    expect(h).toContain('role="status"');
    expect(h).toContain('Hệ thống đang bảo trì');
  });
  it('FlowShell có thanh bước và nút đáy', () => {
    const h = renderToStaticMarkup(
      <FlowShell title="Đăng job" steps={['Thông tin', 'Ngân sách']} currentStep={1} actions={<button>Tiếp tục</button>}>x</FlowShell>,
    );
    expect(h).toContain('aria-current="step"');
    expect(h).toContain('Tiếp tục');
  });
  it('Stepper phân biệt đã xong / hiện tại / chưa tới', () => {
    const h = renderToStaticMarkup(<Stepper steps={['a', 'b', 'c']} current={1} />);
    expect(h.match(/aria-current="step"/g)!.length).toBe(1);
  });
});
