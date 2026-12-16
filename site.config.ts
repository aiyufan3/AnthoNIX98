import type { AssistantConfig } from './src/assistant/config.ts';

/**
 * Everything a fork changes to make the site its own. All of it is sent to every visitor, so nothing here is secret:
 * no keys, and no private facts.
 *
 * The Anthony below is an example. Only the name is borrowed from the project; the work and the tools are invented.
 */
const assistant: AssistantConfig = {
  title: 'AskAnthony',
  greeting:
    'Ask about Anthony, the example character: the work, the tools, or how this desktop was made.',
  /** The address of your own proxy, for answers from a model. Empty means every answer comes from the facts below. */
  proxy: '',
  suggestions: ['What does Anthony do?', 'Tell me about Tidebook', 'Is the story true?'],
  unknown: 'That is not in my files, so I would be guessing. Try one of these instead.',
  facts: [
    {
      title: 'Anthony, the example',
      keywords: [
        'anthony',
        'example',
        'who',
        'do',
        'job',
        'work',
        'background',
        'about',
        'experience',
      ],
      text: 'Anthony makes maps and small web tools for harbours. This Anthony is an example character with an invented life, here to show what the assistant can do until you put in your own facts.',
    },
    {
      title: 'Tidebook',
      keywords: ['tidebook', 'tide', 'project', 'projects', 'app', 'built'],
      text: 'Tidebook is a tide table that works with no connection.\n- It prints on one page\n- It fits forty harbours in 90 KB\n- Anthony built it in six weeks, after a crew lost signal in fog',
    },
    {
      title: 'Lantern',
      keywords: ['lantern', 'light', 'project', 'projects', 'map', 'built'],
      text: 'Lantern is a map of working lighthouses. Each one flashes on the page with its real rhythm, so sailors can learn them at home.',
    },
    {
      title: 'Skills',
      keywords: [
        'skill',
        'skills',
        'good',
        'stack',
        'technology',
        'language',
        'languages',
        'tools',
      ],
      text: 'Cartography, TypeScript, and drawing things so they can be read in bad weather.',
    },
    {
      title: 'Contact',
      keywords: ['contact', 'email', 'reach', 'hire', 'message', 'phone'],
      text: 'This Anthony is invented, so there is nobody to write to. Your own address goes here.',
    },
    {
      title: 'This desktop',
      keywords: ['desktop', 'site', 'website', 'made', 'code', 'fork', 'copy', 'source', 'made'],
      text: 'The desktop is TypeScript with no runtime dependencies. Its icons and wallpaper are drawn in code. Fork it, change site.config.ts, and it is yours.',
      window: 'about',
    },
    {
      title: 'The story',
      keywords: [
        'story',
        'true',
        'real',
        'fiction',
        'arachne',
        'spider',
        'incident',
        '118',
        'element',
        '1998',
        'slept',
      ],
      text: 'The story is fiction. No program from 1998 is crawling the web here, and nothing in it happened to anyone.',
      window: 'story',
    },
  ],
};

export const site = {
  name: 'AnthoNIX98',
  description: 'A 1998-style desktop for the browser.',
  /** Show the start-up screen. Without it the desktop opens straight away. */
  startUp: true,
  /** A short chime when the desktop wakes. */
  chime: true,
  assistant,
};
