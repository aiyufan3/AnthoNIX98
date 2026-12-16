import { site } from '../site.config.ts';
import { apps } from './apps/index.ts';
import { createDesktop } from './shell/desktop.ts';
import './styles/tokens.css';
import './styles/base.css';
import './styles/desktop.css';
import './styles/frame.css';
import './styles/controls.css';
import './styles/terminal.css';

document.title = site.name;

const root = document.querySelector<HTMLElement>('#desktop');
if (root) createDesktop(root, site.name, apps, new AbortController().signal);
