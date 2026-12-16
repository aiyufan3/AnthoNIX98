import { el } from '../ui/element.ts';

export type Block =
  | { readonly kind: 'text' | 'heading'; readonly text: string }
  | { readonly kind: 'list'; readonly items: readonly string[] };

const plain = (text: string) => text.replace(/\*\*(.+?)\*\*|__(.+?)__|`(.+?)`/g, '$1$2$3').trim();

/** The little Markdown a model tends to write, as blocks. Anything else stays text. */
export function readBlocks(source: string): Block[] {
  const blocks: (Block | { kind: 'list'; items: string[] })[] = [];
  let open = false;
  for (const line of source.split('\n')) {
    const text = line.trim();
    const item = /^(?:[-*•]|\d+[.)])\s+(.+)$/.exec(text)?.[1];
    const heading = /^#{1,6}\s+(.+)$|^\*\*([^*]+)\*\*:?$/.exec(text);
    const last = blocks.at(-1);
    if (!text) open = false;
    else if (item) {
      if (last?.kind === 'list') (last.items as string[]).push(plain(item));
      else blocks.push({ kind: 'list', items: [plain(item)] });
      open = false;
    } else if (heading) {
      blocks.push({ kind: 'heading', text: plain(heading[1] ?? heading[2] ?? '') });
      open = false;
    } else if (open && last?.kind === 'text') {
      blocks[blocks.length - 1] = { kind: 'text', text: `${last.text} ${plain(text)}` };
    } else {
      blocks.push({ kind: 'text', text: plain(text) });
      open = true;
    }
  }
  return blocks;
}

export const renderBlocks = (source: string): HTMLElement[] =>
  readBlocks(source).map((block) => {
    if (block.kind === 'list')
      return el('ul', {}, ...block.items.map((item) => el('li', {}, item)));
    return el(block.kind === 'heading' ? 'h3' : 'p', {}, block.text);
  });
