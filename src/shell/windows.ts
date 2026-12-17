import { fit, place, type Rect, type Size } from './geometry.ts';

export interface WindowState {
  readonly id: string;
  readonly rect: Rect;
  /** Where it was put, for when a screen that became smaller grows again. */
  readonly home: Rect;
  readonly minimised: boolean;
  readonly maximised: boolean;
}

export interface Windows {
  /** In the order they were opened. */
  list(): readonly WindowState[];
  /** Back to front. Minimised windows are at the back. */
  order(): readonly string[];
  /** The front window that is not minimised, unless the desktop itself was pressed last. */
  active(): string | undefined;
  open(id: string, size: Size): void;
  focus(id: string): void;
  /** Makes no window active, as when the desktop is pressed. */
  release(): void;
  minimise(id: string): void;
  toggleMaximised(id: string): void;
  close(id: string): void;
  closeAll(): void;
  setRect(id: string, rect: Rect): void;
  setArea(area: Size): void;
  subscribe(listener: () => void): void;
}

/**
 * A screen shorter than this, such as a phone on its side, leaves too little of a window it cuts short to use: such a
 * window opens filling the screen instead.
 */
const SHORT_AREA = 400;

/** Which windows are open, where, and in what order. Knows nothing about the page. */
export function createWindows(area: Size): Windows {
  const states = new Map<string, WindowState>();
  const listeners: (() => void)[] = [];
  let stack: string[] = [];
  let opened = 0;
  let released = false;

  const emit = () => listeners.forEach((listener) => listener());
  const update = (id: string, change: Partial<WindowState>) => {
    const state = states.get(id);
    if (state) states.set(id, { ...state, ...change });
  };
  const without = (id: string) => stack.filter((other) => other !== id);

  const focus = (id: string) => {
    if (!states.has(id)) return;
    update(id, { minimised: false });
    released = false;
    stack = [...without(id), id];
    emit();
  };

  return {
    list: () => [...states.values()],
    order: () => stack,
    active: () => (released ? undefined : stack.findLast((id) => !states.get(id)?.minimised)),
    focus,
    release() {
      released = true;
      emit();
    },
    open(id, size) {
      if (!states.has(id)) {
        if (!states.size) opened = 0;
        const rect = place(size, area, opened++);
        const maximised = size.height > area.height && area.height < SHORT_AREA;
        states.set(id, { id, rect, home: rect, minimised: false, maximised });
      }
      focus(id);
    },
    minimise(id) {
      if (!states.has(id)) return;
      update(id, { minimised: true });
      released = false;
      stack = [id, ...without(id)];
      emit();
    },
    toggleMaximised(id) {
      update(id, { maximised: !states.get(id)?.maximised });
      focus(id);
    },
    close(id) {
      if (!states.delete(id)) return;
      released = false;
      stack = without(id);
      emit();
    },
    closeAll() {
      states.clear();
      stack = [];
      emit();
    },
    setRect(id, rect) {
      update(id, { rect, home: rect });
      emit();
    },
    setArea(next) {
      area = next;
      for (const { id, home } of states.values()) update(id, { rect: fit(home, area) });
      emit();
    },
    subscribe: (listener) => void listeners.push(listener),
  };
}
