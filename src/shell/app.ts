import type { IconName } from '../icons/pixel.ts';
import type { Size } from './geometry.ts';

export interface AppContext {
  /** Opens another window by its id. */
  readonly open: (id: string) => void;
  /** Closes this window. */
  readonly close: () => void;
  /** Aborted when the window closes. Give it to listeners, timers and requests. */
  readonly signal: AbortSignal;
}

export interface AppModule {
  mount(body: HTMLElement, context: AppContext): void | Promise<void>;
}

/** One line in src/apps/index.ts. The shell makes the shortcut, menu item, window and taskbar button. */
export interface App {
  readonly id: string;
  readonly title: string;
  readonly icon: IconName;
  readonly size: Size;
  readonly openAtStart?: boolean;
  readonly load: () => Promise<AppModule>;
}
