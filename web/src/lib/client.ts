import type { Endpoint } from '@/generated/endpoints';
import { api } from './api';

/**
 * Gọi endpoint theo tên `METHOD /đường/dẫn/{tham_số}` lấy từ OpenAPI: sai tên endpoint là lỗi biên dịch,
 * và test backend fail nếu docs/openapi.json lệch code.
 */
export function call<T = unknown>(endpoint: Endpoint, opts: { params?: Record<string, string>; query?: Record<string, string | number | undefined>; body?: unknown } = {}) {
  const [method, template] = endpoint.split(' ');
  let path = template.replace(/\{(\w+)\}/g, (_, k) => {
    const v = opts.params?.[k];
    if (!v) throw new Error(`Thiếu tham số đường dẫn: ${k}`);
    return encodeURIComponent(v);
  });
  const q = Object.entries(opts.query ?? {}).filter(([, v]) => v !== undefined && v !== '');
  if (q.length) path += `?${new URLSearchParams(q.map(([k, v]) => [k, String(v)])).toString()}`;
  return api<T>(path, { method, ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}) });
}
