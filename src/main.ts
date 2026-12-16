import { el } from './ui/element.ts';
import './styles/tokens.css';
import './styles/base.css';
import './styles/desktop.css';
import './styles/frame.css';
import './styles/controls.css';
import './styles/terminal.css';
import './styles/session.css';
import './styles/assistant.css';
import './styles/music.css';
import './styles/music-display.css';
import './styles/music-fields.css';
import './styles/music-menu.css';

const root = document.querySelector<HTMLElement>('#desktop');
// Loaded like this so that a mistake in a configuration file is shown on the page, and not only in the console.
import('./session/run.ts')
  .then(({ run }) => root && run(root))
  .catch((error: unknown) =>
    document.body.replaceChildren(el('p', { class: 'broken', role: 'alert' }, String(error))),
  );
