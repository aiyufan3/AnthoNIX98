/**
 * The stable interface. Configuration files and your own windows import from here, and from nothing else in src/.
 * What is exported here keeps working from one version to the next. Everything else may change at any time.
 */
export { builtIn } from './apps/index.ts';
export {
  defineWindow,
  type WindowContext,
  type WindowDefinition,
  type WindowModule,
} from './shell/app.ts';
export { copyButton } from './ui/copy.ts';
export { el } from './ui/element.ts';
export { createGauge } from './ui/gauge.ts';

export type { AnswerSource, AssistantConfig, Fact, Reply, Turn } from './ai/index.ts';
export type { MusicConfig, SiteConfig, StoryConfig, Track } from './config.ts';
export type { Icon, IconName } from './icons/pixel.ts';
export type { Theme } from './shell/theme.ts';
export type { Wallpaper } from './shell/wallpaper.ts';
