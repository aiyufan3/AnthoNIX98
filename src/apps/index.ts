import { site } from '../../site.config.ts';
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
    id: 'terminal',
    title: 'Terminal',
    icon: 'terminal',
    size: { width: 560, height: 340 },
    load: () => import('./terminal.ts'),
  },
  {
    id: 'assistant',
    title: site.assistant.title,
    icon: 'speech',
    size: { width: 480, height: 440 },
    load: () => import('./assistant.ts'),
  },
  {
    id: 'prd',
    title: 'PRD Writer',
    icon: 'page',
    size: { width: 480, height: 480 },
    load: () => import('./prd.ts'),
  },
  {
    id: 'controls',
    title: 'Control Sampler',
    icon: 'sliders',
    size: { width: 460, height: 420 },
    load: () => import('./controls.ts'),
  },
  {
    id: 'archive',
    title: 'Archive',
    icon: 'drawers',
    size: { width: 460, height: 420 },
    load: () => import('./archive.ts'),
  },
  {
    id: 'story',
    title: 'Story',
    icon: 'book',
    size: { width: 460, height: 420 },
    load: () => import('./story.ts'),
  },
];
