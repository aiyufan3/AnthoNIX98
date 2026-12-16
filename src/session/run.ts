import { site } from '../../site.config.ts';
import { story } from '../../story.config.ts';
import { apps } from '../apps/index.ts';
import { createDesktop } from '../shell/desktop.ts';
import { playChime } from './chime.ts';
import { askShutDown, sleep, switchOff } from './shut-down.ts';
import { startUp } from './start-up.ts';

/** Runs the desktop from start-up to shut-down, for as long as the page is open. Every round starts afresh. */
export async function run(root: HTMLElement): Promise<void> {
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
      createDesktop(root, site.name, apps, life.signal, [
        { label: 'Shut Down…', icon: 'power', run: () => void end() },
      ]);
    });
    await switchOff(() => life.abort());
    if (choice === 'off') await sleep(story.asleep);
  }
}
