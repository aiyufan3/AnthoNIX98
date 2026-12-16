import { site } from '../../site.config.ts';
import { story } from '../../story.config.ts';
import { windows } from '../../windows.config.ts';
import { createDesktop } from '../shell/desktop.ts';
import { checkMusic } from '../music/player.ts';
import { applyTheme } from '../shell/theme.ts';
import { playChime } from './chime.ts';
import { askShutDown, sleep, switchOff } from './shut-down.ts';
import { startUp } from './start-up.ts';

/** Runs the desktop from start-up to shut-down, for as long as the page is open. Every round starts afresh. */
export async function run(root: HTMLElement): Promise<void> {
  applyTheme(site.theme);
  checkMusic(site.music);
  // A link ending in ?wake goes straight to the desktop.
  const direct = new URLSearchParams(location.search).has('wake');
  for (let first = true; ; first = false) {
    const greet = site.startUp && !(first && direct);
    if (greet) await startUp(site, story);
    if (site.chime && (greet || !first)) playChime();

    const life = new AbortController();
    const choice = await new Promise<'off' | 'restart'>((resolve) => {
      const end = async () => {
        const chosen = await askShutDown(site.name);
        if (chosen) resolve(chosen);
      };
      createDesktop(root, site, windows, life.signal, [
        { label: 'Shut Down…', icon: 'power', run: () => void end() },
      ]);
    });
    // Nothing on the old desktop takes keys or presses while the picture collapses.
    root.inert = true;
    await switchOff(() => life.abort());
    root.inert = false;
    if (choice === 'off') await sleep(`${site.name} is asleep.`);
  }
}
