import type { AssistantConfig, SiteConfig } from './src/public.ts';

/**
 * Everything you change to make the site your own. All of it is sent to every visitor, so nothing here is secret: no
 * keys, no prompt for a model, and no private facts. Windows are in windows.config.ts, the story in story.config.ts.
 *
 * The Anthony below is an example. Only the name is borrowed from the project; the work and the tools are invented.
 */
const assistant: AssistantConfig = {
  title: 'AskAnthony',
  names: ['Anthony'],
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
        'example',
        'real',
        'person',
        'invented',
        'job',
        'work',
        'background',
        'bio',
        'experience',
        'life',
      ],
      text: 'Anthony makes maps and small web tools for harbours. This Anthony is an example character with an invented life, here to show what the assistant can do until you put in your own facts.',
    },
    {
      title: 'Tidebook',
      keywords: ['tide', 'table', 'harbour', 'project', 'app', 'built'],
      text: 'Tidebook is a tide table that works with no connection.\n- It prints on one page\n- It fits forty harbours in 90 KB\n- Anthony built it in six weeks, after a crew lost signal in fog',
    },
    {
      title: 'Lantern',
      keywords: ['lighthouse', 'light', 'map', 'sailor', 'project', 'built'],
      text: 'Lantern is a map of working lighthouses. Each one flashes on the page with its real rhythm, so sailors can learn them at home.',
    },
    {
      title: 'Skills',
      keywords: ['good', 'stack', 'technology', 'language', 'tools', 'cartography', 'typescript'],
      text: 'Cartography, TypeScript, and drawing things so they can be read in bad weather.',
    },
    {
      title: 'Contact',
      keywords: [
        'email',
        'address',
        'reach',
        'touch',
        'hire',
        'message',
        'phone',
        'number',
        'talk',
        'write',
      ],
      text: 'This Anthony is invented, so there is nobody to write to. Your own address goes here.',
    },
    {
      title: 'This desktop',
      keywords: [
        'site',
        'website',
        'page',
        'made',
        'code',
        'fork',
        'copy',
        'source',
        'runs',
        'built',
        'dependencies',
      ],
      text: 'The desktop is TypeScript with no runtime dependencies. Its icons and wallpaper are drawn in code. Copy it, change site.config.ts, and it is yours.',
      window: 'about',
    },
    {
      title: 'The tape',
      keywords: ['music', 'song', 'songs', 'tape', 'playlist', 'listen', 'radio'],
      text: 'Five songs on the tape in the story: Behind the Mask by Yellow Magic Orchestra, Xtal by Aphex Twin, Maniac by Michael Sembello, No Surprises by Radiohead and Running Up That Hill (A Deal With God) by Kate Bush. They play from YouTube in the Night Tape window.',
      window: 'music',
    },
    {
      title: 'The story',
      keywords: ['true', 'real', 'fiction', 'night', 'shift', 'office'],
      text: 'The story is fiction. There was no such office, and nothing in it happened to anyone.',
      window: 'story',
    },
  ],
};

const name = 'AnthoNIX98';

export const site: SiteConfig = {
  name,
  title: `${name}: a Windows 98 desktop for the web`,
  description:
    'A Windows 98 desktop in your browser, with draggable windows, a terminal and an AI persona assistant.',
  icon: 'floppy',
  /** For example { desktop: '#3a6ea5', 'desktop-deep': '#2f5c8c' }. The editor lists every name. */
  theme: {},
  /** Also { kind: 'plain' }, or { kind: 'picture', file: 'sea.png', fit: 'fill' } for a picture in public/. */
  wallpaper: {
    kind: 'tile',
    scale: 3,
    pixels: `
      ...dd...
      ..d..d..
      .d....d.
      d......d
      d......d
      .d....d.
      ..d..d..
      ...dd...`,
  },
  startUp: true,
  chime: true,
  crawl: [],
  /**
   * The tape from the story. Each song plays from an upload by its artist or label, in YouTube's own player. Put in your
   * own, or take the window out of windows.config.ts.
   */
  music: {
    title: 'Night Tape',
    tracks: [
      { title: 'Behind the Mask', artist: 'Yellow Magic Orchestra', youtube: '02IvYUAJbtY' },
      { title: 'Xtal', artist: 'Aphex Twin', youtube: 'uXpKC8TIAxE' },
      { title: 'Maniac', artist: 'Michael Sembello', youtube: 'AExNWwIkt84' },
      { title: 'No Surprises', artist: 'Radiohead', youtube: 'u5CVsCnxyXg' },
      {
        title: 'Running Up That Hill (A Deal With God)',
        artist: 'Kate Bush',
        youtube: 'wp43OdtAAkM',
      },
    ],
  },
  assistant,
};
