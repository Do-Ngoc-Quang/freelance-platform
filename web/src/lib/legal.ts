export type Inline = { text: string; bold: boolean };
export type Block =
  | { type: 'h1'; text: string }
  | { type: 'item'; n: number; inline: Inline[] }
  | { type: 'p'; inline: Inline[] };

export function inline(text: string): Inline[] {
  return text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) =>
    t.startsWith('**') ? { text: t.slice(2, -2), bold: true } : { text: t, bold: false });
}

/** Phân tích tập con Markdown dùng trong docs/legal: tiêu đề `#`, mục `N.`, đoạn văn, **đậm**. */
export function parseLegal(md: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of md.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const h = /^#\s+(.*)$/.exec(line);
    const li = /^(\d+)\.\s+(.*)$/.exec(line);
    if (h) blocks.push({ type: 'h1', text: h[1] });
    else if (li) blocks.push({ type: 'item', n: Number(li[1]), inline: inline(li[2]) });
    else blocks.push({ type: 'p', inline: inline(line.replace(/^>\s*/, '')) });
  }
  return blocks;
}
