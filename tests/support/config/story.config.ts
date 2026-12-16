import type { StoryConfig } from '../../../src/public.ts';

export const story: StoryConfig = {
  wakeWord: 'Lantern',
  recognised: 'Good to see you.',
  boot: ['BIOS v0.98', '', 'Memory ........... 640 KB', '1 message ........ see LAMP.TXT', ''],
  label: 'This is fiction.',
  title: 'The lamp',
  paragraphs: ['Somebody lit a lamp.', 'Nobody put it out.'],
  files: { 'LAMP.TXT': 'It is still lit.' },
};
