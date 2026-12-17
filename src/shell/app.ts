import type { Icon } from '../icons/pixel.ts';
import type { Size } from './geometry.ts';

export interface WindowContext {
  /** Opens another window by its id. */
  readonly open: (id: string) => void;
  /** Closes this window. */
  readonly close: () => void;
  /** Aborted when the window closes. Give it to listeners, timers and requests. */
  readonly signal: AbortSignal;
}

export interface WindowModule {
  /** Fills the window. It runs each time the window is opened, with an empty `body`. */
  mount(body: HTMLElement, context: WindowContext): void | Promise<void>;
}

interface Description {
  /** Lower-case letters, digits and dashes. Its first eight letters or digits name the program in the terminal. */
  readonly id: string;
  readonly title: string;
  readonly icon: Icon;
  /** The size it opens at, in pixels, made smaller where the screen is. */
  readonly size: Size;
  readonly openAtStart?: boolean;
  /** Given the size of the desktop, whether it opens maximised there, as on a screen it has a layout for. */
  readonly opensFilled?: (area: Size) => boolean;
}

/** One window. With `load` in place of `mount`, its code is fetched when it is first opened. */
export type WindowDefinition = Description &
  (WindowModule | { readonly load: () => Promise<WindowModule> });

/** Checks a window and gives it back. The desktop makes its shortcut, menu item, title bar and taskbar button. */
export function defineWindow(definition: WindowDefinition): WindowDefinition {
  const { id, title, size } = definition;
  if (!/^[a-z][a-z0-9-]*$/.test(id))
    throw new Error(`The window id "${id}" may only have lower-case letters, digits and dashes.`);
  if (!title.trim()) throw new Error(`The window "${id}" needs a title.`);
  if (!(size.width > 0 && size.height > 0)) throw new Error(`The window "${id}" needs a size.`);
  return definition;
}

export const loadWindow = async (definition: WindowDefinition): Promise<WindowModule> =>
  'load' in definition ? definition.load() : definition;

export function windowsById(windows: readonly WindowDefinition[]): Map<string, WindowDefinition> {
  const byId = new Map<string, WindowDefinition>();
  for (const window of windows) {
    if (byId.has(window.id)) throw new Error(`Two windows have the id "${window.id}".`);
    byId.set(window.id, window);
  }
  return byId;
}
