import { builtIn, type WindowDefinition } from '../../../src/public.ts';
import { countdown } from './windows/countdown.ts';

export const windows: readonly WindowDefinition[] = [
  builtIn.about,
  builtIn.terminal,
  builtIn.assistant,
  builtIn.controls,
  builtIn.archive,
  builtIn.music,
  builtIn.story,
  countdown,
];
