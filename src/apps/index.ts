import { site } from '../../site.config.ts';
import { defineWindow } from '../shell/app.ts';

/** A touch screen gets keys of 44 pixels, so a window with many of them opens larger there. */
const touch = globalThis.matchMedia?.('(pointer: coarse)').matches === true;
/** The desktop that a filled music window lays out side by side on: see the container query in music.css. */
const SIDE_BY_SIDE = { width: 740, height: 400 };

/** The windows that come with the desktop. windows.config.ts says which of them are shown, and in which order. */
export const builtIn = {
  about: defineWindow({
    id: 'about',
    title: 'About',
    icon: 'computer',
    size: { width: 420, height: 300 },
    openAtStart: true,
    load: () => import('./about.ts'),
  }),
  terminal: defineWindow({
    id: 'terminal',
    title: 'Terminal',
    icon: 'terminal',
    size: { width: 560, height: 340 },
    load: () => import('./terminal.ts'),
  }),
  assistant: defineWindow({
    id: 'assistant',
    title: site.assistant.title,
    icon: 'speech',
    size: { width: 480, height: 440 },
    load: () => import('./assistant.ts'),
  }),
  controls: defineWindow({
    id: 'controls',
    title: 'Control Sampler',
    icon: 'sliders',
    size: { width: 460, height: 420 },
    load: () => import('./controls.ts'),
  }),
  archive: defineWindow({
    id: 'archive',
    title: 'Archive',
    icon: 'drawers',
    size: { width: 460, height: 420 },
    load: () => import('./archive.ts'),
  }),
  music: defineWindow({
    id: 'music',
    title: site.music.title,
    icon: 'cassette',
    // The CD player of 1998 was 304 by 204; this one has a Volume row and a status line more. On touch the keys are for
    // a finger, and on a phone held upright they go under the readout, so the window is taller.
    size: touch ? { width: 440, height: 560 } : { width: 320, height: 304 },
    // A phone on its side is too short for the window, but wide enough, filled, for the keys and the fields side by side.
    opensFilled: ({ width, height }) =>
      touch && width >= SIDE_BY_SIDE.width && height < SIDE_BY_SIDE.height,
    load: () => import('./music.ts'),
  }),
  story: defineWindow({
    id: 'story',
    title: 'Story',
    icon: 'book',
    size: { width: 460, height: 420 },
    load: () => import('./story.ts'),
  }),
};
