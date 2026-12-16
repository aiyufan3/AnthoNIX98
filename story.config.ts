import { site } from './site.config.ts';
import type { StoryConfig } from './src/public.ts';

const songs = site.music.tracks.length;

/**
 * A little fiction around the desktop: the start-up screen, the Story window and the STORY folder in the terminal. It is
 * an example, so write your own. The site says that it is made up, and the assistant never takes it for anyone's life.
 */
export const story: StoryConfig = {
  wakeWord: 'hello',
  recognised: 'Hello again.',
  boot: [
    'BIOS v0.98',
    '',
    'Memory ........... 640 KB',
    'Desktop .......... ready',
    'Terminal ......... ready',
    'Assistant ........ ready',
    ...(songs ? [`Tape deck ........ ${songs} song${songs === 1 ? '' : 's'}`] : []),
    '1 message ........ see NIGHT.LOG',
    '',
  ],
  label: 'This is fiction.',
  title: 'The night shift',
  paragraphs: [
    'A harbour office kept one computer on all night, so that boats could ask it about the tide.',
    'One winter the line to the town was down for nine days. The computer went on answering from what it had on file. When it did not know something, it said so, and the crews trusted it more for that.',
    'Someone had left a tape of songs in the drive. On the quiet nights it played the tape over and over, and the crews on the radio learned every song.',
    'In spring somebody came to switch it off. They read the log first, and left it on.',
  ],
  files: {
    'NIGHT.LOG':
      '02:10  Is the water high?        Yes, until four.\n02:55  Is the bridge open?       Not in my files.\n03:30  Will it clear by morning? Not in my files.\n04:05  Is anyone there?          I am on file until six.',
  },
};
