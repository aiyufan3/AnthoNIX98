import type { App } from '../shell/app.ts';

/** Every window. To add one: a line here, and a module that exports `mount`. */
export const apps: readonly App[] = [
  {
    id: 'about',
    title: 'About',
    icon: 'computer',
    size: { width: 420, height: 300 },
    openAtStart: true,
    load: () => import('./about.ts'),
  },
  {
    id: 'controls',
    title: 'Control Sampler',
    icon: 'sliders',
    size: { width: 460, height: 420 },
    load: () => import('./controls.ts'),
  },
];
