import type { SiteConfig } from '../config.ts';
import { pixelIcon } from '../icons/pixel.ts';
import { el } from '../ui/element.ts';
import { loadWindow, type WindowDefinition } from './app.ts';
import { createClock } from './clock.ts';
import { createFrame, type Frame } from './frame.ts';
import type { Size } from './geometry.ts';
import { createShortcuts } from './shortcuts.ts';
import { createStartMenu } from './start-menu.ts';
import type { MenuEntry } from '../ui/menu.ts';
import { createWallpaper } from './wallpaper.ts';
import { createWindows } from './windows.ts';

const COMPACT_WIDTH = 640;
const COMPACT_TOUCH_HEIGHT = 500;

/** Too narrow for windows side by side, or a phone on its side. */
const isCompact = ({ width, height }: Size) =>
  width < COMPACT_WIDTH ||
  (height < COMPACT_TOUCH_HEIGHT && matchMedia('(pointer: coarse)').matches);

interface OpenWindow {
  readonly frame: Frame;
  readonly closing: AbortController;
  readonly opener: Element | null;
}

/** Puts the whole desktop into `root`. Aborting `signal` takes it away again. */
export function createDesktop(
  root: HTMLElement,
  site: Pick<SiteConfig, 'name' | 'icon' | 'wallpaper'>,
  apps: readonly WindowDefinition[],
  signal: AbortSignal,
  commands: readonly MenuEntry[] = [],
) {
  const area = el('div', { class: 'area' }, createWallpaper(site.wallpaper));
  const tasks = el('div', { class: 'bar__tasks', role: 'group', 'aria-label': 'Open windows' });
  const size = (): Size => ({ width: area.clientWidth, height: area.clientHeight });

  const windows = createWindows(size());
  const frames = new Map<string, OpenWindow>();
  const byId = new Map(apps.map((app) => [app.id, app]));
  if (byId.size < apps.length) throw new Error('Two windows have the same id.');
  let active: string | undefined;

  const focusWindow = (id: string) => {
    const element = frames.get(id)?.frame.element;
    if (element && !element.contains(document.activeElement))
      (element.querySelector<HTMLElement>('[data-focus]') ?? element).focus();
  };

  const open = (id: string) => {
    const app = byId.get(id);
    if (!app) return;
    if (!frames.has(id)) {
      const closing = new AbortController();
      const life = AbortSignal.any([signal, closing.signal]);
      const frame = createFrame(app, windows, size, life);
      frames.set(id, { frame, closing, opener: document.activeElement });
      area.append(frame.element);
      loadWindow(app)
        .then((module) => {
          if (life.aborted) return;
          return module.mount(frame.body, { open, close: () => windows.close(id), signal: life });
        })
        .catch(() => frame.body.append(el('p', { role: 'alert' }, 'This window could not load.')));
    }
    windows.open(id, app.size);
    focusWindow(id);
  };

  const shortcuts = createShortcuts(apps, open, windows.release, size, signal);
  area.append(...shortcuts.elements);

  const taskFor = (id: string, isActive: boolean) => {
    const app = byId.get(id);
    const button = el(
      'button',
      {
        type: 'button',
        class: 'task',
        'aria-pressed': String(isActive),
        'aria-label': app?.title ?? id,
      },
      ...(app ? [pixelIcon(app.icon), el('span', {}, app.title)] : []),
    );
    button.dataset.task = id;
    button.addEventListener('click', () =>
      windows.active() === id ? windows.minimise(id) : windows.focus(id),
    );
    return button;
  };

  const removeClosed = () => {
    const still = new Set(windows.list().map(({ id }) => id));
    for (const [id, { frame, closing, opener }] of frames) {
      if (still.has(id)) continue;
      const hadFocus = frame.element.contains(document.activeElement);
      closing.abort();
      frame.element.remove();
      frames.delete(id);
      if (!hadFocus || windows.active()) continue;
      const shortcut = shortcuts.button(id);
      const target = opener?.isConnected && opener !== document.body ? opener : shortcut;
      (target as HTMLElement | null)?.focus();
    }
  };

  let shown = '';
  const renderTasks = () => {
    // Rebuilt only when a button changes, so dragging a window leaves the bar and its focus alone.
    const ids = windows.list().map(({ id }) => id);
    const next = `${ids.join()}|${windows.active() ?? ''}`;
    if (next === shown) return;
    shown = next;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.task;
    tasks.replaceChildren(...ids.map((id) => taskFor(id, id === windows.active())));
    if (focused) tasks.querySelector<HTMLElement>(`[data-task="${focused}"]`)?.focus();
  };

  const render = () => {
    removeClosed();
    const front = windows.active();
    const order = windows.order();
    const compact = isCompact(size());
    const left = [...frames].find(([, open]) =>
      open.frame.element.contains(document.activeElement),
    );
    for (const state of windows.list()) {
      const view = { layer: order.indexOf(state.id) + 1, active: state.id === front, compact };
      frames.get(state.id)?.frame.render(state, view);
    }
    renderTasks();
    if (front && front !== active) focusWindow(front);
    // Minimising the last window leaves the keyboard on its taskbar button.
    if (!front && left && frames.has(left[0]))
      tasks.querySelector<HTMLElement>(`[data-task="${left[0]}"]`)?.focus();
    active = front;
  };
  windows.subscribe(render);

  const start = createStartMenu(
    site.name,
    site.icon,
    [
      ...apps.map((app) => ({ label: app.title, icon: app.icon, run: () => open(app.id) })),
      ...commands,
    ],
    signal,
  );
  root.replaceChildren(
    area,
    el('footer', { class: 'bar' }, start.button, start.menu, tasks, createClock(signal)),
  );

  const observer = new ResizeObserver(() => {
    shortcuts.layout();
    windows.setArea(size());
  });
  observer.observe(area);
  windows.setArea(size());
  signal.addEventListener('abort', () => {
    observer.disconnect();
    windows.closeAll();
    root.replaceChildren();
  });

  for (const app of apps) if (app.openAtStart) open(app.id);
  return { open };
}
