/** The second tap begins this soon after the first ends, this close to it. */
const DOUBLE_TAP_MS = 400;
const DOUBLE_TAP_REACH = 24;
/** A press held longer than this is not a tap. */
const TAP_MS = 500;

interface Point {
  readonly x: number;
  readonly y: number;
}

const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) <= DOUBLE_TAP_REACH;

/**
 * After the second tap the page has changed, but the browser still makes mouse presses, a click and perhaps a
 * double-click of that tap, which would land on whatever is under the finger now. They are dropped before anything
 * on the page hears them. A press anywhere else, or a key, still counts.
 */
function dropWhatTheTapMakes(tap: Point) {
  const until = new AbortController();
  const drop = (event: MouseEvent) => {
    if (!near(tap, { x: event.clientX, y: event.clientY })) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of ['mousedown', 'mouseup', 'click', 'dblclick'] as const)
    window.addEventListener(type, drop, { capture: true, signal: until.signal });
  setTimeout(() => until.abort(), DOUBLE_TAP_MS);
}

/**
 * Calls `run` for two quick taps in one place on `target`, by one finger or the tip of a pen and not on a button,
 * which is what a double-click is with a mouse. Not every touch screen makes a double-click of them. A drag, a long
 * press, a second finger or the side button of a pen is not a tap.
 */
export function onDoubleTap(target: HTMLElement, run: () => void, signal: AbortSignal): void {
  let press: (Point & { id: number; at: number; moved: boolean }) | undefined;
  let tap: (Point & { at: number }) | undefined;
  const forget = () => {
    press = undefined;
    tap = undefined;
  };
  const listen = <K extends 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel'>(
    type: K,
    listener: (event: PointerEvent) => void,
  ) => target.addEventListener(type, listener, { signal });

  listen('pointerdown', (event) => {
    const onButton = (event.target as Element).closest('button');
    const tip = event.button === 0 && event.isPrimary;
    if (event.pointerType === 'mouse' || !tip || onButton) return forget();
    const at = event.timeStamp;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, at, moved: false };
  });
  listen('pointermove', (event) => {
    if (press?.id === event.pointerId && !near(press, { x: event.clientX, y: event.clientY }))
      press.moved = true;
  });
  listen('pointercancel', forget);
  listen('pointerup', (event) => {
    if (press?.id !== event.pointerId) return;
    const { moved, at, x, y } = press;
    press = undefined;
    if (moved || event.timeStamp - at > TAP_MS) return void (tap = undefined);
    if (tap && at - tap.at <= DOUBLE_TAP_MS && near(tap, { x, y })) {
      tap = undefined;
      dropWhatTheTapMakes({ x, y });
      run();
    } else tap = { x, y, at: event.timeStamp };
  });
}
