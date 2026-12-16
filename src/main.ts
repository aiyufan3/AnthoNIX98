import { site } from '../site.config.ts';
import { run } from './session/run.ts';
import './styles/tokens.css';
import './styles/base.css';
import './styles/desktop.css';
import './styles/frame.css';
import './styles/controls.css';
import './styles/terminal.css';
import './styles/session.css';
import './styles/assistant.css';

document.title = site.name;

const root = document.querySelector<HTMLElement>('#desktop');
if (root) void run(root);
