import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative, sep } from 'path';

const SRC = join(__dirname, '..', 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

/**
 * Ranh giới module (docs/design/02): module chỉ được import module khác qua cổng công khai `index.ts`
 * (`../<module>`), không được với tay vào tệp nội bộ (`../<module>/<tệp>`).
 */
describe('ranh giới module', () => {
  const violations: string[] = [];
  for (const f of files(SRC)) {
    const parts = relative(SRC, f).split(sep);
    if (parts.length < 2) continue; // tệp ở gốc src (app.module, main, openapi) được phép import mọi module
    const self = parts[0];
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/from\s+'(\.\.\/[^']+)'/g)) {
      const segs = m[1].split('/').filter((s) => s !== '..');
      if (m[1].startsWith('../') && segs.length > 0 && segs[0] !== self && segs.length > 1)
        violations.push(`${relative(SRC, f)} import nội bộ module khác: ${m[1]}`);
    }
  }
  it('không có import xuyên vào tệp nội bộ của module khác', () => expect(violations).toEqual([]));
  it('mỗi module có cổng công khai index.ts', () => {
    const mods = readdirSync(SRC).filter((n) => statSync(join(SRC, n)).isDirectory());
    for (const m of mods) expect(statSync(join(SRC, m, 'index.ts')).isFile()).toBe(true);
  });
});
