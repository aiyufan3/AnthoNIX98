import { builtIn, type WindowDefinition } from './src/public.ts';

/**
 * Every window, in the order of the desktop and the Start menu. Take a line out to drop a window, and add your own with
 * defineWindow: README.md shows how.
 */
export const windows: readonly WindowDefinition[] = [
  builtIn.about,
  builtIn.terminal,
  builtIn.assistant,
  builtIn.controls,
  builtIn.archive,
  builtIn.music,
  builtIn.story,
];
