import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyState, Modal, Pagination, Skeleton, Table, Tabs, Toast } from './index';

describe('components', () => {
  it('Toast lỗi dùng role=alert, còn lại role=status', () => {
    expect(renderToStaticMarkup(<Toast kind="danger" message="x" />)).toContain('role="alert"');
    expect(renderToStaticMarkup(<Toast message="x" />)).toContain('role="status"');
  });
  it('Pagination ẩn khi chỉ có 1 trang và vô hiệu hoá Trước ở trang đầu', () => {
    expect(renderToStaticMarkup(<Pagination page={1} totalPages={1} hrefFor={(p) => `?p=${p}`} />)).toBe('');
    const h = renderToStaticMarkup(<Pagination page={1} totalPages={3} hrefFor={(p) => `?p=${p}`} />);
    expect(h).toContain('aria-disabled="true"');
    expect(h).toContain('href="?p=2"');
  });
  it('Table có caption, scope=col và hiện trạng thái rỗng', () => {
    const cols = [{ key: 'a', header: 'Tên', cell: (r: { a: string }) => r.a }];
    const h = renderToStaticMarkup(<Table caption="Danh sách" columns={cols} rows={[{ a: 'x' }]} rowKey={(r) => r.a} />);
    expect(h).toContain('<caption');
    expect(h).toContain('scope="col"');
    expect(renderToStaticMarkup(<Table caption="c" columns={cols} rows={[]} rowKey={(r) => r.a} empty={<p>Trống</p>} />)).toBe('<p>Trống</p>');
  });
  it('Tabs chỉ hiện panel đang chọn', () => {
    const h = renderToStaticMarkup(<Tabs tabs={[{ id: 'a', label: 'A', content: 'noiA' }, { id: 'b', label: 'B', content: 'noiB' }]} />);
    expect(h).toContain('aria-selected="true"');
    expect(h.match(/hidden=""/g)!.length).toBe(1);
  });
  it('Modal có tiêu đề và nhãn', () => {
    const h = renderToStaticMarkup(<Modal open={false} title="Xác nhận" onClose={() => {}}>nd</Modal>);
    expect(h).toContain('aria-labelledby="modal-title"');
    expect(h).toContain('Xác nhận');
  });
  it('EmptyState và Skeleton', () => {
    expect(renderToStaticMarkup(<EmptyState title="Chưa có job" />)).toContain('Chưa có job');
    expect(renderToStaticMarkup(<Skeleton />)).toContain('aria-hidden="true"');
  });
});
