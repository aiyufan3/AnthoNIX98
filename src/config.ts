import type { AssistantConfig } from './assistant/config.ts';
import type { Icon } from './icons/pixel.ts';
import type { Theme } from './shell/theme.ts';
import type { Wallpaper } from './shell/wallpaper.ts';

export interface SiteConfig {
  /** On the start-up screen and in the Start menu. */
  readonly name: string;
  /** In the browser tab, search results and shared links. */
  readonly title: string;
  readonly description: string;
  /** On the Start button. */
  readonly icon: Icon;
  /** Colours to change. Those left out stay as they are. */
  readonly theme: Theme;
  readonly wallpaper: Wallpaper;
  /** Show the start-up screen. Without it the desktop opens straight away. */
  readonly startUp: boolean;
  /** A short chime when the desktop wakes. */
  readonly chime: boolean;
  /** Public repositories the weekly job reads, as owner/repository. With none named, it reads this one. */
  readonly crawl: readonly string[];
  /** The songs in the music window. They play in YouTube's own player, and nothing of them is in the repository. */
  readonly music: MusicConfig;
  readonly assistant: AssistantConfig;
}

export interface Track {
  readonly title: string;
  readonly artist: string;
  /** The 11 letters after watch?v= in the address of an upload by the artist or their label. */
  readonly youtube: string;
}

export interface MusicConfig {
  /** The title of the window. */
  readonly title: string;
  readonly tracks: readonly Track[];
}

export interface StoryConfig {
  /** Typing it at start-up is greeted with `recognised`. Any other word works too. */
  readonly wakeWord: string;
  readonly recognised: string;
  /** Lines of the start-up screen. The narrowest phone fits 37 characters. */
  readonly boot: readonly string[];
  /** Says that the story is made up. Shown with it everywhere. */
  readonly label: string;
  readonly title: string;
  readonly paragraphs: readonly string[];
  /** Files in the STORY folder of the terminal, named like NIGHT.LOG. */
  readonly files: Readonly<Record<string, string>>;
}
