import { el } from '../ui/element.ts';
import { setText } from '../ui/update.ts';
import { shown, type Deck } from './deck.ts';
import { timeText, totalLength } from './time.ts';

/**
 * The status bar of two panes: how long the whole tape plays, and how long the song shown is. Each shows dashes until
 * the player has said. Plain text, which a screen reader reads when it comes to it and is not told of every change.
 */
export function createPanes() {
  const total = el('span', { class: 'music__pane' });
  const track = el('span', { class: 'music__pane' });
  const element = el('div', { class: 'music__panes' }, total, track);
  const paint = (deck: Deck) => {
    setText(total, `Total Play: ${timeText(totalLength(deck))} m:s`);
    const length = deck.foreign ? undefined : deck.lengths.get(shown(deck));
    setText(track, `Track: ${timeText(length)} m:s`);
  };
  return { element, paint };
}
